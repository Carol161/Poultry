-- Production Management Module (Layers): egg production enhancements + hatchery structure
-- Apply after 007_layers_hatchery.sql

-- -------------------------
-- Egg production: breakage & wastage, grading templates, forecasting
-- -------------------------
ALTER TABLE layer_production_records
  ADD COLUMN IF NOT EXISTS breakage_count INTEGER,
  ADD COLUMN IF NOT EXISTS wastage_count INTEGER;

-- Grading templates (weight bands, quality tiers) for consistent grading
CREATE TABLE IF NOT EXISTS egg_grading_templates (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  grades      JSONB NOT NULL, -- [{code, name, weight_min_g, weight_max_g, quality_tier}, ...]
  active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, name)
);

CREATE INDEX IF NOT EXISTS idx_egg_grading_templates_tenant ON egg_grading_templates(tenant_id);

-- Production forecasting (per batch or house)
CREATE TABLE IF NOT EXISTS production_forecasts (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  scope_type            TEXT NOT NULL, -- batch / house
  scope_id              UUID NOT NULL,
  forecast_date         DATE NOT NULL,
  forecast_eggs         NUMERIC(14,4),
  forecast_egg_mass_kg   NUMERIC(14,4),
  method                TEXT, -- trend/curve/manual
  notes                 TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_production_forecasts_tenant ON production_forecasts(tenant_id);
CREATE INDEX IF NOT EXISTS idx_production_forecasts_scope ON production_forecasts(scope_type, scope_id);
CREATE INDEX IF NOT EXISTS idx_production_forecasts_date ON production_forecasts(forecast_date);

-- -------------------------
-- Hatcheries (tenant-level)
-- -------------------------
CREATE TABLE IF NOT EXISTS hatcheries (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code        TEXT,
  name        TEXT NOT NULL,
  address     TEXT,
  status      TEXT NOT NULL DEFAULT 'active',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

CREATE INDEX IF NOT EXISTS idx_hatcheries_tenant ON hatcheries(tenant_id);

-- Link incubation_batches to tenant and hatchery
ALTER TABLE incubation_batches
  ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS hatchery_id UUID REFERENCES hatcheries(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_incubation_batches_tenant ON incubation_batches(tenant_id);
CREATE INDEX IF NOT EXISTS idx_incubation_batches_hatchery ON incubation_batches(hatchery_id);

-- Egg receipts at hatchery (fertility sampling at receipt)
CREATE TABLE IF NOT EXISTS hatchery_egg_receipts (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hatchery_id           UUID NOT NULL REFERENCES hatcheries(id) ON DELETE CASCADE,
  source_batch_id       UUID REFERENCES batches(id) ON DELETE SET NULL,
  receipt_date          DATE NOT NULL,
  eggs_received         INTEGER NOT NULL,
  eggs_fertile_sample   INTEGER,
  eggs_infertile_sample INTEGER,
  avg_weight_g          NUMERIC(10,2),
  notes                 TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_hatchery_egg_receipts_hatchery ON hatchery_egg_receipts(hatchery_id);
CREATE INDEX IF NOT EXISTS idx_hatchery_egg_receipts_date ON hatchery_egg_receipts(receipt_date);

-- Chick quality assessment (post-hatch)
CREATE TABLE IF NOT EXISTS chick_quality_assessments (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hatchery_result_id  UUID NOT NULL REFERENCES hatchery_results(id) ON DELETE CASCADE,
  assessment_date     DATE NOT NULL,
  sample_size         INTEGER,
  avg_score           NUMERIC(5,2), -- 0-100 or 1-5
  defect_counts       JSONB NOT NULL DEFAULT '{}'::jsonb, -- {navel_defect: 2, weak: 1, ...}
  notes               TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chick_quality_assessments_result ON chick_quality_assessments(hatchery_result_id);
