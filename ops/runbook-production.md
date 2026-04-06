# Production Runbook

## 1) Prepare environment secrets

Copy `.env.production.example` to `.env` and fill values (never commit it):

- `API_KEY`
- `AUTH_JWT_SECRET`
- `POSTGRES_PASSWORD`
- optional chain anchoring values (`CHAIN_PRIVATE_KEY`, `CHAIN_REGISTRY_ADDRESS`)

Recommended production values:

- `NODE_ENV=production`
- `AUTH_JWT_REQUIRED_FOR_PRIVILEGED=true`
- `AUTH_ALLOW_TOKEN_MINT=false`
- `REPORT_EXPORT_ENABLED=true`

## 2) Build and start production stack

```bash
npm run prod:up
```

This starts:

- `postgres`
- `mosquitto`
- `redis`
- `backend`
- `frontend`
- `nginx`
- `prometheus`

## 3) Validate service health

Readiness:

```bash
curl -X GET "http://localhost/ready"
```

Metrics:

```bash
curl -X GET "http://localhost/metrics"
```

Prometheus UI:

```bash
http://localhost:9090
```

Frontend UI:

```bash
http://localhost/
```

Backend dashboard/admin (legacy server-rendered pages):

```bash
http://localhost/dashboard
http://localhost/admin
```

## 4) Observe runtime

Tail backend logs:

```bash
npm run prod:logs
```

## 5) Stop stack

```bash
npm run prod:down
```

## 6) Rollout checklist

- Confirm JWT enforcement is active for non-public routes.
- Confirm `/ready` returns `status: ready`.
- Confirm `/metrics` is scraped by your monitoring system.
- Confirm backups are enabled for Postgres volume `postgres_prod_data`.

## 7) Run preflight

```bash
npm run prod:preflight
```

This verifies required env vars, service state, readiness, and metrics.

## 8) Release automation

When you push a git tag like `v1.0.0`, workflow `.github/workflows/release.yml` builds and publishes:

- `ghcr.io/<org-or-user>/<repo>/backend:<tag>`
- `ghcr.io/<org-or-user>/<repo>/backend:<sha>`

Manual runs are also available via `workflow_dispatch`.
