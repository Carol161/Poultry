-- Analytics & Reporting Module (dashboards, KPIs, trends, benchmarks, predictive outputs)
-- Apply after 013_workforce_management.sql

-- -------------------------
-- KPI definitions (configurable)
-- -------------------------
CREATE TABLE IF NOT EXISTS analytics_kpis (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code            TEXT NOT NULL,
  name            TEXT NOT NULL,
  description     TEXT,
  unit            TEXT,
  category        TEXT, -- production/health/feed/environment/sales/finance
  target_value    NUMERIC(14,4),
  benchmark_low   NUMERIC(14,4),
  benchmark_high  NUMERIC(14,4),
  active          BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

CREATE INDEX IF NOT EXISTS idx_analytics_kpis_tenant ON analytics_kpis(tenant_id);

-- -------------------------
-- Dashboards & widgets (layout stored as JSON)
-- -------------------------
CREATE TABLE IF NOT EXISTS analytics_dashboards (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  description     TEXT,
  layout          JSONB NOT NULL DEFAULT '[]'::jsonb,
  filters         JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_analytics_dashboards_tenant ON analytics_dashboards(tenant_id);

CREATE TABLE IF NOT EXISTS analytics_widgets (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dashboard_id    UUID NOT NULL REFERENCES analytics_dashboards(id) ON DELETE CASCADE,
  widget_type     TEXT NOT NULL, -- kpi/trend/table/map/custom
  title           TEXT NOT NULL,
  config          JSONB NOT NULL DEFAULT '{}'::jsonb,
  position        JSONB NOT NULL DEFAULT '{}'::jsonb, -- {x,y,w,h}
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_analytics_widgets_dashboard ON analytics_widgets(dashboard_id);

-- -------------------------
-- Snapshots (store computed KPI values at a point in time)
-- -------------------------
CREATE TABLE IF NOT EXISTS analytics_snapshots (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  snapshot_ts     TIMESTAMPTZ NOT NULL DEFAULT now(),
  scope           TEXT NOT NULL DEFAULT 'tenant', -- tenant/farm/site/house/batch
  scope_id        UUID,
  data            JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_analytics_snapshots_tenant ON analytics_snapshots(tenant_id);
CREATE INDEX IF NOT EXISTS idx_analytics_snapshots_ts ON analytics_snapshots(snapshot_ts);

-- -------------------------
-- Benchmark sets (for comparisons)
-- -------------------------
CREATE TABLE IF NOT EXISTS analytics_benchmarks (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  description     TEXT,
  values          JSONB NOT NULL DEFAULT '{}'::jsonb, -- { KPI_CODE: {low,high,target} }
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_analytics_benchmarks_tenant ON analytics_benchmarks(tenant_id);

-- -------------------------
-- Predictive modeling outputs + AI recommendations (stored; models can be added later)
-- -------------------------
CREATE TABLE IF NOT EXISTS analytics_model_runs (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  model_name      TEXT NOT NULL,
  model_version   TEXT,
  run_ts          TIMESTAMPTZ NOT NULL DEFAULT now(),
  input_scope     TEXT NOT NULL DEFAULT 'tenant', -- tenant/batch/house
  input_scope_id  UUID,
  inputs          JSONB NOT NULL DEFAULT '{}'::jsonb,
  outputs         JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_analytics_model_runs_tenant ON analytics_model_runs(tenant_id);
CREATE INDEX IF NOT EXISTS idx_analytics_model_runs_ts ON analytics_model_runs(run_ts);

CREATE TABLE IF NOT EXISTS analytics_recommendations (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  model_run_id    UUID REFERENCES analytics_model_runs(id) ON DELETE SET NULL,
  created_ts      TIMESTAMPTZ NOT NULL DEFAULT now(),
  scope           TEXT NOT NULL DEFAULT 'tenant', -- tenant/batch/house
  scope_id        UUID,
  recommendation_type TEXT, -- feed/health/environment/sales/finance/other
  title           TEXT NOT NULL,
  details         TEXT,
  confidence      NUMERIC(6,4),
  status          TEXT NOT NULL DEFAULT 'open', -- open/accepted/rejected/done
  metadata        JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_analytics_recommendations_tenant ON analytics_recommendations(tenant_id);
CREATE INDEX IF NOT EXISTS idx_analytics_recommendations_status ON analytics_recommendations(status);

-- -------------------------
-- Views: common KPIs for dashboards (computed from existing modules)
-- -------------------------

-- Batch mortality KPI (from daily records + disposal records)
CREATE OR REPLACE VIEW v_kpi_batch_mortality AS
SELECT
  b.id AS batch_id,
  b.tenant_id,
  COALESCE(SUM(dr.mortality_cnt), 0) AS mortality_cnt_daily,
  COALESCE((SELECT SUM(md.quantity_heads) FROM batch_mortality_disposal md WHERE md.batch_id = b.id), 0) AS mortality_cnt_disposal,
  b.initial_headcount,
  CASE
    WHEN b.initial_headcount > 0 THEN
      (COALESCE(SUM(dr.mortality_cnt), 0) + COALESCE((SELECT SUM(md.quantity_heads) FROM batch_mortality_disposal md WHERE md.batch_id = b.id), 0))
      / b.initial_headcount::numeric
    ELSE NULL
  END AS mortality_rate
FROM batches b
LEFT JOIN batch_daily_records dr ON dr.batch_id = b.id
GROUP BY b.id, b.tenant_id, b.initial_headcount;

-- Batch egg production KPI (layers)
CREATE OR REPLACE VIEW v_kpi_batch_eggs AS
SELECT
  b.id AS batch_id,
  b.tenant_id,
  COALESCE(SUM(lpr.eggs_total), 0) AS eggs_total
FROM batches b
LEFT JOIN layer_production_records lpr ON lpr.batch_id = b.id
GROUP BY b.id, b.tenant_id;

-- Financial KPI (profit/loss from finance module view)
CREATE OR REPLACE VIEW v_kpi_batch_financial AS
SELECT
  pnl.batch_id,
  pnl.tenant_id,
  pnl.total_revenue,
  pnl.total_cost,
  pnl.profit_loss,
  CASE WHEN pnl.total_cost > 0 THEN pnl.profit_loss / pnl.total_cost ELSE NULL END AS roi
FROM v_batch_profit_loss pnl;

