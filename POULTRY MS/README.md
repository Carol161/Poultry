# Poultry MS (Backend)

Node/Express + PostgreSQL backend skeleton for a multi-tenant poultry management system (manual-first, IoT-ready).

## Run locally

1) Create env file:
- Copy `.env.example` to `.env` and set `DATABASE_URL`

2) Start PostgreSQL:

```bash
docker compose up -d
```

3) Install deps:

```bash
npm install
```

4) Create schema:

> This repo includes a baseline SQL migration at `migrations/001_init.sql`.

```bash
psql "$DATABASE_URL" -f migrations/001_init.sql
```

Then apply flock, health, and feed migrations:

```bash
psql "$DATABASE_URL" -f migrations/002_flock.sql
psql "$DATABASE_URL" -f migrations/003_flock_ops.sql
psql "$DATABASE_URL" -f migrations/004_health_vet.sql
psql "$DATABASE_URL" -f migrations/005_feed.sql
psql "$DATABASE_URL" -f migrations/006_environment.sql
psql "$DATABASE_URL" -f migrations/007_layers_hatchery.sql
psql "$DATABASE_URL" -f migrations/008_production_layers.sql
psql "$DATABASE_URL" -f migrations/009_broiler_processing.sql
psql "$DATABASE_URL" -f migrations/010_inventory_supply_chain.sql
psql "$DATABASE_URL" -f migrations/011_sales_distribution.sql
psql "$DATABASE_URL" -f migrations/012_financial_management.sql
psql "$DATABASE_URL" -f migrations/013_workforce_management.sql
psql "$DATABASE_URL" -f migrations/014_analytics_reporting.sql
psql "$DATABASE_URL" -f migrations/015_mobile_application.sql
```

5) Seed minimum metrics (example):

```bash
psql "$DATABASE_URL" -c "insert into metrics(code,name,unit) values ('TEMP_C','Temperature','C'),('RH_PCT','Relative Humidity','%'),('CO2_PPM','CO2','ppm'),('NH3_PPM','Ammonia','ppm') on conflict do nothing"
```

Optional: seed Health & Veterinary reference data (symptoms, conditions, vaccines, medicines, vaccination programs for broiler/layer/breeder). Requires at least one tenant (e.g. `INSERT INTO tenants (name) VALUES ('Demo');`).

```bash
psql "$DATABASE_URL" -f scripts/seed_health_vet.sql
```

6) Start API:

```bash
npm run dev
```

## Headers
- `X-Tenant-Id`: required for most routes when `REQUIRE_TENANT_HEADER=true`

