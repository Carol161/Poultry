import { Router } from 'express';
import { pool } from '../db/pool.js';

export const productionRouter = Router();

function ensureTenant(req: { tenantId?: string }) {
  if (!req.tenantId) throw new Error('Tenant required');
  return req.tenantId;
}

// ---------- Egg grading templates ----------
productionRouter.post('/egg-grading-templates', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { name, grades, active } = req.body ?? {};
    if (!name || !grades) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'name and grades are required' } });
    }
    const r = await pool.query(
      `insert into egg_grading_templates (tenant_id, name, grades, active) values ($1,$2,$3,coalesce($4,true)) returning *`,
      [tenantId, name, JSON.stringify(grades), active]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

productionRouter.get('/egg-grading-templates', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from egg_grading_templates where tenant_id = $1 order by name`, [tenantId]);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

productionRouter.get('/egg-grading-templates/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from egg_grading_templates where id = $1 and tenant_id = $2`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Template not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

productionRouter.patch('/egg-grading-templates/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { name, grades, active } = req.body ?? {};
    const r = await pool.query(
      `update egg_grading_templates set name = coalesce($2, name), grades = coalesce($3, grades), active = coalesce($4, active) where id = $1 and tenant_id = $5 returning *`,
      [req.params.id, name ?? null, grades ? JSON.stringify(grades) : null, active, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Template not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

productionRouter.delete('/egg-grading-templates/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`delete from egg_grading_templates where id = $1 and tenant_id = $2 returning id`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Template not found' } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

// ---------- Production forecasts ----------
productionRouter.post('/forecasts', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { scope_type, scope_id, forecast_date, forecast_eggs, forecast_egg_mass_kg, method, notes } = req.body ?? {};
    if (!scope_type || !scope_id || !forecast_date) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'scope_type, scope_id, forecast_date are required' } });
    }
    const r = await pool.query(
      `insert into production_forecasts (tenant_id, scope_type, scope_id, forecast_date, forecast_eggs, forecast_egg_mass_kg, method, notes)
       values ($1,$2,$3,$4,$5,$6,$7,$8) returning *`,
      [tenantId, scope_type, scope_id, forecast_date, forecast_eggs ?? null, forecast_egg_mass_kg ?? null, method ?? null, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

productionRouter.get('/forecasts', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const scopeType = req.query.scope_type as string | undefined;
    const scopeId = req.query.scope_id as string | undefined;
    const from = req.query.from as string | undefined;
    const to = req.query.to as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (scopeType) {
      params.push(scopeType);
      where += ` and scope_type = $${params.length}`;
    }
    if (scopeId) {
      params.push(scopeId);
      where += ` and scope_id = $${params.length}`;
    }
    if (from) {
      params.push(from);
      where += ` and forecast_date >= $${params.length}`;
    }
    if (to) {
      params.push(to);
      where += ` and forecast_date <= $${params.length}`;
    }
    const r = await pool.query(`select * from production_forecasts ${where} order by forecast_date desc limit 500`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

productionRouter.get('/forecasts/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from production_forecasts where id = $1 and tenant_id = $2`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Forecast not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

productionRouter.patch('/forecasts/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { scope_type, scope_id, forecast_date, forecast_eggs, forecast_egg_mass_kg, method, notes } = req.body ?? {};
    const r = await pool.query(
      `update production_forecasts set scope_type = coalesce($2, scope_type), scope_id = coalesce($3, scope_id), forecast_date = coalesce($4, forecast_date),
         forecast_eggs = coalesce($5, forecast_eggs), forecast_egg_mass_kg = coalesce($6, forecast_egg_mass_kg), method = coalesce($7, method), notes = coalesce($8, notes)
       where id = $1 and tenant_id = $9 returning *`,
      [req.params.id, scope_type ?? null, scope_id ?? null, forecast_date ?? null, forecast_eggs ?? null, forecast_egg_mass_kg ?? null, method ?? null, notes ?? null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Forecast not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

productionRouter.delete('/forecasts/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`delete from production_forecasts where id = $1 and tenant_id = $2 returning id`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Forecast not found' } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

// ---------- Hatcheries ----------
productionRouter.post('/hatcheries', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { code, name, address, status } = req.body ?? {};
    if (!name) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'name is required' } });
    }
    const r = await pool.query(
      `insert into hatcheries (tenant_id, code, name, address, status) values ($1,$2,$3,$4,coalesce($5,'active')) returning *`,
      [tenantId, code ?? null, name, address ?? null, status ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

productionRouter.get('/hatcheries', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from hatcheries where tenant_id = $1 order by name`, [tenantId]);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

productionRouter.get('/hatcheries/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from hatcheries where id = $1 and tenant_id = $2`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Hatchery not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

productionRouter.patch('/hatcheries/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { code, name, address, status } = req.body ?? {};
    const r = await pool.query(
      `update hatcheries set code = coalesce($2, code), name = coalesce($3, name), address = coalesce($4, address), status = coalesce($5, status) where id = $1 and tenant_id = $6 returning *`,
      [req.params.id, code ?? null, name ?? null, address ?? null, status ?? null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Hatchery not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- Hatchery egg receipts ----------
productionRouter.post('/hatcheries/:hatcheryId/egg-receipts', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const hatcheryId = req.params.hatcheryId;
    const { source_batch_id, receipt_date, eggs_received, eggs_fertile_sample, eggs_infertile_sample, avg_weight_g, notes } = req.body ?? {};
    if (!receipt_date || eggs_received === undefined) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'receipt_date and eggs_received are required' } });
    }
    const h = await pool.query(`select id from hatcheries where id = $1 and tenant_id = $2`, [hatcheryId, tenantId]);
    if (h.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Hatchery not found' } });
    const r = await pool.query(
      `insert into hatchery_egg_receipts (hatchery_id, source_batch_id, receipt_date, eggs_received, eggs_fertile_sample, eggs_infertile_sample, avg_weight_g, notes)
       values ($1,$2,$3,$4,$5,$6,$7,$8) returning *`,
      [hatcheryId, source_batch_id ?? null, receipt_date, eggs_received, eggs_fertile_sample ?? null, eggs_infertile_sample ?? null, avg_weight_g ?? null, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

productionRouter.get('/hatcheries/:hatcheryId/egg-receipts', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const hatcheryId = req.params.hatcheryId;
    const h = await pool.query(`select id from hatcheries where id = $1 and tenant_id = $2`, [hatcheryId, tenantId]);
    if (h.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Hatchery not found' } });
    const r = await pool.query(
      `select * from hatchery_egg_receipts where hatchery_id = $1 order by receipt_date desc`,
      [hatcheryId]
    );
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

// ---------- Incubation batches ----------
productionRouter.post('/incubation-batches', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { hatchery_id, batch_number, egg_source_batch_id, set_date, total_eggs_set, incubator_id, status } = req.body ?? {};
    if (!batch_number || !set_date || total_eggs_set === undefined) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'batch_number, set_date, total_eggs_set are required' } });
    }
    if (hatchery_id) {
      const h = await pool.query(`select id from hatcheries where id = $1 and tenant_id = $2`, [hatchery_id, tenantId]);
      if (h.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Hatchery not found' } });
    }
    const r = await pool.query(
      `insert into incubation_batches (tenant_id, hatchery_id, batch_number, egg_source_batch_id, set_date, total_eggs_set, incubator_id, status)
       values ($1,$2,$3,$4,$5,$6,$7,coalesce($8,'active')) returning *`,
      [tenantId, hatchery_id ?? null, batch_number, egg_source_batch_id ?? null, set_date, total_eggs_set, incubator_id ?? null, status ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

productionRouter.get('/incubation-batches', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const hatcheryId = req.query.hatchery_id as string | undefined;
    const status = req.query.status as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (hatcheryId) {
      params.push(hatcheryId);
      where += ` and hatchery_id = $${params.length}`;
    }
    if (status) {
      params.push(status);
      where += ` and status = $${params.length}`;
    }
    const r = await pool.query(
      `select i.*, h.name as hatchery_name from incubation_batches i left join hatcheries h on h.id = i.hatchery_id ${where} order by set_date desc limit 200`,
      params
    );
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

productionRouter.get('/incubation-batches/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select i.*, h.name as hatchery_name from incubation_batches i left join hatcheries h on h.id = i.hatchery_id where i.id = $1 and i.tenant_id = $2`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Incubation batch not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

productionRouter.patch('/incubation-batches/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { hatchery_id, batch_number, egg_source_batch_id, set_date, total_eggs_set, incubator_id, status } = req.body ?? {};
    const r = await pool.query(
      `update incubation_batches set hatchery_id = coalesce($2, hatchery_id), batch_number = coalesce($3, batch_number), egg_source_batch_id = coalesce($4, egg_source_batch_id),
         set_date = coalesce($5, set_date), total_eggs_set = coalesce($6, total_eggs_set), incubator_id = coalesce($7, incubator_id), status = coalesce($8, status)
       where id = $1 and tenant_id = $9 returning *`,
      [req.params.id, hatchery_id ?? null, batch_number ?? null, egg_source_batch_id ?? null, set_date ?? null, total_eggs_set ?? null, incubator_id ?? null, status ?? null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Incubation batch not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- Incubation monitoring ----------
productionRouter.post('/incubation-batches/:batchId/monitoring', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const batchId = req.params.batchId;
    const { check_time, temperature, humidity, turn_status, co2_level, notes } = req.body ?? {};
    const batch = await pool.query(`select id from incubation_batches where id = $1 and tenant_id = $2`, [batchId, tenantId]);
    if (batch.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Incubation batch not found' } });
    const r = await pool.query(
      `insert into incubation_monitoring (incubation_batch_id, check_time, temperature, humidity, turn_status, co2_level, notes)
       values ($1,coalesce($2,now()),$3,$4,$5,$6,$7) returning *`,
      [batchId, check_time ?? null, temperature ?? null, humidity ?? null, turn_status ?? null, co2_level ?? null, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

productionRouter.get('/incubation-batches/:batchId/monitoring', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const batchId = req.params.batchId;
    const batch = await pool.query(`select id from incubation_batches where id = $1 and tenant_id = $2`, [batchId, tenantId]);
    if (batch.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Incubation batch not found' } });
    const r = await pool.query(`select * from incubation_monitoring where incubation_batch_id = $1 order by check_time desc limit 500`, [batchId]);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

// ---------- Hatchery results ----------
productionRouter.post('/hatchery-results', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { incubation_batch_id, hatch_date, chicks_hatched, chicks_culls, unhatched_eggs, fertility_pct, hatchability_pct, notes } = req.body ?? {};
    if (!incubation_batch_id || !hatch_date || chicks_hatched === undefined) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'incubation_batch_id, hatch_date, chicks_hatched are required' } });
    }
    const batch = await pool.query(`select id from incubation_batches where id = $1 and tenant_id = $2`, [incubation_batch_id, tenantId]);
    if (batch.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Incubation batch not found' } });
    const r = await pool.query(
      `insert into hatchery_results (incubation_batch_id, hatch_date, chicks_hatched, chicks_culls, unhatched_eggs, fertility_pct, hatchability_pct, notes)
       values ($1,$2,$3,$4,$5,$6,$7,$8)
       on conflict (incubation_batch_id) do update set hatch_date = excluded.hatch_date, chicks_hatched = excluded.chicks_hatched, chicks_culls = excluded.chicks_culls,
         unhatched_eggs = excluded.unhatched_eggs, fertility_pct = excluded.fertility_pct, hatchability_pct = excluded.hatchability_pct, notes = excluded.notes
       returning *`,
      [incubation_batch_id, hatch_date, chicks_hatched, chicks_culls ?? null, unhatched_eggs ?? null, fertility_pct ?? null, hatchability_pct ?? null, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

productionRouter.get('/hatchery-results', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const incubationBatchId = req.query.incubation_batch_id as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'i.tenant_id = $1';
    if (incubationBatchId) {
      params.push(incubationBatchId);
      where += ` and r.incubation_batch_id = $${params.length}`;
    }
    const r = await pool.query(
      `select r.*, i.batch_number, i.set_date, i.total_eggs_set
       from hatchery_results r
       join incubation_batches i on i.id = r.incubation_batch_id
       where ${where}
       order by r.hatch_date desc limit 200`,
      params
    );
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

productionRouter.get('/hatchery-results/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(
      `select r.*, i.batch_number, i.set_date, i.total_eggs_set from hatchery_results r join incubation_batches i on i.id = r.incubation_batch_id where r.id = $1 and i.tenant_id = $2`,
      [req.params.id, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Hatchery result not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

productionRouter.patch('/hatchery-results/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { hatch_date, chicks_hatched, chicks_culls, unhatched_eggs, fertility_pct, hatchability_pct, notes } = req.body ?? {};
    const r = await pool.query(
      `update hatchery_results r set hatch_date = coalesce($2, hatch_date), chicks_hatched = coalesce($3, chicks_hatched), chicks_culls = coalesce($4, chicks_culls),
         unhatched_eggs = coalesce($5, unhatched_eggs), fertility_pct = coalesce($6, fertility_pct), hatchability_pct = coalesce($7, hatchability_pct), notes = coalesce($8, notes)
       from incubation_batches i where r.incubation_batch_id = i.id and i.tenant_id = $9 and r.id = $1
       returning r.*`,
      [req.params.id, hatch_date ?? null, chicks_hatched ?? null, chicks_culls ?? null, unhatched_eggs ?? null, fertility_pct ?? null, hatchability_pct ?? null, notes ?? null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Hatchery result not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- Chick quality assessments ----------
productionRouter.post('/chick-quality', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { hatchery_result_id, assessment_date, sample_size, avg_score, defect_counts, notes } = req.body ?? {};
    if (!hatchery_result_id || !assessment_date) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'hatchery_result_id and assessment_date are required' } });
    }
    const hr = await pool.query(
      `select r.id from hatchery_results r join incubation_batches i on i.id = r.incubation_batch_id where r.id = $1 and i.tenant_id = $2`,
      [hatchery_result_id, tenantId]
    );
    if (hr.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Hatchery result not found' } });
    const r = await pool.query(
      `insert into chick_quality_assessments (hatchery_result_id, assessment_date, sample_size, avg_score, defect_counts, notes)
       values ($1,$2,$3,$4,coalesce($5,'{}'::jsonb),$6) returning *`,
      [hatchery_result_id, assessment_date, sample_size ?? null, avg_score ?? null, defect_counts ? JSON.stringify(defect_counts) : null, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

productionRouter.get('/chick-quality', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const hatcheryResultId = req.query.hatchery_result_id as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'i.tenant_id = $1';
    if (hatcheryResultId) {
      params.push(hatcheryResultId);
      where += ` and c.hatchery_result_id = $${params.length}`;
    }
    const r = await pool.query(
      `select c.*, r.hatch_date, r.chicks_hatched
       from chick_quality_assessments c
       join hatchery_results r on r.id = c.hatchery_result_id
       join incubation_batches i on i.id = r.incubation_batch_id
       where ${where}
       order by c.assessment_date desc limit 200`,
      params
    );
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

productionRouter.get('/chick-quality/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(
      `select c.* from chick_quality_assessments c join hatchery_results r on r.id = c.hatchery_result_id join incubation_batches i on i.id = r.incubation_batch_id where c.id = $1 and i.tenant_id = $2`,
      [req.params.id, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Chick quality assessment not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

productionRouter.patch('/chick-quality/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { assessment_date, sample_size, avg_score, defect_counts, notes } = req.body ?? {};
    const r = await pool.query(
      `update chick_quality_assessments c set assessment_date = coalesce($2, assessment_date), sample_size = coalesce($3, sample_size), avg_score = coalesce($4, avg_score), defect_counts = coalesce($5, defect_counts), notes = coalesce($6, notes)
       from hatchery_results r, incubation_batches i where c.hatchery_result_id = r.id and r.incubation_batch_id = i.id and i.tenant_id = $7 and c.id = $1
       returning c.*`,
      [req.params.id, assessment_date ?? null, sample_size ?? null, avg_score ?? null, defect_counts ? JSON.stringify(defect_counts) : null, notes ?? null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Chick quality assessment not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

productionRouter.delete('/chick-quality/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(
      `delete from chick_quality_assessments c using hatchery_results r, incubation_batches i where c.hatchery_result_id = r.id and r.incubation_batch_id = i.id and i.tenant_id = $1 and c.id = $2 returning c.id`,
      [tenantId, req.params.id]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Chick quality assessment not found' } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});
