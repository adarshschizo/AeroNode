# Local Runbook

For production deployment and operations, see `ops/runbook-production.md` and `.env.production.example`.

## 1) Start local infra

```bash
docker compose up -d
```

## 2) Start API

```bash
cd apps/backend
npm run dev
```

Use header:

- `x-api-key: replace-with-operator-key` (or value from `.env`)
- `x-user-id: <operator-or-reviewer-id>` for audit tracking on privileged actions
- `x-role: viewer|operator|reviewer|admin` for role-based endpoints

JWT mode (recommended for privileged endpoints):

- `Authorization: Bearer <jwt-token>`

Mint a token (development/local):

```bash
curl -X POST "http://localhost:8080/v1/auth/token" \
  -H "Content-Type: application/json" \
  -H "x-api-key: replace-with-operator-key" \
  -d '{"userId":"reviewer-01","role":"reviewer","expiresIn":"12h"}'
```

Enable strict JWT for privileged APIs by setting:

- `AUTH_JWT_REQUIRED_FOR_PRIVILEGED=true`

In production, JWT enforcement applies to all non-public API routes by default, while `/health`, `/admin`, and `/v1/auth/token` stay public.

Readiness probe:

```bash
curl -X GET "http://localhost:8080/ready"
```

The readiness response reports database connectivity and worker lifecycle state.

Metrics scrape endpoint:

```bash
curl -X GET "http://localhost:8080/metrics"
```

The metrics output includes request totals, request duration sums, runtime component gauges, and process uptime.

## 3) Register a device

```bash
curl -X POST http://localhost:8080/v1/devices \
  -H "Content-Type: application/json" \
  -H "x-api-key: replace-with-operator-key" \
  -d @../../ops/sample_payloads/register_device_filtration.json
```

## 4) Create telemetry signature

HMAC payload format:

`deviceId|ts|pm25|pm10|no2|o3|co|so2|voc|temperature|humidity|airflowM3h|powerKw`

Node.js quick script:

```bash
node -e "const c=require('node:crypto'); const secret='filter-industrial-011-secret'; const payload='filter-industrial-011|2026-04-05T09:15:00.000Z|84.2|132.7|48.9|18.1|1.3|12.4|146.5|31.6|54.2|4200|5.7'; console.log(c.createHmac('sha256',secret).update(payload).digest('hex'));"
```

Paste the result into `signature` of telemetry JSON.

## 5) Ingest telemetry

```bash
curl -X POST http://localhost:8080/v1/telemetry \
  -H "Content-Type: application/json" \
  -H "x-api-key: replace-with-operator-key" \
  -d @../../ops/sample_payloads/telemetry_example.json
```

## 6) Request proof score

```bash
curl -X POST http://localhost:8080/v1/proofs/epoch \
  -H "Content-Type: application/json" \
  -H "x-api-key: replace-with-operator-key" \
  -d '{"deviceId":"filter-industrial-011","epoch":"2026-W14"}'
```

## 7) Stream telemetry over MQTT

Publish to topic `aerogrid/telemetry`:

```bash
mosquitto_pub -h localhost -p 1883 -t aerogrid/telemetry -m '{"deviceId":"filter-industrial-011","ts":"2026-04-05T09:15:00.000Z","pm25":84.2,"pm10":132.7,"no2":48.9,"o3":18.1,"co":1.3,"so2":12.4,"voc":146.5,"temperature":31.6,"humidity":54.2,"airflowM3h":4200,"powerKw":5.7,"signature":"replace-with-hmac-sha256"}'
```

The backend consumes the same signed payload format from MQTT and persists it to Postgres.

## 8) Zone hotspot analytics

Fetch zone risk summary for the last 60 minutes:

```bash
curl -X GET "http://localhost:8080/v1/analytics/zones?windowMinutes=60" \
  -H "x-api-key: replace-with-operator-key"
```

## 9) Enable on-chain anchor worker

Set environment values before starting backend:

- `CHAIN_ANCHOR_ENABLED=true`
- `CHAIN_RPC_URL=<your-rpc-url>`
- `CHAIN_PRIVATE_KEY=<operator-wallet-private-key>`
- `CHAIN_REGISTRY_ADDRESS=<deployed-aero-registry-address>`

When enabled, pending rows in `epoch_proofs` (where `chain_tx_hash` is null) are periodically submitted on-chain.

## 10) Deploy registry contract locally

```bash
cd apps/contracts
npm run deploy:local
```

Copy `registryAddress` output into backend env as `CHAIN_REGISTRY_ADDRESS`.

## 11) Settlement status

```bash
curl -X GET "http://localhost:8080/v1/settlement/status" \
  -H "x-api-key: replace-with-operator-key"
```

Optional epoch filter:

```bash
curl -X GET "http://localhost:8080/v1/settlement/status?epoch=2026-W14" \
  -H "x-api-key: replace-with-operator-key"
```

## 12) Zone trends

```bash
curl -X GET "http://localhost:8080/v1/analytics/zones/trends?zoneId=industrial-west-2&hours=24&bucketMinutes=60" \
  -H "x-api-key: replace-with-operator-key"
```

## 13) Operator alerts

```bash
curl -X GET "http://localhost:8080/v1/alerts/operator?windowMinutes=60" \
  -H "x-api-key: replace-with-operator-key"
```

Alert timeline for charting:

```bash
curl -X GET "http://localhost:8080/v1/alerts/timeline?windowMinutes=180&bucketMinutes=15" \
  -H "x-api-key: replace-with-operator-key"
```

## 14) Review quarantined proofs

