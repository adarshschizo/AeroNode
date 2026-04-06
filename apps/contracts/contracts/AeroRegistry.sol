// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/Ownable.sol";

contract AeroRegistry is Ownable {
    enum DeviceType {
        Sensor,
        Filtration,
        Gateway
    }

    struct Device {
        bool exists;
        DeviceType dType;
        string zoneId;
        int256 latE6;
        int256 lonE6;
        uint64 calibrationTs;
        string firmware;
        address operator;
    }

    struct EpochProof {
        bytes32 proofHash;
        uint64 anchoredAt;
        uint256 epochWeightE18;
    }

    mapping(bytes32 => Device) public devices;
    mapping(bytes32 => mapping(bytes32 => EpochProof)) public proofs;

    event DeviceRegistered(bytes32 indexed deviceKey, DeviceType dType, string zoneId, address indexed operator);
    event CalibrationUpdated(bytes32 indexed deviceKey, uint64 calibrationTs);
    event EpochProofAnchored(bytes32 indexed deviceKey, bytes32 indexed epochKey, bytes32 proofHash, uint256 epochWeightE18);

    constructor(address initialOwner) Ownable(initialOwner) {}

    function toDeviceKey(string calldata deviceId) public pure returns (bytes32) {
        return keccak256(abi.encodePacked(deviceId));
    }

    function toEpochKey(string calldata epoch) public pure returns (bytes32) {
        return keccak256(abi.encodePacked(epoch));
    }

    function registerDevice(
        string calldata deviceId,
        DeviceType dType,
        string calldata zoneId,
        int256 latE6,
        int256 lonE6,
        uint64 calibrationTs,
        string calldata firmware,
        address operatorAddr
    ) external onlyOwner {
        bytes32 key = toDeviceKey(deviceId);
        require(!devices[key].exists, "DEVICE_EXISTS");

        devices[key] = Device({
            exists: true,
            dType: dType,
            zoneId: zoneId,
            latE6: latE6,
            lonE6: lonE6,
            calibrationTs: calibrationTs,
            firmware: firmware,
            operator: operatorAddr
        });

        emit DeviceRegistered(key, dType, zoneId, operatorAddr);
    }

    function updateCalibration(string calldata deviceId, uint64 calibrationTs) external {
        bytes32 key = toDeviceKey(deviceId);
        Device storage d = devices[key];
        require(d.exists, "DEVICE_NOT_FOUND");
        require(msg.sender == owner() || msg.sender == d.operator, "NOT_AUTHORIZED");

        d.calibrationTs = calibrationTs;
        emit CalibrationUpdated(key, calibrationTs);
    }

    function anchorEpochProof(
        string calldata deviceId,
        string calldata epoch,
        bytes32 proofHash,
        uint256 epochWeightE18
    ) external {
        bytes32 dKey = toDeviceKey(deviceId);
        Device storage d = devices[dKey];
        require(d.exists, "DEVICE_NOT_FOUND");
        require(msg.sender == owner() || msg.sender == d.operator, "NOT_AUTHORIZED");

        bytes32 eKey = toEpochKey(epoch);
        proofs[dKey][eKey] = EpochProof({
            proofHash: proofHash,
            anchoredAt: uint64(block.timestamp),
            epochWeightE18: epochWeightE18
        });

        emit EpochProofAnchored(dKey, eKey, proofHash, epochWeightE18);
    }

    function getEpochProof(string calldata deviceId, string calldata epoch) external view returns (EpochProof memory) {
        return proofs[toDeviceKey(deviceId)][toEpochKey(epoch)];
    }
}
