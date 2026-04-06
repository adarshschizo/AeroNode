import type { FastifyPluginAsync } from "fastify";
import { registerDeviceSchema } from "../models.js";
import type { DeviceRecord } from "../models.js";
import { getDeviceStatus, listDevices, registerDevice } from "../store.js";

function toPublicDevice(device: DeviceRecord) {
  const { secret: _secret, ...publicDevice } = device;
  return publicDevice;
}

export const deviceRoutes: FastifyPluginAsync = async (app) => {
  app.post("/v1/devices", async (request, reply) => {
    const input = registerDeviceSchema.parse(request.body);

    try {
      const record = await registerDevice(input);
      return reply.code(201).send({ device: toPublicDevice(record) });
    } catch (error) {
      const code = typeof error === "object" && error && "code" in error
        ? String((error as { code?: string }).code)
        : "";

      if (code === "23505") {
        return reply.code(409).send({ error: "DEVICE_EXISTS" });
      }

      throw error;
    }
  });

  app.get("/v1/devices/:deviceId", async (request, reply) => {
    const params = request.params as { deviceId: string };
    const status = await getDeviceStatus(params.deviceId);

    if (!status) {
      return reply.code(404).send({ error: "DEVICE_NOT_FOUND" });
    }

    return {
      ...status,
      device: toPublicDevice(status.device)
    };
  });

  app.get("/v1/devices", async () => {
    const records = await listDevices();
    return { devices: records.map(toPublicDevice) };
  });
};
