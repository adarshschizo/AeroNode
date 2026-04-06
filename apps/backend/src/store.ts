import { config } from "./config.js";
import { pool } from "./db.js";
import type { DeviceRecord, RegisterDeviceInput, TelemetryInput, TelemetryRecord } from "./models.js";
import { computeCalibrationScore, computeEpochWeight, computeTelemetryQuality } from "./services/scoring.js";

type DeviceRow = {
  id: string;
  device_type: DeviceRecord["type"];
  zone_id: string;
  lat: number;
  lon: number;
  calibration_date: Date;
  firmware_version: string;
  device_secret: string;
  registered_at: Date;
};

type TelemetryRow = {
  device_id: string;
  ts: Date;
  pm25: number;
  pm10: number;
  no2: number;
  o3: number;
  co: number;
  so2: number;
  voc: number;
  temperature: number;
  humidity: number;
  airflow_m3h: number | null;
  power_kw: number | null;
  quality_score: number;
  ingest_ts: Date;
};

type PendingProofRow = {
  device_id: string;
  epoch_key: string;
  payload_hash: string;
  epoch_weight: number;
  anchor_attempts: number;
};

type SettlementStatusRow = {
  state: "anchored" | "pending" | "failed" | "quarantined";
  count: string;
};

type QuarantinedProofRow = {
  device_id: string;
  epoch_key: string;
  anchor_attempts: number;
  last_anchor_attempt_at: Date | null;
  quarantined_at: Date | null;
  anchor_error: string | null;
};

type QuarantineReviewRow = {
  reviewer_id: string;
  reviewer_role: string;
  decision: "approve" | "reject";
  note: string | null;
  created_at: Date;
};

type QuarantineCriticalityRow = {
  zone_id: string;
  avg_pm25: number | null;
  max_pm25: number | null;
};

type QuarantineAssignmentRow = {
  device_id: string;
  epoch_key: string;
  assigned_reviewer_id: string;
  assigned_by_id: string;
  assigned_by_role: string;
  status: string;
  assigned_at: Date;
  due_at: Date;
  completed_at: Date | null;
  notes: string | null;
};

type QuarantineAssignmentNotificationRow = {
  device_id: string;
  epoch_key: string;
  notification_type: "reminder" | "escalation";
  overdue_minutes: number;
  due_at: Date;
  note: string | null;
  sent_at: Date;
};

type ReportZoneSummaryRow = {
  zone_id: string;
  samples: string;
  avg_pm25: number;
  avg_no2: number;
  avg_quality: number;
  hotspot_index: number;
};

type ZoneAnalyticsRow = {
  zone_id: string;
  samples: string;
  avg_pm25: number;
  avg_pm10: number;
  avg_no2: number;
  avg_quality: number;
  active_filtration_nodes: string;
  avg_airflow: number | null;
};

type ZoneTrendRow = {
  bucket_ts: Date;
  avg_pm25: number;
  avg_no2: number;
  avg_quality: number;
};

type OperatorAlertRow = {
  device_id: string;
  zone_id: string;
  calibration_date: Date;
  last_ts: Date | null;
  samples: string;
  avg_quality: number | null;
  avg_pm25: number | null;
};

type AlertTimelineRow = {
  bucket_ts: Date;
  low_quality_count: string;
  high_pm25_count: string;
};

type AuditEventRow = {
  id: string;
  actor_id: string;
  actor_role: string;
  action: string;
  resource_type: string;
  resource_id: string;
  details: Record<string, unknown>;
  created_at: Date;
};

export type ZoneAnalytics = {
  zoneId: string;
  samples: number;
  averages: {
    pm25: number;
    pm10: number;
    no2: number;
    qualityScore: number;
    airflowM3h: number;
  };
  activeFiltrationNodes: number;
  hotspotIndex: number;
  riskBand: "low" | "moderate" | "high" | "severe";
};

export type ZoneTrendPoint = {
  ts: string;
  avgPm25: number;
  avgNo2: number;
  avgQuality: number;
  hotspotIndex: number;
};

export type OperatorAlert = {
  severity: "critical" | "warning";
  code: "CALIBRATION_EXPIRED" | "TELEMETRY_SILENCE" | "LOW_QUALITY" | "HIGH_PM25";
  deviceId: string;
  zoneId: string;
  message: string;
  context: Record<string, string | number | null>;
};

export type AlertTimelinePoint = {
  ts: string;
  lowQualityCount: number;
  highPm25Count: number;
};

export type ZoneOperationalSnapshot = {
  zoneId: string;
  deviceCount: number;
  activeDeviceCount: number;
  calibratedDeviceCount: number;
  activeFiltrationNodes: number;
  samples: number;
  centroid: {
    lat: number;
    lon: number;
  };
  averages: {
    pm25: number;
    pm10: number;
    no2: number;
    qualityScore: number;
  };
  hotspotIndex: number;
  riskBand: "low" | "moderate" | "high" | "severe";
  uptimePercent: number;
  dataCompletenessPercent: number;
  calibrationCompliancePercent: number;
};

export type ReportSnapshot = {
  generatedAt: string;
  windows: {
    analyticsMinutes: number;
    alertMinutes: number;
  };
  settlement: {
    total: number;
    anchored: number;
    pending: number;
    failed: number;
    quarantined: number;
  };
  alerts: {
    total: number;
    critical: number;
    warning: number;
  };
  zones: Array<{
    zoneId: string;
    samples: number;
    avgPm25: number;
    avgNo2: number;
    avgQuality: number;
    hotspotIndex: number;
  }>;
};

export type AuditEvent = {
  id: number;
  actorId: string;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId: string;
  details: Record<string, unknown>;
  createdAt: string;
};

