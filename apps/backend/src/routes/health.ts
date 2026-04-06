import type { FastifyPluginAsync } from "fastify";
import { pingDatabase } from "../db.js";
import { getRuntimeStatus } from "../services/runtime.js";

export const healthRoutes: FastifyPluginAsync = async (app) => {
  app.get("/health", async () => {
    return {
      service: "aerogrid-backend",
      status: "ok",
      ts: new Date().toISOString()
    };
  });

  app.get("/ready", async (_request, reply) => {
    const databaseReady = await pingDatabase();
    const runtime = getRuntimeStatus();
    const ready = databaseReady && !runtime.shuttingDown;

    if (!ready) {
      return reply.code(503).send({
        service: "aerogrid-backend",
        status: "degraded",
        ts: new Date().toISOString(),
        databaseReady,
        runtime
      });
    }

    return {
      service: "aerogrid-backend",
      status: "ready",
      ts: new Date().toISOString(),
      databaseReady,
      runtime
    };
  });
};
