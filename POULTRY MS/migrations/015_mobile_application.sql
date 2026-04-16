-- Mobile Application Module (offline support artifacts, barcode scans, photo docs, approvals, alerts)
-- Apply after 014_analytics_reporting.sql

-- -------------------------
-- Mobile attachments (photo documentation, documents)
-- Stored as base64 text for simplicity (MVP). Consider external object storage later.
-- -------------------------
CREATE TABLE IF NOT EXISTS mobile_attachments (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  entity_type     TEXT NOT NULL, -- e.g. batch/house/observation/task/expense/other
  entity_id       UUID,
  filename        TEXT,
  content_type    TEXT NOT NULL, -- image/jpeg, image/png, etc.
  size_bytes      INTEGER,
  data_base64     TEXT NOT NULL,
  captured_ts     TIMESTAMPTZ NOT NULL DEFAULT now(),
  captured_by     UUID REFERENCES users(id) ON DELETE SET NULL,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mobile_attachments_tenant ON mobile_attachments(tenant_id);
CREATE INDEX IF NOT EXISTS idx_mobile_attachments_entity ON mobile_attachments(entity_type, entity_id);

-- -------------------------
-- Barcode scanning log (inventory + field operations)
-- -------------------------
CREATE TABLE IF NOT EXISTS mobile_barcode_scans (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  scanned_ts      TIMESTAMPTZ NOT NULL DEFAULT now(),
  scanned_by      UUID REFERENCES users(id) ON DELETE SET NULL,
  barcode         TEXT NOT NULL,
  rfid_tag        TEXT,
  sku            TEXT,
  stock_item_id   UUID REFERENCES stock_items(id) ON DELETE SET NULL,
  location_id     UUID REFERENCES stock_locations(id) ON DELETE SET NULL,
  context         JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mobile_barcode_scans_tenant ON mobile_barcode_scans(tenant_id);
CREATE INDEX IF NOT EXISTS idx_mobile_barcode_scans_ts ON mobile_barcode_scans(scanned_ts);

-- -------------------------
-- Mobile devices (for alert notifications)
-- -------------------------
CREATE TABLE IF NOT EXISTS mobile_devices (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id         UUID REFERENCES users(id) ON DELETE SET NULL,
  platform        TEXT NOT NULL, -- android/ios
  device_id       TEXT,
  push_token      TEXT, -- FCM/APNS token
  app_version     TEXT,
  os_version      TEXT,
  last_seen_ts    TIMESTAMPTZ,
  active          BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mobile_devices_tenant ON mobile_devices(tenant_id);
CREATE INDEX IF NOT EXISTS idx_mobile_devices_user ON mobile_devices(user_id);
CREATE INDEX IF NOT EXISTS idx_mobile_devices_token ON mobile_devices(push_token);

-- -------------------------
-- Alert notifications (store; push delivery handled later)
-- -------------------------
CREATE TABLE IF NOT EXISTS mobile_notifications (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id         UUID REFERENCES users(id) ON DELETE SET NULL,
  created_ts      TIMESTAMPTZ NOT NULL DEFAULT now(),
  notification_type TEXT NOT NULL, -- alert/approval/task/system
  title           TEXT NOT NULL,
  message         TEXT,
  severity        TEXT, -- info/warn/critical
  entity_type     TEXT,
  entity_id       UUID,
  data            JSONB NOT NULL DEFAULT '{}'::jsonb,
  read_ts         TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_mobile_notifications_tenant ON mobile_notifications(tenant_id);
CREATE INDEX IF NOT EXISTS idx_mobile_notifications_user ON mobile_notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_mobile_notifications_created ON mobile_notifications(created_ts);

-- -------------------------
-- Approval workflows (generic)
-- -------------------------
CREATE TABLE IF NOT EXISTS approval_requests (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  request_ts      TIMESTAMPTZ NOT NULL DEFAULT now(),
  requested_by    UUID REFERENCES users(id) ON DELETE SET NULL,
  approval_type   TEXT NOT NULL, -- expense/return/order/task/other
  entity_type     TEXT NOT NULL,
  entity_id       UUID NOT NULL,
  status          TEXT NOT NULL DEFAULT 'pending', -- pending/approved/rejected/cancelled
  summary         TEXT,
  payload         JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_approval_requests_tenant ON approval_requests(tenant_id);
CREATE INDEX IF NOT EXISTS idx_approval_requests_status ON approval_requests(status);
CREATE INDEX IF NOT EXISTS idx_approval_requests_entity ON approval_requests(entity_type, entity_id);

CREATE TABLE IF NOT EXISTS approval_actions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  approval_request_id UUID NOT NULL REFERENCES approval_requests(id) ON DELETE CASCADE,
  action_ts       TIMESTAMPTZ NOT NULL DEFAULT now(),
  actor_user_id   UUID REFERENCES users(id) ON DELETE SET NULL,
  action          TEXT NOT NULL, -- approve/reject/comment
  comment         TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_approval_actions_request ON approval_actions(approval_request_id);

