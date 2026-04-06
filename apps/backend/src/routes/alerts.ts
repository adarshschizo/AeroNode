import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { getAlertTimeline, getOperatorAlerts } from "../store.js";

const alertsQuerySchema = z.object({
  windowMinutes: z.coerce.number().int().min(5).max(240).optional()
});

const alertsTimelineQuerySchema = z.object({
  windowMinutes: z.coerce.number().int().min(15).max(1440).optional(),
  bucketMinutes: z.coerce.number().int().min(5).max(120).optional()
});

export const alertRoutes: FastifyPluginAsync = async (app) => {
  app.get("/v1/alerts/operator", async (request) => {
    const query = alertsQuerySchema.parse(request.query ?? {});
    const windowMinutes = query.windowMinutes ?? 60;
    const alerts = await getOperatorAlerts(windowMinutes);

    return {
      windowMinutes,
      total: alerts.length,
      critical: alerts.filter((a) => a.severity === "critical").length,
      warning: alerts.filter((a) => a.severity === "warning").length,
      alerts
    };
  });

  app.get("/v1/alerts/timeline", async (request) => {
    const query = alertsTimelineQuerySchema.parse(request.query ?? {});
    const windowMinutes = query.windowMinutes ?? 180;
    const bucketMinutes = query.bucketMinutes ?? 15;
    const points = await getAlertTimeline({ windowMinutes, bucketMinutes });

    return {
      windowMinutes,
      bucketMinutes,
      points
    };
  });
};
