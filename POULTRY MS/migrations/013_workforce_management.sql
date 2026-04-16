-- Workforce Management Module (staff, shifts, attendance, performance, tasks, SOP, training, safety)
-- Apply after 012_financial_management.sql

-- -------------------------
-- Employee profiles
-- -------------------------
CREATE TABLE IF NOT EXISTS employees (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  employee_no     TEXT,
  first_name      TEXT NOT NULL,
  last_name       TEXT NOT NULL,
  phone           TEXT,
  email           TEXT,
  role            TEXT, -- manager/worker/vet/driver/etc
  hire_date       DATE,
  status          TEXT NOT NULL DEFAULT 'active', -- active/inactive/terminated
  emergency_contact JSONB NOT NULL DEFAULT '{}'::jsonb,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, employee_no)
);

CREATE INDEX IF NOT EXISTS idx_employees_tenant ON employees(tenant_id);
CREATE INDEX IF NOT EXISTS idx_employees_status ON employees(status);

-- -------------------------
-- Shift scheduling
-- -------------------------
CREATE TABLE IF NOT EXISTS shifts (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code            TEXT NOT NULL,
  name            TEXT NOT NULL,
  start_time      TIME NOT NULL,
  end_time        TIME NOT NULL,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

CREATE INDEX IF NOT EXISTS idx_shifts_tenant ON shifts(tenant_id);

CREATE TABLE IF NOT EXISTS shift_assignments (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  employee_id     UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  shift_id        UUID NOT NULL REFERENCES shifts(id) ON DELETE CASCADE,
  work_date       DATE NOT NULL,
  farm_id         UUID REFERENCES farms(id) ON DELETE SET NULL,
  site_id         UUID REFERENCES sites(id) ON DELETE SET NULL,
  house_id        UUID REFERENCES houses(id) ON DELETE SET NULL,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (employee_id, shift_id, work_date)
);

CREATE INDEX IF NOT EXISTS idx_shift_assignments_tenant ON shift_assignments(tenant_id);
CREATE INDEX IF NOT EXISTS idx_shift_assignments_employee ON shift_assignments(employee_id);
CREATE INDEX IF NOT EXISTS idx_shift_assignments_date ON shift_assignments(work_date);

-- -------------------------
-- Attendance tracking
-- -------------------------
CREATE TABLE IF NOT EXISTS attendance_records (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  employee_id     UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  work_date       DATE NOT NULL,
  check_in_ts     TIMESTAMPTZ,
  check_out_ts    TIMESTAMPTZ,
  status          TEXT NOT NULL DEFAULT 'present', -- present/absent/late/leave
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (employee_id, work_date)
);

CREATE INDEX IF NOT EXISTS idx_attendance_records_tenant ON attendance_records(tenant_id);
CREATE INDEX IF NOT EXISTS idx_attendance_records_employee ON attendance_records(employee_id);
CREATE INDEX IF NOT EXISTS idx_attendance_records_date ON attendance_records(work_date);

-- -------------------------
-- Performance evaluation
-- -------------------------
CREATE TABLE IF NOT EXISTS performance_reviews (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  employee_id     UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  review_date     DATE NOT NULL DEFAULT CURRENT_DATE,
  period_from     DATE,
  period_to       DATE,
  reviewer        TEXT,
  score           NUMERIC(6,2),
  summary         TEXT,
  strengths       TEXT,
  improvements    TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_performance_reviews_tenant ON performance_reviews(tenant_id);
CREATE INDEX IF NOT EXISTS idx_performance_reviews_employee ON performance_reviews(employee_id);

-- -------------------------
-- Task Management (daily work assignments)
-- -------------------------
CREATE TABLE IF NOT EXISTS tasks (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  title           TEXT NOT NULL,
  description     TEXT,
  task_type       TEXT, -- daily/sop/training/safety/maintenance/other
  priority        TEXT NOT NULL DEFAULT 'medium', -- low/medium/high/urgent
  status          TEXT NOT NULL DEFAULT 'open', -- open/in_progress/completed/cancelled
  due_date        DATE,
  farm_id         UUID REFERENCES farms(id) ON DELETE SET NULL,
  site_id         UUID REFERENCES sites(id) ON DELETE SET NULL,
  house_id        UUID REFERENCES houses(id) ON DELETE SET NULL,
  batch_id        UUID REFERENCES batches(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tasks_tenant ON tasks(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
CREATE INDEX IF NOT EXISTS idx_tasks_due ON tasks(due_date);
CREATE INDEX IF NOT EXISTS idx_tasks_batch ON tasks(batch_id);

CREATE TABLE IF NOT EXISTS task_assignments (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  task_id         UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  employee_id     UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  assigned_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at    TIMESTAMPTZ,
  status          TEXT NOT NULL DEFAULT 'assigned', -- assigned/acknowledged/completed
  notes           TEXT,
  UNIQUE (task_id, employee_id)
);

CREATE INDEX IF NOT EXISTS idx_task_assignments_tenant ON task_assignments(tenant_id);
CREATE INDEX IF NOT EXISTS idx_task_assignments_employee ON task_assignments(employee_id);

-- -------------------------
-- SOP compliance tracking
-- -------------------------
CREATE TABLE IF NOT EXISTS sops (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code            TEXT NOT NULL,
  name            TEXT NOT NULL,
  version         INTEGER NOT NULL DEFAULT 1,
  description     TEXT,
  active          BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code, version)
);

CREATE INDEX IF NOT EXISTS idx_sops_tenant ON sops(tenant_id);

CREATE TABLE IF NOT EXISTS sop_compliance_records (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  sop_id          UUID NOT NULL REFERENCES sops(id) ON DELETE CASCADE,
  employee_id     UUID REFERENCES employees(id) ON DELETE SET NULL,
  task_id         UUID REFERENCES tasks(id) ON DELETE SET NULL,
  compliance_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status          TEXT NOT NULL DEFAULT 'compliant', -- compliant/non_compliant/na
  evidence        JSONB NOT NULL DEFAULT '{}'::jsonb,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sop_compliance_tenant ON sop_compliance_records(tenant_id);
CREATE INDEX IF NOT EXISTS idx_sop_compliance_sop ON sop_compliance_records(sop_id);
CREATE INDEX IF NOT EXISTS idx_sop_compliance_employee ON sop_compliance_records(employee_id);

-- -------------------------
-- Training records
-- -------------------------
CREATE TABLE IF NOT EXISTS training_courses (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code            TEXT NOT NULL,
  name            TEXT NOT NULL,
  description     TEXT,
  validity_days   INTEGER, -- optional recert interval
  active          BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

CREATE INDEX IF NOT EXISTS idx_training_courses_tenant ON training_courses(tenant_id);

CREATE TABLE IF NOT EXISTS training_records (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  employee_id     UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  course_id       UUID NOT NULL REFERENCES training_courses(id) ON DELETE RESTRICT,
  completed_date  DATE NOT NULL DEFAULT CURRENT_DATE,
  expires_date    DATE,
  score           NUMERIC(6,2),
  certificate_ref TEXT,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (employee_id, course_id, completed_date)
);

CREATE INDEX IF NOT EXISTS idx_training_records_tenant ON training_records(tenant_id);
CREATE INDEX IF NOT EXISTS idx_training_records_employee ON training_records(employee_id);

-- -------------------------
-- Safety protocols (acknowledgements + incidents)
-- -------------------------
CREATE TABLE IF NOT EXISTS safety_protocols (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code            TEXT NOT NULL,
  name            TEXT NOT NULL,
  description     TEXT,
  version         INTEGER NOT NULL DEFAULT 1,
  active          BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code, version)
);

CREATE INDEX IF NOT EXISTS idx_safety_protocols_tenant ON safety_protocols(tenant_id);

CREATE TABLE IF NOT EXISTS safety_acknowledgements (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  protocol_id     UUID NOT NULL REFERENCES safety_protocols(id) ON DELETE CASCADE,
  employee_id     UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  acknowledged_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  notes           TEXT,
  UNIQUE (protocol_id, employee_id)
);

CREATE INDEX IF NOT EXISTS idx_safety_ack_tenant ON safety_acknowledgements(tenant_id);
CREATE INDEX IF NOT EXISTS idx_safety_ack_employee ON safety_acknowledgements(employee_id);

CREATE TABLE IF NOT EXISTS safety_incidents (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  incident_ts     TIMESTAMPTZ NOT NULL DEFAULT now(),
  severity        TEXT, -- low/medium/high/critical
  description     TEXT NOT NULL,
  employee_id     UUID REFERENCES employees(id) ON DELETE SET NULL,
  farm_id         UUID REFERENCES farms(id) ON DELETE SET NULL,
  site_id         UUID REFERENCES sites(id) ON DELETE SET NULL,
  house_id        UUID REFERENCES houses(id) ON DELETE SET NULL,
  actions_taken   TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_safety_incidents_tenant ON safety_incidents(tenant_id);
CREATE INDEX IF NOT EXISTS idx_safety_incidents_ts ON safety_incidents(incident_ts);

