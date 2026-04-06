import type { FastifyPluginAsync } from "fastify";
import { getRuntimeStatus } from "../services/runtime.js";
import { renderPrometheusMetrics } from "../services/metrics.js";

export function buildMetricsRoutes(appStartTime: number): FastifyPluginAsync {
  return async (app) => {
    app.get("/metrics", async (_request, reply) => {
      const text = renderPrometheusMetrics({
        appStartTime,
        runtime: getRuntimeStatus()
      });

      return reply
        .header("Content-Type", "text/plain; version=0.0.4; charset=utf-8")
        .send(text);
    });
  };
}