export type QuarantineReleaseStatus = {
  deviceId: string;
  epochKey: string;
  isQuarantined: boolean;
  isCritical: boolean;
  approvals: number;
  rejections: number;
  distinctReviewers: number;
  approvedReviewerIds: string[];
  requiredApprovals: number;
  canRelease: boolean;
  reasons: string[];
  reviews: Array<{
    reviewerId: string;
    reviewerRole: string;
    decision: "approve" | "reject";
    note: string | null;
    createdAt: string;
  }>;
  assignment: {
    assignedReviewerId: string;
    assignedById: string;
    assignedByRole: string;
    status: string;
    assignedAt: string;
    dueAt: string;
    completedAt: string | null;
    notes: string | null;
  } | null;
};

export type QuarantineAssignmentSummary = {
  deviceId: string;
  epochKey: string;
  assignedReviewerId: string;
  assignedById: string;
  assignedByRole: string;
  status: string;
  assignedAt: string;
  dueAt: string;
  completedAt: string | null;
  notes: string | null;
  overdue: boolean;
};

export type QuarantineAssignmentNotification = {
  deviceId: string;
  epochKey: string;
  notificationType: "reminder" | "escalation";
  overdueMinutes: number;
  dueAt: string;
  note: string | null;
  sentAt: string;
};

function mapDeviceRow(row: DeviceRow): DeviceRecord {
  return {
    deviceId: row.id,
    type: row.device_type,
    zoneId: row.zone_id,
    lat: row.lat,
    lon: row.lon,
    calibrationDate: row.calibration_date.toISOString(),
    firmwareVersion: row.firmware_version,
    secret: row.device_secret,
    registeredAt: row.registered_at.toISOString()
  };
}

function mapTelemetryRow(row: TelemetryRow): TelemetryRecord {
  return {
    deviceId: row.device_id,
    ts: row.ts.toISOString(),
    pm25: row.pm25,
    pm10: row.pm10,
    no2: row.no2,
    o3: row.o3,
    co: row.co,
    so2: row.so2,
    voc: row.voc,
    temperature: row.temperature,
    humidity: row.humidity,
    airflowM3h: row.airflow_m3h ?? undefined,
    powerKw: row.power_kw ?? undefined,
    qualityScore: row.quality_score,
    ingestTs: row.ingest_ts.toISOString()
  };
}

export async function getDeviceById(deviceId: string): Promise<DeviceRecord | null> {
  const result = await pool.query<DeviceRow>(
    `SELECT id, device_type, zone_id, lat, lon, calibration_date, firmware_version, device_secret, registered_at
     FROM devices WHERE id = $1`,
    [deviceId]
  );

  if (result.rowCount === 0) {
    return null;
  }

  return mapDeviceRow(result.rows[0]);
}

export async function listDevices(): Promise<DeviceRecord[]> {
  const result = await pool.query<DeviceRow>(
    `SELECT id, device_type, zone_id, lat, lon, calibration_date, firmware_version, device_secret, registered_at
     FROM devices ORDER BY registered_at DESC`
  );

  return result.rows.map(mapDeviceRow);
}

export async function registerDevice(input: RegisterDeviceInput): Promise<DeviceRecord> {
  const record = {
    id: input.deviceId,
    deviceType: input.type,
    zoneId: input.zoneId,
    lat: input.lat,
    lon: input.lon,
    calibrationDate: input.calibrationDate,
    firmwareVersion: input.firmwareVersion,
    secret: input.secret ?? config.defaultDeviceSecret
  };

  const result = await pool.query<DeviceRow>(
    `INSERT INTO devices (id, device_type, zone_id, lat, lon, calibration_date, firmware_version, device_secret)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id, device_type, zone_id, lat, lon, calibration_date, firmware_version, device_secret, registered_at`,
    [
      record.id,
      record.deviceType,
      record.zoneId,
      record.lat,
      record.lon,
      record.calibrationDate,
      record.firmwareVersion,
      record.secret
    ]
  );

  return mapDeviceRow(result.rows[0]);
}

export async function appendTelemetry(input: TelemetryInput): Promise<TelemetryRecord> {
  const qualityScore = computeTelemetryQuality({
    deviceId: input.deviceId,
    ts: input.ts,
    pm25: input.pm25,
    pm10: input.pm10,
    no2: input.no2,
    o3: input.o3,
    co: input.co,
    so2: input.so2,
    voc: input.voc,
    temperature: input.temperature,
    humidity: input.humidity,
    airflowM3h: input.airflowM3h,
    powerKw: input.powerKw
  });

  const result = await pool.query<TelemetryRow>(
    `INSERT INTO telemetry (
      device_id, ts, pm25, pm10, no2, o3, co, so2, voc, temperature, humidity, airflow_m3h, power_kw, quality_score
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14
    )
    RETURNING device_id, ts, pm25, pm10, no2, o3, co, so2, voc, temperature, humidity, airflow_m3h, power_kw, quality_score, ingest_ts`,
    [
      input.deviceId,
      input.ts,
      input.pm25,
      input.pm10,
      input.no2,
      input.o3,
      input.co,
      input.so2,
      input.voc,
      input.temperature,
      input.humidity,
      input.airflowM3h ?? null,
      input.powerKw ?? null,
      qualityScore
    ]
  );

  return mapTelemetryRow(result.rows[0]);
}

