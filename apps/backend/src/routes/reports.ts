import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { exportReportNow } from "../services/report-exporter.js";

const reportExportSchema = z.object({
  format: z.enum(["json", "csv", "pdf"]).optional()
});

export const reportRoutes: FastifyPluginAsync = async (app) => {
  app.post("/v1/reports/export", async (request, reply) => {
    const body = reportExportSchema.parse(request.body ?? {});
    const result = await exportReportNow(body.format);
    return reply.code(201).send({
      exported: true,
      format: result.format,
      path: result.path,
      generatedAt: result.snapshot.generatedAt,
      settlement: result.snapshot.settlement,
      alerts: result.snapshot.alerts,
      zoneCount: result.snapshot.zones.length
    });
  });
};
