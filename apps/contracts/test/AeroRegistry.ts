import { expect } from "chai";
import { ethers } from "hardhat";

describe("AeroRegistry", () => {
  async function deployFixture() {
    const [owner, operator, outsider] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("AeroRegistry");
    const registry = await Factory.deploy(owner.address);
    await registry.waitForDeployment();
    return { registry, owner, operator, outsider };
  }

  it("registers devices and anchors proof", async () => {
    const { registry, operator } = await deployFixture();

    await registry.registerDevice(
      "dev-001",
      0,
      "zone-a",
      12900000,
      77500000,
      1710000000,
      "1.0.0",
      operator.address
    );

    const proofHash = ethers.keccak256(ethers.toUtf8Bytes("proof-payload"));

    await registry.connect(operator).anchorEpochProof("dev-001", "2026-W14", proofHash, ethers.parseEther("0.82"));

    const proof = await registry.getEpochProof("dev-001", "2026-W14");
    expect(proof.proofHash).to.equal(proofHash);
    expect(proof.epochWeightE18).to.equal(ethers.parseEther("0.82"));
  });

  it("blocks unauthorized calibration updates", async () => {
    const { registry, operator, outsider } = await deployFixture();

    await registry.registerDevice(
      "dev-002",
      1,
      "zone-b",
      12920000,
      77520000,
      1710000000,
      "1.0.1",
      operator.address
    );

    await expect(
      registry.connect(outsider).updateCalibration("dev-002", 1710100000)
    ).to.be.revertedWith("NOT_AUTHORIZED");
  });
});