export async function createEpochProof(input: {
  deviceId: string;
  epochKey: string;
  uptimeScore: number;
  qualityScore: number;
  calibrationScore: number;
  impactScore: number;
  epochWeight: number;
  payloadHash: string;
}): Promise<void> {
  await pool.query(
    `INSERT INTO epoch_proofs (
      device_id, epoch_key, uptime_score, quality_score, calibration_score, impact_score, epoch_weight, payload_hash
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    ON CONFLICT (device_id, epoch_key)
    DO UPDATE SET
      uptime_score = EXCLUDED.uptime_score,
      quality_score = EXCLUDED.quality_score,
      calibration_score = EXCLUDED.calibration_score,
      impact_score = EXCLUDED.impact_score,
      epoch_weight = EXCLUDED.epoch_weight,
      payload_hash = EXCLUDED.payload_hash,
      anchor_error = NULL,
      created_at = NOW()`,
    [
      input.deviceId,
      input.epochKey,
      input.uptimeScore,
      input.qualityScore,
      input.calibrationScore,
      input.impactScore,
      input.epochWeight,
      input.payloadHash
    ]
  );
}

export async function markEpochProofAnchorAttempt(deviceId: string, epochKey: string): Promise<void> {
  await pool.query(
    `UPDATE epoch_proofs
     SET anchor_attempts = anchor_attempts + 1,
         last_anchor_attempt_at = NOW()
     WHERE device_id = $1 AND epoch_key = $2`,
    [deviceId, epochKey]
  );
}

export async function markEpochProofAnchorError(deviceId: string, epochKey: string, errorMessage: string): Promise<void> {
  await pool.query(
    `UPDATE epoch_proofs
     SET anchor_error = LEFT($3, 2000)
     WHERE device_id = $1 AND epoch_key = $2`,
    [deviceId, epochKey, errorMessage]
  );
}

export async function listPendingEpochProofs(limit: number): Promise<Array<{
  deviceId: string;
  epochKey: string;
  payloadHash: string;
  epochWeight: number;
  anchorAttempts: number;
}>> {
  const cappedLimit = Math.max(1, Math.min(limit, 100));
  const result = await pool.query<PendingProofRow>(
    `SELECT device_id, epoch_key, payload_hash, epoch_weight, anchor_attempts
     FROM epoch_proofs
     WHERE chain_tx_hash IS NULL
       AND is_quarantined = FALSE
       AND (next_retry_at IS NULL OR next_retry_at <= NOW())
     ORDER BY created_at ASC
     LIMIT $1`,
    [cappedLimit]
  );

  return result.rows.map((row) => ({
    deviceId: row.device_id,
    epochKey: row.epoch_key,
    payloadHash: row.payload_hash,
    epochWeight: row.epoch_weight,
    anchorAttempts: row.anchor_attempts
  }));
}

export async function scheduleEpochProofRetry(input: {
  deviceId: string;
  epochKey: string;
  errorMessage: string;
  backoffMs: number;
  quarantine: boolean;
}): Promise<void> {
  await pool.query(
    `UPDATE epoch_proofs
     SET anchor_error = LEFT($3, 2000),
         next_retry_at = CASE WHEN $5 THEN NULL ELSE NOW() + ($4::int * INTERVAL '1 millisecond') END,
         is_quarantined = $5,
         quarantined_at = CASE WHEN $5 THEN NOW() ELSE quarantined_at END
     WHERE device_id = $1 AND epoch_key = $2`,
    [input.deviceId, input.epochKey, input.errorMessage, input.backoffMs, input.quarantine]
  );
}

export async function markEpochProofAnchored(deviceId: string, epochKey: string, txHash: string): Promise<void> {
  await pool.query(
    `UPDATE epoch_proofs
     SET chain_tx_hash = $3,
         anchor_error = NULL,
         next_retry_at = NULL,
         is_quarantined = FALSE,
         quarantined_at = NULL
     WHERE device_id = $1 AND epoch_key = $2`,
    [deviceId, epochKey, txHash]
  );
}

export async function getSettlementStatus(epochKey?: string): Promise<{
  total: number;
  anchored: number;
  pending: number;
  failed: number;
  quarantined: number;
}> {
  const params: unknown[] = [];
  const where = epochKey ? "WHERE epoch_key = $1" : "";
  if (epochKey) params.push(epochKey);

  const result = await pool.query<SettlementStatusRow>(
    `SELECT
       CASE
         WHEN chain_tx_hash IS NOT NULL THEN 'anchored'
        WHEN is_quarantined = TRUE THEN 'quarantined'
         WHEN anchor_error IS NOT NULL THEN 'failed'
         ELSE 'pending'
       END AS state,
       COUNT(*)::text AS count
     FROM epoch_proofs
     ${where}
     GROUP BY state`,
    params
  );

  const summary = { anchored: 0, pending: 0, failed: 0, quarantined: 0 };
  for (const row of result.rows) {
    summary[row.state] = Number(row.count);
  }

  return {
    ...summary,
    total: summary.anchored + summary.pending + summary.failed + summary.quarantined
  };
}

export async function listQuarantinedEpochProofs(limit: number): Promise<Array<{
  deviceId: string;
  epochKey: string;
  anchorAttempts: number;
  lastAnchorAttemptAt: string | null;
  quarantinedAt: string | null;
  anchorError: string | null;
}>> {
  const cappedLimit = Math.max(1, Math.min(limit, 200));
  const result = await pool.query<QuarantinedProofRow>(
    `SELECT
       device_id,
       epoch_key,
       anchor_attempts,
       last_anchor_attempt_at,
       quarantined_at,
       anchor_error
     FROM epoch_proofs
     WHERE is_quarantined = TRUE
     ORDER BY quarantined_at DESC NULLS LAST, created_at DESC
     LIMIT $1`,
    [cappedLimit]
  );

  return result.rows.map((row) => ({
    deviceId: row.device_id,
    epochKey: row.epoch_key,
    anchorAttempts: row.anchor_attempts,
    lastAnchorAttemptAt: row.last_anchor_attempt_at ? row.last_anchor_attempt_at.toISOString() : null,
    quarantinedAt: row.quarantined_at ? row.quarantined_at.toISOString() : null,
    anchorError: row.anchor_error
  }));
}