```bash
curl -X GET "http://localhost:8080/v1/settlement/quarantine?limit=50" \
  -H "x-api-key: replace-with-operator-key"
```

List assignments and SLA state:

```bash
curl -X GET "http://localhost:8080/v1/settlement/quarantine/assignments?status=open&limit=50" \
  -H "x-api-key: replace-with-operator-key" \
  -H "Authorization: Bearer <reviewer-token>"
```

Check review status for one proof (reviewer/admin):

```bash
curl -X GET "http://localhost:8080/v1/settlement/quarantine/review-status?deviceId=filter-industrial-011&epochKey=2026-W14" \
  -H "x-api-key: replace-with-operator-key" \
  -H "Authorization: Bearer <reviewer-token>"
```

Submit reviewer decision (approve or reject):

```bash
curl -X POST "http://localhost:8080/v1/settlement/quarantine/review" \
  -H "Content-Type: application/json" \
  -H "x-api-key: replace-with-operator-key" \
  -H "Authorization: Bearer <reviewer-token>" \
  -d '{"deviceId":"filter-industrial-011","epochKey":"2026-W14","decision":"approve","note":"manual validation completed"}'
```

Release one quarantined proof back into retry queue:

```bash
curl -X POST "http://localhost:8080/v1/settlement/quarantine/release" \
  -H "Content-Type: application/json" \
  -H "x-api-key: replace-with-operator-key" \
  -H "Authorization: Bearer <reviewer-token>" \
  -d '{"deviceId":"filter-industrial-011","epochKey":"2026-W14"}'
```

Critical proofs require two distinct reviewer approvals before release succeeds.

Assign a reviewer and set SLA deadline:

```bash
curl -X POST "http://localhost:8080/v1/settlement/quarantine/assign" \
  -H "Content-Type: application/json" \
  -H "x-api-key: replace-with-operator-key" \
  -H "Authorization: Bearer <admin-token>" \
  -d '{"deviceId":"filter-industrial-011","epochKey":"2026-W14","assignedReviewerId":"reviewer-02","notes":"critical corridor proof"}'
```

Default SLA is controlled by `QUARANTINE_SLA_MINUTES`.

Reminder and escalation thresholds are controlled by:

- `QUARANTINE_REMINDER_MINUTES`
- `QUARANTINE_ESCALATION_MINUTES`

Fetch persisted reminder/escalation events:

```bash
curl -X GET "http://localhost:8080/v1/settlement/quarantine/notifications?limit=50" \
  -H "x-api-key: replace-with-operator-key" \
  -H "Authorization: Bearer <reviewer-token>"
```

With release reason:

```bash
curl -X POST "http://localhost:8080/v1/settlement/quarantine/release" \
  -H "Content-Type: application/json" \
  -H "x-api-key: replace-with-operator-key" \
  -H "Authorization: Bearer <reviewer-token>" \
  -d '{"deviceId":"filter-industrial-011","epochKey":"2026-W14","reason":"manual validation completed"}'
```

Audit event query (reviewer/admin only):

```bash
curl -X GET "http://localhost:8080/v1/audit/events?limit=100" \
  -H "x-api-key: replace-with-operator-key" \
  -H "Authorization: Bearer <reviewer-token>"
```

## 15) Trigger report export on demand

```bash
curl -X POST "http://localhost:8080/v1/reports/export" \
  -H "Content-Type: application/json" \
  -H "x-api-key: replace-with-operator-key"
```

Specify format (`json`, `csv`, `pdf`):

```bash
curl -X POST "http://localhost:8080/v1/reports/export" \
  -H "Content-Type: application/json" \
  -H "x-api-key: replace-with-operator-key" \
  -d '{"format":"pdf"}'
```

The exported report path is returned in response.

## 16) Enable scheduled reports

Set:

- `REPORT_EXPORT_ENABLED=true`
- `REPORT_EXPORT_INTERVAL_MS=3600000`
- `REPORT_EXPORT_DIR=../../ops/reports`
- `REPORT_EXPORT_FORMAT=json` (or `csv`, `pdf`)

## 17) Open admin panel

Open in browser:

```bash
http://localhost:8080/dashboard
```

The dashboard supports city, industrial, and operator personas, plus map payloads and SLA assessment views.

Geospatial zone payloads:

```bash
curl -X GET "http://localhost:8080/v1/maps/zones?windowMinutes=60" \
  -H "x-api-key: replace-with-operator-key"
```

SLA policy and assessment endpoints:

```bash
curl -X GET "http://localhost:8080/v1/sla/policies" \
  -H "x-api-key: replace-with-operator-key"
```

```bash
curl -X GET "http://localhost:8080/v1/sla/assessments?windowMinutes=1440" \
  -H "x-api-key: replace-with-operator-key"
```

```bash
curl -X POST "http://localhost:8080/v1/sla/notifications" \
  -H "Content-Type: application/json" \
  -H "x-api-key: replace-with-operator-key" \
  -H "Authorization: Bearer <reviewer-token>" \
  -d '{"windowMinutes":1440,"tier":"silver"}'
```

`http://localhost:8080/admin`

Enter your API key in the panel, set zone id, and click Refresh.

The panel also renders:

- Zone hotspot trend chart.
- Alert timeline chart.
- Last report export path.

## 18) Anchor retry and quarantine behavior

- `CHAIN_ANCHOR_BACKOFF_BASE_MS` controls base retry delay.
- `CHAIN_ANCHOR_BACKOFF_MAX_MS` caps exponential delay.
- `CHAIN_ANCHOR_MAX_ATTEMPTS` defines max retries before quarantine.

Quarantined proofs are excluded from pending queue and counted in settlement status.
