import type { FastifyPluginAsync } from "fastify";
import { createHash } from "node:crypto";
import { z } from "zod";
import { createEpochProof, getDeviceStatus } from "../store.js";

const proofRequestSchema = z.object({
  deviceId: z.string().min(3),
  epoch: z.string().min(3)
});

export const proofRoutes: FastifyPluginAsync = async (app) => {
  app.post("/v1/proofs/epoch", async (request, reply) => {
    const body = proofRequestSchema.parse(request.body);
    const status = await getDeviceStatus(body.deviceId);

    if (!status) {
      return reply.code(404).send({ error: "DEVICE_NOT_FOUND" });
    }

    const payload = {
      deviceId: body.deviceId,
      epoch: body.epoch,
      metrics: status.metrics,
      telemetryCount: status.telemetryCount,
      latestTs: status.latestTelemetry?.ts ?? null
    };

    const payloadHash = createHash("sha256").update(JSON.stringify(payload)).digest("hex");

    await createEpochProof({
      deviceId: body.deviceId,
      epochKey: body.epoch,
      uptimeScore: status.metrics.uptimeScore,
      qualityScore: status.metrics.qualityScore,
      calibrationScore: status.metrics.calibrationScore,
      impactScore: status.metrics.impactScore,
      epochWeight: status.metrics.epochWeight,
      payloadHash
    });

    return {
      deviceId: body.deviceId,
      epoch: body.epoch,
      score: status.metrics.epochWeight,
      components: status.metrics,
      anchorPayload: {
        telemetryCount: status.telemetryCount,
        latestTs: status.latestTelemetry?.ts ?? null,
        payloadHash
      },
      persisted: true
    };
  });
};
