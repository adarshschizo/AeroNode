import Fastify from "fastify";
import { ZodError } from "zod";
import { config } from "./config.js";
import { initDatabase } from "./db.js";
import { adminRoutes } from "./routes/admin.js";
import { alertRoutes } from "./routes/alerts.js";
import { analyticsRoutes } from "./routes/analytics.js";
import { geoRoutes } from "./routes/geo.js";
import { authRoutes } from "./routes/auth.js";
import { auditRoutes } from "./routes/audit.js";
import { dashboardRoutes } from "./routes/dashboard.js";
import { deviceRoutes } from "./routes/devices.js";
import { healthRoutes } from "./routes/health.js";
import { ingestRoutes } from "./routes/ingest.js";
import { buildMetricsRoutes } from "./routes/metrics.js";
import { proofRoutes } from "./routes/proofs.js";
import { reportRoutes } from "./routes/reports.js";
import { slaRoutes } from "./routes/sla.js";
import { settlementRoutes } from "./routes/settlement.js";
import { startChainAnchorWorker } from "./services/chain-anchor.js";
import { recordHttpRequestMetric } from "./services/metrics.js";
import { startMqttConsumer } from "./services/mqtt-consumer.js";
import { getRuntimeStatus, setRuntimeStatus } from "./services/runtime.js";
import { startQuarantineReminderWorker } from "./services/quarantine-reminders.js";
import { startScheduledReportExporter } from "./services/report-exporter.js";

const app = Fastify({ logger: true });
const appStartTime = Date.now();

const PUBLIC_ROUTE_PREFIXES = ["/health", "/ready", "/metrics", "/admin"];
const PUBLIC_API_ROUTES = new Set(["/v1/auth/token"]);

function isPublicRoute(url: string): boolean {
  return PUBLIC_ROUTE_PREFIXES.some((prefix) => url === prefix || url.startsWith(prefix)) || PUBLIC_API_ROUTES.has(url);
}

app.addHook("onRequest", async (request, reply) => {
  (request as { _startAtMs?: number })._startAtMs = Date.now();

  if (isPublicRoute(request.url)) return;

  const apiKey = request.headers["x-api-key"];
  if (apiKey !== config.apiKey) {
    return reply.code(401).send({ error: "UNAUTHORIZED" });
  }

  if (config.nodeEnv === "production" && config.authJwtRequiredForPrivileged) {
    const authorization = request.headers.authorization;
    if (typeof authorization !== "string" || !authorization.toLowerCase().startsWith("bearer ")) {
      return reply.code(401).send({
        error: "JWT_REQUIRED",
        message: "Provide Authorization: Bearer <token> for non-public API routes in production"
      });
    }
  }
});

app.addHook("onResponse", async (request, reply) => {
  const startAtMs = (request as { _startAtMs?: number })._startAtMs ?? Date.now();
  const durationMs = Date.now() - startAtMs;
  const path = request.url.split("?")[0] || "unknown";

  recordHttpRequestMetric({
    method: request.method,
    path,
    statusCode: reply.statusCode,
    durationMs
  });
});

app.register(healthRoutes);
app.register(buildMetricsRoutes(appStartTime));
app.register(deviceRoutes);
app.register(ingestRoutes);
app.register(proofRoutes);
app.register(analyticsRoutes);
app.register(geoRoutes);
app.register(slaRoutes);
app.register(authRoutes);
app.register(settlementRoutes);
app.register(alertRoutes);
app.register(dashboardRoutes);
app.register(reportRoutes);
app.register(auditRoutes);
app.register(adminRoutes);

app.setErrorHandler((error, request, reply) => {
  if (error instanceof ZodError) {
    return reply.code(400).send({ error: "VALIDATION_ERROR", details: error.flatten() });
  }

  request.log.error(error);
  return reply.code(500).send({ error: "INTERNAL_SERVER_ERROR" });
});

async function start() {
  let mqttClient: ReturnType<typeof startMqttConsumer> | null = null;
  let chainAnchorTimer: NodeJS.Timeout | null = null;
  let quarantineReminderTimer: NodeJS.Timeout | null = null;
  let reportExporterTimer: NodeJS.Timeout | null = null;
  let shuttingDown = false;

  const shutdown = async (signal: NodeJS.Signals) => {
    if (shuttingDown) {
      return;
    }

    shuttingDown = true;
    setRuntimeStatus({ shuttingDown: true });
    app.log.info({ signal, runtime: getRuntimeStatus() }, "Starting graceful shutdown");

    if (chainAnchorTimer) {
      clearInterval(chainAnchorTimer);
    }

    if (quarantineReminderTimer) {
      clearInterval(quarantineReminderTimer);
    }

    if (reportExporterTimer) {
      clearInterval(reportExporterTimer);
    }

    if (mqttClient) {
      await new Promise<void>((resolve) => {
        mqttClient?.end(true, {}, () => resolve());
      });
    }

    try {
      await app.close();
    } finally {
      process.exit(0);
    }
  };

  process.once("SIGINT", () => {
    void shutdown("SIGINT");
  });
  process.once("SIGTERM", () => {
    void shutdown("SIGTERM");
  });

  try {
    await initDatabase();
    setRuntimeStatus({ databaseReady: true });

    mqttClient = startMqttConsumer(app.log);
    mqttClient.on("connect", () => {
      setRuntimeStatus({ mqttConsumerActive: true });
    });
    mqttClient.on("close", () => {
      setRuntimeStatus({ mqttConsumerActive: false });
    });

    chainAnchorTimer = startChainAnchorWorker(app.log);
    setRuntimeStatus({ chainAnchorWorkerActive: chainAnchorTimer !== null });

    quarantineReminderTimer = startQuarantineReminderWorker(app.log);
    setRuntimeStatus({ quarantineReminderWorkerActive: quarantineReminderTimer !== null });

    reportExporterTimer = startScheduledReportExporter(app.log);
    setRuntimeStatus({ scheduledReportExporterActive: reportExporterTimer !== null });

    await app.listen({ port: config.port, host: "0.0.0.0" });
  } catch (error) {
    app.log.error(error);
    setRuntimeStatus({ databaseReady: false, shuttingDown: true });
    process.exit(1);
  }
}

start();
