-- Layers & Hatchery Management
-- Apply after 006_environment.sql

-- 1. Update layer_production_records
ALTER TABLE layer_production_records
ADD COLUMN IF NOT EXISTS wastage_details JSONB DEFAULT '{}'::jsonb,
ADD COLUMN IF NOT EXISTS incubation_eligible_count INTEGER;

-- 2. Incubation Batches
CREATE TABLE IF NOT EXISTS incubation_batches (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_number        TEXT NOT NULL,
  egg_source_batch_id UUID REFERENCES batches(id) ON DELETE SET NULL,
  set_date            DATE NOT NULL,
  total_eggs_set      INTEGER NOT NULL,
  incubator_id        UUID, -- Placeholder if we add assets later
  status              TEXT NOT NULL DEFAULT 'active', -- active/completed/cancelled
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Incubation Monitoring
CREATE TABLE IF NOT EXISTS incubation_monitoring (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incubation_batch_id UUID NOT NULL REFERENCES incubation_batches(id) ON DELETE CASCADE,
  check_time          TIMESTAMPTZ NOT NULL DEFAULT now(),
  temperature         NUMERIC(5,2),
  humidity            NUMERIC(5,2),
  turn_status         BOOLEAN,
  co2_level           NUMERIC(6,2),
  notes               TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Hatchery Results
CREATE TABLE IF NOT EXISTS hatchery_results (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incubation_batch_id UUID NOT NULL REFERENCES incubation_batches(id) ON DELETE CASCADE,
  hatch_date          DATE NOT NULL,
  chicks_hatched      INTEGER NOT NULL,
  chicks_culls        INTEGER,
  unhatched_eggs      INTEGER,
  fertility_pct       NUMERIC(5,2), -- Calculated or manual override
  hatchability_pct    NUMERIC(5,2), -- Calculated or manual override
  notes               TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (incubation_batch_id)
);