export async function releaseQuarantinedEpochProof(deviceId: string, epochKey: string): Promise<boolean> {
  const result = await pool.query(
    `UPDATE epoch_proofs
     SET is_quarantined = FALSE,
         quarantined_at = NULL,
         anchor_error = NULL,
         anchor_attempts = 0,
         next_retry_at = NOW()
     WHERE device_id = $1
       AND epoch_key = $2
       AND is_quarantined = TRUE`,
    [deviceId, epochKey]
  );

  return (result.rowCount ?? 0) > 0;
}

export async function upsertQuarantineReview(input: {
  deviceId: string;
  epochKey: string;
  reviewerId: string;
  reviewerRole: string;
  decision: "approve" | "reject";
  note?: string;
}): Promise<void> {
  await pool.query(
    `INSERT INTO quarantine_release_reviews (
      device_id,
      epoch_key,
      reviewer_id,
      reviewer_role,
      decision,
      note
    ) VALUES ($1, $2, $3, $4, $5, $6)
    ON CONFLICT (device_id, epoch_key, reviewer_id)
    DO UPDATE SET
      reviewer_role = EXCLUDED.reviewer_role,
      decision = EXCLUDED.decision,
      note = EXCLUDED.note,
      created_at = NOW()`,
    [
      input.deviceId,
      input.epochKey,
      input.reviewerId,
      input.reviewerRole,
      input.decision,
      input.note ?? null
    ]
  );
}

export async function getQuarantineReleaseStatus(deviceId: string, epochKey: string): Promise<QuarantineReleaseStatus | null> {
  const proofResult = await pool.query<{ is_quarantined: boolean }>(
    `SELECT is_quarantined
     FROM epoch_proofs
     WHERE device_id = $1 AND epoch_key = $2`,
    [deviceId, epochKey]
  );

  if ((proofResult.rowCount ?? 0) === 0) {
    return null;
  }

  const reviewResult = await pool.query<QuarantineReviewRow>(
    `SELECT reviewer_id, reviewer_role, decision, note, created_at
     FROM quarantine_release_reviews
     WHERE device_id = $1 AND epoch_key = $2
     ORDER BY created_at ASC`,
    [deviceId, epochKey]
  );

  const assignmentResult = await pool.query<QuarantineAssignmentRow>(
    `SELECT
       device_id,
       epoch_key,
       assigned_reviewer_id,
       assigned_by_id,
       assigned_by_role,
       status,
       assigned_at,
       due_at,
       completed_at,
       notes
     FROM quarantine_review_assignments
     WHERE device_id = $1 AND epoch_key = $2`,
    [deviceId, epochKey]
  );

  const criticalityResult = await pool.query<QuarantineCriticalityRow>(
    `SELECT
       d.zone_id,
       AVG(t.pm25) AS avg_pm25,
       MAX(t.pm25) AS max_pm25
     FROM devices d
     LEFT JOIN telemetry t
       ON t.device_id = d.id
      AND t.ts >= NOW() - INTERVAL '24 hours'
     WHERE d.id = $1
     GROUP BY d.zone_id`,
    [deviceId]
  );

  const criticality = criticalityResult.rows[0];
  const avgPm25 = criticality?.avg_pm25 ?? 0;
  const maxPm25 = criticality?.max_pm25 ?? 0;
  const isCritical = avgPm25 >= 80 || maxPm25 >= 120;

  const approvals = reviewResult.rows.filter((row) => row.decision === "approve");
  const rejections = reviewResult.rows.filter((row) => row.decision === "reject");
  const approvedReviewerIds = Array.from(new Set(approvals.map((row) => row.reviewer_id)));
  const requiredApprovals = isCritical ? 2 : 1;
  const reasons: string[] = [];

  if (rejections.length > 0) {
    reasons.push("At least one reviewer has rejected this release");
  }

  if (approvedReviewerIds.length < requiredApprovals) {
    reasons.push(`Requires ${requiredApprovals} unique approval(s) before release`);
  }

  const canRelease = reasons.length === 0;

  return {
    deviceId,
    epochKey,
    isQuarantined: proofResult.rows[0].is_quarantined,
    isCritical,
    approvals: approvals.length,
    rejections: rejections.length,
    distinctReviewers: Array.from(new Set(reviewResult.rows.map((row) => row.reviewer_id))).length,
    approvedReviewerIds,
    requiredApprovals,
    canRelease,
    reasons,
    reviews: reviewResult.rows.map((row) => ({
      reviewerId: row.reviewer_id,
      reviewerRole: row.reviewer_role,
      decision: row.decision,
      note: row.note,
      createdAt: row.created_at.toISOString()
    })),
    assignment: assignmentResult.rows[0]
      ? {
          assignedReviewerId: assignmentResult.rows[0].assigned_reviewer_id,
          assignedById: assignmentResult.rows[0].assigned_by_id,
          assignedByRole: assignmentResult.rows[0].assigned_by_role,
          status: assignmentResult.rows[0].status,
          assignedAt: assignmentResult.rows[0].assigned_at.toISOString(),
          dueAt: assignmentResult.rows[0].due_at.toISOString(),
          completedAt: assignmentResult.rows[0].completed_at ? assignmentResult.rows[0].completed_at.toISOString() : null,
          notes: assignmentResult.rows[0].notes
        }
      : null
  };
}

