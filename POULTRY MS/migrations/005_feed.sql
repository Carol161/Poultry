-- Feed Management Module (inventory, formulations, suppliers, QC, consumption analytics)
-- Apply after 004_health_vet.sql

-- -------------------------
-- Supplier management
-- -------------------------
CREATE TABLE IF NOT EXISTS feed_suppliers (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code            TEXT,
  name            TEXT NOT NULL,
  contact_info    JSONB NOT NULL DEFAULT '{}'::jsonb,
  address         TEXT,
  payment_terms   TEXT,
  notes           TEXT,
  status          TEXT NOT NULL DEFAULT 'active',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

CREATE INDEX IF NOT EXISTS idx_feed_suppliers_tenant ON feed_suppliers(tenant_id);

-- -------------------------
-- Raw material tracking
-- -------------------------
CREATE TABLE IF NOT EXISTS raw_materials (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code              TEXT NOT NULL,
  name              TEXT NOT NULL,
  category          TEXT NOT NULL, -- grain/protein/additive/mineral/vitamin/other
  unit              TEXT NOT NULL DEFAULT 'kg',
  default_unit_cost NUMERIC(14,4),
  specs             JSONB NOT NULL DEFAULT '{}'::jsonb,
  active            BOOLEAN NOT NULL DEFAULT TRUE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

CREATE INDEX IF NOT EXISTS idx_raw_materials_tenant ON raw_materials(tenant_id);

-- -------------------------
-- Feed formulation recipes
-- -------------------------
CREATE TABLE IF NOT EXISTS feed_formulations (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code        TEXT NOT NULL,
  name        TEXT NOT NULL,
  description TEXT,
  version     INTEGER NOT NULL DEFAULT 1,
  status      TEXT NOT NULL DEFAULT 'draft', -- draft/active/archived
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code, version)
);

CREATE TABLE IF NOT EXISTS feed_formulation_ingredients (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  formulation_id       UUID NOT NULL REFERENCES feed_formulations(id) ON DELETE CASCADE,
  raw_material_id     UUID NOT NULL REFERENCES raw_materials(id) ON DELETE RESTRICT,
  quantity_per_tonne  NUMERIC(14,4) NOT NULL, -- kg per tonne of feed
  unit                TEXT NOT NULL DEFAULT 'kg',
  percentage          NUMERIC(8,4), -- optional, for display
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (formulation_id, raw_material_id)
);

CREATE INDEX IF NOT EXISTS idx_feed_formulation_ingredients_form ON feed_formulation_ingredients(formulation_id);

-- Feed products (finished feed linked to formulation)
CREATE TABLE IF NOT EXISTS feed_products (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  formulation_id    UUID REFERENCES feed_formulations(id) ON DELETE SET NULL,
  code              TEXT NOT NULL,
  name              TEXT NOT NULL,
  feed_type         TEXT NOT NULL, -- starter/grower/finisher/layer_mash/breeder/etc
  species           TEXT, -- chicken/turkey
  bird_type         TEXT, -- broiler/layer/breeder
  age_min_days      INTEGER,
  age_max_days      INTEGER,
  unit              TEXT NOT NULL DEFAULT 'kg',
  default_unit_cost NUMERIC(14,4),
  active            BOOLEAN NOT NULL DEFAULT TRUE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

CREATE INDEX IF NOT EXISTS idx_feed_products_tenant ON feed_products(tenant_id);
CREATE INDEX IF NOT EXISTS idx_feed_products_formulation ON feed_products(formulation_id);

-- -------------------------
-- Feed storage locations
-- -------------------------
CREATE TABLE IF NOT EXISTS feed_storage_locations (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  farm_id         UUID REFERENCES farms(id) ON DELETE SET NULL,
  site_id         UUID REFERENCES sites(id) ON DELETE SET NULL,
  name            TEXT NOT NULL,
  location_type   TEXT NOT NULL, -- silo/warehouse
  capacity_kg     NUMERIC(14,4),
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_feed_storage_locations_tenant ON feed_storage_locations(tenant_id);
CREATE INDEX IF NOT EXISTS idx_feed_storage_locations_farm ON feed_storage_locations(farm_id);

-- -------------------------
-- Raw material inventory
-- -------------------------
CREATE TABLE IF NOT EXISTS raw_material_inventory (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id     UUID NOT NULL REFERENCES feed_storage_locations(id) ON DELETE CASCADE,
  raw_material_id UUID NOT NULL REFERENCES raw_materials(id) ON DELETE RESTRICT,
  lot_no          TEXT,
  quantity        NUMERIC(14,4) NOT NULL DEFAULT 0,
  unit            TEXT NOT NULL DEFAULT 'kg',
  received_date   DATE,
  expiry_date     DATE,
  unit_cost       NUMERIC(14,4),
  supplier_id     UUID REFERENCES feed_suppliers(id) ON DELETE SET NULL,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_raw_material_inventory_location ON raw_material_inventory(location_id);
CREATE INDEX IF NOT EXISTS idx_raw_material_inventory_material ON raw_material_inventory(raw_material_id);
CREATE INDEX IF NOT EXISTS idx_raw_material_inventory_expiry ON raw_material_inventory(expiry_date);

-- -------------------------
-- Finished feed inventory
-- -------------------------
CREATE TABLE IF NOT EXISTS feed_inventory (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id     UUID NOT NULL REFERENCES feed_storage_locations(id) ON DELETE CASCADE,
  feed_product_id UUID NOT NULL REFERENCES feed_products(id) ON DELETE RESTRICT,
  lot_no          TEXT,
  quantity_kg     NUMERIC(14,4) NOT NULL DEFAULT 0,
  received_date   DATE,
  expiry_date     DATE,
  unit_cost       NUMERIC(14,4),
  supplier_id     UUID REFERENCES feed_suppliers(id) ON DELETE SET NULL,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_feed_inventory_location ON feed_inventory(location_id);
CREATE INDEX IF NOT EXISTS idx_feed_inventory_product ON feed_inventory(feed_product_id);
CREATE INDEX IF NOT EXISTS idx_feed_inventory_expiry ON feed_inventory(expiry_date);

-- -------------------------
-- Batch quality control (raw material & feed batches)
-- -------------------------
CREATE TABLE IF NOT EXISTS feed_qc_records (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  record_type     TEXT NOT NULL, -- raw_material_batch / feed_batch
  reference_type  TEXT NOT NULL, -- raw_material_inventory / feed_inventory / batch_feed_delivery
  reference_id    UUID NOT NULL,
  lot_no          TEXT,
  qc_date         DATE NOT NULL,
  passed          BOOLEAN NOT NULL,
  results         JSONB NOT NULL DEFAULT '{}'::jsonb,
  tested_by       TEXT,
  notes           TEXT,
  attachments     JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_feed_qc_records_tenant ON feed_qc_records(tenant_id);
CREATE INDEX IF NOT EXISTS idx_feed_qc_records_reference ON feed_qc_records(reference_type, reference_id);
CREATE INDEX IF NOT EXISTS idx_feed_qc_records_date ON feed_qc_records(qc_date);

-- -------------------------
-- Link existing feed tables to feed module
-- -------------------------
ALTER TABLE batch_feed_deliveries
  ADD COLUMN IF NOT EXISTS feed_product_id UUID REFERENCES feed_products(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS feed_supplier_id UUID REFERENCES feed_suppliers(id) ON DELETE SET NULL;

ALTER TABLE batch_feed_consumption
  ADD COLUMN IF NOT EXISTS feed_product_id UUID REFERENCES feed_products(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_batch_feed_deliveries_product ON batch_feed_deliveries(feed_product_id);
CREATE INDEX IF NOT EXISTS idx_batch_feed_deliveries_supplier ON batch_feed_deliveries(feed_supplier_id);
CREATE INDEX IF NOT EXISTS idx_batch_feed_consumption_product ON batch_feed_consumption(feed_product_id);

-- -------------------------
-- Consumption analytics: reorder rules (automatic feed ordering)
-- -------------------------
CREATE TABLE IF NOT EXISTS feed_reorder_rules (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  location_id          UUID NOT NULL REFERENCES feed_storage_locations(id) ON DELETE CASCADE,
  feed_product_id      UUID REFERENCES feed_products(id) ON DELETE SET NULL,
  min_stock_kg         NUMERIC(14,4) NOT NULL,
  reorder_point_kg     NUMERIC(14,4) NOT NULL,
  reorder_quantity_kg  NUMERIC(14,4),
  lead_time_days       INTEGER DEFAULT 3,
  preferred_supplier_id UUID REFERENCES feed_suppliers(id) ON DELETE SET NULL,
  active               BOOLEAN NOT NULL DEFAULT TRUE,
  notes                TEXT,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_feed_reorder_rules_tenant ON feed_reorder_rules(tenant_id);
CREATE INDEX IF NOT EXISTS idx_feed_reorder_rules_location ON feed_reorder_rules(location_id);

-- -------------------------
-- Cost & FCR: summary view per batch (consumption + cost from deliveries)
-- -------------------------
CREATE OR REPLACE VIEW v_batch_feed_cost AS
SELECT
  b.id AS batch_id,
  b.code AS batch_code,
  b.placement_date,
  b.initial_headcount,
  COALESCE(del.delivered_kg, 0) AS total_delivered_kg,
  COALESCE(del.total_cost, 0) AS total_delivery_cost,
  COALESCE(cons.consumed_kg, 0) AS total_consumed_kg,
  CASE
    WHEN COALESCE(cons.consumed_kg, 0) > 0 AND COALESCE(del.total_cost, 0) > 0
    THEN COALESCE(del.total_cost, 0) / NULLIF(cons.consumed_kg, 0)
    ELSE NULL
  END AS avg_cost_per_kg_consumed
FROM batches b
LEFT JOIN (
  SELECT
    batch_id,
    SUM(quantity_kg) AS delivered_kg,
    SUM(quantity_kg * COALESCE(unit_cost, 0)) AS total_cost
  FROM batch_feed_deliveries
  GROUP BY batch_id
) del ON del.batch_id = b.id
LEFT JOIN (
  SELECT
    batch_id,
    SUM(consumed_kg) AS consumed_kg
  FROM batch_feed_consumption
  GROUP BY batch_id
) cons ON cons.batch_id = b.id;

-- FCR is computed as: total_consumed_kg / total_live_weight_kg
-- Total live weight comes from batch_movements (depletion) or batch_weight_samples (current).
-- Optional: materialized view or table updated by job; here we leave FCR to API using this view + movements/weights.
