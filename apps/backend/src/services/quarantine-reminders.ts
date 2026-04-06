import type { FastifyBaseLogger } from "fastify";
import { config } from "../config.js";
import {
  createAuditEvent,
  listQuarantineAssignments,
  markQuarantineAssignmentOverdue,
  recordQuarantineAssignmentNotification
} from "../store.js";

function computeOverdueMinutes(dueAt: string, now: Date): number {
  const diffMs = now.getTime() - new Date(dueAt).getTime();
  return Math.max(0, Math.floor(diffMs / 60000));
}

export function startQuarantineReminderWorker(logger: FastifyBaseLogger): NodeJS.Timeout | null {
  const reminderMinutes = Math.max(1, config.quarantineReminderMinutes);
  const escalationMinutes = Math.max(reminderMinutes + 1, config.quarantineEscalationMinutes);

  const tick = async () => {
    try {
      const assignments = await listQuarantineAssignments({ status: "open", limit: 200 });
      const now = new Date();

      for (const assignment of assignments) {
        if (!assignment.overdue) {
          continue;
        }

        const overdueMinutes = computeOverdueMinutes(assignment.dueAt, now);
        if (overdueMinutes < reminderMinutes) {
          continue;
        }

        const reminderRecorded = await recordQuarantineAssignmentNotification({
          deviceId: assignment.deviceId,
          epochKey: assignment.epochKey,
          notificationType: "reminder",
          overdueMinutes,
          dueAt: new Date(assignment.dueAt),
          note: assignment.notes ?? undefined
        });

        if (reminderRecorded) {
          await createAuditEvent({
            actorId: "system",
            actorRole: "operator",
            action: "settlement.quarantine.reminder",
            resourceType: "epoch_proof",
            resourceId: `${assignment.deviceId}:${assignment.epochKey}`,
            details: {
              assignedReviewerId: assignment.assignedReviewerId,
              overdueMinutes,
              dueAt: assignment.dueAt
            }
          });

          logger.warn(
            {
              deviceId: assignment.deviceId,
              epochKey: assignment.epochKey,
              assignedReviewerId: assignment.assignedReviewerId,
              overdueMinutes
            },
            "Quarantine assignment reminder recorded"
          );
        }

        if (overdueMinutes < escalationMinutes) {
          continue;
        }

        const escalationRecorded = await recordQuarantineAssignmentNotification({
          deviceId: assignment.deviceId,
          epochKey: assignment.epochKey,
          notificationType: "escalation",
          overdueMinutes,
          dueAt: new Date(assignment.dueAt),
          note: assignment.notes ?? undefined
        });

        if (escalationRecorded) {
          await markQuarantineAssignmentOverdue(assignment.deviceId, assignment.epochKey);

          await createAuditEvent({
            actorId: "system",
            actorRole: "operator",
            action: "settlement.quarantine.escalated",
            resourceType: "epoch_proof",
            resourceId: `${assignment.deviceId}:${assignment.epochKey}`,
            details: {
              assignedReviewerId: assignment.assignedReviewerId,
              overdueMinutes,
              dueAt: assignment.dueAt,
              escalationMinutes
            }
          });

          logger.error(
            {
              deviceId: assignment.deviceId,
              epochKey: assignment.epochKey,
              assignedReviewerId: assignment.assignedReviewerId,
              overdueMinutes,
              escalationMinutes
            },
            "Quarantine assignment escalated"
          );
        }
      }
    } catch (error) {
      logger.error({ error }, "Quarantine reminder worker tick failed");
    }
  };

  void tick();
  return setInterval(() => {
    void tick();
  }, Math.max(60_000, Math.min(config.quarantineReminderMinutes, 15) * 60_000));
}
