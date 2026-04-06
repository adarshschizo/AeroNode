import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { ensureRole } from "../services/authz.js";
import { listAuditEvents } from "../store.js";

const auditQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(500).optional(),
  action: z.string().min(3).optional()
});

export const auditRoutes: FastifyPluginAsync = async (app) => {
  app.get("/v1/audit/events", async (request, reply) => {
    const identity = ensureRole(request, reply, ["admin", "reviewer"]);
    if (!identity) {
      return;
    }

    const query = auditQuerySchema.parse(request.query ?? {});
    const limit = query.limit ?? 100;
    const events = await listAuditEvents({ limit, action: query.action });

    return {
      limit,
      action: query.action ?? null,
      total: events.length,
      requestedBy: identity,
      events
    };
  });
};