export async function upsertQuarantineAssignment(input: {
  deviceId: string;
  epochKey: string;
  assignedReviewerId: string;
  assignedById: string;
  assignedByRole: string;
  dueAt: Date;
  notes?: string;
}): Promise<void> {
  await pool.query(
    `INSERT INTO quarantine_review_assignments (
      device_id,
      epoch_key,
      assigned_reviewer_id,
      assigned_by_id,
      assigned_by_role,
      due_at,
      notes
    ) VALUES ($1, $2, $3, $4, $5, $6, $7)
    ON CONFLICT (device_id, epoch_key)
    DO UPDATE SET
      assigned_reviewer_id = EXCLUDED.assigned_reviewer_id,
      assigned_by_id = EXCLUDED.assigned_by_id,
      assigned_by_role = EXCLUDED.assigned_by_role,
      status = 'open',
      assigned_at = NOW(),
      due_at = EXCLUDED.due_at,
      completed_at = NULL,
      notes = EXCLUDED.notes`,
    [
      input.deviceId,
      input.epochKey,
      input.assignedReviewerId,
      input.assignedById,
      input.assignedByRole,
      input.dueAt,
      input.notes ?? null
    ]
  );
}

export async function markQuarantineAssignmentCompleted(deviceId: string, epochKey: string): Promise<void> {
  await pool.query(
    `UPDATE quarantine_review_assignments
     SET status = 'completed',
         completed_at = NOW()
     WHERE device_id = $1 AND epoch_key = $2`,
    [deviceId, epochKey]
  );
}

export async function listQuarantineAssignments(input: {
  status?: string;
  limit: number;
}): Promise<QuarantineAssignmentSummary[]> {
  const cappedLimit = Math.max(1, Math.min(input.limit, 200));
  const params: Array<string | number> = [cappedLimit];
  const where = input.status ? "WHERE qa.status = $2" : "";
  if (input.status) params.push(input.status);

  const result = await pool.query<QuarantineAssignmentRow & { is_overdue: boolean }>(
    `SELECT
       qa.device_id,
       qa.epoch_key,
       qa.assigned_reviewer_id,
       qa.assigned_by_id,
       qa.assigned_by_role,
       qa.status,
       qa.assigned_at,
       qa.due_at,
       qa.completed_at,
       qa.notes,
       (qa.status = 'open' AND qa.due_at < NOW()) AS is_overdue
     FROM quarantine_review_assignments qa
     ${where}
     ORDER BY qa.due_at ASC, qa.assigned_at ASC
     LIMIT $1`,
    params
  );

  return result.rows.map((row) => ({
    deviceId: row.device_id,
    epochKey: row.epoch_key,
    assignedReviewerId: row.assigned_reviewer_id,
    assignedById: row.assigned_by_id,
    assignedByRole: row.assigned_by_role,
    status: row.status,
    assignedAt: row.assigned_at.toISOString(),
    dueAt: row.due_at.toISOString(),
    completedAt: row.completed_at ? row.completed_at.toISOString() : null,
    notes: row.notes,
    overdue: Boolean((row as QuarantineAssignmentRow & { is_overdue: boolean }).is_overdue)
  }));
}

export async function markQuarantineAssignmentOverdue(deviceId: string, epochKey: string): Promise<boolean> {
  const result = await pool.query(
    `UPDATE quarantine_review_assignments
     SET status = 'overdue'
     WHERE device_id = $1
       AND epoch_key = $2
       AND status = 'open'
       AND due_at < NOW()`,
    [deviceId, epochKey]
  );

  return (result.rowCount ?? 0) > 0;
}

export async function recordQuarantineAssignmentNotification(input: {
  deviceId: string;
  epochKey: string;
  notificationType: "reminder" | "escalation";
  overdueMinutes: number;
  dueAt: Date;
  note?: string;
}): Promise<boolean> {
  const result = await pool.query(
    `INSERT INTO quarantine_assignment_notifications (
      device_id,
      epoch_key,
      notification_type,
      overdue_minutes,
      due_at,
      note
    ) VALUES ($1, $2, $3, $4, $5, $6)
    ON CONFLICT (device_id, epoch_key, notification_type) DO NOTHING`,
    [
      input.deviceId,
      input.epochKey,
      input.notificationType,
      input.overdueMinutes,
      input.dueAt,
      input.note ?? null
    ]
  );

  return (result.rowCount ?? 0) > 0;
}

export async function listQuarantineAssignmentNotifications(input: {
  notificationType?: "reminder" | "escalation";
  limit: number;
}): Promise<QuarantineAssignmentNotification[]> {
  const cappedLimit = Math.max(1, Math.min(input.limit, 200));
  const params: Array<string | number> = [cappedLimit];
  const where = input.notificationType ? "WHERE notification_type = $2" : "";
  if (input.notificationType) params.push(input.notificationType);

  const result = await pool.query<QuarantineAssignmentNotificationRow>(
    `SELECT
       device_id,
       epoch_key,
       notification_type,
       overdue_minutes,
       due_at,
       note,
       sent_at
     FROM quarantine_assignment_notifications
     ${where}
     ORDER BY sent_at DESC
     LIMIT $1`,
    params
  );

  return result.rows.map((row) => ({
    deviceId: row.device_id,
    epochKey: row.epoch_key,
    notificationType: row.notification_type,
    overdueMinutes: row.overdue_minutes,
    dueAt: row.due_at.toISOString(),
    note: row.note,
    sentAt: row.sent_at.toISOString()
  }));
}

function computeHotspotIndex(avgPm25: number, avgNo2: number, avgQuality: number): number {
  const pmRisk = Math.min(avgPm25 / 35, 2);
  const no2Risk = Math.min(avgNo2 / 100, 2);
  const qualityPenalty = 1 - Math.min(Math.max(avgQuality, 0), 1);
  return Number((0.5 * pmRisk + 0.3 * no2Risk + 0.2 * qualityPenalty).toFixed(4));
}

function hotspotToRiskBand(hotspotIndex: number): ZoneAnalytics["riskBand"] {
  if (hotspotIndex >= 1.2) return "severe";
  if (hotspotIndex >= 0.9) return "high";
  if (hotspotIndex >= 0.6) return "moderate";
  return "low";
}

