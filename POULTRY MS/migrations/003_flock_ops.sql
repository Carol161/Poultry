-- Flock operational tables (vaccination, medication, feed, movements/depletion)
-- Apply after 002_flock.sql

-- Reference lists (optional but useful)
CREATE TABLE IF NOT EXISTS vaccines (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  manufacturer TEXT,
  notes       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (name)
);

CREATE TABLE IF NOT EXISTS medicines (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  category    TEXT, -- antibiotic/vitamin/coccidiostat/etc
  notes       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (name)
);

-- Vaccination / medication administration records
CREATE TABLE IF NOT EXISTS batch_health_treatments (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id        UUID NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  treatment_type  TEXT NOT NULL, -- vaccination/medication/vitamin
  vaccine_id      UUID REFERENCES vaccines(id) ON DELETE SET NULL,
  medicine_id     UUID REFERENCES medicines(id) ON DELETE SET NULL,
  method          TEXT, -- drinking_water/spray/injection/feed
  dose            TEXT, -- keep flexible (e.g. "1 dose/bird", "0.5ml/L")
  start_date      DATE NOT NULL,
  end_date        DATE,
  withdrawal_end_date DATE, -- for processing readiness
  performed_by    TEXT,
  notes           TEXT,
  attachments     JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_batch_health_treatments_batch ON batch_health_treatments(batch_id);
CREATE INDEX IF NOT EXISTS idx_batch_health_treatments_dates ON batch_health_treatments(start_date, end_date);

-- Feed deliveries to house/batch (supports later feed module)
CREATE TABLE IF NOT EXISTS batch_feed_deliveries (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id        UUID NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  delivery_date   DATE NOT NULL,
  feed_type       TEXT, -- starter/grower/finisher/layer mash etc
  supplier        TEXT,
  batch_no        TEXT,
  quantity_kg     NUMERIC(14,4) NOT NULL,
  unit_cost       NUMERIC(14,4),
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_batch_feed_deliveries_batch ON batch_feed_deliveries(batch_id);
CREATE INDEX IF NOT EXISTS idx_batch_feed_deliveries_date ON batch_feed_deliveries(delivery_date);

-- Feed consumption records (daily/shift)
CREATE TABLE IF NOT EXISTS batch_feed_consumption (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id        UUID NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  record_date     DATE NOT NULL,
  feed_type       TEXT,
  consumed_kg     NUMERIC(14,4) NOT NULL,
  method          TEXT, -- estimated/manual_meter/silo_delta
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (batch_id, record_date, feed_type)
);

-- Bird movements: transfer between houses, thinning/depletion, mortality disposal summary
CREATE TABLE IF NOT EXISTS batch_movements (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id        UUID NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  movement_date   DATE NOT NULL,
  movement_type   TEXT NOT NULL, -- transfer_in/transfer_out/thinning/depletion
  from_house_id   UUID REFERENCES houses(id) ON DELETE SET NULL,
  to_house_id     UUID REFERENCES houses(id) ON DELETE SET NULL,
  quantity_heads  INTEGER NOT NULL,
  avg_weight_g    NUMERIC(14,4),
  destination     TEXT, -- processor/market/another farm
  reason          TEXT,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_batch_movements_batch ON batch_movements(batch_id);
CREATE INDEX IF NOT EXISTS idx_batch_movements_date ON batch_movements(movement_date);

-- Mortality disposal / rendering / incineration (audit + biosecurity)
CREATE TABLE IF NOT EXISTS batch_mortality_disposal (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id        UUID NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  record_date     DATE NOT NULL,
  method          TEXT NOT NULL, -- incineration/burial/renderer/compost
  quantity_heads  INTEGER NOT NULL,
  handled_by      TEXT,
  notes           TEXT,
  attachments     JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (batch_id, record_date, method)
);

