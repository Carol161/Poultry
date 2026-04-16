import { Router } from 'express';
import { pool } from '../db/pool.js';

export const batchesRouter = Router();

// Create batch
batchesRouter.post('/', async (req, res, next) => {
  try {
    const tenantId = req.tenantId!;
    const {
      farm_id,
      site_id,
      house_id,
      code,
      bird_type,
      breed_id,
      placement_date,
      initial_headcount,
      planned_depletion_date,
      depletion_reason
    } = req.body ?? {};

    if (!farm_id || !site_id || !house_id || !code || !bird_type || !placement_date || !initial_headcount) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'Missing required fields' } });
    }

    // Verify farm/site/house ownership by tenant
    const houseCheck = await pool.query(
      `select h.id
         from houses h
         join sites s on s.id = h.site_id
         join farms f on f.id = s.farm_id
        where h.id = $1 and s.id = $2 and f.id = $3 and f.tenant_id = $4`,
      [house_id, site_id, farm_id, tenantId]
    );
    if (houseCheck.rowCount === 0) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'House/site/farm not found for tenant' } });
    }

    const r = await pool.query(
      `insert into batches
        (tenant_id, farm_id, site_id, house_id, code, bird_type, breed_id, placement_date, initial_headcount, planned_depletion_date, depletion_reason)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       returning *`,
      [
        tenantId,
        farm_id,
        site_id,
        house_id,
        code,
        bird_type,
        breed_id ?? null,
        placement_date,
        initial_headcount,
        planned_depletion_date ?? null,
        depletion_reason ?? null
      ]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// Add batch event (vaccination, thinning, notes, etc.)
batchesRouter.post('/:batchId/events', async (req, res, next) => {
  try {
    const tenantId = req.tenantId!;
    const batchId = req.params.batchId;
    const { event_type, ts, data } = req.body ?? {};
    if (!event_type || !ts) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'event_type and ts are required' } });
    }

    const exists = await pool.query(`select id from batches where id = $1 and tenant_id = $2`, [batchId, tenantId]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Batch not found' } });
    }

    const r = await pool.query(
      `insert into batch_events (batch_id, event_type, ts, data)
       values ($1,$2,$3,coalesce($4,'{}'::jsonb))
       returning *`,
      [batchId, event_type, ts, data ? JSON.stringify(data) : null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// Add vaccination/medication/treatment
batchesRouter.post('/:batchId/treatments', async (req, res, next) => {
  try {
    const tenantId = req.tenantId!;
    const batchId = req.params.batchId;
    const {
      treatment_type,
      vaccine_id,
      medicine_id,
      method,
      dose,
      start_date,
      end_date,
      withdrawal_end_date,
      performed_by,
      notes,
      attachments
    } = req.body ?? {};

    if (!treatment_type || !start_date) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'treatment_type and start_date are required' } });
    }

    const exists = await pool.query(`select id from batches where id = $1 and tenant_id = $2`, [batchId, tenantId]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Batch not found' } });
    }

    const r = await pool.query(
      `insert into batch_health_treatments
        (batch_id, treatment_type, vaccine_id, medicine_id, method, dose, start_date, end_date, withdrawal_end_date, performed_by, notes, attachments)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,coalesce($12,'[]'::jsonb))
       returning *`,
      [
        batchId,
        treatment_type,
        vaccine_id ?? null,
        medicine_id ?? null,
        method ?? null,
        dose ?? null,
        start_date,
        end_date ?? null,
        withdrawal_end_date ?? null,
        performed_by ?? null,
        notes ?? null,
        attachments ? JSON.stringify(attachments) : null
      ]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// Record feed delivery
batchesRouter.post('/:batchId/feed-deliveries', async (req, res, next) => {
  try {
    const tenantId = req.tenantId!;
    const batchId = req.params.batchId;
    const { delivery_date, feed_type, supplier, batch_no, quantity_kg, unit_cost, notes } = req.body ?? {};
    if (!delivery_date || quantity_kg === undefined || quantity_kg === null) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'delivery_date and quantity_kg are required' } });
    }

    const exists = await pool.query(`select id from batches where id = $1 and tenant_id = $2`, [batchId, tenantId]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Batch not found' } });
    }

    const r = await pool.query(
      `insert into batch_feed_deliveries
        (batch_id, delivery_date, feed_type, supplier, batch_no, quantity_kg, unit_cost, notes)
       values ($1,$2,$3,$4,$5,$6,$7,$8)
       returning *`,
      [batchId, delivery_date, feed_type ?? null, supplier ?? null, batch_no ?? null, quantity_kg, unit_cost ?? null, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// Record feed consumption
batchesRouter.post('/:batchId/feed-consumption', async (req, res, next) => {
  try {
    const tenantId = req.tenantId!;
    const batchId = req.params.batchId;
    const { record_date, feed_type, consumed_kg, method, notes } = req.body ?? {};
    if (!record_date || consumed_kg === undefined || consumed_kg === null) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'record_date and consumed_kg are required' } });
    }

    const exists = await pool.query(`select id from batches where id = $1 and tenant_id = $2`, [batchId, tenantId]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Batch not found' } });
    }

    const r = await pool.query(
      `insert into batch_feed_consumption
        (batch_id, record_date, feed_type, consumed_kg, method, notes)
       values ($1,$2,$3,$4,$5,$6)
       on conflict (batch_id, record_date, feed_type)
       do update set consumed_kg = excluded.consumed_kg,
                     method = excluded.method,
                     notes = excluded.notes
       returning *`,
      [batchId, record_date, feed_type ?? null, consumed_kg, method ?? null, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// Record movement / depletion / transfer
batchesRouter.post('/:batchId/movements', async (req, res, next) => {
  try {
    const tenantId = req.tenantId!;
    const batchId = req.params.batchId;
    const { movement_date, movement_type, from_house_id, to_house_id, quantity_heads, avg_weight_g, destination, reason, notes } =
      req.body ?? {};

    if (!movement_date || !movement_type || quantity_heads === undefined || quantity_heads === null) {
      return res.status(400).json({
        error: { code: 'VALIDATION', message: 'movement_date, movement_type, quantity_heads are required' }
      });
    }

    const exists = await pool.query(`select id from batches where id = $1 and tenant_id = $2`, [batchId, tenantId]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Batch not found' } });
    }

    const r = await pool.query(
      `insert into batch_movements
        (batch_id, movement_date, movement_type, from_house_id, to_house_id, quantity_heads, avg_weight_g, destination, reason, notes)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       returning *`,
      [
        batchId,
        movement_date,
        movement_type,
        from_house_id ?? null,
        to_house_id ?? null,
        quantity_heads,
        avg_weight_g ?? null,
        destination ?? null,
        reason ?? null,
        notes ?? null
      ]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// Record mortality disposal
batchesRouter.post('/:batchId/mortality-disposal', async (req, res, next) => {
  try {
    const tenantId = req.tenantId!;
    const batchId = req.params.batchId;
    const { record_date, method, quantity_heads, handled_by, notes, attachments } = req.body ?? {};

    if (!record_date || !method || quantity_heads === undefined || quantity_heads === null) {
      return res.status(400).json({
        error: { code: 'VALIDATION', message: 'record_date, method, quantity_heads are required' }
      });
    }

    const exists = await pool.query(`select id from batches where id = $1 and tenant_id = $2`, [batchId, tenantId]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Batch not found' } });
    }

    const r = await pool.query(
      `insert into batch_mortality_disposal
        (batch_id, record_date, method, quantity_heads, handled_by, notes, attachments)
       values ($1,$2,$3,$4,$5,$6,coalesce($7,'[]'::jsonb))
       on conflict (batch_id, record_date, method)
       do update set quantity_heads = excluded.quantity_heads,
                     handled_by = excluded.handled_by,
                     notes = excluded.notes,
                     attachments = excluded.attachments
       returning *`,
      [batchId, record_date, method, quantity_heads, handled_by ?? null, notes ?? null, attachments ? JSON.stringify(attachments) : null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// List batches (optionally by farm/site/house/status)
batchesRouter.get('/', async (req, res, next) => {
  try {
    const tenantId = req.tenantId!;
    const { farm_id, site_id, house_id, status, bird_type } = req.query;
    const params: any[] = [tenantId];
    let where = 'where b.tenant_id = $1';

    const add = (val: any, clause: string) => {
      if (val) {
        params.push(val);
        where += ` and ${clause.replace('?', `$${params.length}`)}`;
      }
    };
    add(farm_id, 'b.farm_id = ?');
    add(site_id, 'b.site_id = ?');
    add(house_id, 'b.house_id = ?');
    add(status, 'b.status = ?');
    add(bird_type, 'b.bird_type = ?');

    const r = await pool.query(
      `select b.*, h.code as house_code, s.name as site_name, f.name as farm_name
         from batches b
         join houses h on h.id = b.house_id
         join sites s on s.id = b.site_id
         join farms f on f.id = b.farm_id
        ${where}
        order by b.created_at desc
        limit 200`,
      params
    );
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

// Daily record (mortality/feed/water)
batchesRouter.post('/:batchId/daily-records', async (req, res, next) => {
  try {
    const tenantId = req.tenantId!;
    const batchId = req.params.batchId;
    const { record_date, mortality_cnt, culls_cnt, feed_in_kg, water_in_l, notes } = req.body ?? {};
    if (!record_date) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'record_date is required' } });
    }

    // Check batch belongs to tenant
    const exists = await pool.query(`select id from batches where id = $1 and tenant_id = $2`, [batchId, tenantId]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Batch not found' } });
    }

    const r = await pool.query(
      `insert into batch_daily_records
        (batch_id, record_date, mortality_cnt, culls_cnt, feed_in_kg, water_in_l, notes)
       values ($1,$2,$3,$4,$5,$6,$7)
       on conflict (batch_id, record_date)
       do update set mortality_cnt = excluded.mortality_cnt,
                     culls_cnt = excluded.culls_cnt,
                     feed_in_kg = excluded.feed_in_kg,
                     water_in_l = excluded.water_in_l,
                     notes = excluded.notes
       returning *`,
      [batchId, record_date, mortality_cnt ?? null, culls_cnt ?? null, feed_in_kg ?? null, water_in_l ?? null, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// Weight sample
batchesRouter.post('/:batchId/weights', async (req, res, next) => {
  try {
    const tenantId = req.tenantId!;
    const batchId = req.params.batchId;
    const { record_date, sample_size, avg_weight_g, min_weight_g, max_weight_g, cv_pct, uniformity_pct, notes } =
      req.body ?? {};

    if (!record_date) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'record_date is required' } });
    }

    const exists = await pool.query(`select id from batches where id = $1 and tenant_id = $2`, [batchId, tenantId]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Batch not found' } });
    }

    const r = await pool.query(
      `insert into batch_weight_samples
        (batch_id, record_date, sample_size, avg_weight_g, min_weight_g, max_weight_g, cv_pct, uniformity_pct, notes)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       on conflict (batch_id, record_date)
       do update set sample_size = excluded.sample_size,
                     avg_weight_g = excluded.avg_weight_g,
                     min_weight_g = excluded.min_weight_g,
                     max_weight_g = excluded.max_weight_g,
                     cv_pct = excluded.cv_pct,
                     uniformity_pct = excluded.uniformity_pct,
                     notes = excluded.notes
       returning *`,
      [
        batchId,
        record_date,
        sample_size ?? null,
        avg_weight_g ?? null,
        min_weight_g ?? null,
        max_weight_g ?? null,
        cv_pct ?? null,
        uniformity_pct ?? null,
        notes ?? null
      ]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// Production (layers/breeders)
batchesRouter.post('/:batchId/production', async (req, res, next) => {
  try {
    const tenantId = req.tenantId!;
    const batchId = req.params.batchId;
    const { record_date, eggs_total, eggs_graded, egg_mass_kg, rejects_cnt, breakage_count, wastage_count, notes, wastage_details, incubation_eligible_count } = req.body ?? {};
    if (!record_date) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'record_date is required' } });
    }

    const exists = await pool.query(`select id from batches where id = $1 and tenant_id = $2`, [batchId, tenantId]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Batch not found' } });
    }

    const r = await pool.query(
      `insert into layer_production_records
        (batch_id, record_date, eggs_total, eggs_graded, egg_mass_kg, rejects_cnt, breakage_count, wastage_count, notes, wastage_details, incubation_eligible_count)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,coalesce($10,'{}'::jsonb),$11)
       on conflict (batch_id, record_date)
       do update set eggs_total = excluded.eggs_total,
                     eggs_graded = excluded.eggs_graded,
                     egg_mass_kg = excluded.egg_mass_kg,
                     rejects_cnt = excluded.rejects_cnt,
                     breakage_count = excluded.breakage_count,
                     wastage_count = excluded.wastage_count,
                     notes = excluded.notes,
                     wastage_details = excluded.wastage_details,
                     incubation_eligible_count = excluded.incubation_eligible_count
       returning *`,
      [batchId, record_date, eggs_total ?? null, eggs_graded ?? {}, egg_mass_kg ?? null, rejects_cnt ?? null, breakage_count ?? null, wastage_count ?? null, notes ?? null, wastage_details ? JSON.stringify(wastage_details) : null, incubation_eligible_count ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

