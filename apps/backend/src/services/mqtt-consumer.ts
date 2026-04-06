import mqtt, { type MqttClient } from "mqtt";
import type { FastifyBaseLogger } from "fastify";
import { telemetrySchema } from "../models.js";
import { config } from "../config.js";
import { appendTelemetry, getDeviceById } from "../store.js";
import { verifyTelemetrySignature } from "./verifier.js";

export function startMqttConsumer(logger: FastifyBaseLogger): MqttClient {
  const client = mqtt.connect(config.mqttBrokerUrl, {
    reconnectPeriod: 5000,
    connectTimeout: 15000
  });

  client.on("connect", () => {
    logger.info({ broker: config.mqttBrokerUrl, topic: config.mqttTelemetryTopic }, "MQTT connected");
    client.subscribe(config.mqttTelemetryTopic, (error) => {
      if (error) {
        logger.error({ error }, "Failed to subscribe MQTT topic");
      }
    });
  });

  client.on("error", (error) => {
    logger.error({ error }, "MQTT client error");
  });

  client.on("message", async (_topic, payload) => {
    try {
      const json = JSON.parse(payload.toString("utf-8"));
      const input = telemetrySchema.parse(json);
      const device = await getDeviceById(input.deviceId);

      if (!device) {
        logger.warn({ deviceId: input.deviceId }, "Dropping MQTT telemetry for unknown device");
        return;
      }

      const valid = verifyTelemetrySignature(input, device);
      if (!valid) {
        logger.warn({ deviceId: input.deviceId }, "Dropping MQTT telemetry with invalid signature");
        return;
      }

      await appendTelemetry(input);
    } catch (error) {
      logger.warn({ error }, "Failed to process MQTT telemetry message");
    }
  });

  return client;
}
