# Tokenomics (Utility-First MVP)

## Principles

- Reward verified physical performance, not claimed deployment.
- Use stablecoin billing for enterprise and municipal contracts.
- Keep emissions conservative and tied to measured service delivery.

## Reward Inputs

- Uptime score: service continuity per epoch.
- Data quality score: sensor integrity and anomaly resistance.
- Calibration score: freshness and certification validity.
- Impact score: intervention-adjusted reduction indicators.

## Example Epoch Formula

Let:

- U = uptime score in [0, 1]
- Q = data quality score in [0, 1]
- C = calibration score in [0, 1]
- I = impact multiplier in [0, 1.5]

Then epoch reward weight:

$$
W = (0.35U + 0.30Q + 0.20C + 0.15\min(I,1))
$$

Epoch payout for node $n$:

$$
R_n = B \cdot \frac{W_n}{\sum_{k=1}^{N} W_k}
$$

Where $B$ is total epoch reward budget.

## Guardrails

- Slashing for spoofed telemetry or tamper events.
- Temporary reward suspension if calibration expires.
- Governance cannot mint beyond pre-approved emission schedule.
