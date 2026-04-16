-- Financial Management Module (cost accounting, revenue management, P&L, ROI, forecasting)
-- Apply after 011_sales_distribution.sql

-- -------------------------
-- Expense tracking (direct/indirect)
-- -------------------------
CREATE TABLE IF NOT EXISTS financial_expenses (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  expense_date    DATE NOT NULL DEFAULT CURRENT_DATE,
  category        TEXT NOT NULL, -- feed/medication/utilities/maintenance/transport/admin/other
  amount          NUMERIC(14,2) NOT NULL,
  currency        TEXT NOT NULL DEFAULT 'USD',
  supplier_id     UUID REFERENCES suppliers(id) ON DELETE SET NULL,
  stock_item_id   UUID REFERENCES stock_items(id) ON DELETE SET NULL,
  batch_id        UUID REFERENCES batches(id) ON DELETE SET NULL,
  farm_id         UUID REFERENCES farms(id) ON DELETE SET NULL,
  site_id         UUID REFERENCES sites(id) ON DELETE SET NULL,
  house_id        UUID REFERENCES houses(id) ON DELETE SET NULL,
  reference       TEXT,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_financial_expenses_tenant ON financial_expenses(tenant_id);
CREATE INDEX IF NOT EXISTS idx_financial_expenses_batch ON financial_expenses(batch_id);
CREATE INDEX IF NOT EXISTS idx_financial_expenses_date ON financial_expenses(expense_date);

-- -------------------------
-- Production cost calculation (manual overrides / additional costs per batch)
-- -------------------------
CREATE TABLE IF NOT EXISTS batch_cost_adjustments (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  batch_id        UUID NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  cost_type       TEXT NOT NULL, -- chicks/hatchery/processing/transport/overhead/other
  amount          NUMERIC(14,2) NOT NULL,
  currency        TEXT NOT NULL DEFAULT 'USD',
  effective_date  DATE NOT NULL DEFAULT CURRENT_DATE,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_batch_cost_adjustments_tenant ON batch_cost_adjustments(tenant_id);
CREATE INDEX IF NOT EXISTS idx_batch_cost_adjustments_batch ON batch_cost_adjustments(batch_id);

-- -------------------------
-- Depreciation schedules
-- -------------------------
CREATE TABLE IF NOT EXISTS depreciation_assets (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code                TEXT NOT NULL,
  name                TEXT NOT NULL,
  asset_type          TEXT, -- building/equipment/vehicle/other
  purchase_date       DATE NOT NULL,
  purchase_cost       NUMERIC(14,2) NOT NULL,
  salvage_value       NUMERIC(14,2) NOT NULL DEFAULT 0,
  useful_life_months  INTEGER NOT NULL,
  depreciation_method TEXT NOT NULL DEFAULT 'straight_line', -- straight_line
  status              TEXT NOT NULL DEFAULT 'active',
  notes               TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

CREATE INDEX IF NOT EXISTS idx_depreciation_assets_tenant ON depreciation_assets(tenant_id);

CREATE TABLE IF NOT EXISTS depreciation_entries (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id        UUID NOT NULL REFERENCES depreciation_assets(id) ON DELETE CASCADE,
  period_date     DATE NOT NULL, -- typically first day of month
  amount          NUMERIC(14,2) NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (asset_id, period_date)
);

CREATE INDEX IF NOT EXISTS idx_depreciation_entries_asset ON depreciation_entries(asset_id);
CREATE INDEX IF NOT EXISTS idx_depreciation_entries_period ON depreciation_entries(period_date);

-- Optional: allocate depreciation entries to batches/cost centers
CREATE TABLE IF NOT EXISTS depreciation_allocations (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  depreciation_entry_id UUID NOT NULL REFERENCES depreciation_entries(id) ON DELETE CASCADE,
  batch_id              UUID REFERENCES batches(id) ON DELETE SET NULL,
  farm_id               UUID REFERENCES farms(id) ON DELETE SET NULL,
  site_id               UUID REFERENCES sites(id) ON DELETE SET NULL,
  house_id              UUID REFERENCES houses(id) ON DELETE SET NULL,
  amount                NUMERIC(14,2) NOT NULL,
  notes                 TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_depreciation_allocations_tenant ON depreciation_allocations(tenant_id);
CREATE INDEX IF NOT EXISTS idx_depreciation_allocations_batch ON depreciation_allocations(batch_id);

-- -------------------------
-- Labor cost allocation
-- -------------------------
CREATE TABLE IF NOT EXISTS labor_cost_allocations (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  allocation_date DATE NOT NULL DEFAULT CURRENT_DATE,
  employee_name   TEXT,
  role            TEXT,
  hours           NUMERIC(14,2) NOT NULL DEFAULT 0,
  hourly_rate     NUMERIC(14,2),
  amount          NUMERIC(14,2) NOT NULL,
  currency        TEXT NOT NULL DEFAULT 'USD',
  batch_id        UUID REFERENCES batches(id) ON DELETE SET NULL,
  farm_id         UUID REFERENCES farms(id) ON DELETE SET NULL,
  site_id         UUID REFERENCES sites(id) ON DELETE SET NULL,
  house_id        UUID REFERENCES houses(id) ON DELETE SET NULL,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_labor_cost_allocations_tenant ON labor_cost_allocations(tenant_id);
CREATE INDEX IF NOT EXISTS idx_labor_cost_allocations_batch ON labor_cost_allocations(batch_id);
CREATE INDEX IF NOT EXISTS idx_labor_cost_allocations_date ON labor_cost_allocations(allocation_date);

-- -------------------------
-- Sales revenue tracking (link invoice lines to batch)
-- -------------------------
CREATE TABLE IF NOT EXISTS batch_revenue_allocations (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  batch_id        UUID NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  invoice_id      UUID REFERENCES invoices(id) ON DELETE SET NULL,
  invoice_line_id UUID REFERENCES invoice_lines(id) ON DELETE SET NULL,
  revenue_date    DATE NOT NULL DEFAULT CURRENT_DATE,
  amount          NUMERIC(14,2) NOT NULL,
  currency        TEXT NOT NULL DEFAULT 'USD',
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_batch_revenue_allocations_tenant ON batch_revenue_allocations(tenant_id);
CREATE INDEX IF NOT EXISTS idx_batch_revenue_allocations_batch ON batch_revenue_allocations(batch_id);
CREATE INDEX IF NOT EXISTS idx_batch_revenue_allocations_date ON batch_revenue_allocations(revenue_date);

-- -------------------------
-- Financial forecasting (simple assumptions storage)
-- -------------------------
CREATE TABLE IF NOT EXISTS financial_forecasts (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  horizon_months  INTEGER NOT NULL DEFAULT 6,
  assumptions     JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_financial_forecasts_tenant ON financial_forecasts(tenant_id);

-- -------------------------
-- Views: cost, revenue, profit/loss per batch
-- -------------------------
CREATE OR REPLACE VIEW v_batch_total_cost AS
SELECT
  b.id AS batch_id,
  b.tenant_id,
  COALESCE(fc.total_delivery_cost, 0) AS feed_cost,
  COALESCE(exp.expense_total, 0) AS expenses_cost,
  COALESCE(lab.labor_total, 0) AS labor_cost,
  COALESCE(dep.depreciation_total, 0) AS depreciation_cost,
  COALESCE(adj.adjustment_total, 0) AS adjustments_cost,
  (COALESCE(fc.total_delivery_cost, 0) + COALESCE(exp.expense_total, 0) + COALESCE(lab.labor_total, 0) + COALESCE(dep.depreciation_total, 0) + COALESCE(adj.adjustment_total, 0)) AS total_cost
FROM batches b
LEFT JOIN v_batch_feed_cost fc ON fc.batch_id = b.id
LEFT JOIN (
  SELECT batch_id, SUM(amount) AS expense_total
  FROM financial_expenses
  WHERE batch_id IS NOT NULL
  GROUP BY batch_id
) exp ON exp.batch_id = b.id
LEFT JOIN (
  SELECT batch_id, SUM(amount) AS labor_total
  FROM labor_cost_allocations
  WHERE batch_id IS NOT NULL
  GROUP BY batch_id
) lab ON lab.batch_id = b.id
LEFT JOIN (
  SELECT batch_id, SUM(amount) AS depreciation_total
  FROM depreciation_allocations
  WHERE batch_id IS NOT NULL
  GROUP BY batch_id
) dep ON dep.batch_id = b.id
LEFT JOIN (
  SELECT batch_id, SUM(amount) AS adjustment_total
  FROM batch_cost_adjustments
  GROUP BY batch_id
) adj ON adj.batch_id = b.id;

CREATE OR REPLACE VIEW v_batch_total_revenue AS
SELECT
  b.id AS batch_id,
  b.tenant_id,
  COALESCE(rev.revenue_total, 0) AS total_revenue
FROM batches b
LEFT JOIN (
  SELECT batch_id, SUM(amount) AS revenue_total
  FROM batch_revenue_allocations
  GROUP BY batch_id
) rev ON rev.batch_id = b.id;

CREATE OR REPLACE VIEW v_batch_profit_loss AS
SELECT
  c.batch_id,
  c.tenant_id,
  r.total_revenue,
  c.total_cost,
  (r.total_revenue - c.total_cost) AS profit_loss
FROM v_batch_total_cost c
JOIN v_batch_total_revenue r ON r.batch_id = c.batch_id;

