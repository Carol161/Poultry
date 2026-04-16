import { Router } from 'express';
import { pool } from '../db/pool.js';

export const inventoryRouter = Router();

function ensureTenant(req: { tenantId?: string }) {
  if (!req.tenantId) throw new Error('Tenant required');
  return req.tenantId;
}

// ---------- Suppliers ----------
inventoryRouter.post('/suppliers', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { code, name, supplier_type, contact_info, address, payment_terms, status } = req.body ?? {};
    if (!code || !name) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'code and name are required' } });
    }
    const r = await pool.query(
      `insert into suppliers (tenant_id, code, name, supplier_type, contact_info, address, payment_terms, status)
       values ($1,$2,$3,$4,coalesce($5,'{}'::jsonb),$6,$7,coalesce($8,'active')) returning *`,
      [tenantId, code, name, supplier_type ?? null, contact_info ? JSON.stringify(contact_info) : null, address ?? null, payment_terms ?? null, status ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

inventoryRouter.get('/suppliers', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const type = req.query.supplier_type as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (type) {
      params.push(type);
      where += ` and supplier_type = $${params.length}`;
    }
    const r = await pool.query(`select * from suppliers ${where} order by name`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

inventoryRouter.get('/suppliers/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from suppliers where id = $1 and tenant_id = $2`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Supplier not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

inventoryRouter.patch('/suppliers/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { code, name, supplier_type, contact_info, address, payment_terms, status } = req.body ?? {};
    const r = await pool.query(
      `update suppliers set code = coalesce($2, code), name = coalesce($3, name), supplier_type = coalesce($4, supplier_type), contact_info = coalesce($5, contact_info), address = coalesce($6, address), payment_terms = coalesce($7, payment_terms), status = coalesce($8, status)
       where id = $1 and tenant_id = $9 returning *`,
      [req.params.id, code ?? null, name ?? null, supplier_type ?? null, contact_info ? JSON.stringify(contact_info) : null, address ?? null, payment_terms ?? null, status ?? null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Supplier not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- Stock locations ----------
inventoryRouter.post('/locations', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { code, name, farm_id, location_type, status } = req.body ?? {};
    if (!code || !name) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'code and name are required' } });
    }
    const r = await pool.query(
      `insert into stock_locations (tenant_id, code, name, farm_id, location_type, status)
       values ($1,$2,$3,$4,$5,coalesce($6,'active')) returning *`,
      [tenantId, code, name, farm_id ?? null, location_type ?? null, status ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

inventoryRouter.get('/locations', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from stock_locations where tenant_id = $1 order by code`, [tenantId]);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

inventoryRouter.get('/locations/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from stock_locations where id = $1 and tenant_id = $2`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Location not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

inventoryRouter.patch('/locations/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { code, name, farm_id, location_type, status } = req.body ?? {};
    const r = await pool.query(
      `update stock_locations set code = coalesce($2, code), name = coalesce($3, name), farm_id = coalesce($4, farm_id), location_type = coalesce($5, location_type), status = coalesce($6, status)
       where id = $1 and tenant_id = $7 returning *`,
      [req.params.id, code ?? null, name ?? null, farm_id ?? null, location_type ?? null, status ?? null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Location not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- Stock items (catalog: SKU, barcode, RFID) ----------
inventoryRouter.post('/items', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { sku, barcode, rfid_tag, name, category, unit, default_expiry_days, status } = req.body ?? {};
    if (!sku || !name || !category) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'sku, name, category are required' } });
    }
    const r = await pool.query(
      `insert into stock_items (tenant_id, sku, barcode, rfid_tag, name, category, unit, default_expiry_days, status)
       values ($1,$2,$3,$4,$5,$6,coalesce($7,'unit'),$8,coalesce($9,'active')) returning *`,
      [tenantId, sku, barcode ?? null, rfid_tag ?? null, name, category, unit ?? null, default_expiry_days ?? null, status ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

inventoryRouter.get('/items', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const category = req.query.category as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (category) {
      params.push(category);
      where += ` and category = $${params.length}`;
    }
    const r = await pool.query(`select * from stock_items ${where} order by sku`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

inventoryRouter.get('/items/by-code', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const barcode = req.query.barcode as string | undefined;
    const rfid = req.query.rfid as string | undefined;
    const sku = req.query.sku as string | undefined;
    if (barcode) {
      const r = await pool.query(`select * from stock_items where tenant_id = $1 and barcode = $2`, [tenantId, barcode]);
      if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Item not found' } });
      return res.json(r.rows[0]);
    }
    if (rfid) {
      const r = await pool.query(`select * from stock_items where tenant_id = $1 and rfid_tag = $2`, [tenantId, rfid]);
      if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Item not found' } });
      return res.json(r.rows[0]);
    }
    if (sku) {
      const r = await pool.query(`select * from stock_items where tenant_id = $1 and sku = $2`, [tenantId, sku]);
      if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Item not found' } });
      return res.json(r.rows[0]);
    }
    return res.status(400).json({ error: { code: 'VALIDATION', message: 'barcode, rfid, or sku query param required' } });
  } catch (err) {
    next(err);
  }
});

inventoryRouter.get('/items/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from stock_items where id = $1 and tenant_id = $2`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Stock item not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

inventoryRouter.patch('/items/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { sku, barcode, rfid_tag, name, category, unit, default_expiry_days, status } = req.body ?? {};
    const r = await pool.query(
      `update stock_items set sku = coalesce($2, sku), barcode = coalesce($3, barcode), rfid_tag = coalesce($4, rfid_tag), name = coalesce($5, name), category = coalesce($6, category), unit = coalesce($7, unit), default_expiry_days = coalesce($8, default_expiry_days), status = coalesce($9, status)
       where id = $1 and tenant_id = $10 returning *`,
      [req.params.id, sku ?? null, barcode ?? null, rfid_tag ?? null, name ?? null, category ?? null, unit ?? null, default_expiry_days ?? null, status ?? null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Stock item not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- Stock balances (real-time inventory) ----------
inventoryRouter.post('/balances', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { location_id, stock_item_id, lot_no, barcode, rfid_tag, quantity, unit, expiry_date, received_date, supplier_id } = req.body ?? {};
    if (!location_id || !stock_item_id) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'location_id and stock_item_id are required' } });
    }
    const loc = await pool.query(`select id from stock_locations where id = $1 and tenant_id = $2`, [location_id, tenantId]);
    if (loc.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Location not found' } });
    const item = await pool.query(`select id from stock_items where id = $1 and tenant_id = $2`, [stock_item_id, tenantId]);
    if (item.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Stock item not found' } });
    const r = await pool.query(
      `insert into stock_balances (location_id, stock_item_id, lot_no, barcode, rfid_tag, quantity, unit, expiry_date, received_date, supplier_id)
       values ($1,$2,$3,$4,$5,coalesce($6,0),coalesce($7,'unit'),$8,$9,$10) returning *`,
      [location_id, stock_item_id, lot_no ?? null, barcode ?? null, rfid_tag ?? null, quantity ?? 0, unit ?? null, expiry_date ?? null, received_date ?? null, supplier_id ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

inventoryRouter.get('/balances', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const locationId = req.query.location_id as string | undefined;
    const stockItemId = req.query.stock_item_id as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'l.tenant_id = $1';
    if (locationId) {
      params.push(locationId);
      where += ` and b.location_id = $${params.length}`;
    }
    if (stockItemId) {
      params.push(stockItemId);
      where += ` and b.stock_item_id = $${params.length}`;
    }
    const r = await pool.query(
      `select b.*, i.sku, i.name as item_name, i.category, l.name as location_name
       from stock_balances b
       join stock_locations l on l.id = b.location_id
       join stock_items i on i.id = b.stock_item_id
       where ${where}
       order by i.sku, b.expiry_date nulls last`,
      params
    );
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

inventoryRouter.patch('/balances/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { quantity, expiry_date, received_date, supplier_id, notes } = req.body ?? {};
    const r = await pool.query(
      `update stock_balances b set quantity = coalesce($2, b.quantity), expiry_date = coalesce($3, b.expiry_date), received_date = coalesce($4, b.received_date), supplier_id = coalesce($5, b.supplier_id), updated_at = now()
       from stock_locations l where b.location_id = l.id and l.tenant_id = $6 and b.id = $1 returning b.*`,
      [req.params.id, quantity ?? null, expiry_date ?? null, received_date ?? null, supplier_id ?? null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Balance not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- Expiry monitoring ----------
inventoryRouter.get('/expiry-alerts', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const days = Math.min(90, Math.max(1, Number(req.query.days) || 30));
    const r = await pool.query(
      `select b.*, i.sku, i.name as item_name, l.name as location_name, b.expiry_date - current_date as days_until_expiry
       from stock_balances b
       join stock_locations l on l.id = b.location_id
       join stock_items i on i.id = b.stock_item_id
       where l.tenant_id = $1 and b.quantity > 0 and b.expiry_date is not null and b.expiry_date <= current_date + $2
       order by b.expiry_date`,
      [tenantId, days]
    );
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

// ---------- Stock movements ----------
inventoryRouter.post('/movements', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { location_id, stock_item_id, movement_type, quantity, balance_id, reference_type, reference_id, movement_date, notes } = req.body ?? {};
    if (!location_id || !stock_item_id || !movement_type || quantity === undefined) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'location_id, stock_item_id, movement_type, quantity are required' } });
    }
    const loc = await pool.query(`select id from stock_locations where id = $1 and tenant_id = $2`, [location_id, tenantId]);
    if (loc.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Location not found' } });
    const r = await pool.query(
      `insert into stock_movements (tenant_id, location_id, stock_item_id, movement_type, quantity, balance_id, reference_type, reference_id, movement_date, notes)
       values ($1,$2,$3,$4,$5,$6,$7,$8,coalesce($9,current_date),$10) returning *`,
      [tenantId, location_id, stock_item_id, movement_type, quantity, balance_id ?? null, reference_type ?? null, reference_id ?? null, movement_date ?? null, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

inventoryRouter.get('/movements', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const locationId = req.query.location_id as string | undefined;
    const from = req.query.from as string | undefined;
    const to = req.query.to as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (locationId) {
      params.push(locationId);
      where += ` and location_id = $${params.length}`;
    }
    if (from) {
      params.push(from);
      where += ` and movement_date >= $${params.length}`;
    }
    if (to) {
      params.push(to);
      where += ` and movement_date <= $${params.length}`;
    }
    const r = await pool.query(`select * from stock_movements ${where} order by movement_date desc, created_at desc limit 500`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

// ---------- Reorder rules ----------
inventoryRouter.post('/reorder-rules', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { location_id, stock_item_id, min_quantity, reorder_point, reorder_quantity, lead_time_days, preferred_supplier_id, active } = req.body ?? {};
    if (!location_id || !stock_item_id || reorder_point === undefined) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'location_id, stock_item_id, reorder_point are required' } });
    }
    const loc = await pool.query(`select id from stock_locations where id = $1 and tenant_id = $2`, [location_id, tenantId]);
    if (loc.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Location not found' } });
    const r = await pool.query(
      `insert into stock_reorder_rules (tenant_id, location_id, stock_item_id, min_quantity, reorder_point, reorder_quantity, lead_time_days, preferred_supplier_id, active)
       values ($1,$2,$3,coalesce($4,0),$5,$6,coalesce($7,3),$8,coalesce($9,true)) returning *`,
      [tenantId, location_id, stock_item_id, min_quantity ?? 0, reorder_point, reorder_quantity ?? null, lead_time_days ?? null, preferred_supplier_id ?? null, active]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

inventoryRouter.get('/reorder-alerts', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(
      `select r.*, l.name as location_name, i.sku, i.name as item_name,
              coalesce(sum(b.quantity), 0) as current_stock
       from stock_reorder_rules r
       join stock_locations l on l.id = r.location_id
       join stock_items i on i.id = r.stock_item_id
       left join stock_balances b on b.location_id = r.location_id and b.stock_item_id = r.stock_item_id
       where r.tenant_id = $1 and r.active = true
       group by r.id, l.name, i.sku, i.name
       having coalesce(sum(b.quantity), 0) <= r.reorder_point`,
      [tenantId]
    );
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

inventoryRouter.get('/reorder-rules', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const locationId = req.query.location_id as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where r.tenant_id = $1';
    if (locationId) {
      params.push(locationId);
      where += ` and r.location_id = $${params.length}`;
    }
    const r = await pool.query(
      `select r.*, l.name as location_name, i.sku, i.name as item_name
       from stock_reorder_rules r join stock_locations l on l.id = r.location_id join stock_items i on i.id = r.stock_item_id
       ${where} and r.active = true order by l.name, i.sku`,
      params
    );
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

inventoryRouter.patch('/reorder-rules/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { location_id, stock_item_id, min_quantity, reorder_point, reorder_quantity, lead_time_days, preferred_supplier_id, active } = req.body ?? {};
    const r = await pool.query(
      `update stock_reorder_rules set location_id = coalesce($2, location_id), stock_item_id = coalesce($3, stock_item_id), min_quantity = coalesce($4, min_quantity), reorder_point = coalesce($5, reorder_point), reorder_quantity = coalesce($6, reorder_quantity), lead_time_days = coalesce($7, lead_time_days), preferred_supplier_id = coalesce($8, preferred_supplier_id), active = coalesce($9, active)
       where id = $1 and tenant_id = $10 returning *`,
      [req.params.id, location_id ?? null, stock_item_id ?? null, min_quantity ?? null, reorder_point ?? null, reorder_quantity ?? null, lead_time_days ?? null, preferred_supplier_id ?? null, active, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Reorder rule not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

inventoryRouter.delete('/reorder-rules/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`delete from stock_reorder_rules where id = $1 and tenant_id = $2 returning id`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Reorder rule not found' } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

// ---------- Purchase orders ----------
inventoryRouter.post('/purchase-orders', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { supplier_id, order_number, status, order_date, expected_delivery_date, total_amount, currency, notes } = req.body ?? {};
    if (!supplier_id || !order_number) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'supplier_id and order_number are required' } });
    }
    const sup = await pool.query(`select id from suppliers where id = $1 and tenant_id = $2`, [supplier_id, tenantId]);
    if (sup.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Supplier not found' } });
    const r = await pool.query(
      `insert into purchase_orders (tenant_id, supplier_id, order_number, status, order_date, expected_delivery_date, total_amount, currency, notes)
       values ($1,$2,$3,coalesce($4,'draft'),coalesce($5,current_date),$6,$7,coalesce($8,'USD'),$9) returning *`,
      [tenantId, supplier_id, order_number, status ?? null, order_date ?? null, expected_delivery_date ?? null, total_amount ?? null, currency ?? null, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

inventoryRouter.get('/purchase-orders', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const status = req.query.status as string | undefined;
    const supplierId = req.query.supplier_id as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (status) {
      params.push(status);
      where += ` and status = $${params.length}`;
    }
    if (supplierId) {
      params.push(supplierId);
      where += ` and supplier_id = $${params.length}`;
    }
    const r = await pool.query(
      `select p.*, s.name as supplier_name from purchase_orders p join suppliers s on s.id = p.supplier_id ${where} order by order_date desc limit 200`,
      params
    );
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

inventoryRouter.get('/purchase-orders/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(
      `select p.*, s.name as supplier_name from purchase_orders p join suppliers s on s.id = p.supplier_id where p.id = $1 and p.tenant_id = $2`,
      [req.params.id, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Purchase order not found' } });
    const lines = await pool.query(
      `select l.*, i.sku, i.name as item_name from purchase_order_lines l join stock_items i on i.id = l.stock_item_id where l.purchase_order_id = $1`,
      [req.params.id]
    );
    res.json({ ...r.rows[0], lines: lines.rows });
  } catch (err) {
    next(err);
  }
});

inventoryRouter.patch('/purchase-orders/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { supplier_id, order_number, status, order_date, expected_delivery_date, total_amount, currency, notes } = req.body ?? {};
    const r = await pool.query(
      `update purchase_orders set supplier_id = coalesce($2, supplier_id), order_number = coalesce($3, order_number), status = coalesce($4, status), order_date = coalesce($5, order_date), expected_delivery_date = coalesce($6, expected_delivery_date), total_amount = coalesce($7, total_amount), currency = coalesce($8, currency), notes = coalesce($9, notes)
       where id = $1 and tenant_id = $10 returning *`,
      [req.params.id, supplier_id ?? null, order_number ?? null, status ?? null, order_date ?? null, expected_delivery_date ?? null, total_amount ?? null, currency ?? null, notes ?? null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Purchase order not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

inventoryRouter.post('/purchase-orders/:poId/lines', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const poId = req.params.poId;
    const { stock_item_id, quantity_ordered, quantity_received, unit_price, notes } = req.body ?? {};
    if (!stock_item_id || quantity_ordered === undefined) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'stock_item_id and quantity_ordered are required' } });
    }
    const po = await pool.query(`select id from purchase_orders where id = $1 and tenant_id = $2`, [poId, tenantId]);
    if (po.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Purchase order not found' } });
    const r = await pool.query(
      `insert into purchase_order_lines (purchase_order_id, stock_item_id, quantity_ordered, quantity_received, unit_price, notes)
       values ($1,$2,$3,coalesce($4,0),$5,$6) returning *`,
      [poId, stock_item_id, quantity_ordered, quantity_received ?? 0, unit_price ?? null, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- Deliveries ----------
inventoryRouter.post('/deliveries', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { purchase_order_id, supplier_id, delivery_number, delivery_date, status, tracking_ref, notes } = req.body ?? {};
    if (!delivery_number || !delivery_date) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'delivery_number and delivery_date are required' } });
    }
    const r = await pool.query(
      `insert into deliveries (tenant_id, purchase_order_id, supplier_id, delivery_number, delivery_date, status, tracking_ref, notes)
       values ($1,$2,$3,$4,$5,coalesce($6,'expected'),$7,$8) returning *`,
      [tenantId, purchase_order_id ?? null, supplier_id ?? null, delivery_number, delivery_date, status ?? null, tracking_ref ?? null, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

inventoryRouter.get('/deliveries', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const status = req.query.status as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where d.tenant_id = $1';
    if (status) {
      params.push(status);
      where += ` and d.status = $${params.length}`;
    }
    const r = await pool.query(
      `select d.*, s.name as supplier_name from deliveries d left join suppliers s on s.id = d.supplier_id ${where} order by delivery_date desc limit 200`,
      params
    );
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

inventoryRouter.get('/deliveries/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(
      `select d.*, s.name as supplier_name from deliveries d left join suppliers s on s.id = d.supplier_id where d.id = $1 and d.tenant_id = $2`,
      [req.params.id, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Delivery not found' } });
    const lines = await pool.query(`select l.*, i.sku, i.name as item_name from delivery_lines l join stock_items i on i.id = l.stock_item_id where l.delivery_id = $1`, [req.params.id]);
    res.json({ ...r.rows[0], lines: lines.rows });
  } catch (err) {
    next(err);
  }
});

inventoryRouter.patch('/deliveries/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { status, tracking_ref, delivery_date, notes } = req.body ?? {};
    const r = await pool.query(
      `update deliveries set status = coalesce($2, status), tracking_ref = coalesce($3, tracking_ref), delivery_date = coalesce($4, delivery_date), notes = coalesce($5, notes)
       where id = $1 and tenant_id = $6 returning *`,
      [req.params.id, status ?? null, tracking_ref ?? null, delivery_date ?? null, notes ?? null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Delivery not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

inventoryRouter.post('/deliveries/:deliveryId/lines', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const deliveryId = req.params.deliveryId;
    const { purchase_order_line_id, stock_item_id, quantity_expected, quantity_received, notes } = req.body ?? {};
    if (!stock_item_id || quantity_expected === undefined) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'stock_item_id and quantity_expected are required' } });
    }
    const d = await pool.query(`select id from deliveries where id = $1 and tenant_id = $2`, [deliveryId, tenantId]);
    if (d.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Delivery not found' } });
    const r = await pool.query(
      `insert into delivery_lines (delivery_id, purchase_order_line_id, stock_item_id, quantity_expected, quantity_received, notes)
       values ($1,$2,$3,$4,coalesce($5,0),$6) returning *`,
      [deliveryId, purchase_order_line_id ?? null, stock_item_id, quantity_expected, quantity_received ?? 0, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- Quality inspection logs ----------
inventoryRouter.post('/quality-inspections', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { reference_type, reference_id, inspection_date, passed, results, inspector, notes, attachments } = req.body ?? {};
    if (!reference_type || !reference_id || !inspection_date || passed === undefined) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'reference_type, reference_id, inspection_date, passed are required' } });
    }
    const r = await pool.query(
      `insert into supply_quality_inspections (tenant_id, reference_type, reference_id, inspection_date, passed, results, inspector, notes, attachments)
       values ($1,$2,$3,$4,$5,coalesce($6,'{}'::jsonb),$7,$8,coalesce($9,'[]'::jsonb)) returning *`,
      [tenantId, reference_type, reference_id, inspection_date, passed, results ? JSON.stringify(results) : null, inspector ?? null, notes ?? null, attachments ? JSON.stringify(attachments) : null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

inventoryRouter.get('/quality-inspections', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const referenceType = req.query.reference_type as string | undefined;
    const referenceId = req.query.reference_id as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (referenceType) {
      params.push(referenceType);
      where += ` and reference_type = $${params.length}`;
    }
    if (referenceId) {
      params.push(referenceId);
      where += ` and reference_id = $${params.length}`;
    }
    const r = await pool.query(`select * from supply_quality_inspections ${where} order by inspection_date desc limit 200`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});
