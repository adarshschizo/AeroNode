import { Contract, JsonRpcProvider, Wallet, formatUnits, parseUnits } from "ethers";
import type { FastifyBaseLogger } from "fastify";
import { config } from "../config.js";
import { listPendingEpochProofs, markEpochProofAnchorAttempt, markEpochProofAnchored, scheduleEpochProofRetry } from "../store.js";

const REGISTRY_ABI = [
  "function anchorEpochProof(string deviceId, string epoch, bytes32 proofHash, uint256 epochWeightE18) external"
];

function toBytes32Hash(payloadHash: string): `0x${string}` {
  const normalized = payloadHash.startsWith("0x") ? payloadHash : `0x${payloadHash}`;
  if (!/^0x[0-9a-fA-F]{64}$/.test(normalized)) {
    throw new Error("Invalid payload hash format");
  }

  return normalized as `0x${string}`;
}

function toWeightE18(weight: number): bigint {
  const normalized = Number.isFinite(weight) ? Math.max(0, Math.min(weight, 1.5)) : 0;
  return parseUnits(normalized.toFixed(6), 18);
}

function computeRetryBackoffMs(attempt: number): number {
  const base = Math.max(1000, config.chainAnchorBackoffBaseMs);
  const max = Math.max(base, config.chainAnchorBackoffMaxMs);
  const exponent = Math.max(0, attempt - 1);
  const backoff = base * Math.pow(2, exponent);
  return Math.min(backoff, max);
}

export function startChainAnchorWorker(logger: FastifyBaseLogger): NodeJS.Timeout | null {
  if (!config.chainAnchorEnabled) {
    logger.info("Chain anchor worker disabled");
    return null;
  }

  if (!config.chainPrivateKey || !config.chainRegistryAddress) {
    logger.warn("Chain anchor worker disabled due to missing CHAIN_PRIVATE_KEY or CHAIN_REGISTRY_ADDRESS");
    return null;
  }

  const provider = new JsonRpcProvider(config.chainRpcUrl);
  const wallet = new Wallet(config.chainPrivateKey, provider);
  const registry = new Contract(config.chainRegistryAddress, REGISTRY_ABI, wallet);

  logger.info({ address: wallet.address, registry: config.chainRegistryAddress }, "Chain anchor worker started");

  const tick = async () => {
    try {
      const pending = await listPendingEpochProofs(config.chainAnchorBatchSize);
      if (pending.length === 0) {
        return;
      }

      for (const proof of pending) {
        try {
          await markEpochProofAnchorAttempt(proof.deviceId, proof.epochKey);

          const tx = await registry.anchorEpochProof(
            proof.deviceId,
            proof.epochKey,
            toBytes32Hash(proof.payloadHash),
            toWeightE18(proof.epochWeight)
          );

          const receipt = await tx.wait(1);
          await markEpochProofAnchored(proof.deviceId, proof.epochKey, tx.hash);

          logger.info(
            {
              deviceId: proof.deviceId,
              epoch: proof.epochKey,
              txHash: tx.hash,
              blockNumber: receipt?.blockNumber,
              epochWeight: formatUnits(toWeightE18(proof.epochWeight), 18)
            },
            "Epoch proof anchored"
          );
        } catch (error) {
          const reason = error instanceof Error ? error.message : String(error);
          const currentAttempt = proof.anchorAttempts + 1;
          const quarantine = currentAttempt >= config.chainAnchorMaxAttempts;
          const backoffMs = computeRetryBackoffMs(currentAttempt);

          await scheduleEpochProofRetry({
            deviceId: proof.deviceId,
            epochKey: proof.epochKey,
            errorMessage: reason,
            backoffMs,
            quarantine
          });

          logger.error({ error, deviceId: proof.deviceId, epoch: proof.epochKey }, "Failed to anchor epoch proof");

          if (quarantine) {
            logger.warn(
              {
                deviceId: proof.deviceId,
                epoch: proof.epochKey,
                attempts: currentAttempt
              },
              "Epoch proof quarantined after max anchor attempts"
            );
          }
        }
      }
    } catch (error) {
      logger.error({ error }, "Chain anchor worker tick failed");
    }
  };

  void tick();
  return setInterval(() => {
    void tick();
  }, config.chainAnchorIntervalMs);
}