## Endpoints (MVP)
- `GET /health`
- `POST /farms`, `GET /farms`
- `POST /houses/sites` (create site under farm)
- `POST /houses` (create house under site)
- `GET /houses?farm_id=...`
- `POST /observations/batch`
- `GET /observations?house_id=...&from=...&to=...`
- `POST /sync/mutations` (idempotent mobile sync queue)
- `POST /batches`, `GET /batches`
- `POST /batches/:batchId/daily-records`
- `POST /batches/:batchId/weights`
- `POST /batches/:batchId/production`
- `POST /batches/:batchId/events`
- `POST /batches/:batchId/treatments`
- `POST /batches/:batchId/feed-deliveries`
- `POST /batches/:batchId/feed-consumption`
- `POST /batches/:batchId/movements`
- `POST /batches/:batchId/mortality-disposal`
- **Feed**: `POST/GET/GET:id/PATCH /feed/suppliers`, `POST/GET/GET:id/PATCH /feed/raw-materials`, `POST/GET/GET:id/PATCH /feed/formulations`, `POST/GET/DELETE /feed/formulations/:formId/ingredients`, `POST/GET/GET:id/PATCH /feed/products`, `POST/GET/GET:id/PATCH /feed/locations`, `POST/GET/PATCH /feed/raw-inventory`, `POST/GET/PATCH /feed/inventory`, `POST/GET /feed/qc`, `POST/GET/GET:id/PATCH/DELETE /feed/reorder-rules`, `GET /feed/batch-cost?batch_id=...`
- **Environment**: `POST/GET/GET:id/PATCH/DELETE /environment/devices`, `POST/GET/GET:id/PATCH /environment/sensors`, `POST/GET/GET:id/PATCH/DELETE /environment/setpoints`, `POST/GET/GET:id/PATCH/DELETE /environment/alarms`, `POST/GET/GET:id/PATCH /environment/ventilation`, `POST/GET/GET:id/PATCH /environment/lighting`, `POST/GET/DELETE /environment/lighting/assignments`, `POST/GET/GET:id/PATCH/DELETE /environment/climate-rules`, `POST/GET/GET:id/PATCH /environment/water-thresholds`
- **Production (layers/hatchery)**: `POST/GET/GET:id/PATCH/DELETE /production/egg-grading-templates`, `POST/GET/GET:id/PATCH/DELETE /production/forecasts`, `POST/GET/GET:id/PATCH /production/hatcheries`, `POST/GET /production/hatcheries/:id/egg-receipts`, `POST/GET/GET:id/PATCH /production/incubation-batches`, `POST/GET /production/incubation-batches/:id/monitoring`, `POST/GET/GET:id/PATCH /production/hatchery-results`, `POST/GET/GET:id/PATCH/DELETE /production/chick-quality`
- **Processing (broilers)**: `POST/GET/GET:id/PATCH/DELETE /processing/slaughter-events`, `GET /processing/slaughter-events/:id/yield`, `POST/GET/GET:id/PATCH/DELETE /processing/quality-grades`, `POST/GET /processing/slaughter-events/:id/quality-distribution`, `GET /processing/efficiency`
- **Inventory & Supply Chain**: `POST/GET/GET:id/PATCH /inventory/suppliers`, `POST/GET/GET:id/PATCH /inventory/locations`, `POST/GET/GET:id/PATCH /inventory/items`, `GET /inventory/items/by-code?barcode=|rfid=|sku=`, `POST/GET/PATCH /inventory/balances`, `GET /inventory/expiry-alerts?days=`, `POST/GET /inventory/movements`, `POST/GET/PATCH/DELETE /inventory/reorder-rules`, `GET /inventory/reorder-alerts`, `POST/GET/GET:id/PATCH /inventory/purchase-orders`, `POST /inventory/purchase-orders/:id/lines`, `POST/GET/GET:id/PATCH /inventory/deliveries`, `POST /inventory/deliveries/:id/lines`, `POST/GET /inventory/quality-inspections`
- **Sales & Distribution**: `POST/GET/GET:id/PATCH /sales/customers`, `GET /sales/customers/:id/credit`, `POST /sales/credit-holds`, `PATCH /sales/credit-holds/:id/release`, `POST/GET/GET:id/PATCH /sales/price-list`, `POST/GET/GET:id/PATCH /sales/orders`, `POST/GET /sales/orders/:id/lines`, `POST/GET/GET:id/PATCH /sales/invoices`, `POST/GET /sales/invoices/:id/lines`, `POST/GET /sales/payments`, `POST/GET/GET:id/PATCH /sales/returns`, `POST/GET /sales/returns/:id/lines`
- **Financial Management**: `POST/GET/GET:id/PATCH /finance/expenses`, `POST/GET/PATCH /finance/labor-allocations`, `POST/GET/PATCH /finance/batch-cost-adjustments`, `POST/GET/GET:id/PATCH /finance/assets`, `POST/GET /finance/assets/:id/depreciation-entries`, `POST/GET /finance/depreciation-allocations`, `POST/GET /finance/revenue-allocations`, `GET /finance/reports/batches/pnl?batch_id=`, `GET /finance/reports/batches/cost-breakdown?batch_id=`, `GET /finance/reports/batches/roi?batch_id=&investment=`, `POST/GET/GET:id /finance/forecasts`
- **Workforce Management**: `POST/GET/GET:id/PATCH /workforce/employees`, `POST/GET /workforce/shifts`, `POST/GET /workforce/shift-assignments`, `POST/GET/PATCH /workforce/attendance`, `POST/GET /workforce/performance-reviews`, `POST/GET/PATCH /workforce/tasks`, `POST /workforce/tasks/:id/assign`, `PATCH /workforce/task-assignments/:id`, `POST/GET /workforce/sops`, `POST /workforce/sop-compliance`, `POST/GET /workforce/training/courses`, `POST/GET /workforce/training/records`, `POST/GET /workforce/safety/protocols`, `POST /workforce/safety/acknowledgements`, `POST/GET /workforce/safety/incidents`
- **Analytics & Reporting**: `POST/GET/PATCH /analytics/kpis`, `POST/GET/GET:id/PATCH /analytics/dashboards`, `POST/GET /analytics/dashboards/:id/widgets`, `PATCH /analytics/widgets/:id`, `GET /analytics/kpi/summary?batch_id=`, `GET /analytics/trends/mortality?batch_id=&from=&to=`, `GET /analytics/trends/eggs?batch_id=&from=&to=`, `POST/GET /analytics/benchmarks`, `GET /analytics/benchmarks/:id/compare?kpi_code=&batch_id=`, `POST/GET /analytics/model-runs`, `POST/GET/PATCH /analytics/recommendations`
- **Mobile Application**: `POST/GET/PATCH /mobile/devices`, `POST/GET/PATCH /mobile/notifications`, `POST/GET /mobile/attachments`, `GET /mobile/attachments/:id?include_data=true`, `POST/GET /mobile/barcode-scans`, `POST/GET /mobile/approvals`, `POST/GET /mobile/approvals/:id/actions`

