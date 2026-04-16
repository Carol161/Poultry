import { Router } from 'express';
import { pool } from '../db/pool.js';

export const feedRouter = Router();

function ensureTenant(req: { tenantId?: string }) {
  if (!req.tenantId) throw new Error('Tenant required');
  return req.tenantId;
}

// ---------- Feed suppliers ----------
feedRouter.post('/suppliers', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { code, name, contact_info, address, payment_terms, notes, status } = req.body ?? {};
    if (!name || typeof name !== 'string') {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'name is required' } });
    }
    const r = await pool.query(
      `insert into feed_suppliers (tenant_id, code, name, contact_info, address, payment_terms, notes, status)
       values ($1,$2,$3,$4,$5,$6,$7,coalesce($8,'active'))
       returning *`,
      [tenantId, code ?? null, name, contact_info ? JSON.stringify(contact_info) : '{}', address ?? null, payment_terms ?? null, notes ?? null, status ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

feedRouter.get('/suppliers', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from feed_suppliers where tenant_id = $1 order by name`, [tenantId]);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

feedRouter.get('/suppliers/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from feed_suppliers where id = $1 and tenant_id = $2`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Supplier not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

feedRouter.patch('/suppliers/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { code, name, contact_info, address, payment_terms, notes, status } = req.body ?? {};
    const r = await pool.query(
      `update feed_suppliers set
         code = coalesce($2, code), name = coalesce($3, name), contact_info = coalesce($4, contact_info),
         address = coalesce($5, address), payment_terms = coalesce($6, payment_terms), notes = coalesce($7, notes), status = coalesce($8, status)
       where id = $1 and tenant_id = $9
       returning *`,
      [req.params.id, code ?? null, name ?? null, contact_info ? JSON.stringify(contact_info) : null, address ?? null, payment_terms ?? null, notes ?? null, status ?? null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Supplier not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- Raw materials ----------
feedRouter.post('/raw-materials', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { code, name, category, unit, default_unit_cost, specs, active } = req.body ?? {};
    if (!code || !name || !category) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'code, name, category are required' } });
    }
    const r = await pool.query(
      `insert into raw_materials (tenant_id, code, name, category, unit, default_unit_cost, specs, active)
       values ($1,$2,$3,$4,coalesce($5,'kg'),$6,coalesce($7,'{}'::jsonb),coalesce($8,true))
       returning *`,
      [tenantId, code, name, category, unit ?? null, default_unit_cost ?? null, specs ? JSON.stringify(specs) : null, active]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

feedRouter.get('/raw-materials', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from raw_materials where tenant_id = $1 order by code`, [tenantId]);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

feedRouter.get('/raw-materials/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from raw_materials where id = $1 and tenant_id = $2`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Raw material not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

feedRouter.patch('/raw-materials/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { code, name, category, unit, default_unit_cost, specs, active } = req.body ?? {};
    const r = await pool.query(
      `update raw_materials set
         code = coalesce($2, code), name = coalesce($3, name), category = coalesce($4, category), unit = coalesce($5, unit),
         default_unit_cost = coalesce($6, default_unit_cost), specs = coalesce($7, specs), active = coalesce($8, active)
       where id = $1 and tenant_id = $9
       returning *`,
      [req.params.id, code ?? null, name ?? null, category ?? null, unit ?? null, default_unit_cost ?? null, specs ? JSON.stringify(specs) : null, active, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Raw material not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- Feed formulations ----------
feedRouter.post('/formulations', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { code, name, description, version, status } = req.body ?? {};
    if (!code || !name) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'code and name are required' } });
    }
    const r = await pool.query(
      `insert into feed_formulations (tenant_id, code, name, description, version, status)
       values ($1,$2,$3,$4,coalesce($5,1),coalesce($6,'draft'))
       returning *`,
      [tenantId, code, name, description ?? null, version ?? null, status ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

feedRouter.get('/formulations', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from feed_formulations where tenant_id = $1 order by code, version desc`, [tenantId]);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

feedRouter.get('/formulations/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from feed_formulations where id = $1 and tenant_id = $2`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Formulation not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

feedRouter.patch('/formulations/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { code, name, description, version, status } = req.body ?? {};
    const r = await pool.query(
      `update feed_formulations set
         code = coalesce($2, code), name = coalesce($3, name), description = coalesce($4, description),
         version = coalesce($5, version), status = coalesce($6, status)
       where id = $1 and tenant_id = $7
       returning *`,
      [req.params.id, code ?? null, name ?? null, description ?? null, version ?? null, status ?? null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Formulation not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// Formulation ingredients
feedRouter.post('/formulations/:formId/ingredients', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const formId = req.params.formId;
    const { raw_material_id, quantity_per_tonne, unit, percentage } = req.body ?? {};
    if (!raw_material_id || quantity_per_tonne === undefined || quantity_per_tonne === null) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'raw_material_id and quantity_per_tonne are required' } });
    }
    const form = await pool.query(`select id from feed_formulations where id = $1 and tenant_id = $2`, [formId, tenantId]);
    if (form.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Formulation not found' } });
    const r = await pool.query(
      `insert into feed_formulation_ingredients (formulation_id, raw_material_id, quantity_per_tonne, unit, percentage)
       values ($1,$2,$3,coalesce($4,'kg'),$5)
       on conflict (formulation_id, raw_material_id) do update set quantity_per_tonne = excluded.quantity_per_tonne, unit = excluded.unit, percentage = excluded.percentage
       returning *`,
      [formId, raw_material_id, quantity_per_tonne, unit ?? null, percentage ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

feedRouter.get('/formulations/:formId/ingredients', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const formId = req.params.formId;
    const form = await pool.query(`select id from feed_formulations where id = $1 and tenant_id = $2`, [formId, tenantId]);
    if (form.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Formulation not found' } });
    const r = await pool.query(
      `select i.*, r.code as raw_material_code, r.name as raw_material_name
       from feed_formulation_ingredients i
       join raw_materials r on r.id = i.raw_material_id
       where i.formulation_id = $1
       order by i.quantity_per_tonne desc`,
      [formId]
    );
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

feedRouter.delete('/formulations/:formId/ingredients/:ingId', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { formId, ingId } = req.params;
    const form = await pool.query(`select id from feed_formulations where id = $1 and tenant_id = $2`, [formId, tenantId]);
    if (form.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Formulation not found' } });
    const r = await pool.query(
      `delete from feed_formulation_ingredients where id = $1 and formulation_id = $2 returning id`,
      [ingId, formId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Ingredient not found' } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

// ---------- Feed products ----------
feedRouter.post('/products', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const {
      code, name, formulation_id, feed_type, species, bird_type, age_min_days, age_max_days, unit, default_unit_cost, active
    } = req.body ?? {};
    if (!code || !name || !feed_type) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'code, name, feed_type are required' } });
    }
    const r = await pool.query(
      `insert into feed_products (tenant_id, code, name, formulation_id, feed_type, species, bird_type, age_min_days, age_max_days, unit, default_unit_cost, active)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,coalesce($10,'kg'),$11,coalesce($12,true))
       returning *`,
      [tenantId, code, name, formulation_id ?? null, feed_type, species ?? null, bird_type ?? null, age_min_days ?? null, age_max_days ?? null, unit ?? null, default_unit_cost ?? null, active]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

feedRouter.get('/products', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from feed_products where tenant_id = $1 order by code`, [tenantId]);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

feedRouter.get('/products/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from feed_products where id = $1 and tenant_id = $2`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Feed product not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

feedRouter.patch('/products/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const {
      code, name, formulation_id, feed_type, species, bird_type, age_min_days, age_max_days, unit, default_unit_cost, active
    } = req.body ?? {};
    const r = await pool.query(
      `update feed_products set
         code = coalesce($2, code), name = coalesce($3, name), formulation_id = coalesce($4, formulation_id), feed_type = coalesce($5, feed_type),
         species = coalesce($6, species), bird_type = coalesce($7, bird_type), age_min_days = coalesce($8, age_min_days), age_max_days = coalesce($9, age_max_days),
         unit = coalesce($10, unit), default_unit_cost = coalesce($11, default_unit_cost), active = coalesce($12, active)
       where id = $1 and tenant_id = $13
       returning *`,
      [req.params.id, code ?? null, name ?? null, formulation_id ?? null, feed_type ?? null, species ?? null, bird_type ?? null, age_min_days ?? null, age_max_days ?? null, unit ?? null, default_unit_cost ?? null, active, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Feed product not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- Feed storage locations ----------
feedRouter.post('/locations', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { farm_id, site_id, name, location_type, capacity_kg, notes } = req.body ?? {};
    if (!name || !location_type) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'name and location_type are required' } });
    }
    if (farm_id) {
      const f = await pool.query(`select id from farms where id = $1 and tenant_id = $2`, [farm_id, tenantId]);
      if (f.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Farm not found' } });
    }
    if (site_id) {
      const s = await pool.query(`select s.id from sites s join farms f on f.id = s.farm_id where s.id = $1 and f.tenant_id = $2`, [site_id, tenantId]);
      if (s.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Site not found' } });
    }
    const r = await pool.query(
      `insert into feed_storage_locations (tenant_id, farm_id, site_id, name, location_type, capacity_kg, notes)
       values ($1,$2,$3,$4,$5,$6,$7)
       returning *`,
      [tenantId, farm_id ?? null, site_id ?? null, name, location_type, capacity_kg ?? null, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

feedRouter.get('/locations', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const farmId = req.query.farm_id as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (farmId) {
        params.push(farmId);
        where += ` and farm_id = $${params.length}`;
    }
    const r = await pool.query(`select * from feed_storage_locations ${where} order by name`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

feedRouter.get('/locations/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from feed_storage_locations where id = $1 and tenant_id = $2`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Location not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

feedRouter.patch('/locations/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { farm_id, site_id, name, location_type, capacity_kg, notes } = req.body ?? {};
    const r = await pool.query(
      `update feed_storage_locations set
         farm_id = coalesce($2, farm_id), site_id = coalesce($3, site_id), name = coalesce($4, name),
         location_type = coalesce($5, location_type), capacity_kg = coalesce($6, capacity_kg), notes = coalesce($7, notes)
       where id = $1 and tenant_id = $8
       returning *`,
      [req.params.id, farm_id ?? null, site_id ?? null, name ?? null, location_type ?? null, capacity_kg ?? null, notes ?? null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Location not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- Raw material inventory ----------
feedRouter.post('/raw-inventory', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { location_id, raw_material_id, lot_no, quantity, unit, received_date, expiry_date, unit_cost, supplier_id, notes } = req.body ?? {};
    if (!location_id || !raw_material_id) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'location_id and raw_material_id are required' } });
    }
    const loc = await pool.query(`select id from feed_storage_locations where id = $1 and tenant_id = $2`, [location_id, tenantId]);
    if (loc.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Location not found' } });
    const r = await pool.query(
      `insert into raw_material_inventory (location_id, raw_material_id, lot_no, quantity, unit, received_date, expiry_date, unit_cost, supplier_id, notes)
       values ($1,$2,$3,coalesce($4,0),coalesce($5,'kg'),$6,$7,$8,$9,$10)
       returning *`,
      [location_id, raw_material_id, lot_no ?? null, quantity ?? 0, unit ?? null, received_date ?? null, expiry_date ?? null, unit_cost ?? null, supplier_id ?? null, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

feedRouter.get('/raw-inventory', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const locationId = req.query.location_id as string | undefined;
    const rawMaterialId = req.query.raw_material_id as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'l.tenant_id = $1';
    if (locationId) {
      params.push(locationId);
      where += ` and i.location_id = $${params.length}`;
    }
    if (rawMaterialId) {
      params.push(rawMaterialId);
      where += ` and i.raw_material_id = $${params.length}`;
    }
    const r = await pool.query(
      `select i.*, r.code as raw_material_code, r.name as raw_material_name
       from raw_material_inventory i
       join feed_storage_locations l on l.id = i.location_id
       join raw_materials r on r.id = i.raw_material_id
       where ${where}
       order by i.expiry_date nulls last, i.received_date nulls last`,
      params
    );
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

feedRouter.patch('/raw-inventory/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { quantity, unit_cost, notes } = req.body ?? {};
    const r = await pool.query(
      `update raw_material_inventory i set quantity = coalesce($2, i.quantity), unit_cost = coalesce($3, i.unit_cost), notes = coalesce($4, i.notes), updated_at = now()
       from feed_storage_locations l
       where i.location_id = l.id and l.tenant_id = $5 and i.id = $1
       returning i.*`,
      [req.params.id, quantity ?? null, unit_cost ?? null, notes ?? null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Raw material inventory not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- Feed inventory ----------
feedRouter.post('/inventory', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { location_id, feed_product_id, lot_no, quantity_kg, received_date, expiry_date, unit_cost, supplier_id, notes } = req.body ?? {};
    if (!location_id || !feed_product_id) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'location_id and feed_product_id are required' } });
    }
    const loc = await pool.query(`select id from feed_storage_locations where id = $1 and tenant_id = $2`, [location_id, tenantId]);
    if (loc.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Location not found' } });
    const r = await pool.query(
      `insert into feed_inventory (location_id, feed_product_id, lot_no, quantity_kg, received_date, expiry_date, unit_cost, supplier_id, notes)
       values ($1,$2,$3,coalesce($4,0),$5,$6,$7,$8,$9)
       returning *`,
      [location_id, feed_product_id, lot_no ?? null, quantity_kg ?? 0, received_date ?? null, expiry_date ?? null, unit_cost ?? null, supplier_id ?? null, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

feedRouter.get('/inventory', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const locationId = req.query.location_id as string | undefined;
    const feedProductId = req.query.feed_product_id as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'l.tenant_id = $1';
    if (locationId) {
      params.push(locationId);
      where += ` and i.location_id = $${params.length}`;
    }
    if (feedProductId) {
      params.push(feedProductId);
      where += ` and i.feed_product_id = $${params.length}`;
    }
    const r = await pool.query(
      `select i.*, p.code as feed_product_code, p.name as feed_product_name, p.feed_type
       from feed_inventory i
       join feed_storage_locations l on l.id = i.location_id
       join feed_products p on p.id = i.feed_product_id
       where ${where}
       order by i.expiry_date nulls last, i.received_date nulls last`,
      params
    );
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

feedRouter.patch('/inventory/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { quantity_kg, unit_cost, notes } = req.body ?? {};
    const r = await pool.query(
      `update feed_inventory i set quantity_kg = coalesce($2, i.quantity_kg), unit_cost = coalesce($3, i.unit_cost), notes = coalesce($4, i.notes), updated_at = now()
       from feed_storage_locations l
       where i.location_id = l.id and l.tenant_id = $5 and i.id = $1
       returning i.*`,
      [req.params.id, quantity_kg ?? null, unit_cost ?? null, notes ?? null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Feed inventory not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- QC records ----------
feedRouter.post('/qc', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { record_type, reference_type, reference_id, lot_no, qc_date, passed, results, tested_by, notes, attachments } = req.body ?? {};
    if (!record_type || !reference_type || !reference_id || !qc_date || passed === undefined) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'record_type, reference_type, reference_id, qc_date, passed are required' } });
    }
    const r = await pool.query(
      `insert into feed_qc_records (tenant_id, record_type, reference_type, reference_id, lot_no, qc_date, passed, results, tested_by, notes, attachments)
       values ($1,$2,$3,$4,$5,$6,$7,coalesce($8,'{}'::jsonb),$9,$10,coalesce($11,'[]'::jsonb))
       returning *`,
      [tenantId, record_type, reference_type, reference_id, lot_no ?? null, qc_date, passed, results ? JSON.stringify(results) : null, tested_by ?? null, notes ?? null, attachments ? JSON.stringify(attachments) : null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

feedRouter.get('/qc', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const referenceType = req.query.reference_type as string | undefined;
    const referenceId = req.query.reference_id as string | undefined;
    const from = req.query.from as string | undefined;
    const to = req.query.to as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'tenant_id = $1';
    if (referenceType) {
      params.push(referenceType);
      where += ` and reference_type = $${params.length}`;
    }
    if (referenceId) {
      params.push(referenceId);
      where += ` and reference_id = $${params.length}`;
    }
    if (from) {
      params.push(from);
      where += ` and qc_date >= $${params.length}`;
    }
    if (to) {
      params.push(to);
      where += ` and qc_date <= $${params.length}`;
    }
    const r = await pool.query(`select * from feed_qc_records where ${where} order by qc_date desc limit 500`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

// ---------- Reorder rules ----------
feedRouter.post('/reorder-rules', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { location_id, feed_product_id, min_stock_kg, reorder_point_kg, reorder_quantity_kg, lead_time_days, preferred_supplier_id, active, notes } = req.body ?? {};
    if (!location_id || reorder_point_kg === undefined || reorder_point_kg === null) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'location_id and reorder_point_kg are required' } });
    }
    const loc = await pool.query(`select id from feed_storage_locations where id = $1 and tenant_id = $2`, [location_id, tenantId]);
    if (loc.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Location not found' } });
    const r = await pool.query(
      `insert into feed_reorder_rules (tenant_id, location_id, feed_product_id, min_stock_kg, reorder_point_kg, reorder_quantity_kg, lead_time_days, preferred_supplier_id, active, notes)
       values ($1,$2,$3,coalesce($4,0),$5,$6,coalesce($7,3),$8,coalesce($9,true),$10)
       returning *`,
      [tenantId, location_id, feed_product_id ?? null, min_stock_kg ?? 0, reorder_point_kg, reorder_quantity_kg ?? null, lead_time_days ?? null, preferred_supplier_id ?? null, active, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

feedRouter.get('/reorder-rules', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const locationId = req.query.location_id as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'r.tenant_id = $1';
    if (locationId) {
      params.push(locationId);
      where += ` and r.location_id = $${params.length}`;
    }
    const r = await pool.query(
      `select r.*, l.name as location_name, p.code as feed_product_code, p.name as feed_product_name, s.name as supplier_name
       from feed_reorder_rules r
       left join feed_storage_locations l on l.id = r.location_id
       left join feed_products p on p.id = r.feed_product_id
       left join feed_suppliers s on s.id = r.preferred_supplier_id
       where ${where} and r.active = true
       order by l.name, p.name`,
      params
    );
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

feedRouter.get('/reorder-rules/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from feed_reorder_rules where id = $1 and tenant_id = $2`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Reorder rule not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

feedRouter.patch('/reorder-rules/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { location_id, feed_product_id, min_stock_kg, reorder_point_kg, reorder_quantity_kg, lead_time_days, preferred_supplier_id, active, notes } = req.body ?? {};
    const r = await pool.query(
      `update feed_reorder_rules set
         location_id = coalesce($2, location_id), feed_product_id = coalesce($3, feed_product_id), min_stock_kg = coalesce($4, min_stock_kg),
         reorder_point_kg = coalesce($5, reorder_point_kg), reorder_quantity_kg = coalesce($6, reorder_quantity_kg), lead_time_days = coalesce($7, lead_time_days),
         preferred_supplier_id = coalesce($8, preferred_supplier_id), active = coalesce($9, active), notes = coalesce($10, notes)
       where id = $1 and tenant_id = $11
       returning *`,
      [req.params.id, location_id ?? null, feed_product_id ?? null, min_stock_kg ?? null, reorder_point_kg ?? null, reorder_quantity_kg ?? null, lead_time_days ?? null, preferred_supplier_id ?? null, active, notes ?? null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Reorder rule not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

feedRouter.delete('/reorder-rules/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`delete from feed_reorder_rules where id = $1 and tenant_id = $2 returning id`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Reorder rule not found' } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

// ---------- Batch feed cost (consumption analytics) ----------
feedRouter.get('/batch-cost', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const batchId = req.query.batch_id as string;
    if (!batchId) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'batch_id query param is required' } });
    }
    const batch = await pool.query(`select id from batches where id = $1 and tenant_id = $2`, [batchId, tenantId]);
    if (batch.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Batch not found' } });
    const r = await pool.query(`select * from v_batch_feed_cost where batch_id = $1`, [batchId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'No feed cost data for batch' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});
