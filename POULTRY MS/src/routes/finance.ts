import { Router } from 'express';
import { pool } from '../db/pool.js';

export const financeRouter = Router();

function ensureTenant(req: { tenantId?: string }) {
  if (!req.tenantId) throw new Error('Tenant required');
  return req.tenantId;
}

async function ensureBatch(tenantId: string, batchId: string) {
  const r = await pool.query(`select id from batches where id = $1 and tenant_id = $2`, [batchId, tenantId]);
  return r.rowCount > 0;
}

async function ensureInvoice(tenantId: string, invoiceId: string) {
  const r = await pool.query(`select id from invoices where id = $1 and tenant_id = $2`, [invoiceId, tenantId]);
  return r.rowCount > 0;
}

// ---------- Expense tracking ----------
financeRouter.post('/expenses', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { expense_date, category, amount, currency, supplier_id, stock_item_id, batch_id, farm_id, site_id, house_id, reference, notes } = req.body ?? {};
    if (!category || amount == null) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'category and amount are required' } });
    }
    if (batch_id && !(await ensureBatch(tenantId, batch_id))) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Batch not found' } });
    }
    const r = await pool.query(
      `insert into financial_expenses (tenant_id, expense_date, category, amount, currency, supplier_id, stock_item_id, batch_id, farm_id, site_id, house_id, reference, notes)
       values ($1,coalesce($2::date,current_date),$3,$4,coalesce($5,'USD'),$6,$7,$8,$9,$10,$11,$12,$13) returning *`,
      [
        tenantId,
        expense_date ?? null,
        category,
        amount,
        currency ?? null,
        supplier_id ?? null,
        stock_item_id ?? null,
        batch_id ?? null,
        farm_id ?? null,
        site_id ?? null,
        house_id ?? null,
        reference ?? null,
        notes ?? null,
      ]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

financeRouter.get('/expenses', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const from = req.query.from as string | undefined;
    const to = req.query.to as string | undefined;
    const category = req.query.category as string | undefined;
    const batchId = req.query.batch_id as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (from) {
      params.push(from);
      where += ` and expense_date >= $${params.length}::date`;
    }
    if (to) {
      params.push(to);
      where += ` and expense_date <= $${params.length}::date`;
    }
    if (category) {
      params.push(category);
      where += ` and category = $${params.length}`;
    }
    if (batchId) {
      params.push(batchId);
      where += ` and batch_id = $${params.length}`;
    }
    const r = await pool.query(`select * from financial_expenses ${where} order by expense_date desc, created_at desc`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

financeRouter.get('/expenses/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from financial_expenses where id = $1 and tenant_id = $2`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Expense not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

financeRouter.patch('/expenses/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { expense_date, category, amount, currency, supplier_id, stock_item_id, batch_id, farm_id, site_id, house_id, reference, notes } = req.body ?? {};
    if (batch_id && !(await ensureBatch(tenantId, batch_id))) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Batch not found' } });
    }
    const r = await pool.query(
      `update financial_expenses set expense_date = coalesce($2::date, expense_date), category = coalesce($3, category), amount = coalesce($4, amount), currency = coalesce($5, currency),
        supplier_id = coalesce($6, supplier_id), stock_item_id = coalesce($7, stock_item_id), batch_id = coalesce($8, batch_id), farm_id = coalesce($9, farm_id),
        site_id = coalesce($10, site_id), house_id = coalesce($11, house_id), reference = coalesce($12, reference), notes = coalesce($13, notes)
       where id = $1 and tenant_id = $14 returning *`,
      [
        req.params.id,
        expense_date ?? null,
        category ?? null,
        amount ?? null,
        currency ?? null,
        supplier_id ?? null,
        stock_item_id ?? null,
        batch_id ?? null,
        farm_id ?? null,
        site_id ?? null,
        house_id ?? null,
        reference ?? null,
        notes ?? null,
        tenantId,
      ]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Expense not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- Production cost adjustments ----------
financeRouter.post('/batch-cost-adjustments', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { batch_id, cost_type, amount, currency, effective_date, notes } = req.body ?? {};
    if (!batch_id || !cost_type || amount == null) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'batch_id, cost_type, amount are required' } });
    }
    if (!(await ensureBatch(tenantId, batch_id))) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Batch not found' } });
    const r = await pool.query(
      `insert into batch_cost_adjustments (tenant_id, batch_id, cost_type, amount, currency, effective_date, notes)
       values ($1,$2,$3,$4,coalesce($5,'USD'),coalesce($6::date,current_date),$7) returning *`,
      [tenantId, batch_id, cost_type, amount, currency ?? null, effective_date ?? null, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

financeRouter.get('/batch-cost-adjustments', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const batchId = req.query.batch_id as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (batchId) {
      params.push(batchId);
      where += ` and batch_id = $${params.length}`;
    }
    const r = await pool.query(`select * from batch_cost_adjustments ${where} order by effective_date desc, created_at desc`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

financeRouter.patch('/batch-cost-adjustments/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { cost_type, amount, currency, effective_date, notes } = req.body ?? {};
    const r = await pool.query(
      `update batch_cost_adjustments set cost_type = coalesce($2, cost_type), amount = coalesce($3, amount), currency = coalesce($4, currency), effective_date = coalesce($5::date, effective_date), notes = coalesce($6, notes)
       where id = $1 and tenant_id = $7 returning *`,
      [req.params.id, cost_type ?? null, amount ?? null, currency ?? null, effective_date ?? null, notes ?? null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Cost adjustment not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- Labor cost allocation ----------
financeRouter.post('/labor-allocations', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { allocation_date, employee_name, role, hours, hourly_rate, amount, currency, batch_id, farm_id, site_id, house_id, notes } = req.body ?? {};
    if (amount == null) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'amount is required' } });
    }
    if (batch_id && !(await ensureBatch(tenantId, batch_id))) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Batch not found' } });
    const r = await pool.query(
      `insert into labor_cost_allocations (tenant_id, allocation_date, employee_name, role, hours, hourly_rate, amount, currency, batch_id, farm_id, site_id, house_id, notes)
       values ($1,coalesce($2::date,current_date),$3,$4,coalesce($5,0),$6,$7,coalesce($8,'USD'),$9,$10,$11,$12,$13) returning *`,
      [
        tenantId,
        allocation_date ?? null,
        employee_name ?? null,
        role ?? null,
        hours ?? null,
        hourly_rate ?? null,
        amount,
        currency ?? null,
        batch_id ?? null,
        farm_id ?? null,
        site_id ?? null,
        house_id ?? null,
        notes ?? null,
      ]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

financeRouter.get('/labor-allocations', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const from = req.query.from as string | undefined;
    const to = req.query.to as string | undefined;
    const batchId = req.query.batch_id as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (from) {
      params.push(from);
      where += ` and allocation_date >= $${params.length}::date`;
    }
    if (to) {
      params.push(to);
      where += ` and allocation_date <= $${params.length}::date`;
    }
    if (batchId) {
      params.push(batchId);
      where += ` and batch_id = $${params.length}`;
    }
    const r = await pool.query(`select * from labor_cost_allocations ${where} order by allocation_date desc, created_at desc`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

financeRouter.patch('/labor-allocations/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { allocation_date, employee_name, role, hours, hourly_rate, amount, currency, batch_id, farm_id, site_id, house_id, notes } = req.body ?? {};
    if (batch_id && !(await ensureBatch(tenantId, batch_id))) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Batch not found' } });
    const r = await pool.query(
      `update labor_cost_allocations set allocation_date = coalesce($2::date, allocation_date), employee_name = coalesce($3, employee_name), role = coalesce($4, role),
        hours = coalesce($5, hours), hourly_rate = coalesce($6, hourly_rate), amount = coalesce($7, amount), currency = coalesce($8, currency),
        batch_id = coalesce($9, batch_id), farm_id = coalesce($10, farm_id), site_id = coalesce($11, site_id), house_id = coalesce($12, house_id),
        notes = coalesce($13, notes)
       where id = $1 and tenant_id = $14 returning *`,
      [
        req.params.id,
        allocation_date ?? null,
        employee_name ?? null,
        role ?? null,
        hours ?? null,
        hourly_rate ?? null,
        amount ?? null,
        currency ?? null,
        batch_id ?? null,
        farm_id ?? null,
        site_id ?? null,
        house_id ?? null,
        notes ?? null,
        tenantId,
      ]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Labor allocation not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- Depreciation assets ----------
financeRouter.post('/assets', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { code, name, asset_type, purchase_date, purchase_cost, salvage_value, useful_life_months, depreciation_method, status, notes } = req.body ?? {};
    if (!code || !name || !purchase_date || purchase_cost == null || !useful_life_months) {
      return res
        .status(400)
        .json({ error: { code: 'VALIDATION', message: 'code, name, purchase_date, purchase_cost, useful_life_months are required' } });
    }
    const r = await pool.query(
      `insert into depreciation_assets (tenant_id, code, name, asset_type, purchase_date, purchase_cost, salvage_value, useful_life_months, depreciation_method, status, notes)
       values ($1,$2,$3,$4,$5::date,$6,coalesce($7,0),$8,coalesce($9,'straight_line'),coalesce($10,'active'),$11) returning *`,
      [tenantId, code, name, asset_type ?? null, purchase_date, purchase_cost, salvage_value ?? null, useful_life_months, depreciation_method ?? null, status ?? null, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

financeRouter.get('/assets', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const status = req.query.status as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (status) {
      params.push(status);
      where += ` and status = $${params.length}`;
    }
    const r = await pool.query(`select * from depreciation_assets ${where} order by code`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

financeRouter.get('/assets/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from depreciation_assets where id = $1 and tenant_id = $2`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Asset not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

financeRouter.patch('/assets/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { code, name, asset_type, purchase_date, purchase_cost, salvage_value, useful_life_months, depreciation_method, status, notes } = req.body ?? {};
    const r = await pool.query(
      `update depreciation_assets set code = coalesce($2, code), name = coalesce($3, name), asset_type = coalesce($4, asset_type), purchase_date = coalesce($5::date, purchase_date),
        purchase_cost = coalesce($6, purchase_cost), salvage_value = coalesce($7, salvage_value), useful_life_months = coalesce($8, useful_life_months),
        depreciation_method = coalesce($9, depreciation_method), status = coalesce($10, status), notes = coalesce($11, notes)
       where id = $1 and tenant_id = $12 returning *`,
      [
        req.params.id,
        code ?? null,
        name ?? null,
        asset_type ?? null,
        purchase_date ?? null,
        purchase_cost ?? null,
        salvage_value ?? null,
        useful_life_months ?? null,
        depreciation_method ?? null,
        status ?? null,
        notes ?? null,
        tenantId,
      ]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Asset not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- Depreciation entries ----------
financeRouter.post('/assets/:id/depreciation-entries', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const assetId = req.params.id;
    const a = await pool.query(`select id from depreciation_assets where id = $1 and tenant_id = $2`, [assetId, tenantId]);
    if (a.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Asset not found' } });
    const { period_date, amount } = req.body ?? {};
    if (!period_date || amount == null) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'period_date and amount are required' } });
    }
    const r = await pool.query(
      `insert into depreciation_entries (asset_id, period_date, amount) values ($1,$2::date,$3) returning *`,
      [assetId, period_date, amount]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

financeRouter.get('/assets/:id/depreciation-entries', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const assetId = req.params.id;
    const a = await pool.query(`select id from depreciation_assets where id = $1 and tenant_id = $2`, [assetId, tenantId]);
    if (a.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Asset not found' } });
    const r = await pool.query(`select * from depreciation_entries where asset_id = $1 order by period_date desc`, [assetId]);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

// ---------- Depreciation allocations ----------
financeRouter.post('/depreciation-allocations', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { depreciation_entry_id, batch_id, farm_id, site_id, house_id, amount, notes } = req.body ?? {};
    if (!depreciation_entry_id || amount == null) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'depreciation_entry_id and amount are required' } });
    }
    const entry = await pool.query(
      `select e.id
       from depreciation_entries e
       join depreciation_assets a on a.id = e.asset_id
       where e.id = $1 and a.tenant_id = $2`,
      [depreciation_entry_id, tenantId]
    );
    if (entry.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Depreciation entry not found' } });
    if (batch_id && !(await ensureBatch(tenantId, batch_id))) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Batch not found' } });
    const r = await pool.query(
      `insert into depreciation_allocations (tenant_id, depreciation_entry_id, batch_id, farm_id, site_id, house_id, amount, notes)
       values ($1,$2,$3,$4,$5,$6,$7,$8) returning *`,
      [tenantId, depreciation_entry_id, batch_id ?? null, farm_id ?? null, site_id ?? null, house_id ?? null, amount, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

financeRouter.get('/depreciation-allocations', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const batchId = req.query.batch_id as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (batchId) {
      params.push(batchId);
      where += ` and batch_id = $${params.length}`;
    }
    const r = await pool.query(`select * from depreciation_allocations ${where} order by created_at desc`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

// ---------- Revenue allocations (sales revenue tracking) ----------
financeRouter.post('/revenue-allocations', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { batch_id, invoice_id, invoice_line_id, revenue_date, amount, currency, notes } = req.body ?? {};
    if (!batch_id || amount == null) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'batch_id and amount are required' } });
    }
    if (!(await ensureBatch(tenantId, batch_id))) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Batch not found' } });
    if (invoice_id && !(await ensureInvoice(tenantId, invoice_id))) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Invoice not found' } });
    if (invoice_line_id) {
      const il = await pool.query(
        `select l.id from invoice_lines l join invoices i on i.id = l.invoice_id where l.id = $1 and i.tenant_id = $2`,
        [invoice_line_id, tenantId]
      );
      if (il.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Invoice line not found' } });
    }
    const r = await pool.query(
      `insert into batch_revenue_allocations (tenant_id, batch_id, invoice_id, invoice_line_id, revenue_date, amount, currency, notes)
       values ($1,$2,$3,$4,coalesce($5::date,current_date),$6,coalesce($7,'USD'),$8) returning *`,
      [tenantId, batch_id, invoice_id ?? null, invoice_line_id ?? null, revenue_date ?? null, amount, currency ?? null, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

financeRouter.get('/revenue-allocations', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const batchId = req.query.batch_id as string | undefined;
    const invoiceId = req.query.invoice_id as string | undefined;
    const from = req.query.from as string | undefined;
    const to = req.query.to as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (batchId) {
      params.push(batchId);
      where += ` and batch_id = $${params.length}`;
    }
    if (invoiceId) {
      params.push(invoiceId);
      where += ` and invoice_id = $${params.length}`;
    }
    if (from) {
      params.push(from);
      where += ` and revenue_date >= $${params.length}::date`;
    }
    if (to) {
      params.push(to);
      where += ` and revenue_date <= $${params.length}::date`;
    }
    const r = await pool.query(`select * from batch_revenue_allocations ${where} order by revenue_date desc, created_at desc`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

// ---------- Reports: Profit/Loss per batch + ROI ----------
financeRouter.get('/reports/batches/pnl', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const batchId = req.query.batch_id as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (batchId) {
      params.push(batchId);
      where += ` and batch_id = $${params.length}`;
    }
    const r = await pool.query(`select * from v_batch_profit_loss ${where} order by profit_loss desc`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

financeRouter.get('/reports/batches/cost-breakdown', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const batchId = req.query.batch_id as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (batchId) {
      params.push(batchId);
      where += ` and batch_id = $${params.length}`;
    }
    const r = await pool.query(`select * from v_batch_total_cost ${where} order by total_cost desc`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

financeRouter.get('/reports/batches/roi', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const batchId = req.query.batch_id as string | undefined;
    const investment = req.query.investment as string | undefined;
    if (!batchId) return res.status(400).json({ error: { code: 'VALIDATION', message: 'batch_id is required' } });
    const pnl = await pool.query(`select * from v_batch_profit_loss where tenant_id = $1 and batch_id = $2`, [tenantId, batchId]);
    if (pnl.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Batch not found or no financial data' } });
    const totalCost = Number(pnl.rows[0].total_cost ?? 0);
    const inv = investment != null ? Number(investment) : totalCost;
    const profit = Number(pnl.rows[0].profit_loss ?? 0);
    const roi = inv > 0 ? profit / inv : null;
    res.json({ batch_id: batchId, total_revenue: Number(pnl.rows[0].total_revenue ?? 0), total_cost: totalCost, profit_loss: profit, investment: inv, roi });
  } catch (err) {
    next(err);
  }
});

// ---------- Forecasts (store assumptions; compute elsewhere) ----------
financeRouter.post('/forecasts', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { name, horizon_months, assumptions } = req.body ?? {};
    if (!name) return res.status(400).json({ error: { code: 'VALIDATION', message: 'name is required' } });
    const r = await pool.query(
      `insert into financial_forecasts (tenant_id, name, horizon_months, assumptions) values ($1,$2,coalesce($3,6),coalesce($4,'{}'::jsonb)) returning *`,
      [tenantId, name, horizon_months ?? null, assumptions ? JSON.stringify(assumptions) : null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

financeRouter.get('/forecasts', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from financial_forecasts where tenant_id = $1 order by created_at desc`, [tenantId]);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

financeRouter.get('/forecasts/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from financial_forecasts where id = $1 and tenant_id = $2`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Forecast not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

