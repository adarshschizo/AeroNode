import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { ensureRole } from "../services/authz.js";
import {
  createAuditEvent,
  getQuarantineReleaseStatus,
  getSettlementStatus,
  listQuarantinedEpochProofs,
  listQuarantineAssignments,
  releaseQuarantinedEpochProof,
  markQuarantineAssignmentCompleted,
  upsertQuarantineAssignment,
  listQuarantineAssignmentNotifications,
  upsertQuarantineReview
} from "../store.js";
import { config } from "../config.js";

const settlementQuerySchema = z.object({
  epoch: z.string().min(3).optional()
});

const quarantineQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional()
});

const notificationListQuerySchema = z.object({
  type: z.enum(["reminder", "escalation"]).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional()
});

const releaseSchema = z.object({
  deviceId: z.string().min(3),
  epochKey: z.string().min(3),
  reason: z.string().min(3).max(500).optional()
});

const reviewSchema = z.object({
  deviceId: z.string().min(3),
  epochKey: z.string().min(3),
  decision: z.enum(["approve", "reject"]),
  note: z.string().min(3).max(500).optional()
});

const reviewStatusQuerySchema = z.object({
  deviceId: z.string().min(3),
  epochKey: z.string().min(3)
});

const assignmentSchema = z.object({
  deviceId: z.string().min(3),
  epochKey: z.string().min(3),
  assignedReviewerId: z.string().min(2),
  notes: z.string().max(500).optional()
});

const assignmentListQuerySchema = z.object({
  status: z.enum(["open", "completed", "overdue"]).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional()
});

