import dotenv from "dotenv";

dotenv.config();

export const config = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: Number(process.env.PORT ?? 8080),
  apiKey: process.env.API_KEY ?? "replace-with-operator-key",
  defaultDeviceSecret: process.env.DEFAULT_DEVICE_SECRET ?? "change-me",
  maxCalibrationAgeDays: Number(process.env.MAX_CALIBRATION_AGE_DAYS ?? 30),
  postgresUrl: process.env.POSTGRES_URL ?? "postgresql://aerogrid:aerogrid@localhost:5432/aerogrid",
  mqttBrokerUrl: process.env.MQTT_BROKER_URL ?? "mqtt://localhost:1883",
  mqttTelemetryTopic: process.env.MQTT_TELEMETRY_TOPIC ?? "aerogrid/telemetry",
  chainAnchorEnabled: process.env.CHAIN_ANCHOR_ENABLED === "true",
  chainRpcUrl: process.env.CHAIN_RPC_URL ?? "http://127.0.0.1:8545",
  chainPrivateKey: process.env.CHAIN_PRIVATE_KEY ?? "",
  chainRegistryAddress: process.env.CHAIN_REGISTRY_ADDRESS ?? "",
  chainAnchorIntervalMs: Number(process.env.CHAIN_ANCHOR_INTERVAL_MS ?? 30000),
  chainAnchorBatchSize: Number(process.env.CHAIN_ANCHOR_BATCH_SIZE ?? 10),
  chainAnchorBackoffBaseMs: Number(process.env.CHAIN_ANCHOR_BACKOFF_BASE_MS ?? 30000),
  chainAnchorBackoffMaxMs: Number(process.env.CHAIN_ANCHOR_BACKOFF_MAX_MS ?? 3600000),
  chainAnchorMaxAttempts: Number(process.env.CHAIN_ANCHOR_MAX_ATTEMPTS ?? 6),
  reportExportEnabled: process.env.REPORT_EXPORT_ENABLED === "true",
  reportExportIntervalMs: Number(process.env.REPORT_EXPORT_INTERVAL_MS ?? 3600000),
  reportExportDir: process.env.REPORT_EXPORT_DIR ?? "../../ops/reports",
  reportExportFormat: process.env.REPORT_EXPORT_FORMAT ?? "json",
  authJwtSecret: process.env.AUTH_JWT_SECRET ?? "",
  authJwtIssuer: process.env.AUTH_JWT_ISSUER ?? "aerogrid",
  authJwtAudience: process.env.AUTH_JWT_AUDIENCE ?? "aerogrid-ops",
  authJwtRequiredForPrivileged:
    (process.env.AUTH_JWT_REQUIRED_FOR_PRIVILEGED ?? (process.env.NODE_ENV === "production" ? "true" : "false")) === "true",
  authAllowTokenMint: process.env.AUTH_ALLOW_TOKEN_MINT === "true",
  quarantineSlaMinutes: Number(process.env.QUARANTINE_SLA_MINUTES ?? 720),
  quarantineReminderMinutes: Number(process.env.QUARANTINE_REMINDER_MINUTES ?? 360),
  quarantineEscalationMinutes: Number(process.env.QUARANTINE_ESCALATION_MINUTES ?? 1440)
};
