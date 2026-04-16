-- Flock / Batch management tables
-- Apply after 001_init.sql

CREATE TABLE IF NOT EXISTS breeds (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  species     TEXT NOT NULL, -- chicken/turkey/etc, keep flexible
  name        TEXT NOT NULL,
  supplier    TEXT,
  notes       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (species, name)
);

CREATE TABLE IF NOT EXISTS breed_standards (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  breed_id      UUID NOT NULL REFERENCES breeds(id) ON DELETE CASCADE,
  bird_type     TEXT NOT NULL, -- broiler/layer/breeder
  age_day       INTEGER NOT NULL,
  metric_code   TEXT NOT NULL, -- e.g., BW_G, FCR, EPEF, EGGS_TOTAL
  target_value  NUMERIC(14,4) NOT NULL,
  unit          TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (breed_id, bird_type, age_day, metric_code)
);

CREATE TABLE IF NOT EXISTS batches (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id               UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  farm_id                 UUID NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  site_id                 UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  house_id                UUID NOT NULL REFERENCES houses(id) ON DELETE CASCADE,
  code                    TEXT NOT NULL,
  bird_type               TEXT NOT NULL, -- broiler/layer/breeder
  breed_id                UUID REFERENCES breeds(id) ON DELETE SET NULL,
  status                  TEXT NOT NULL DEFAULT 'planned', -- planned/active/partially_depleted/closed/archived
  placement_date          DATE NOT NULL,
  initial_headcount       INTEGER NOT NULL,
  planned_depletion_date  DATE,
  depletion_reason        TEXT,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, house_id, code)
);

CREATE INDEX IF NOT EXISTS idx_batches_tenant ON batches(tenant_id);
CREATE INDEX IF NOT EXISTS idx_batches_house ON batches(house_id);
CREATE INDEX IF NOT EXISTS idx_batches_status ON batches(status);

-- Generic batch events (thinning, vaccination, transfer, stress events, etc.)
CREATE TABLE IF NOT EXISTS batch_events (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id     UUID NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  event_type   TEXT NOT NULL,
  ts           TIMESTAMPTZ NOT NULL,
  data         JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Per-age or per-day metrics captured for benchmarking (manual or iot)
CREATE TABLE IF NOT EXISTS batch_performance (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id     UUID NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  age_day      INTEGER NOT NULL,
  metric_code  TEXT NOT NULL, -- e.g., MORTALITY_CNT, FEED_IN_KG, BW_AVG_G, UNIFORMITY_PCT
  value        NUMERIC(14,4) NOT NULL,
  unit         TEXT NOT NULL,
  source       TEXT NOT NULL DEFAULT 'manual', -- manual/iot/import
  notes        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (batch_id, age_day, metric_code, source, created_at)
);

-- Daily records for quick querying (denormalized convenience)
CREATE TABLE IF NOT EXISTS batch_daily_records (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id        UUID NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  record_date     DATE NOT NULL,
  mortality_cnt   INTEGER,
  culls_cnt       INTEGER,
  feed_in_kg      NUMERIC(14,4),
  water_in_l      NUMERIC(14,4),
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (batch_id, record_date)
);

-- Weight sampling
CREATE TABLE IF NOT EXISTS batch_weight_samples (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id        UUID NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  record_date     DATE NOT NULL,
  sample_size     INTEGER,
  avg_weight_g    NUMERIC(14,4),
  min_weight_g    NUMERIC(14,4),
  max_weight_g    NUMERIC(14,4),
  cv_pct          NUMERIC(14,4),
  uniformity_pct  NUMERIC(14,4),
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (batch_id, record_date)
);

-- Layer/breeder production
CREATE TABLE IF NOT EXISTS layer_production_records (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id        UUID NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  record_date     DATE NOT NULL,
  eggs_total      INTEGER,
  eggs_graded     JSONB NOT NULL DEFAULT '{}'::jsonb, -- e.g., {"grade_a":1000,"rejects":20}
  egg_mass_kg     NUMERIC(14,4),
  rejects_cnt     INTEGER,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (batch_id, record_date)
);

