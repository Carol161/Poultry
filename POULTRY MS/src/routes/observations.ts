import { Router } from 'express';
import { pool } from '../db/pool.js';

export const observationsRouter = Router();

// Batch insert observations (manual now, IoT later: source=manual|iot)
observationsRouter.post('/batch', async (req, res, next) => {
  try {
    const tenantId = req.tenantId!;
    const { house_id, observations } = req.body ?? {};

    if (!house_id || typeof house_id !== 'string') {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'house_id is required' } });
    }
    if (!Array.isArray(observations) || observations.length === 0) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'observations[] is required' } });
    }

    // Ensure house belongs to tenant
    const house = await pool.query(
      `select h.id
       from houses h
       join sites s on s.id = h.site_id
       join farms f on f.id = s.farm_id
       where h.id = $1 and f.tenant_id = $2`,
      [house_id, tenantId]
    );
    if (house.rowCount === 0) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'House not found' } });
    }

    const inserted: any[] = [];
    for (const o of observations) {
      const { ts, metric_code, value, unit, source, quality_flag, notes, recorded_by } = o ?? {};
      if (!ts || !metric_code || value === undefined || value === null || !unit) {
        return res.status(400).json({
          error: { code: 'VALIDATION', message: 'Each observation requires ts, metric_code, value, unit' }
        });
      }
      const r = await pool.query(
        `insert into observations (house_id, ts, metric_code, value, unit, source, quality_flag, notes, recorded_by)
         values ($1,$2,$3,$4,$5,coalesce($6,'manual'),$7,$8,$9)
         returning *`,
        [
          house_id,
          ts,
          metric_code,
          value,
          unit,
          source ?? 'manual',
          quality_flag ?? null,
          notes ?? null,
          recorded_by ?? null
        ]
      );
      inserted.push(r.rows[0]);
    }

    res.status(201).json({ data: inserted });
  } catch (err) {
    next(err);
  }
});

// Query observations by house + date range
observationsRouter.get('/', async (req, res, next) => {
  try {
    const tenantId = req.tenantId!;
    const houseId = String(req.query.house_id ?? '');
    const from = req.query.from ? String(req.query.from) : undefined;
    const to = req.query.to ? String(req.query.to) : undefined;

    if (!houseId) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'house_id query param is required' } });
    }

    // Ensure house belongs to tenant
    const house = await pool.query(
      `select h.id
       from houses h
       join sites s on s.id = h.site_id
       join farms f on f.id = s.farm_id
       where h.id = $1 and f.tenant_id = $2`,
      [houseId, tenantId]
    );
    if (house.rowCount === 0) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'House not found' } });
    }

    const params: any[] = [houseId];
    let where = 'where house_id = $1';
    if (from) {
      params.push(from);
      where += ` and ts >= $${params.length}`;
    }
    if (to) {
      params.push(to);
      where += ` and ts <= $${params.length}`;
    }

    const r = await pool.query(
      `select * from observations
       ${where}
       order by ts desc
       limit 5000`,
      params
    );
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

