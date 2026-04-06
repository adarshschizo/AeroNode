import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { getZoneAnalytics, getZoneTrend } from "../store.js";

const zoneQuerySchema = z.object({
  windowMinutes: z.coerce.number().int().min(5).max(1440).optional()
});

const trendQuerySchema = z.object({
  zoneId: z.string().min(2),
  hours: z.coerce.number().int().min(1).max(168).optional(),
  bucketMinutes: z.coerce.number().int().min(5).max(120).optional()
});

export const analyticsRoutes: FastifyPluginAsync = async (app) => {
  app.get("/v1/analytics/zones", async (request) => {
    const query = zoneQuerySchema.parse(request.query ?? {});
    const windowMinutes = query.windowMinutes ?? 60;
    const zones = await getZoneAnalytics(windowMinutes);

    return {
      windowMinutes,
      zoneCount: zones.length,
      zones
    };
  });

  app.get("/v1/analytics/zones/trends", async (request) => {
    const query = trendQuerySchema.parse(request.query ?? {});
    const hours = query.hours ?? 24;
    const bucketMinutes = query.bucketMinutes ?? 60;
    const points = await getZoneTrend({
      zoneId: query.zoneId,
      hours,
      bucketMinutes
    });

    return {
      zoneId: query.zoneId,
      hours,
      bucketMinutes,
      points
    };
  });
};