export async function getZoneAnalytics(windowMinutes: number): Promise<ZoneAnalytics[]> {
  const boundedWindow = Math.max(5, Math.min(windowMinutes, 1440));

  const result = await pool.query<ZoneAnalyticsRow>(
    `SELECT
       d.zone_id,
       COUNT(*)::text AS samples,
       AVG(t.pm25) AS avg_pm25,
       AVG(t.pm10) AS avg_pm10,
       AVG(t.no2) AS avg_no2,
       AVG(t.quality_score) AS avg_quality,
       COUNT(DISTINCT CASE WHEN d.device_type = 'filtration' THEN d.id END)::text AS active_filtration_nodes,
       AVG(CASE WHEN d.device_type = 'filtration' THEN t.airflow_m3h END) AS avg_airflow
     FROM telemetry t
     JOIN devices d ON d.id = t.device_id
     WHERE t.ts >= NOW() - ($1::int * INTERVAL '1 minute')
     GROUP BY d.zone_id
     ORDER BY d.zone_id ASC`,
    [boundedWindow]
  );

  return result.rows.map((row) => {
    const hotspotIndex = computeHotspotIndex(row.avg_pm25, row.avg_no2, row.avg_quality);
    return {
      zoneId: row.zone_id,
      samples: Number(row.samples),
      averages: {
        pm25: Number(row.avg_pm25.toFixed(3)),
        pm10: Number(row.avg_pm10.toFixed(3)),
        no2: Number(row.avg_no2.toFixed(3)),
        qualityScore: Number(row.avg_quality.toFixed(4)),
        airflowM3h: Number((row.avg_airflow ?? 0).toFixed(2))
      },
      activeFiltrationNodes: Number(row.active_filtration_nodes),
      hotspotIndex,
      riskBand: hotspotToRiskBand(hotspotIndex)
    };
  });
}

export async function listZoneOperationalSnapshots(windowMinutes: number): Promise<ZoneOperationalSnapshot[]> {
  const boundedWindow = Math.max(5, Math.min(windowMinutes, 1440));
  const calibrationWindowDays = Math.max(1, config.maxCalibrationAgeDays);

  const result = await pool.query<{
    zone_id: string;
    device_count: string;
    active_device_count: string;
    calibrated_device_count: string;
    active_filtration_nodes: string;
    samples: string;
    centroid_lat: number | null;
    centroid_lon: number | null;
    avg_pm25: number | null;
    avg_pm10: number | null;
    avg_no2: number | null;
    avg_quality: number | null;
  }>(
    `WITH telemetry_stats AS (
       SELECT
         d.zone_id,
         COUNT(*)::int AS samples,
         COUNT(DISTINCT t.device_id)::int AS active_device_count,
         AVG(t.pm25) AS avg_pm25,
         AVG(t.pm10) AS avg_pm10,
         AVG(t.no2) AS avg_no2,
         AVG(t.quality_score) AS avg_quality
       FROM telemetry t
       JOIN devices d ON d.id = t.device_id
       WHERE t.ts >= NOW() - ($1::int * INTERVAL '1 minute')
       GROUP BY d.zone_id
     ),
     device_stats AS (
       SELECT
         zone_id,
         COUNT(*)::int AS device_count,
         COUNT(DISTINCT CASE WHEN calibration_date >= NOW() - ($2::int * INTERVAL '1 day') THEN id END)::int AS calibrated_device_count,
         COUNT(DISTINCT CASE WHEN device_type = 'filtration' THEN id END)::int AS active_filtration_nodes,
         AVG(lat) AS centroid_lat,
         AVG(lon) AS centroid_lon
       FROM devices
       GROUP BY zone_id
     )
     SELECT
       COALESCE(ds.zone_id, ts.zone_id) AS zone_id,
       COALESCE(ds.device_count, 0) AS device_count,
       COALESCE(ts.active_device_count, 0) AS active_device_count,
       COALESCE(ds.calibrated_device_count, 0) AS calibrated_device_count,
       COALESCE(ds.active_filtration_nodes, 0) AS active_filtration_nodes,
       COALESCE(ts.samples, 0) AS samples,
       ds.centroid_lat,
       ds.centroid_lon,
       ts.avg_pm25,
       ts.avg_pm10,
       ts.avg_no2,
       ts.avg_quality
     FROM device_stats ds
     FULL OUTER JOIN telemetry_stats ts ON ds.zone_id = ts.zone_id
     ORDER BY zone_id ASC`,
    [boundedWindow, calibrationWindowDays]
  );

  return result.rows.map((row) => {
    const deviceCount = Number(row.device_count);
    const activeDeviceCount = Number(row.active_device_count);
    const calibratedDeviceCount = Number(row.calibrated_device_count);
    const samples = Number(row.samples);
    const expectedSamplesPerDevice = Math.max(1, Math.round(boundedWindow / 15));
    const uptimePercent = deviceCount > 0 ? activeDeviceCount / deviceCount : 0;
    const dataCompletenessPercent = deviceCount > 0
      ? Math.min(1, samples / (deviceCount * expectedSamplesPerDevice))
      : 0;
    const calibrationCompliancePercent = deviceCount > 0 ? calibratedDeviceCount / deviceCount : 0;
    const avgPm25 = row.avg_pm25 ?? 0;
    const avgPm10 = row.avg_pm10 ?? 0;
    const avgNo2 = row.avg_no2 ?? 0;
    const avgQuality = row.avg_quality ?? 0;
    const hotspotIndex = computeHotspotIndex(avgPm25, avgNo2, avgQuality);

    return {
      zoneId: row.zone_id,
      deviceCount,
      activeDeviceCount,
      calibratedDeviceCount,
      activeFiltrationNodes: Number(row.active_filtration_nodes),
      samples,
      centroid: {
        lat: row.centroid_lat ?? 0,
        lon: row.centroid_lon ?? 0
      },
      averages: {
        pm25: Number(avgPm25.toFixed(3)),
        pm10: Number(avgPm10.toFixed(3)),
        no2: Number(avgNo2.toFixed(3)),
        qualityScore: Number(avgQuality.toFixed(4))
      },
      hotspotIndex,
      riskBand: hotspotToRiskBand(hotspotIndex),
      uptimePercent: Number(uptimePercent.toFixed(4)),
      dataCompletenessPercent: Number(dataCompletenessPercent.toFixed(4)),
      calibrationCompliancePercent: Number(calibrationCompliancePercent.toFixed(4))
    };
  });
}

