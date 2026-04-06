import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { createAuditEvent } from "../store.js";
import { ensureRole } from "../services/authz.js";
import { assessZoneSla, slaPolicies, summarizeSlaAssessments, type SlaTier } from "../services/sla-policy.js";
import { listZoneOperationalSnapshots } from "../store.js";

const assessmentsQuerySchema = z.object({
  windowMinutes: z.coerce.number().int().min(5).max(1440).optional(),
  tier: z.enum(["bronze", "silver", "gold"]).optional()
});

const notifySchema = z.object({
  windowMinutes: z.coerce.number().int().min(5).max(1440).optional(),
  tier: z.enum(["bronze", "silver", "gold"]).optional()
});

function effectiveTier(snapshotTier: ReturnType<typeof assessZoneSla>["recommendedTier"], requestedTier?: SlaTier) {
  if (requestedTier) {
    return requestedTier;
  }
  return snapshotTier === "non-compliant" ? "bronze" : snapshotTier;
}

export const slaRoutes: FastifyPluginAsync = async (app) => {
  app.get("/v1/sla/policies", async () => {
    return {
      policies: slaPolicies,
      incidentRules: [
        { severity: 1, responseMinutes: 15, description: "Public safety risk" },
        { severity: 2, responseMinutes: 60, description: "Major service degradation" },
        { severity: 3, responseMinutes: 480, description: "Non-critical defect" }
      ]
    };
  });

  app.get("/v1/sla/assessments", async (request) => {
    const query = assessmentsQuerySchema.parse(request.query ?? {});
    const windowMinutes = query.windowMinutes ?? 1440;
    const snapshots = await listZoneOperationalSnapshots(windowMinutes);
    const assessments = snapshots.map(assessZoneSla);
    const summary = summarizeSlaAssessments(assessments);

    return {
      windowMinutes,
      requestedTier: query.tier ?? null,
      summary,
      assessments: assessments.map((assessment) => ({
        ...assessment,
        evaluatedTier: effectiveTier(assessment.recommendedTier, query.tier)
      }))
    };
  });

  app.post("/v1/sla/notifications", async (request, reply) => {
    const identity = ensureRole(request, reply, ["admin", "reviewer"]);
    if (!identity) {
      return;
    }

    const query = notifySchema.parse(request.body ?? {});
    const windowMinutes = query.windowMinutes ?? 1440;
    const snapshots = await listZoneOperationalSnapshots(windowMinutes);
    const assessments = snapshots.map(assessZoneSla);
    const targetTier = query.tier ?? "bronze";

    const breached = assessments.filter((assessment) => {
      if (targetTier === "gold") return assessment.recommendedTier !== "gold";
      if (targetTier === "silver") return assessment.recommendedTier === "non-compliant" || assessment.recommendedTier === "bronze";
      return assessment.recommendedTier === "non-compliant";
    });

    for (const assessment of breached) {
      await createAuditEvent({
        actorId: identity.actorId,
        actorRole: identity.actorRole,
        action: "sla.breach.notified",
        resourceType: "zone",
        resourceId: assessment.zoneId,
        details: {
          targetTier,
          evaluatedTier: assessment.recommendedTier,
          breachSeverity: assessment.breachSeverity,
          breachReasons: assessment.breachReasons,
          windowMinutes
        }
      });
    }

    return {
      notified: breached.length,
      windowMinutes,
      targetTier,
      breaches: breached.map((assessment) => ({
        zoneId: assessment.zoneId,
        recommendedTier: assessment.recommendedTier,
        breachSeverity: assessment.breachSeverity,
        breachReasons: assessment.breachReasons
      }))
    };
  });
};
