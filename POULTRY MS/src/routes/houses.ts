import { Router } from 'express';
import { pool } from '../db/pool.js';

export const housesRouter = Router();

// Create site under a farm
housesRouter.post('/sites', async (req, res, next) => {
  try {
    const tenantId = req.tenantId!;
    const { farm_id, name, geo_point, notes } = req.body ?? {};
    if (!farm_id || typeof farm_id !== 'string') {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'farm_id is required' } });
    }
    if (!name || typeof name !== 'string') {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'name is required' } });
    }

    // Ensure farm belongs to tenant
    const farm = await pool.query(`select id from farms where id = $1 and tenant_id = $2`, [farm_id, tenantId]);
    if (farm.rowCount === 0) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Farm not found' } });
    }

    const r = await pool.query(
      `insert into sites (farm_id, name, geo_point, notes)
       values ($1,$2,$3,$4)
       returning *`,
      [farm_id, name, geo_point ?? null, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// Create house under a site
housesRouter.post('/', async (req, res, next) => {
  try {
    const tenantId = req.tenantId!;
    const {
      site_id,
      code,
      house_type,
      area_m2,
      length_m,
      width_m,
      height_m,
      orientation,
      geo_point,
      specs
    } = req.body ?? {};

    if (!site_id || typeof site_id !== 'string') {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'site_id is required' } });
    }
    if (!code || typeof code !== 'string') {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'code is required' } });
    }
    if (!house_type || typeof house_type !== 'string') {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'house_type is required' } });
    }

    // Ensure site -> farm -> tenant
    const site = await pool.query(
      `select s.id
       from sites s
       join farms f on f.id = s.farm_id
       where s.id = $1 and f.tenant_id = $2`,
      [site_id, tenantId]
    );
    if (site.rowCount === 0) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Site not found' } });
    }

    const r = await pool.query(
      `insert into houses
        (site_id, code, house_type, area_m2, length_m, width_m, height_m, orientation, geo_point, specs)
       values
        ($1,$2,$3,$4,$5,$6,$7,$8,$9,coalesce($10,'{}'::jsonb))
       returning *`,
      [
        site_id,
        code,
        house_type,
        area_m2 ?? null,
        length_m ?? null,
        width_m ?? null,
        height_m ?? null,
        orientation ?? null,
        geo_point ?? null,
        specs ?? null
      ]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// List houses for a farm (by farm_id)
housesRouter.get('/', async (req, res, next) => {
  try {
    const tenantId = req.tenantId!;
    const farmId = String(req.query.farm_id ?? '');
    if (!farmId) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'farm_id query param is required' } });
    }
    const r = await pool.query(
      `select h.*
       from houses h
       join sites s on s.id = h.site_id
       join farms f on f.id = s.farm_id
       where f.tenant_id = $1 and f.id = $2
       order by h.created_at desc`,
      [tenantId, farmId]
    );
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