export async function getZoneTrend(input: {
  zoneId: string;
  hours: number;
  bucketMinutes: number;
}): Promise<ZoneTrendPoint[]> {
  const boundedHours = Math.max(1, Math.min(input.hours, 168));
  const boundedBucket = Math.max(5, Math.min(input.bucketMinutes, 120));

  const result = await pool.query<ZoneTrendRow>(
    `SELECT
       to_timestamp(floor(extract(epoch FROM t.ts) / ($3::int * 60)) * ($3::int * 60)) AS bucket_ts,
       AVG(t.pm25) AS avg_pm25,
       AVG(t.no2) AS avg_no2,
       AVG(t.quality_score) AS avg_quality
     FROM telemetry t
     JOIN devices d ON d.id = t.device_id
     WHERE d.zone_id = $1
       AND t.ts >= NOW() - ($2::int * INTERVAL '1 hour')
     GROUP BY bucket_ts
     ORDER BY bucket_ts ASC`,
    [input.zoneId, boundedHours, boundedBucket]
  );

  return result.rows.map((row) => {
    const hotspotIndex = computeHotspotIndex(row.avg_pm25, row.avg_no2, row.avg_quality);
    return {
      ts: row.bucket_ts.toISOString(),
      avgPm25: Number(row.avg_pm25.toFixed(3)),
      avgNo2: Number(row.avg_no2.toFixed(3)),
      avgQuality: Number(row.avg_quality.toFixed(4)),
      hotspotIndex
    };
  });
}

export async function getOperatorAlerts(windowMinutes: number): Promise<OperatorAlert[]> {
  const boundedWindow = Math.max(5, Math.min(windowMinutes, 240));
  const calibrationThresholdDays = config.maxCalibrationAgeDays;

  const result = await pool.query<OperatorAlertRow>(
    `SELECT
       d.id AS device_id,
       d.zone_id,
       d.calibration_date,
       MAX(t.ts) AS last_ts,
       COUNT(t.*)::text AS samples,
       AVG(t.quality_score) AS avg_quality,
       AVG(t.pm25) AS avg_pm25
     FROM devices d
     LEFT JOIN telemetry t
       ON t.device_id = d.id
      AND t.ts >= NOW() - ($1::int * INTERVAL '1 minute')
     GROUP BY d.id, d.zone_id, d.calibration_date
     ORDER BY d.id`,
    [boundedWindow]
  );

  const now = Date.now();
  const alerts: OperatorAlert[] = [];

  for (const row of result.rows) {
    const ageDays = (now - row.calibration_date.getTime()) / (1000 * 60 * 60 * 24);
    const samples = Number(row.samples);
    const avgQuality = row.avg_quality ?? 0;
    const avgPm25 = row.avg_pm25 ?? 0;
    const lastTs = row.last_ts ? row.last_ts.toISOString() : null;

    if (ageDays > calibrationThresholdDays) {
      alerts.push({
        severity: "critical",
        code: "CALIBRATION_EXPIRED",
        deviceId: row.device_id,
        zoneId: row.zone_id,
        message: "Calibration interval exceeded",
        context: { ageDays: Number(ageDays.toFixed(1)), maxDays: calibrationThresholdDays, lastTs }
      });
    }

    if (samples === 0 || row.last_ts === null) {
      alerts.push({
        severity: "critical",
        code: "TELEMETRY_SILENCE",
        deviceId: row.device_id,
        zoneId: row.zone_id,
        message: "No telemetry in analysis window",
        context: { windowMinutes: boundedWindow, lastTs }
      });
      continue;
    }

    if (avgQuality < 0.6) {
      alerts.push({
        severity: "warning",
        code: "LOW_QUALITY",
        deviceId: row.device_id,
        zoneId: row.zone_id,
        message: "Average quality score below threshold",
        context: { avgQuality: Number(avgQuality.toFixed(4)), threshold: 0.6, windowMinutes: boundedWindow }
      });
    }

    if (avgPm25 > 80) {
      alerts.push({
        severity: "warning",
        code: "HIGH_PM25",
        deviceId: row.device_id,
        zoneId: row.zone_id,
        message: "Average PM2.5 above operational threshold",
        context: { avgPm25: Number(avgPm25.toFixed(3)), threshold: 80, windowMinutes: boundedWindow }
      });
    }
  }

  return alerts;
}

export async function getAlertTimeline(input: {
  windowMinutes: number;
  bucketMinutes: number;
}): Promise<AlertTimelinePoint[]> {
  const boundedWindow = Math.max(15, Math.min(input.windowMinutes, 1440));
  const boundedBucket = Math.max(5, Math.min(input.bucketMinutes, 120));

  const result = await pool.query<AlertTimelineRow>(
    `SELECT
       to_timestamp(floor(extract(epoch FROM t.ts) / ($2::int * 60)) * ($2::int * 60)) AS bucket_ts,
       SUM(CASE WHEN t.quality_score < 0.6 THEN 1 ELSE 0 END)::text AS low_quality_count,
       SUM(CASE WHEN t.pm25 > 80 THEN 1 ELSE 0 END)::text AS high_pm25_count
     FROM telemetry t
     WHERE t.ts >= NOW() - ($1::int * INTERVAL '1 minute')
     GROUP BY bucket_ts
     ORDER BY bucket_ts ASC`,
    [boundedWindow, boundedBucket]
  );

  return result.rows.map((row) => ({
    ts: row.bucket_ts.toISOString(),
    lowQualityCount: Number(row.low_quality_count),
    highPm25Count: Number(row.high_pm25_count)
  }));
}

