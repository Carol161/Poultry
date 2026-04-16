-- Inventory & Supply Chain Module (stock management, suppliers, POs, deliveries, quality inspections)
-- Apply after 009_broiler_processing.sql

-- -------------------------
-- Generic suppliers (feed module has feed_suppliers; this is for unified supply chain)
-- -------------------------
CREATE TABLE IF NOT EXISTS suppliers (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code            TEXT NOT NULL,
  name            TEXT NOT NULL,
  supplier_type   TEXT, -- feed/medication/equipment/supplies/general
  contact_info    JSONB NOT NULL DEFAULT '{}'::jsonb,
  address         TEXT,
  payment_terms   TEXT,
  status          TEXT NOT NULL DEFAULT 'active',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

CREATE INDEX IF NOT EXISTS idx_suppliers_tenant ON suppliers(tenant_id);

-- -------------------------
-- Stock locations (warehouses / stores)
-- -------------------------
CREATE TABLE IF NOT EXISTS stock_locations (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  farm_id         UUID REFERENCES farms(id) ON DELETE SET NULL,
  code            TEXT NOT NULL,
  name            TEXT NOT NULL,
  location_type   TEXT, -- warehouse/cold_store/silo/pharmacy
  status          TEXT NOT NULL DEFAULT 'active',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

CREATE INDEX IF NOT EXISTS idx_stock_locations_tenant ON stock_locations(tenant_id);

-- -------------------------
-- Stock items catalog (SKU, barcode, RFID)
-- -------------------------
CREATE TABLE IF NOT EXISTS stock_items (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id              UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  sku                   TEXT NOT NULL,
  barcode               TEXT,
  rfid_tag              TEXT,
  name                  TEXT NOT NULL,
  category              TEXT NOT NULL, -- feed/raw_material/medication/supplies/equipment/other
  unit                  TEXT NOT NULL DEFAULT 'unit',
  default_expiry_days   INTEGER,
  status                TEXT NOT NULL DEFAULT 'active',
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, sku)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_stock_items_barcode ON stock_items(tenant_id, barcode) WHERE barcode IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_stock_items_rfid ON stock_items(tenant_id, rfid_tag) WHERE rfid_tag IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_stock_items_tenant ON stock_items(tenant_id);

-- -------------------------
-- Stock balances (real-time inventory by location + item + lot)
-- -------------------------
CREATE TABLE IF NOT EXISTS stock_balances (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id     UUID NOT NULL REFERENCES stock_locations(id) ON DELETE CASCADE,
  stock_item_id   UUID NOT NULL REFERENCES stock_items(id) ON DELETE RESTRICT,
  lot_no          TEXT,
  barcode         TEXT,
  rfid_tag        TEXT,
  quantity        NUMERIC(14,4) NOT NULL DEFAULT 0,
  unit            TEXT NOT NULL DEFAULT 'unit',
  expiry_date     DATE,
  received_date   DATE,
  supplier_id     UUID REFERENCES suppliers(id) ON DELETE SET NULL,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_stock_balances_location ON stock_balances(location_id);
CREATE INDEX IF NOT EXISTS idx_stock_balances_item ON stock_balances(stock_item_id);
CREATE INDEX IF NOT EXISTS idx_stock_balances_expiry ON stock_balances(expiry_date) WHERE expiry_date IS NOT NULL;

-- -------------------------
-- Stock movements (audit trail)
-- -------------------------
CREATE TABLE IF NOT EXISTS stock_movements (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  location_id     UUID NOT NULL REFERENCES stock_locations(id) ON DELETE CASCADE,
  stock_item_id   UUID NOT NULL REFERENCES stock_items(id) ON DELETE RESTRICT,
  movement_type   TEXT NOT NULL, -- in/out/adjust/transfer
  quantity        NUMERIC(14,4) NOT NULL,
  balance_id      UUID REFERENCES stock_balances(id) ON DELETE SET NULL,
  reference_type  TEXT, -- purchase_order/delivery/adjustment/transfer
  reference_id    UUID,
  movement_date   DATE NOT NULL DEFAULT CURRENT_DATE,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_stock_movements_tenant ON stock_movements(tenant_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_location ON stock_movements(location_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_date ON stock_movements(movement_date);

-- -------------------------
-- Reorder rules (generic; feed has feed_reorder_rules)
-- -------------------------
CREATE TABLE IF NOT EXISTS stock_reorder_rules (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  location_id           UUID NOT NULL REFERENCES stock_locations(id) ON DELETE CASCADE,
  stock_item_id         UUID NOT NULL REFERENCES stock_items(id) ON DELETE CASCADE,
  min_quantity          NUMERIC(14,4) NOT NULL DEFAULT 0,
  reorder_point         NUMERIC(14,4) NOT NULL,
  reorder_quantity      NUMERIC(14,4),
  lead_time_days        INTEGER DEFAULT 3,
  preferred_supplier_id UUID REFERENCES suppliers(id) ON DELETE SET NULL,
  active                BOOLEAN NOT NULL DEFAULT TRUE,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_stock_reorder_rules_tenant ON stock_reorder_rules(tenant_id);
CREATE INDEX IF NOT EXISTS idx_stock_reorder_rules_location ON stock_reorder_rules(location_id);

-- -------------------------
-- Purchase orders
-- -------------------------
CREATE TABLE IF NOT EXISTS purchase_orders (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  supplier_id           UUID NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
  order_number          TEXT NOT NULL,
  status                TEXT NOT NULL DEFAULT 'draft', -- draft/sent/confirmed/partially_received/received/closed/cancelled
  order_date            DATE NOT NULL DEFAULT CURRENT_DATE,
  expected_delivery_date DATE,
  total_amount          NUMERIC(14,2),
  currency              TEXT NOT NULL DEFAULT 'USD',
  notes                 TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, order_number)
);

CREATE INDEX IF NOT EXISTS idx_purchase_orders_tenant ON purchase_orders(tenant_id);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_supplier ON purchase_orders(supplier_id);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_status ON purchase_orders(status);

CREATE TABLE IF NOT EXISTS purchase_order_lines (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_order_id UUID NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  stock_item_id     UUID NOT NULL REFERENCES stock_items(id) ON DELETE RESTRICT,
  quantity_ordered  NUMERIC(14,4) NOT NULL,
  quantity_received NUMERIC(14,4) NOT NULL DEFAULT 0,
  unit_price        NUMERIC(14,4),
  notes             TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_purchase_order_lines_po ON purchase_order_lines(purchase_order_id);

-- -------------------------
-- Deliveries (linked to PO or standalone)
-- -------------------------
CREATE TABLE IF NOT EXISTS deliveries (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id          UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  purchase_order_id  UUID REFERENCES purchase_orders(id) ON DELETE SET NULL,
  supplier_id        UUID REFERENCES suppliers(id) ON DELETE SET NULL,
  delivery_number    TEXT NOT NULL,
  delivery_date      DATE NOT NULL,
  status             TEXT NOT NULL DEFAULT 'expected', -- expected/in_transit/received/partial
  tracking_ref       TEXT,
  notes              TEXT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, delivery_number)
);

CREATE INDEX IF NOT EXISTS idx_deliveries_tenant ON deliveries(tenant_id);
CREATE INDEX IF NOT EXISTS idx_deliveries_po ON deliveries(purchase_order_id);
CREATE INDEX IF NOT EXISTS idx_deliveries_status ON deliveries(status);

CREATE TABLE IF NOT EXISTS delivery_lines (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_id            UUID NOT NULL REFERENCES deliveries(id) ON DELETE CASCADE,
  purchase_order_line_id UUID REFERENCES purchase_order_lines(id) ON DELETE SET NULL,
  stock_item_id         UUID NOT NULL REFERENCES stock_items(id) ON DELETE RESTRICT,
  quantity_expected     NUMERIC(14,4) NOT NULL,
  quantity_received     NUMERIC(14,4) NOT NULL DEFAULT 0,
  notes                 TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_delivery_lines_delivery ON delivery_lines(delivery_id);

-- -------------------------
-- Quality inspection logs (deliveries, POs, or stock receipts)
-- -------------------------
CREATE TABLE IF NOT EXISTS supply_quality_inspections (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  reference_type  TEXT NOT NULL, -- delivery/purchase_order/stock_receipt
  reference_id    UUID NOT NULL,
  inspection_date DATE NOT NULL,
  passed          BOOLEAN NOT NULL,
  results         JSONB NOT NULL DEFAULT '{}'::jsonb,
  inspector       TEXT,
  notes           TEXT,
  attachments     JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_supply_quality_inspections_tenant ON supply_quality_inspections(tenant_id);
CREATE INDEX IF NOT EXISTS idx_supply_quality_inspections_ref ON supply_quality_inspections(reference_type, reference_id);
