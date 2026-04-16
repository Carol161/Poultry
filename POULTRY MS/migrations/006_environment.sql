-- Environmental Control Module (IoT sensors, setpoints, alarms, ventilation, lighting, climate automation, water)
-- Apply after 005_feed.sql

-- -------------------------
-- Environment metrics (temperature, humidity, ammonia, CO2, light, water, static pressure)
-- -------------------------
INSERT INTO metrics (code, name, unit) VALUES
  ('LUX', 'Light intensity', 'lux'),
  ('LIGHT_HOURS', 'Light duration', 'hours'),
  ('WATER_L', 'Water consumption', 'L'),
  ('WATER_L_PER_HOUR', 'Water flow rate', 'L/h'),
  ('STATIC_PRESSURE_PA', 'Static pressure', 'Pa')
ON CONFLICT (code) DO NOTHING;

-- -------------------------
-- IoT devices & sensors (gateways, controllers, per-metric sensors)
-- -------------------------
CREATE TABLE IF NOT EXISTS env_devices (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  house_id        UUID REFERENCES houses(id) ON DELETE SET NULL,
  name            TEXT NOT NULL,
  device_type     TEXT NOT NULL, -- gateway/controller/logger
  provider        TEXT,
  external_id     TEXT,
  status          TEXT NOT NULL DEFAULT 'active',
  meta            JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_env_devices_tenant ON env_devices(tenant_id);
CREATE INDEX IF NOT EXISTS idx_env_devices_house ON env_devices(house_id);

CREATE TABLE IF NOT EXISTS env_sensors (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id       UUID NOT NULL REFERENCES env_devices(id) ON DELETE CASCADE,
  house_id        UUID REFERENCES houses(id) ON DELETE SET NULL,
  metric_code     TEXT NOT NULL REFERENCES metrics(code) ON DELETE RESTRICT,
  name            TEXT,
  calibration_due DATE,
  meta            JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_env_sensors_device ON env_sensors(device_id);
CREATE INDEX IF NOT EXISTS idx_env_sensors_house ON env_sensors(house_id);
CREATE INDEX IF NOT EXISTS idx_env_sensors_metric ON env_sensors(metric_code);

-- -------------------------
-- Setpoint profiles (target ranges by bird type & age for climate control)
-- -------------------------
CREATE TABLE IF NOT EXISTS setpoint_profiles (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  bird_type     TEXT NOT NULL,
  age_day       INTEGER NOT NULL,
  metric_code   TEXT NOT NULL REFERENCES metrics(code) ON DELETE RESTRICT,
  min_value     NUMERIC(14,4),
  max_value     NUMERIC(14,4),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, bird_type, age_day, metric_code)
);

CREATE INDEX IF NOT EXISTS idx_setpoint_profiles_tenant ON setpoint_profiles(tenant_id);

-- -------------------------
-- Alarm rules (when metric out of range or threshold breached)
-- -------------------------
CREATE TABLE IF NOT EXISTS alarm_rules (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  scope_type      TEXT NOT NULL, -- house/site/farm
  scope_id        UUID NOT NULL,
  metric_code     TEXT NOT NULL REFERENCES metrics(code) ON DELETE RESTRICT,
  condition       JSONB NOT NULL, -- e.g. {"op":"gt","value":35} or {"op":"out_of_range","min":18,"max":28}
  severity        TEXT NOT NULL DEFAULT 'medium', -- low/medium/high/critical
  notify_roles    JSONB NOT NULL DEFAULT '[]'::jsonb,
  cooldown_minutes INTEGER NOT NULL DEFAULT 30,
  active          BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_alarm_rules_tenant ON alarm_rules(tenant_id);
CREATE INDEX IF NOT EXISTS idx_alarm_rules_scope ON alarm_rules(scope_type, scope_id);

-- -------------------------
-- Ventilation scheduling (min ventilation / fan stages by time of day)
-- -------------------------
CREATE TABLE IF NOT EXISTS ventilation_schedules (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  house_id        UUID REFERENCES houses(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  schedule        JSONB NOT NULL, -- [{time_start, time_end, min_fan_stage, min_vent_cfm, notes}, ...]
  active          BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ventilation_schedules_tenant ON ventilation_schedules(tenant_id);
CREATE INDEX IF NOT EXISTS idx_ventilation_schedules_house ON ventilation_schedules(house_id);

-- -------------------------
-- Lighting program management (photoperiod by age or time)
-- -------------------------
CREATE TABLE IF NOT EXISTS lighting_programs (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  bird_type       TEXT,
  program         JSONB NOT NULL, -- [{age_day_from, age_day_to, on_hour, off_hour, lux_target, duration_hours}, ...]
  active          BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lighting_programs_tenant ON lighting_programs(tenant_id);

CREATE TABLE IF NOT EXISTS house_lighting_assignments (
  house_id              UUID NOT NULL REFERENCES houses(id) ON DELETE CASCADE,
  lighting_program_id   UUID NOT NULL REFERENCES lighting_programs(id) ON DELETE CASCADE,
  effective_from        DATE NOT NULL DEFAULT CURRENT_DATE,
  PRIMARY KEY (house_id, lighting_program_id)
);

-- -------------------------
-- Climate control automation (if metric then action)
-- -------------------------
CREATE TABLE IF NOT EXISTS climate_control_rules (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  house_id          UUID REFERENCES houses(id) ON DELETE CASCADE,
  priority           INTEGER NOT NULL DEFAULT 0,
  condition_metric   TEXT NOT NULL REFERENCES metrics(code) ON DELETE RESTRICT,
  condition_op       TEXT NOT NULL, -- gt/gte/lt/lte/eq/out_of_range
  condition_value    NUMERIC(14,4),
  condition_value_2  NUMERIC(14,4), -- for out_of_range max
  action_type        TEXT NOT NULL, -- set_fan_stage/set_heater/set_curtain/set_cooling_pad
  action_value       JSONB NOT NULL, -- e.g. {"fan_stage":2} or {"target_temp":24}
  active             BOOLEAN NOT NULL DEFAULT TRUE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_climate_control_rules_tenant ON climate_control_rules(tenant_id);
CREATE INDEX IF NOT EXISTS idx_climate_control_rules_house ON climate_control_rules(house_id);

-- -------------------------
-- Water flow monitoring (thresholds & alerts)
-- -------------------------
CREATE TABLE IF NOT EXISTS water_flow_thresholds (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  house_id          UUID NOT NULL REFERENCES houses(id) ON DELETE CASCADE,
  min_flow_per_hour NUMERIC(14,4),
  alert_if_below    BOOLEAN NOT NULL DEFAULT TRUE,
  notes             TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (house_id)
);

CREATE INDEX IF NOT EXISTS idx_water_flow_thresholds_house ON water_flow_thresholds(house_id);
