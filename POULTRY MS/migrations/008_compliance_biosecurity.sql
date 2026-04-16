-- Compliance and Biosecurity Modules
-- Apply after 007_layers_hatchery.sql

-- 1. Compliance Documents
CREATE TABLE IF NOT EXISTS compliance_documents (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  farm_id         UUID NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  document_type   TEXT NOT NULL, -- certification, license, permit, inspection_report
  reference_no    TEXT,
  issue_date      DATE,
  expiry_date     DATE,
  status          TEXT NOT NULL DEFAULT 'valid', -- valid, expired, pending
  file_url        TEXT,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_compliance_farm ON compliance_documents(farm_id);
CREATE INDEX IF NOT EXISTS idx_compliance_tenant ON compliance_documents(tenant_id);

-- 2. Biosecurity Logs
CREATE TABLE IF NOT EXISTS biosecurity_logs (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  farm_id         UUID NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  log_type        TEXT NOT NULL, -- visitor, vehicle, sanitization, pest_control
  entry_time      TIMESTAMPTZ NOT NULL DEFAULT now(),
  exit_time       TIMESTAMPTZ,
  name            TEXT, -- Visitor or Driver name
  company         TEXT,
  license_plate   TEXT,
  sanitization_checked BOOLEAN DEFAULT FALSE,
  notes           TEXT,
  recorded_by     UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_biosecurity_farm ON biosecurity_logs(farm_id);
CREATE INDEX IF NOT EXISTS idx_biosecurity_tenant ON biosecurity_logs(tenant_id);

-- 3. Fix Incubation Batches Security
-- Adding tenant_id to allow direct tenant-level filtering and security
ALTER TABLE incubation_batches 
ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;

-- We should try to backfill tenant_id from the source batch if possible
-- DO $$ 
-- BEGIN
--   UPDATE incubation_batches ib
--   SET tenant_id = b.tenant_id
--   FROM batches b
--   WHERE ib.egg_source_batch_id = b.id
--   AND ib.tenant_id IS NULL;
-- END $$;
