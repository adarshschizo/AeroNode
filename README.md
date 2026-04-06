# AeroGrid DePIN - Air Quality Infrastructure

AeroGrid is a DePIN startup blueprint and MVP codebase for real-time air quality monitoring and industrial-grade pollution reduction.

## Monorepo Structure

- `apps/backend`: Fastify + TypeScript API for device registry, telemetry ingestion, and proof scoring.
- `apps/contracts`: Solidity contracts for on-chain device registry and proof checkpoints.
- `apps/frontend`: React + Vite operations frontend for city, industrial, and operator monitoring views.
- `docs`: Architecture, deployment, tokenomics, and SLA/KPI standards.
- `ops`: SQL schema, sample payloads, and local infra assets.

## MVP Goals Implemented

- Device registration model (sensor, filtration, gateway).
- Signed telemetry ingestion with verification hooks.
- Postgres-backed persistence for devices, telemetry, and epoch proofs.
- Proof score pipeline (uptime, data quality, calibration freshness).
- Smart contract for device lifecycle + proof anchors.
- MQTT consumer for real-time signed sensor streams.
- Chain anchor worker for submitting persisted proof hashes to registry contract.
- Zone-level hotspot analytics API for operational and city dashboards.
- Historical zone trend analytics endpoint.
- Settlement status endpoint (pending, failed, quarantined, anchored proofs).
- Operator alert API (calibration, silence, quality, PM2.5 thresholds).
- Exponential retry with quarantine for failed chain proof anchoring.
- Quarantine review and manual release endpoints for settlement operations.
- Scheduled and on-demand operational report exports to JSON, CSV, and PDF.
- Built-in lightweight admin panel with trend and alert timeline charts.
- Dashboard frontend for city, industrial, and operator personas.
- Geospatial zone map payloads and tile APIs for map rendering.
- SLA policy engine for compliance assessments and breach notifications.
- Role-based reviewer/admin controls for quarantine release actions.
- Persistent audit events API for governance and compliance traceability.
- Signed JWT-based identity support with optional strict enforcement for privileged APIs.
- Production can require JWT on all non-public API routes while still allowing `/health`, `/admin`, and `/v1/auth/token`.
- Public readiness endpoint at `/ready` for orchestration and deployment probes.
- Prometheus-compatible metrics endpoint at `/metrics` for request and runtime health scraping.
- Graceful shutdown closes MQTT, workers, and the database pool on SIGINT/SIGTERM.
- Two-step quarantine review workflow with multi-reviewer approval for critical proof releases.
- Reviewer assignment and SLA deadline tracking for quarantined proofs.
- Second-stage reminder and escalation worker for overdue quarantine assignments.
- Local infrastructure via Docker Compose (Postgres + Mosquitto + Redis).

## Quick Start

1. Start infra:

```bash
docker compose up -d
```

1. Backend setup:

```bash
cd apps/backend
npm install
npm run dev
```

1. Frontend setup:

```bash
cd apps/frontend
npm install
npm run dev
```

1. Contracts setup:

```bash
cd apps/contracts
npm install
npm test
```

## Remaining Expansion Ideas

The current MVP roadmap is complete. Future work now shifts toward integrations, scale-out, and product hardening.

## Production Automation

- CI workflow at `.github/workflows/ci.yml` runs backend build and contract tests on push and pull requests.
- Release workflow at `.github/workflows/release.yml` builds and publishes backend images to GHCR on version tags.
- Production container stack is defined in `docker-compose.prod.yml`.
- Backend production image is defined in `apps/backend/Dockerfile`.
- Deployment and operations guide is available at `ops/runbook-production.md`.
- Production environment template is available at `.env.production.example`.
- Nginx ingress config is available at `ops/nginx/default.conf`.
- Prometheus scrape config is available at `ops/monitoring/prometheus.yml`.

### Production Commands

```bash
npm run prod:up
npm run prod:logs
npm run prod:preflight
npm run prod:down
```

## Frontend Notes

- Default local frontend URL: `http://localhost:5173`.
- Default backend API URL for local development is proxied to `http://localhost:8080` via Vite.
- For direct API targets (without proxy), set `VITE_API_BASE_URL` in your environment.
