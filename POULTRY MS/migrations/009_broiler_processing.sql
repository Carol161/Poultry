-- Broiler Processing Management (slaughter scheduling, yield, quality grading, efficiency)
-- Apply after 008_production_layers.sql (or 008_compliance_biosecurity.sql)

-- -------------------------
-- Slaughter scheduling & results
-- -------------------------
CREATE TABLE IF NOT EXISTS slaughter_events (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                 UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  batch_id                  UUID NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  scheduled_date            DATE NOT NULL,
  actual_date               DATE,
  processor_name           TEXT,
  status                    TEXT NOT NULL DEFAULT 'scheduled', -- scheduled/in_progress/completed/cancelled
  total_head                INTEGER,
  total_live_weight_kg      NUMERIC(14,4),
  total_carcass_weight_kg   NUMERIC(14,4),
  avg_yield_pct             NUMERIC(6,2),
  processing_start_ts       TIMESTAMPTZ,
  processing_end_ts         TIMESTAMPTZ,
  downtime_minutes          INTEGER,
  birds_per_hour            NUMERIC(10,2),
  notes                     TEXT,
  created_at                TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_slaughter_events_tenant ON slaughter_events(tenant_id);
CREATE INDEX IF NOT EXISTS idx_slaughter_events_batch ON slaughter_events(batch_id);
CREATE INDEX IF NOT EXISTS idx_slaughter_events_scheduled ON slaughter_events(scheduled_date);
CREATE INDEX IF NOT EXISTS idx_slaughter_events_status ON slaughter_events(status);

-- -------------------------
-- Broiler quality grading (weight/quality tiers for carcass grading)
-- -------------------------
CREATE TABLE IF NOT EXISTS broiler_quality_grades (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code          TEXT NOT NULL,
  name          TEXT NOT NULL,
  weight_min_g  NUMERIC(10,2),
  weight_max_g  NUMERIC(10,2),
  quality_tier  TEXT, -- A/B/C or premium/standard/etc
  active        BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

CREATE INDEX IF NOT EXISTS idx_broiler_quality_grades_tenant ON broiler_quality_grades(tenant_id);

-- Grade distribution per slaughter event (yield by grade)
CREATE TABLE IF NOT EXISTS slaughter_quality_distribution (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slaughter_event_id UUID NOT NULL REFERENCES slaughter_events(id) ON DELETE CASCADE,
  grade_code        TEXT NOT NULL,
  count             INTEGER NOT NULL DEFAULT 0,
  weight_kg         NUMERIC(14,4),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (slaughter_event_id, grade_code)
);

CREATE INDEX IF NOT EXISTS idx_slaughter_quality_distribution_event ON slaughter_quality_distribution(slaughter_event_id);
