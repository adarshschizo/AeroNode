# Deployment Guide

## Prerequisites

- Docker and Docker Compose installed
- Node.js 20+ (for local development only)
- PostgreSQL 16+ (pre-configured in compose stack)
- 2GB+ free disk space

## Quick Start - Production Deployment

### 1. Clone Repository

```bash
git clone https://github.com/your-org/aerogrid.git
cd aerogrid
```

### 2. Configure Environment

Copy the production template and add your secrets:

```bash
cp .env.production.example .env.production
# Edit .env.production with your actual values:
# - API_KEY: Strong random key for device registration
# - JWT_SECRET: Secure JWT signing key
# - POSTGRES_PASSWORD: Database password
# - MQTT_* settings if using external broker
```

### 3. Start Production Stack

```bash
npm run prod:up
```

This will:
- Build the backend and frontend Docker images
- Start 7 services with health checks:
  - PostgreSQL (database)
  - Mosquitto (MQTT broker)
  - Redis (cache)
  - Backend (Fastify API)
  - Frontend (React static build)
  - Nginx (reverse proxy on port 80)
  - Prometheus (metrics)

### 4. Validate Deployment

```bash
npm run prod:preflight
```

Checks:
- ✅ All required environment variables set
- ✅ All containers healthy
- ✅ `/ready` endpoint responding
- ✅ `/metrics` endpoint operational

### 5. Access Services

- **Frontend UI**: http://localhost/
- **API base**: http://localhost/v1/
- **Metrics**: http://localhost/metrics (Prometheus format)
- **Monitoring**: http://localhost:9090 (Prometheus UI)
- **Admin Panel**: http://localhost/admin
- **Dashboard**: http://localhost/dashboard

## Production Configuration

### Environment Variables

Key settings in `.env`:

```bash
# Database
POSTGRES_USER=postgres
POSTGRES_PASSWORD=<strong-password>
POSTGRES_DB=aerogrid

# API
API_KEY=<random-unique-key>
JWT_SECRET=<random-secret>
JWT_REQUIRED=false  # Set to true to enforce JWT on all APIs

# MQTT (for real-time telemetry)
MQTT_ID=aerogrid-backend
MQTT_URL=mqtt://mosquitto:1883

# Workers
CHAIN_ENABLED=false  # Set to true if using blockchain
QUARANTINE_REMINDER_INTERVAL_MS=3600000  # 1 hour
SCHEDULED_REPORT_INTERVAL_MS=86400000    # 1 day

# Node
NODE_ENV=production
PORT=8080
```

### Persistent Storage

The compose stack includes:

- **PostgreSQL volume**: `postgres_data` - persists database
- **Named volume** structure allows data recovery if containers restart

To backup data:

```bash
docker compose -f docker-compose.prod.yml exec postgres pg_dump -U postgres aerogrid > backup.sql
```

To restore:

```bash
docker compose -f docker-compose.prod.yml exec -T postgres psql -U postgres aerogrid < backup.sql
```

## Health Monitoring

### Readiness Endpoint

```bash
curl http://localhost/ready
```

Response indicates:
- Database connectivity
- Worker status (MQTT consumer, report exporter, etc.)
- Shutdown state

### Metrics Endpoint

```bash
curl http://localhost/metrics
```

Prometheus format with:
- HTTP request counts and durations
- Component health gauges
- Worker states
- Uptime tracking

### Prometheus Dashboard

Access http://localhost:9090 to:
- Query metrics
- Set up alerts
- Visualize performance

## Scaling & Performance

### Multi-Instance Deployment

For high availability, use:
- External PostgreSQL (AWS RDS, Azure Database, etc.)
- External Redis (ElastiCache, etc.)
- External MQTT broker (HiveMQ, AWS IoT Core, etc.)
- Load balancer in front of multiple backend instances

### Resource Requirements

Minimum:
- **CPU**: 2 cores
- **Memory**: 2GB
- **Disk**: 5GB

Recommended:
- **CPU**: 4+ cores
- **Memory**: 4GB+
- **Disk**: 20GB+ (for historical data)

## Troubleshooting

### Check Service Status

```bash
docker compose -f docker-compose.prod.yml ps
```

### View Logs

```bash
npm run prod:logs
# or
docker compose -f docker-compose.prod.yml logs -f backend
```

### Common Issues

**Backend container not healthy:**
- Check logs: `docker compose -f docker-compose.prod.yml logs backend`
- Verify environment variables: `docker compose -f docker-compose.prod.yml config`
- Check database connectivity: `npm run prod:preflight`

**Database connection failures:**
- Verify POSTGRES_PASSWORD is set correctly
- Check volume permissions: `ls -la docker/postgres` or similar
- Ensure port 5432 is not in use by other services

**Metrics not updating:**
- Verify metrics endpoint: `curl http://localhost/metrics`
- Check Prometheus scrape config: `ops/monitoring/prometheus.yml`
- Verify backend is healthy: `curl http://localhost/ready`

## Stopping & Cleanup

```bash
# Stop stack (preserves data)
npm run prod:down

# Remove everything (warning: deletes all data!)
docker compose -f docker-compose.prod.yml down -v
```

## Upgrades

To upgrade to a new version:

```bash
git pull origin main
npm run prod:up  # Rebuilds image with new code
```

Docker Compose will:
- Stop old backend container
- Build new image from latest code
- Start new backend container
- Preserve all data volumes

## Support

- **Documentation**: See `/docs` directory
- **Issues**: GitHub Issues for bug reports
- **Contributing**: See CONTRIBUTING.md
- **Security**: See SECURITY.md
