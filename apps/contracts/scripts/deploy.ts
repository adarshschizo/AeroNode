import hre from "hardhat";

async function main() {
  const ethers = (hre as unknown as { ethers: any }).ethers;
  const [deployer] = await ethers.getSigners();
  const Factory = await ethers.getContractFactory("AeroRegistry");
  const registry = await Factory.deploy(deployer.address);
  await registry.waitForDeployment();

  const registryAddress = await registry.getAddress();
  const network = await ethers.provider.getNetwork();

  console.log("AeroRegistry deployed");
  console.log(`deployer=${deployer.address}`);
  console.log(`networkChainId=${network.chainId.toString()}`);
  console.log(`registryAddress=${registryAddress}`);
  console.log("Set CHAIN_REGISTRY_ADDRESS to the value above in backend env.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
