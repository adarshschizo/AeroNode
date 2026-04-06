CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY,
  device_type TEXT NOT NULL CHECK (device_type IN ('sensor', 'filtration', 'gateway')),
  zone_id TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lon DOUBLE PRECISION NOT NULL,
  calibration_date TIMESTAMPTZ NOT NULL,
  firmware_version TEXT NOT NULL,
  device_secret TEXT NOT NULL,
  registered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  operator_wallet TEXT
);

ALTER TABLE devices ADD COLUMN IF NOT EXISTS device_secret TEXT NOT NULL DEFAULT 'change-me';

CREATE TABLE IF NOT EXISTS telemetry (
  id BIGSERIAL PRIMARY KEY,
  device_id TEXT NOT NULL REFERENCES devices(id),
  ts TIMESTAMPTZ NOT NULL,
  pm25 DOUBLE PRECISION NOT NULL,
  pm10 DOUBLE PRECISION NOT NULL,
  no2 DOUBLE PRECISION NOT NULL,
  o3 DOUBLE PRECISION NOT NULL,
  co DOUBLE PRECISION NOT NULL,
  so2 DOUBLE PRECISION NOT NULL,
  voc DOUBLE PRECISION NOT NULL,
  temperature DOUBLE PRECISION NOT NULL,
  humidity DOUBLE PRECISION NOT NULL,
  airflow_m3h DOUBLE PRECISION,
  power_kw DOUBLE PRECISION,
  quality_score DOUBLE PRECISION NOT NULL,
  ingest_ts TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS epoch_proofs (
  id BIGSERIAL PRIMARY KEY,
  device_id TEXT NOT NULL REFERENCES devices(id),
  epoch_key TEXT NOT NULL,
  uptime_score DOUBLE PRECISION NOT NULL,
  quality_score DOUBLE PRECISION NOT NULL,
  calibration_score DOUBLE PRECISION NOT NULL,
  impact_score DOUBLE PRECISION NOT NULL,
  epoch_weight DOUBLE PRECISION NOT NULL,
  payload_hash TEXT NOT NULL,
  chain_tx_hash TEXT,
  anchor_attempts INTEGER NOT NULL DEFAULT 0,
  last_anchor_attempt_at TIMESTAMPTZ,
  next_retry_at TIMESTAMPTZ,
  is_quarantined BOOLEAN NOT NULL DEFAULT FALSE,
  quarantined_at TIMESTAMPTZ,
  anchor_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(device_id, epoch_key)
);

ALTER TABLE epoch_proofs ADD COLUMN IF NOT EXISTS anchor_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE epoch_proofs ADD COLUMN IF NOT EXISTS last_anchor_attempt_at TIMESTAMPTZ;
ALTER TABLE epoch_proofs ADD COLUMN IF NOT EXISTS next_retry_at TIMESTAMPTZ;
ALTER TABLE epoch_proofs ADD COLUMN IF NOT EXISTS is_quarantined BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE epoch_proofs ADD COLUMN IF NOT EXISTS quarantined_at TIMESTAMPTZ;
ALTER TABLE epoch_proofs ADD COLUMN IF NOT EXISTS anchor_error TEXT;

CREATE INDEX IF NOT EXISTS idx_telemetry_device_ts ON telemetry(device_id, ts DESC);
CREATE INDEX IF NOT EXISTS idx_epoch_proofs_epoch ON epoch_proofs(epoch_key);
CREATE INDEX IF NOT EXISTS idx_epoch_proofs_anchor_pending ON epoch_proofs(chain_tx_hash, created_at);
CREATE INDEX IF NOT EXISTS idx_epoch_proofs_retry_window ON epoch_proofs(next_retry_at, is_quarantined);

CREATE TABLE IF NOT EXISTS audit_events (
  id BIGSERIAL PRIMARY KEY,
  actor_id TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_events_created_at ON audit_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_events_action ON audit_events(action);

CREATE TABLE IF NOT EXISTS quarantine_release_reviews (
  id BIGSERIAL PRIMARY KEY,
  device_id TEXT NOT NULL,
  epoch_key TEXT NOT NULL,
  reviewer_id TEXT NOT NULL,
  reviewer_role TEXT NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('approve', 'reject')),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(device_id, epoch_key, reviewer_id),
  FOREIGN KEY (device_id, epoch_key)
    REFERENCES epoch_proofs(device_id, epoch_key)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_quarantine_reviews_proof ON quarantine_release_reviews(device_id, epoch_key, created_at DESC);

CREATE TABLE IF NOT EXISTS quarantine_review_assignments (
  id BIGSERIAL PRIMARY KEY,
  device_id TEXT NOT NULL,
  epoch_key TEXT NOT NULL,
  assigned_reviewer_id TEXT NOT NULL,
  assigned_by_id TEXT NOT NULL,
  assigned_by_role TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'completed', 'overdue')),
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  due_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ,
  notes TEXT,
  UNIQUE(device_id, epoch_key),
  FOREIGN KEY (device_id, epoch_key)
    REFERENCES epoch_proofs(device_id, epoch_key)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_quarantine_assignments_due_at ON quarantine_review_assignments(status, due_at ASC);
CREATE INDEX IF NOT EXISTS idx_quarantine_assignments_reviewer ON quarantine_review_assignments(assigned_reviewer_id, status);

CREATE TABLE IF NOT EXISTS quarantine_assignment_notifications (
  id BIGSERIAL PRIMARY KEY,
  device_id TEXT NOT NULL,
  epoch_key TEXT NOT NULL,
  notification_type TEXT NOT NULL CHECK (notification_type IN ('reminder', 'escalation')),
  overdue_minutes INTEGER NOT NULL,
  due_at TIMESTAMPTZ NOT NULL,
  note TEXT,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(device_id, epoch_key, notification_type),
  FOREIGN KEY (device_id, epoch_key)
    REFERENCES quarantine_review_assignments(device_id, epoch_key)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_quarantine_assignment_notifications_type_sent_at
  ON quarantine_assignment_notifications(notification_type, sent_at DESC);
