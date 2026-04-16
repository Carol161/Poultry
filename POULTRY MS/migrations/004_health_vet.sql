-- Health & Veterinary Module (symptoms, cases, post-mortems, vaccination scheduler, inventory, withdrawals)
-- Apply after 003_flock_ops.sql

-- -------------------------
-- Withdrawal settings
-- -------------------------
ALTER TABLE vaccines
  ADD COLUMN IF NOT EXISTS withdrawal_days_meat INTEGER,
  ADD COLUMN IF NOT EXISTS withdrawal_days_eggs INTEGER;

ALTER TABLE medicines
  ADD COLUMN IF NOT EXISTS withdrawal_days_meat INTEGER,
  ADD COLUMN IF NOT EXISTS withdrawal_days_eggs INTEGER;

-- -------------------------
-- Vets & consultations
-- -------------------------
CREATE TABLE IF NOT EXISTS vets (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  registration_no TEXT,
  contact_info    JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vets_tenant ON vets(tenant_id);

CREATE TABLE IF NOT EXISTS vet_consultations (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  health_case_id  UUID,
  batch_id        UUID REFERENCES batches(id) ON DELETE SET NULL,
  house_id        UUID REFERENCES houses(id) ON DELETE SET NULL,
  consulted_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  vet_id          UUID REFERENCES vets(id) ON DELETE SET NULL,
  channel         TEXT, -- onsite/call/video/chat
  recommendations TEXT,
  follow_up_date  DATE,
  attachments     JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vet_consultations_tenant ON vet_consultations(tenant_id);
CREATE INDEX IF NOT EXISTS idx_vet_consultations_batch ON vet_consultations(batch_id);

-- -------------------------
-- Symptom checker & diagnostics (rule-based)
-- -------------------------
CREATE TABLE IF NOT EXISTS health_symptoms (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    UUID REFERENCES tenants(id) ON DELETE CASCADE,
  code         TEXT NOT NULL,
  name         TEXT NOT NULL,
  species      TEXT, -- chicken/turkey/etc
  description  TEXT,
  severity     TEXT, -- low/medium/high/critical (kept flexible)
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS health_conditions (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    UUID REFERENCES tenants(id) ON DELETE CASCADE,
  code         TEXT NOT NULL,
  name         TEXT NOT NULL,
  species      TEXT,
  description  TEXT,
  risk_level   TEXT, -- low/medium/high/critical
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS health_symptom_conditions (
  symptom_id   UUID NOT NULL REFERENCES health_symptoms(id) ON DELETE CASCADE,
  condition_id UUID NOT NULL REFERENCES health_conditions(id) ON DELETE CASCADE,
  weight       NUMERIC(10,4) NOT NULL DEFAULT 1,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (symptom_id, condition_id)
);

-- Field symptom observations (manual, later IoT rules can augment)
CREATE TABLE IF NOT EXISTS health_observations (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id         UUID NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  house_id         UUID REFERENCES houses(id) ON DELETE SET NULL,
  record_date      DATE NOT NULL,
  reported_by      TEXT,
  symptoms         JSONB NOT NULL DEFAULT '[]'::jsonb, -- [{symptom_code, severity, note}, ...]
  notes            TEXT,
  suggested        JSONB NOT NULL DEFAULT '[]'::jsonb, -- [{condition_code, score}, ...]
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_health_observations_batch ON health_observations(batch_id);
CREATE INDEX IF NOT EXISTS idx_health_observations_date ON health_observations(record_date);

-- -------------------------
-- Disease cases & outbreak alerts
-- -------------------------
CREATE TABLE IF NOT EXISTS health_cases (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id                 UUID NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  house_id                 UUID REFERENCES houses(id) ON DELETE SET NULL,
  opened_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
  status                   TEXT NOT NULL DEFAULT 'open', -- open/in_review/contained/closed/cancelled
  suspected_condition_id   UUID REFERENCES health_conditions(id) ON DELETE SET NULL,
  confirmed_condition_id   UUID REFERENCES health_conditions(id) ON DELETE SET NULL,
  severity                 TEXT, -- low/medium/high/critical
  notes                    TEXT,
  closed_at                TIMESTAMPTZ,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_health_cases_batch ON health_cases(batch_id);
CREATE INDEX IF NOT EXISTS idx_health_cases_status ON health_cases(status);

-- Link consultations to cases (now that health_cases exists)
ALTER TABLE vet_consultations
  ADD CONSTRAINT IF NOT EXISTS fk_vet_consultations_case
  FOREIGN KEY (health_case_id) REFERENCES health_cases(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS health_case_alerts (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  health_case_id UUID NOT NULL REFERENCES health_cases(id) ON DELETE CASCADE,
  triggered_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  alert_type     TEXT NOT NULL, -- mortality_spike/symptom_cluster/proximity/etc
  rule_id        TEXT,
  details        JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_health_case_alerts_case ON health_case_alerts(health_case_id);

-- -------------------------
-- Mortality cause analysis & post-mortems
-- -------------------------
CREATE TABLE IF NOT EXISTS mortality_analysis (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id           UUID NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  record_date        DATE NOT NULL,
  total_mortality    INTEGER NOT NULL,
  sampled_birds      INTEGER,
  primary_cause      TEXT,
  secondary_causes   JSONB NOT NULL DEFAULT '[]'::jsonb,
  vet_id             UUID REFERENCES vets(id) ON DELETE SET NULL,
  notes              TEXT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (batch_id, record_date)
);

CREATE TABLE IF NOT EXISTS post_mortem_records (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id         UUID NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  house_id         UUID REFERENCES houses(id) ON DELETE SET NULL,
  health_case_id   UUID REFERENCES health_cases(id) ON DELETE SET NULL,
  record_date      DATE NOT NULL,
  bird_count       INTEGER,
  gross_lesions    JSONB NOT NULL DEFAULT '{}'::jsonb,
  lab_tests        JSONB NOT NULL DEFAULT '{}'::jsonb,
  diagnosis        TEXT,
  vet_id           UUID REFERENCES vets(id) ON DELETE SET NULL,
  attachments      JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_post_mortem_batch ON post_mortem_records(batch_id);
CREATE INDEX IF NOT EXISTS idx_post_mortem_case ON post_mortem_records(health_case_id);

-- -------------------------
-- Vaccination scheduler
-- -------------------------
CREATE TABLE IF NOT EXISTS vaccination_programs (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  species     TEXT,
  bird_type   TEXT NOT NULL, -- broiler/layer/breeder
  breed_id    UUID REFERENCES breeds(id) ON DELETE SET NULL,
  name        TEXT NOT NULL,
  active      BOOLEAN NOT NULL DEFAULT TRUE,
  notes       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, name)
);

CREATE TABLE IF NOT EXISTS vaccination_program_steps (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id  UUID NOT NULL REFERENCES vaccination_programs(id) ON DELETE CASCADE,
  day_from_set INTEGER NOT NULL, -- relative to placement day (0 = placement day)
  day_to_set   INTEGER, -- optional window end
  vaccine_id   UUID REFERENCES vaccines(id) ON DELETE SET NULL,
  route        TEXT, -- drinking_water/spray/injection/feed
  dose         TEXT,
  mandatory    BOOLEAN NOT NULL DEFAULT TRUE,
  notes        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vaccination_program_steps_program ON vaccination_program_steps(program_id);

CREATE TABLE IF NOT EXISTS batch_vaccination_assignments (
  batch_id      UUID PRIMARY KEY REFERENCES batches(id) ON DELETE CASCADE,
  program_id    UUID NOT NULL REFERENCES vaccination_programs(id) ON DELETE RESTRICT,
  assigned_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Task instances derived from program steps (manual-first: can be inserted by app logic)
CREATE TABLE IF NOT EXISTS treatment_tasks (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id               UUID NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  program_step_id        UUID REFERENCES vaccination_program_steps(id) ON DELETE SET NULL,
  due_date               DATE NOT NULL,
  status                 TEXT NOT NULL DEFAULT 'due', -- due/completed/skipped/cancelled
  completed_treatment_id UUID REFERENCES batch_health_treatments(id) ON DELETE SET NULL,
  notes                  TEXT,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (batch_id, program_step_id)
);

CREATE INDEX IF NOT EXISTS idx_treatment_tasks_batch ON treatment_tasks(batch_id);
CREATE INDEX IF NOT EXISTS idx_treatment_tasks_due ON treatment_tasks(due_date);

-- -------------------------
-- Medication inventory (tenant-level)
-- -------------------------
CREATE TABLE IF NOT EXISTS inventory_locations (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  location_type TEXT, -- farm_store/central/pharmacy
  meta        JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, name)
);

CREATE TABLE IF NOT EXISTS inventory_items (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id   UUID NOT NULL REFERENCES inventory_locations(id) ON DELETE CASCADE,
  medicine_id   UUID REFERENCES medicines(id) ON DELETE SET NULL,
  vaccine_id    UUID REFERENCES vaccines(id) ON DELETE SET NULL,
  lot_no        TEXT,
  expiry_date   DATE,
  quantity      NUMERIC(14,4) NOT NULL DEFAULT 0,
  unit          TEXT NOT NULL, -- ml, dose, vial, kg, etc
  meta          JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inventory_items_location ON inventory_items(location_id);
CREATE INDEX IF NOT EXISTS idx_inventory_items_expiry ON inventory_items(expiry_date);

CREATE TABLE IF NOT EXISTS inventory_movements (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id       UUID NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
  movement_type TEXT NOT NULL, -- purchase/issue/return/adjustment/disposal
  quantity      NUMERIC(14,4) NOT NULL,
  movement_date DATE NOT NULL,
  reference_type TEXT, -- batch_treatment/purchase_order/etc
  reference_id  UUID,
  notes         TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inventory_movements_item ON inventory_movements(item_id);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_date ON inventory_movements(movement_date);

