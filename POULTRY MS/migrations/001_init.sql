-- Baseline schema (manual-first, IoT-ready)
-- Apply with: psql $DATABASE_URL -f migrations/001_init.sql

-- Needed for gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$ BEGIN
  CREATE TYPE scope_type AS ENUM ('tenant','farm','site','house');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE record_status AS ENUM ('active','inactive','draft','archived');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE approval_status AS ENUM ('draft','submitted','approved','rejected','expired');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE compliance_status AS ENUM ('compliant','due','overdue','noncompliant','not_applicable');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE observation_source AS ENUM ('manual','iot');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE severity_level AS ENUM ('low','medium','high','critical');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE incident_status AS ENUM ('open','in_review','contained','closed','cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE maintenance_type AS ENUM ('preventive','corrective','calibration','inspection');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS tenants (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            TEXT NOT NULL,
  status          record_status NOT NULL DEFAULT 'active',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  full_name       TEXT NOT NULL,
  phone           TEXT,
  email           TEXT,
  status          record_status NOT NULL DEFAULT 'active',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, email)
);

CREATE TABLE IF NOT EXISTS roles (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, name)
);

CREATE TABLE IF NOT EXISTS user_roles (
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id         UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, role_id)
);

CREATE TABLE IF NOT EXISTS scope_permissions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scope           scope_type NOT NULL,
  scope_id        UUID NOT NULL,
  permission_set  JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_scope_permissions_user ON scope_permissions(user_id);
CREATE INDEX IF NOT EXISTS idx_scope_permissions_scope ON scope_permissions(scope, scope_id);

CREATE TABLE IF NOT EXISTS farms (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code            TEXT,
  name            TEXT NOT NULL,
  farm_type       TEXT NOT NULL,
  status          record_status NOT NULL DEFAULT 'active',
  address         TEXT,
  timezone        TEXT NOT NULL DEFAULT 'UTC',
  geo_boundary    JSONB,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

CREATE INDEX IF NOT EXISTS idx_farms_tenant ON farms(tenant_id);

CREATE TABLE IF NOT EXISTS sites (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id         UUID NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  geo_point       JSONB,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sites_farm ON sites(farm_id);

CREATE TABLE IF NOT EXISTS houses (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id         UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  code            TEXT NOT NULL,
  house_type      TEXT NOT NULL,
  status          record_status NOT NULL DEFAULT 'active',
  area_m2         NUMERIC(12,2),
  length_m        NUMERIC(12,2),
  width_m         NUMERIC(12,2),
  height_m        NUMERIC(12,2),
  orientation     TEXT,
  geo_point       JSONB,
  specs           JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (site_id, code)
);

CREATE INDEX IF NOT EXISTS idx_houses_site ON houses(site_id);

CREATE TABLE IF NOT EXISTS metrics (
  code            TEXT PRIMARY KEY,
  name            TEXT NOT NULL,
  unit            TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS observations (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  house_id        UUID NOT NULL REFERENCES houses(id) ON DELETE CASCADE,
  ts              TIMESTAMPTZ NOT NULL,
  metric_code     TEXT NOT NULL REFERENCES metrics(code) ON DELETE RESTRICT,
  value           NUMERIC(14,4) NOT NULL,
  unit            TEXT NOT NULL,
  source          observation_source NOT NULL DEFAULT 'manual',
  quality_flag    TEXT,
  notes           TEXT,
  recorded_by     UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_observations_house_ts ON observations(house_id, ts DESC);
CREATE INDEX IF NOT EXISTS idx_observations_metric ON observations(metric_code);

-- Idempotency & sync audit (mobile)
CREATE TABLE IF NOT EXISTS idempotency_keys (
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  mutation_id     UUID NOT NULL,
  entity_type     TEXT NOT NULL,
  operation       TEXT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, mutation_id)
);

CREATE TABLE IF NOT EXISTS mutation_log (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  mutation_id     UUID NOT NULL,
  entity_type     TEXT NOT NULL,
  operation       TEXT NOT NULL,
  payload         JSONB NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

