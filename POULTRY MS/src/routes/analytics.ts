import { Router } from 'express';
import { pool } from '../db/pool.js';

export const analyticsRouter = Router();

function ensureTenant(req: { tenantId?: string }) {
  if (!req.tenantId) throw new Error('Tenant required');
  return req.tenantId;
}

// ---------- KPI definitions ----------
analyticsRouter.post('/kpis', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { code, name, description, unit, category, target_value, benchmark_low, benchmark_high, active } = req.body ?? {};
    if (!code || !name) return res.status(400).json({ error: { code: 'VALIDATION', message: 'code and name are required' } });
    const r = await pool.query(
      `insert into analytics_kpis (tenant_id, code, name, description, unit, category, target_value, benchmark_low, benchmark_high, active)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,coalesce($10,true)) returning *`,
      [tenantId, code, name, description ?? null, unit ?? null, category ?? null, target_value ?? null, benchmark_low ?? null, benchmark_high ?? null, active ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

analyticsRouter.get('/kpis', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const active = req.query.active as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (active != null) {
      params.push(active === 'true');
      where += ` and active = $${params.length}`;
    }
    const r = await pool.query(`select * from analytics_kpis ${where} order by category nulls last, code`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

analyticsRouter.patch('/kpis/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { name, description, unit, category, target_value, benchmark_low, benchmark_high, active } = req.body ?? {};
    const r = await pool.query(
      `update analytics_kpis set name = coalesce($2, name), description = coalesce($3, description), unit = coalesce($4, unit), category = coalesce($5, category),
        target_value = coalesce($6, target_value), benchmark_low = coalesce($7, benchmark_low), benchmark_high = coalesce($8, benchmark_high), active = coalesce($9, active)
       where id = $1 and tenant_id = $10 returning *`,
      [req.params.id, name ?? null, description ?? null, unit ?? null, category ?? null, target_value ?? null, benchmark_low ?? null, benchmark_high ?? null, active ?? null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'KPI not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- Dashboards ----------
analyticsRouter.post('/dashboards', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { name, description, layout, filters } = req.body ?? {};
    if (!name) return res.status(400).json({ error: { code: 'VALIDATION', message: 'name is required' } });
    const r = await pool.query(
      `insert into analytics_dashboards (tenant_id, name, description, layout, filters)
       values ($1,$2,$3,coalesce($4,'[]'::jsonb),coalesce($5,'{}'::jsonb)) returning *`,
      [tenantId, name, description ?? null, layout ? JSON.stringify(layout) : null, filters ? JSON.stringify(filters) : null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

analyticsRouter.get('/dashboards', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from analytics_dashboards where tenant_id = $1 order by created_at desc`, [tenantId]);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

analyticsRouter.get('/dashboards/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from analytics_dashboards where id = $1 and tenant_id = $2`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Dashboard not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

analyticsRouter.patch('/dashboards/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { name, description, layout, filters } = req.body ?? {};
    const r = await pool.query(
      `update analytics_dashboards set name = coalesce($2, name), description = coalesce($3, description), layout = coalesce($4, layout), filters = coalesce($5, filters)
       where id = $1 and tenant_id = $6 returning *`,
      [req.params.id, name ?? null, description ?? null, layout ? JSON.stringify(layout) : null, filters ? JSON.stringify(filters) : null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Dashboard not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- Widgets ----------
analyticsRouter.post('/dashboards/:id/widgets', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const dashboardId = req.params.id;
    const dash = await pool.query(`select id from analytics_dashboards where id = $1 and tenant_id = $2`, [dashboardId, tenantId]);
    if (dash.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Dashboard not found' } });
    const { widget_type, title, config, position } = req.body ?? {};
    if (!widget_type || !title) return res.status(400).json({ error: { code: 'VALIDATION', message: 'widget_type and title are required' } });
    const r = await pool.query(
      `insert into analytics_widgets (dashboard_id, widget_type, title, config, position)
       values ($1,$2,$3,coalesce($4,'{}'::jsonb),coalesce($5,'{}'::jsonb)) returning *`,
      [dashboardId, widget_type, title, config ? JSON.stringify(config) : null, position ? JSON.stringify(position) : null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

analyticsRouter.get('/dashboards/:id/widgets', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const dashboardId = req.params.id;
    const dash = await pool.query(`select id from analytics_dashboards where id = $1 and tenant_id = $2`, [dashboardId, tenantId]);
    if (dash.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Dashboard not found' } });
    const r = await pool.query(`select * from analytics_widgets where dashboard_id = $1 order by created_at`, [dashboardId]);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

analyticsRouter.patch('/widgets/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { widget_type, title, config, position } = req.body ?? {};
    const r = await pool.query(
      `update analytics_widgets w set widget_type = coalesce($2, widget_type), title = coalesce($3, title), config = coalesce($4, config), position = coalesce($5, position)
       from analytics_dashboards d
       where w.dashboard_id = d.id and d.tenant_id = $6 and w.id = $1 returning w.*`,
      [req.params.id, widget_type ?? null, title ?? null, config ? JSON.stringify(config) : null, position ? JSON.stringify(position) : null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Widget not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- Real-time monitoring / KPI summary ----------
analyticsRouter.get('/kpi/summary', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const batchId = req.query.batch_id as string | undefined;

    // If batch_id is provided, return batch-scoped KPIs; otherwise tenant-wide aggregates.
    if (batchId) {
      const b = await pool.query(`select id from batches where id = $1 and tenant_id = $2`, [batchId, tenantId]);
      if (b.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Batch not found' } });

      const mortality = await pool.query(`select * from v_kpi_batch_mortality where tenant_id = $1 and batch_id = $2`, [tenantId, batchId]);
      const eggs = await pool.query(`select * from v_kpi_batch_eggs where tenant_id = $1 and batch_id = $2`, [tenantId, batchId]);
      const fin = await pool.query(`select * from v_kpi_batch_financial where tenant_id = $1 and batch_id = $2`, [tenantId, batchId]);

      return res.json({
        scope: { type: 'batch', id: batchId },
        mortality: mortality.rows[0] ?? null,
        eggs: eggs.rows[0] ?? null,
        financial: fin.rows[0] ?? null,
      });
    }

    const mortalityAgg = await pool.query(
      `select
         coalesce(avg(mortality_rate), 0) as avg_mortality_rate,
         coalesce(sum(mortality_cnt_daily + mortality_cnt_disposal), 0) as total_mortality_cnt
       from v_kpi_batch_mortality
       where tenant_id = $1`,
      [tenantId]
    );
    const finAgg = await pool.query(
      `select
         coalesce(sum(total_revenue), 0) as total_revenue,
         coalesce(sum(total_cost), 0) as total_cost,
         coalesce(sum(profit_loss), 0) as total_profit_loss
       from v_kpi_batch_financial
       where tenant_id = $1`,
      [tenantId]
    );
    const eggsAgg = await pool.query(`select coalesce(sum(eggs_total), 0) as eggs_total from v_kpi_batch_eggs where tenant_id = $1`, [tenantId]);

    res.json({
      scope: { type: 'tenant', id: tenantId },
      mortality: mortalityAgg.rows[0],
      eggs: eggsAgg.rows[0],
      financial: finAgg.rows[0],
    });
  } catch (err) {
    next(err);
  }
});

// ---------- Trend analysis ----------
analyticsRouter.get('/trends/mortality', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const batchId = req.query.batch_id as string | undefined;
    const from = req.query.from as string | undefined;
    const to = req.query.to as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where b.tenant_id = $1';
    if (batchId) {
      params.push(batchId);
      where += ` and b.id = $${params.length}`;
    }
    if (from) {
      params.push(from);
      where += ` and dr.record_date >= $${params.length}::date`;
    }
    if (to) {
      params.push(to);
      where += ` and dr.record_date <= $${params.length}::date`;
    }
    const r = await pool.query(
      `select b.id as batch_id, dr.record_date, coalesce(dr.mortality_cnt,0) as mortality_cnt
       from batches b
       join batch_daily_records dr on dr.batch_id = b.id
       ${where}
       order by dr.record_date`,
      params
    );
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

analyticsRouter.get('/trends/eggs', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const batchId = req.query.batch_id as string | undefined;
    const from = req.query.from as string | undefined;
    const to = req.query.to as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where b.tenant_id = $1';
    if (batchId) {
      params.push(batchId);
      where += ` and b.id = $${params.length}`;
    }
    if (from) {
      params.push(from);
      where += ` and lpr.record_date >= $${params.length}::date`;
    }
    if (to) {
      params.push(to);
      where += ` and lpr.record_date <= $${params.length}::date`;
    }
    const r = await pool.query(
      `select b.id as batch_id, lpr.record_date, coalesce(lpr.eggs_total,0) as eggs_total
       from batches b
       join layer_production_records lpr on lpr.batch_id = b.id
       ${where}
       order by lpr.record_date`,
      params
    );
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

// ---------- Benchmark comparisons ----------
analyticsRouter.post('/benchmarks', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { name, description, values } = req.body ?? {};
    if (!name) return res.status(400).json({ error: { code: 'VALIDATION', message: 'name is required' } });
    const r = await pool.query(
      `insert into analytics_benchmarks (tenant_id, name, description, values) values ($1,$2,$3,coalesce($4,'{}'::jsonb)) returning *`,
      [tenantId, name, description ?? null, values ? JSON.stringify(values) : null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

analyticsRouter.get('/benchmarks', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from analytics_benchmarks where tenant_id = $1 order by created_at desc`, [tenantId]);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

// Compare a KPI value (from current summary) against a benchmark set
analyticsRouter.get('/benchmarks/:id/compare', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const benchmarkId = req.params.id;
    const kpiCode = (req.query.kpi_code as string | undefined) ?? '';
    const batchId = req.query.batch_id as string | undefined;
    if (!kpiCode) return res.status(400).json({ error: { code: 'VALIDATION', message: 'kpi_code is required' } });

    const bm = await pool.query(`select * from analytics_benchmarks where id = $1 and tenant_id = $2`, [benchmarkId, tenantId]);
    if (bm.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Benchmark not found' } });

    // Current value mapping (minimal set)
    let currentValue: number | null = null;
    if (kpiCode === 'MORTALITY_RATE') {
      if (!batchId) return res.status(400).json({ error: { code: 'VALIDATION', message: 'batch_id required for MORTALITY_RATE' } });
      const r = await pool.query(`select mortality_rate from v_kpi_batch_mortality where tenant_id = $1 and batch_id = $2`, [tenantId, batchId]);
      currentValue = r.rowCount ? Number(r.rows[0].mortality_rate) : null;
    } else if (kpiCode === 'ROI') {
      if (!batchId) return res.status(400).json({ error: { code: 'VALIDATION', message: 'batch_id required for ROI' } });
      const r = await pool.query(`select roi from v_kpi_batch_financial where tenant_id = $1 and batch_id = $2`, [tenantId, batchId]);
      currentValue = r.rowCount ? Number(r.rows[0].roi) : null;
    } else if (kpiCode === 'PROFIT_LOSS') {
      if (!batchId) return res.status(400).json({ error: { code: 'VALIDATION', message: 'batch_id required for PROFIT_LOSS' } });
      const r = await pool.query(`select profit_loss from v_kpi_batch_financial where tenant_id = $1 and batch_id = $2`, [tenantId, batchId]);
      currentValue = r.rowCount ? Number(r.rows[0].profit_loss) : null;
    } else if (kpiCode === 'EGGS_TOTAL') {
      if (!batchId) return res.status(400).json({ error: { code: 'VALIDATION', message: 'batch_id required for EGGS_TOTAL' } });
      const r = await pool.query(`select eggs_total from v_kpi_batch_eggs where tenant_id = $1 and batch_id = $2`, [tenantId, batchId]);
      currentValue = r.rowCount ? Number(r.rows[0].eggs_total) : null;
    }

    const values = bm.rows[0].values ?? {};
    const bmEntry = values?.[kpiCode] ?? null;
    res.json({ benchmark: bm.rows[0], kpi_code: kpiCode, current_value: currentValue, benchmark_entry: bmEntry });
  } catch (err) {
    next(err);
  }
});

// ---------- Predictive modeling & recommendations (store outputs) ----------
analyticsRouter.post('/model-runs', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { model_name, model_version, input_scope, input_scope_id, inputs, outputs } = req.body ?? {};
    if (!model_name) return res.status(400).json({ error: { code: 'VALIDATION', message: 'model_name is required' } });
    const r = await pool.query(
      `insert into analytics_model_runs (tenant_id, model_name, model_version, input_scope, input_scope_id, inputs, outputs)
       values ($1,$2,$3,coalesce($4,'tenant'),$5,coalesce($6,'{}'::jsonb),coalesce($7,'{}'::jsonb)) returning *`,
      [tenantId, model_name, model_version ?? null, input_scope ?? null, input_scope_id ?? null, inputs ? JSON.stringify(inputs) : null, outputs ? JSON.stringify(outputs) : null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

analyticsRouter.get('/model-runs', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const model = req.query.model_name as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (model) {
      params.push(model);
      where += ` and model_name = $${params.length}`;
    }
    const r = await pool.query(`select * from analytics_model_runs ${where} order by run_ts desc`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

analyticsRouter.post('/recommendations', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { model_run_id, scope, scope_id, recommendation_type, title, details, confidence, status, metadata } = req.body ?? {};
    if (!title) return res.status(400).json({ error: { code: 'VALIDATION', message: 'title is required' } });
    if (model_run_id) {
      const mr = await pool.query(`select id from analytics_model_runs where id = $1 and tenant_id = $2`, [model_run_id, tenantId]);
      if (mr.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Model run not found' } });
    }
    const r = await pool.query(
      `insert into analytics_recommendations (tenant_id, model_run_id, scope, scope_id, recommendation_type, title, details, confidence, status, metadata)
       values ($1,$2,coalesce($3,'tenant'),$4,$5,$6,$7,$8,coalesce($9,'open'),coalesce($10,'{}'::jsonb)) returning *`,
      [
        tenantId,
        model_run_id ?? null,
        scope ?? null,
        scope_id ?? null,
        recommendation_type ?? null,
        title,
        details ?? null,
        confidence ?? null,
        status ?? null,
        metadata ? JSON.stringify(metadata) : null,
      ]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

analyticsRouter.get('/recommendations', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const status = req.query.status as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (status) {
      params.push(status);
      where += ` and status = $${params.length}`;
    }
    const r = await pool.query(`select * from analytics_recommendations ${where} order by created_ts desc`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

analyticsRouter.patch('/recommendations/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { status, metadata } = req.body ?? {};
    const r = await pool.query(
      `update analytics_recommendations set status = coalesce($2, status), metadata = coalesce($3, metadata)
       where id = $1 and tenant_id = $4 returning *`,
      [req.params.id, status ?? null, metadata ? JSON.stringify(metadata) : null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Recommendation not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

