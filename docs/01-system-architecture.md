# System Architecture

## Core Layers

1. Physical Layer
- `AirSense` nodes: PM2.5, PM10, NO2, O3, CO, SO2, VOC, temperature, humidity.
- `AirPure` units: modular industrial filtration assets with telemetry and remote control.
- `Edge Gateway`: site-level aggregator, verifier, and failover buffer.

2. Data + Control Layer
- MQTT for telemetry ingestion.
- Fastify API for fleet operations, device lifecycle, and score services.
- Postgres (Timescale extension optional) for historical analytics.
- Redis for stream buffering and scoring queues.

3. Web3 Layer
- Device registry contract for lifecycle and ownership.
- Proof checkpoint contract events for immutable reward snapshots.
- L2 recommended for low-fee high-frequency attestations.

## Proof Pipeline

1. Device attests identity and signature.
2. Gateway verifies deployment location and calibration age.
3. Telemetry is normalized and quality-scored.
4. Uptime + quality + calibration score is computed.
5. Score hash and period summary are anchored on-chain.

## Security Baseline

- Mutual authentication between node and gateway.
- Per-device secrets rotated by operator policy.
- Signature validation for each telemetry envelope.
- Immutable audit trail for maintenance and calibration updates.
- Role-based access for operators, auditors, and municipal viewers.