export async function getReportSnapshot(input: {
  analyticsWindowMinutes: number;
  alertWindowMinutes: number;
  maxZones: number;
}): Promise<ReportSnapshot> {
  const analyticsWindowMinutes = Math.max(5, Math.min(input.analyticsWindowMinutes, 1440));
  const alertWindowMinutes = Math.max(5, Math.min(input.alertWindowMinutes, 240));
  const maxZones = Math.max(1, Math.min(input.maxZones, 50));

  const [settlement, alerts, zonesResult] = await Promise.all([
    getSettlementStatus(),
    getOperatorAlerts(alertWindowMinutes),
    pool.query<ReportZoneSummaryRow>(
      `SELECT
         d.zone_id,
         COUNT(*)::text AS samples,
         AVG(t.pm25) AS avg_pm25,
         AVG(t.no2) AS avg_no2,
         AVG(t.quality_score) AS avg_quality,
         (0.5 * LEAST(AVG(t.pm25) / 35, 2) + 0.3 * LEAST(AVG(t.no2) / 100, 2) + 0.2 * (1 - LEAST(GREATEST(AVG(t.quality_score), 0), 1))) AS hotspot_index
       FROM telemetry t
       JOIN devices d ON d.id = t.device_id
       WHERE t.ts >= NOW() - ($1::int * INTERVAL '1 minute')
       GROUP BY d.zone_id
       ORDER BY hotspot_index DESC
       LIMIT $2`,
      [analyticsWindowMinutes, maxZones]
    )
  ]);

  const critical = alerts.filter((a) => a.severity === "critical").length;
  const warning = alerts.filter((a) => a.severity === "warning").length;

  return {
    generatedAt: new Date().toISOString(),
    windows: {
      analyticsMinutes: analyticsWindowMinutes,
      alertMinutes: alertWindowMinutes
    },
    settlement,
    alerts: {
      total: alerts.length,
      critical,
      warning
    },
    zones: zonesResult.rows.map((row) => ({
      zoneId: row.zone_id,
      samples: Number(row.samples),
      avgPm25: Number(row.avg_pm25.toFixed(3)),
      avgNo2: Number(row.avg_no2.toFixed(3)),
      avgQuality: Number(row.avg_quality.toFixed(4)),
      hotspotIndex: Number(row.hotspot_index.toFixed(4))
    }))
  };
}

export async function createAuditEvent(input: {
  actorId: string;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId: string;
  details?: Record<string, unknown>;
}): Promise<void> {
  await pool.query(
    `INSERT INTO audit_events (actor_id, actor_role, action, resource_type, resource_id, details)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
    [
      input.actorId,
      input.actorRole,
      input.action,
      input.resourceType,
      input.resourceId,
      JSON.stringify(input.details ?? {})
    ]
  );
}

export async function listAuditEvents(input: {
  limit: number;
  action?: string;
}): Promise<AuditEvent[]> {
  const cappedLimit = Math.max(1, Math.min(input.limit, 500));
  const params: Array<string | number> = [cappedLimit];
  const where = input.action ? "WHERE action = $2" : "";

  if (input.action) {
    params.push(input.action);
  }

  const result = await pool.query<AuditEventRow>(
    `SELECT id, actor_id, actor_role, action, resource_type, resource_id, details, created_at
     FROM audit_events
     ${where}
     ORDER BY created_at DESC
     LIMIT $1`,
    params
  );

  return result.rows.map((row) => ({
    id: Number(row.id),
    actorId: row.actor_id,
    actorRole: row.actor_role,
    action: row.action,
    resourceType: row.resource_type,
    resourceId: row.resource_id,
    details: row.details ?? {},
    createdAt: row.created_at.toISOString()
  }));
}

export async function getDeviceStatus(deviceId: string) {
  const device = await getDeviceById(deviceId);
  if (!device) return null;

  const rowsResult = await pool.query<TelemetryRow>(
    `SELECT device_id, ts, pm25, pm10, no2, o3, co, so2, voc, temperature, humidity, airflow_m3h, power_kw, quality_score, ingest_ts
     FROM telemetry
     WHERE device_id = $1
     ORDER BY ts DESC
     LIMIT 60`,
    [deviceId]
  );

  const countResult = await pool.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM telemetry WHERE device_id = $1`,
    [deviceId]
  );

  const rows = rowsResult.rows.map(mapTelemetryRow).reverse();
  const latest = rows.at(-1) ?? null;
  const uptimeScore = rows.length >= 40 ? 1 : rows.length / 40;
  const avgQuality = rows.length > 0 ? rows.reduce((acc: number, row: TelemetryRecord) => acc + row.qualityScore, 0) / rows.length : 0;
  const calibrationScore = computeCalibrationScore(device);

  const impactScore = device.type === "filtration" && latest?.airflowM3h
    ? Math.min(latest.airflowM3h / 5000, 1)
    : 0.6;

  const epochWeight = computeEpochWeight({
    uptimeScore,
    qualityScore: avgQuality,
    calibrationScore,
    impactScore
  });

  return {
    device,
    latestTelemetry: latest,
    metrics: {
      uptimeScore,
      qualityScore: avgQuality,
      calibrationScore,
      impactScore,
      epochWeight
    },
    telemetryCount: Number(countResult.rows[0]?.count ?? 0)
  };
}
