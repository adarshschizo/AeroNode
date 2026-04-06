import type { FastifyPluginAsync } from "fastify";
import { telemetrySchema } from "../models.js";
import { appendTelemetry, getDeviceById } from "../store.js";
import { verifyTelemetrySignature } from "../services/verifier.js";

export const ingestRoutes: FastifyPluginAsync = async (app) => {
  app.post("/v1/telemetry", async (request, reply) => {
    const input = telemetrySchema.parse(request.body);
    const device = await getDeviceById(input.deviceId);

    if (!device) {
      return reply.code(404).send({ error: "DEVICE_NOT_REGISTERED" });
    }

    const valid = verifyTelemetrySignature(input, device);
    if (!valid) {
      return reply.code(401).send({ error: "INVALID_SIGNATURE" });
    }

    const record = await appendTelemetry(input);
    return reply.code(202).send({ accepted: true, telemetry: record });
  });
};
