import { Router } from 'express';
import { pool } from '../db/pool.js';

export const processingRouter = Router();

function ensureTenant(req: { tenantId?: string }) {
  if (!req.tenantId) throw new Error('Tenant required');
  return req.tenantId;
}

// ---------- Slaughter events (scheduling & results) ----------
processingRouter.post('/slaughter-events', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const {
      batch_id,
      scheduled_date,
      actual_date,
      processor_name,
      status,
      total_head,
      total_live_weight_kg,
      total_carcass_weight_kg,
      avg_yield_pct,
      processing_start_ts,
      processing_end_ts,
      downtime_minutes,
      birds_per_hour,
      notes
    } = req.body ?? {};
    if (!batch_id || !scheduled_date) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'batch_id and scheduled_date are required' } });
    }
    const batch = await pool.query(`select id from batches where id = $1 and tenant_id = $2`, [batch_id, tenantId]);
    if (batch.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Batch not found' } });
    const r = await pool.query(
      `insert into slaughter_events (tenant_id, batch_id, scheduled_date, actual_date, processor_name, status, total_head, total_live_weight_kg, total_carcass_weight_kg, avg_yield_pct, processing_start_ts, processing_end_ts, downtime_minutes, birds_per_hour, notes)
       values ($1,$2,$3,$4,$5,coalesce($6,'scheduled'),$7,$8,$9,$10,$11,$12,$13,$14,$15) returning *`,
      [
        tenantId,
        batch_id,
        scheduled_date,
        actual_date ?? null,
        processor_name ?? null,
        status ?? null,
        total_head ?? null,
        total_live_weight_kg ?? null,
        total_carcass_weight_kg ?? null,
        avg_yield_pct ?? null,
        processing_start_ts ?? null,
        processing_end_ts ?? null,
        downtime_minutes ?? null,
        birds_per_hour ?? null,
        notes ?? null
      ]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

processingRouter.get('/slaughter-events', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const batchId = req.query.batch_id as string | undefined;
    const status = req.query.status as string | undefined;
    const from = req.query.from as string | undefined;
    const to = req.query.to as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where e.tenant_id = $1';
    if (batchId) {
      params.push(batchId);
      where += ` and e.batch_id = $${params.length}`;
    }
    if (status) {
      params.push(status);
      where += ` and e.status = $${params.length}`;
    }
    if (from) {
      params.push(from);
      where += ` and e.scheduled_date >= $${params.length}`;
    }
    if (to) {
      params.push(to);
      where += ` and e.scheduled_date <= $${params.length}`;
    }
    const r = await pool.query(
      `select e.*, b.code as batch_code, b.placement_date, b.initial_headcount
       from slaughter_events e
       join batches b on b.id = e.batch_id
       ${where}
       order by e.scheduled_date desc, e.created_at desc limit 200`,
      params
    );
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

processingRouter.get('/slaughter-events/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(
      `select e.*, b.code as batch_code, b.placement_date, b.initial_headcount, b.bird_type
       from slaughter_events e join batches b on b.id = e.batch_id
       where e.id = $1 and e.tenant_id = $2`,
      [req.params.id, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Slaughter event not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

processingRouter.patch('/slaughter-events/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const {
      scheduled_date,
      actual_date,
      processor_name,
      status,
      total_head,
      total_live_weight_kg,
      total_carcass_weight_kg,
      avg_yield_pct,
      processing_start_ts,
      processing_end_ts,
      downtime_minutes,
      birds_per_hour,
      notes
    } = req.body ?? {};
    const r = await pool.query(
      `update slaughter_events set
         scheduled_date = coalesce($2, scheduled_date), actual_date = coalesce($3, actual_date), processor_name = coalesce($4, processor_name), status = coalesce($5, status),
         total_head = coalesce($6, total_head), total_live_weight_kg = coalesce($7, total_live_weight_kg), total_carcass_weight_kg = coalesce($8, total_carcass_weight_kg),
         avg_yield_pct = coalesce($9, avg_yield_pct), processing_start_ts = coalesce($10, processing_start_ts), processing_end_ts = coalesce($11, processing_end_ts),
         downtime_minutes = coalesce($12, downtime_minutes), birds_per_hour = coalesce($13, birds_per_hour), notes = coalesce($14, notes)
       where id = $1 and tenant_id = $15 returning *`,
      [
        req.params.id,
        scheduled_date ?? null,
        actual_date ?? null,
        processor_name ?? null,
        status ?? null,
        total_head ?? null,
        total_live_weight_kg ?? null,
        total_carcass_weight_kg ?? null,
        avg_yield_pct ?? null,
        processing_start_ts ?? null,
        processing_end_ts ?? null,
        downtime_minutes ?? null,
        birds_per_hour ?? null,
        notes ?? null,
        tenantId
      ]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Slaughter event not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

processingRouter.delete('/slaughter-events/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`delete from slaughter_events where id = $1 and tenant_id = $2 returning id`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Slaughter event not found' } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

// ---------- Yield calculation summary (from slaughter_events) ----------
processingRouter.get('/slaughter-events/:id/yield', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(
      `select id, batch_id, total_head, total_live_weight_kg, total_carcass_weight_kg, avg_yield_pct,
              case when total_live_weight_kg > 0 and total_carcass_weight_kg is not null
                   then round((total_carcass_weight_kg / total_live_weight_kg * 100)::numeric, 2) else avg_yield_pct end as calculated_yield_pct
       from slaughter_events where id = $1 and tenant_id = $2`,
      [req.params.id, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Slaughter event not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- Broiler quality grades ----------
processingRouter.post('/quality-grades', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { code, name, weight_min_g, weight_max_g, quality_tier, active } = req.body ?? {};
    if (!code || !name) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'code and name are required' } });
    }
    const r = await pool.query(
      `insert into broiler_quality_grades (tenant_id, code, name, weight_min_g, weight_max_g, quality_tier, active)
       values ($1,$2,$3,$4,$5,$6,coalesce($7,true)) returning *`,
      [tenantId, code, name, weight_min_g ?? null, weight_max_g ?? null, quality_tier ?? null, active]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

processingRouter.get('/quality-grades', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from broiler_quality_grades where tenant_id = $1 order by weight_min_g nulls last, code`, [tenantId]);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

processingRouter.get('/quality-grades/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from broiler_quality_grades where id = $1 and tenant_id = $2`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Quality grade not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

processingRouter.patch('/quality-grades/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { code, name, weight_min_g, weight_max_g, quality_tier, active } = req.body ?? {};
    const r = await pool.query(
      `update broiler_quality_grades set code = coalesce($2, code), name = coalesce($3, name), weight_min_g = coalesce($4, weight_min_g), weight_max_g = coalesce($5, weight_max_g), quality_tier = coalesce($6, quality_tier), active = coalesce($7, active)
       where id = $1 and tenant_id = $8 returning *`,
      [req.params.id, code ?? null, name ?? null, weight_min_g ?? null, weight_max_g ?? null, quality_tier ?? null, active, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Quality grade not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

processingRouter.delete('/quality-grades/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`delete from broiler_quality_grades where id = $1 and tenant_id = $2 returning id`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Quality grade not found' } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

// ---------- Quality distribution per slaughter event ----------
processingRouter.post('/slaughter-events/:eventId/quality-distribution', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const eventId = req.params.eventId;
    const { grade_code, count, weight_kg } = req.body ?? {};
    if (!grade_code || count === undefined) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'grade_code and count are required' } });
    }
    const ev = await pool.query(`select id from slaughter_events where id = $1 and tenant_id = $2`, [eventId, tenantId]);
    if (ev.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Slaughter event not found' } });
    const r = await pool.query(
      `insert into slaughter_quality_distribution (slaughter_event_id, grade_code, count, weight_kg)
       values ($1,$2,$3,$4)
       on conflict (slaughter_event_id, grade_code) do update set count = excluded.count, weight_kg = excluded.weight_kg
       returning *`,
      [eventId, grade_code, count, weight_kg ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

processingRouter.get('/slaughter-events/:eventId/quality-distribution', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const eventId = req.params.eventId;
    const ev = await pool.query(`select id from slaughter_events where id = $1 and tenant_id = $2`, [eventId, tenantId]);
    if (ev.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Slaughter event not found' } });
    const r = await pool.query(
      `select d.*, g.name as grade_name, g.quality_tier from slaughter_quality_distribution d
       left join broiler_quality_grades g on g.tenant_id = (select tenant_id from slaughter_events where id = $1) and g.code = d.grade_code
       where d.slaughter_event_id = $1`,
      [eventId]
    );
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

// ---------- Processing efficiency summary ----------
processingRouter.get('/efficiency', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const from = req.query.from as string | undefined;
    const to = req.query.to as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1 and status = $2';
    params.push('completed');
    if (from) {
      params.push(from);
      where += ` and actual_date >= $${params.length}`;
    }
    if (to) {
      params.push(to);
      where += ` and actual_date <= $${params.length}`;
    }
    const r = await pool.query(
      `select
         count(*) as events_count,
         coalesce(sum(total_head), 0) as total_head,
         coalesce(sum(total_live_weight_kg), 0) as total_live_weight_kg,
         coalesce(sum(total_carcass_weight_kg), 0) as total_carcass_weight_kg,
         round(avg(avg_yield_pct)::numeric, 2) as avg_yield_pct,
         round(avg(birds_per_hour)::numeric, 2) as avg_birds_per_hour,
         coalesce(sum(downtime_minutes), 0) as total_downtime_minutes
       from slaughter_events ${where}`,
      params
    );
    res.json(r.rows[0] || { events_count: 0, total_head: 0, total_live_weight_kg: 0, total_carcass_weight_kg: 0, avg_yield_pct: null, avg_birds_per_hour: null, total_downtime_minutes: 0 });
  } catch (err) {
    next(err);
  }
});