export const settlementRoutes: FastifyPluginAsync = async (app) => {
  app.get("/v1/settlement/status", async (request) => {
    const query = settlementQuerySchema.parse(request.query ?? {});
    const summary = await getSettlementStatus(query.epoch);

    return {
      epoch: query.epoch ?? null,
      ...summary
    };
  });

  app.get("/v1/settlement/quarantine", async (request) => {
    const query = quarantineQuerySchema.parse(request.query ?? {});
    const limit = query.limit ?? 50;
    const proofs = await listQuarantinedEpochProofs(limit);
    return {
      limit,
      total: proofs.length,
      proofs
    };
  });

  app.get("/v1/settlement/quarantine/assignments", async (request, reply) => {
    const identity = ensureRole(request, reply, ["admin", "reviewer"]);
    if (!identity) {
      return;
    }

    const query = assignmentListQuerySchema.parse(request.query ?? {});
    const assignments = await listQuarantineAssignments({
      status: query.status,
      limit: query.limit ?? 100
    });

    return {
      requestedBy: identity,
      total: assignments.length,
      assignments
    };
  });

  app.get("/v1/settlement/quarantine/review-status", async (request, reply) => {
    const identity = ensureRole(request, reply, ["admin", "reviewer"]);
    if (!identity) {
      return;
    }

    const query = reviewStatusQuerySchema.parse(request.query ?? {});
    const status = await getQuarantineReleaseStatus(query.deviceId, query.epochKey);

    if (!status) {
      return reply.code(404).send({ error: "QUARANTINED_PROOF_NOT_FOUND" });
    }

    return {
      requestedBy: identity,
      ...status
    };
  });

  app.post("/v1/settlement/quarantine/review", async (request, reply) => {
    const identity = ensureRole(request, reply, ["admin", "reviewer"]);
    if (!identity) {
      return;
    }

    const body = reviewSchema.parse(request.body);
    const existingStatus = await getQuarantineReleaseStatus(body.deviceId, body.epochKey);

    if (!existingStatus || !existingStatus.isQuarantined) {
      return reply.code(404).send({ error: "QUARANTINED_PROOF_NOT_FOUND" });
    }

    await upsertQuarantineReview({
      deviceId: body.deviceId,
      epochKey: body.epochKey,
      reviewerId: identity.actorId,
      reviewerRole: identity.actorRole,
      decision: body.decision,
      note: body.note
    });

    await createAuditEvent({
      actorId: identity.actorId,
      actorRole: identity.actorRole,
      action: "settlement.quarantine.review",
      resourceType: "epoch_proof",
      resourceId: `${body.deviceId}:${body.epochKey}`,
      details: {
        decision: body.decision,
        note: body.note ?? null
      }
    });

    const status = await getQuarantineReleaseStatus(body.deviceId, body.epochKey);
    return {
      reviewed: true,
      actor: identity,
      status
    };
  });

  app.post("/v1/settlement/quarantine/assign", async (request, reply) => {
    const identity = ensureRole(request, reply, ["admin", "reviewer"]);
    if (!identity) {
      return;
    }

    const body = assignmentSchema.parse(request.body);
    const status = await getQuarantineReleaseStatus(body.deviceId, body.epochKey);

    if (!status || !status.isQuarantined) {
      return reply.code(404).send({ error: "QUARANTINED_PROOF_NOT_FOUND" });
    }

    const dueAt = new Date(Date.now() + config.quarantineSlaMinutes * 60 * 1000);
    await upsertQuarantineAssignment({
      deviceId: body.deviceId,
      epochKey: body.epochKey,
      assignedReviewerId: body.assignedReviewerId,
      assignedById: identity.actorId,
      assignedByRole: identity.actorRole,
      dueAt,
      notes: body.notes
    });

    await createAuditEvent({
      actorId: identity.actorId,
      actorRole: identity.actorRole,
      action: "settlement.quarantine.assign",
      resourceType: "epoch_proof",
      resourceId: `${body.deviceId}:${body.epochKey}`,
      details: {
        assignedReviewerId: body.assignedReviewerId,
        dueAt: dueAt.toISOString(),
        notes: body.notes ?? null
      }
    });

    return {
      assigned: true,
      deviceId: body.deviceId,
      epochKey: body.epochKey,
      assignedReviewerId: body.assignedReviewerId,
      dueAt: dueAt.toISOString(),
      slaMinutes: config.quarantineSlaMinutes
    };
  });

  app.get("/v1/settlement/quarantine/notifications", async (request, reply) => {
    const identity = ensureRole(request, reply, ["admin", "reviewer"]);
    if (!identity) {
      return;
    }

    const query = notificationListQuerySchema.parse(request.query ?? {});
    const notifications = await listQuarantineAssignmentNotifications({
      notificationType: query.type,
      limit: query.limit ?? 100
    });

    return {
      requestedBy: identity,
      total: notifications.length,
      notifications
    };
  });

  app.post("/v1/settlement/quarantine/release", async (request, reply) => {
    const identity = ensureRole(request, reply, ["admin", "reviewer"]);
    if (!identity) {
      return;
    }

    const body = releaseSchema.parse(request.body);
    const status = await getQuarantineReleaseStatus(body.deviceId, body.epochKey);

    if (!status || !status.isQuarantined) {
      return reply.code(404).send({ error: "QUARANTINED_PROOF_NOT_FOUND" });
    }

    if (!status.canRelease) {
      return reply.code(409).send({
        error: "RELEASE_NOT_ELIGIBLE",
        requiredApprovals: status.requiredApprovals,
        approvals: status.approvals,
        rejections: status.rejections,
        reasons: status.reasons,
        isCritical: status.isCritical
      });
    }

    const released = await releaseQuarantinedEpochProof(body.deviceId, body.epochKey);

    if (!released) {
      return reply.code(404).send({ error: "QUARANTINED_PROOF_NOT_FOUND" });
    }

    await createAuditEvent({
      actorId: identity.actorId,
      actorRole: identity.actorRole,
      action: "settlement.quarantine.release",
      resourceType: "epoch_proof",
      resourceId: `${body.deviceId}:${body.epochKey}`,
      details: {
        reason: body.reason ?? null,
        requiredApprovals: status.requiredApprovals,
        approvalsAtRelease: status.approvals,
        isCritical: status.isCritical
      }
    });

    await markQuarantineAssignmentCompleted(body.deviceId, body.epochKey);

    return {
      released: true,
      deviceId: body.deviceId,
      epochKey: body.epochKey,
      actor: identity,
      reason: body.reason ?? null
    };
  });
};
