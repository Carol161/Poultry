import { Router } from 'express';
import { pool } from '../db/pool.js';

export const farmsRouter = Router();

// Create farm (manual MVP)
farmsRouter.post('/', async (req, res, next) => {
  try {
    const tenantId = req.tenantId!;
    const { code, name, farm_type, address, timezone, geo_boundary } = req.body ?? {};

    if (!name || typeof name !== 'string') {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'name is required' } });
    }
    if (!farm_type || typeof farm_type !== 'string') {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'farm_type is required' } });
    }

    const r = await pool.query(
      `insert into farms (tenant_id, code, name, farm_type, address, timezone, geo_boundary)
       values ($1,$2,$3,$4,$5,coalesce($6,'UTC'),$7)
       returning *`,
      [tenantId, code ?? null, name, farm_type, address ?? null, timezone ?? null, geo_boundary ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// List farms by tenant
farmsRouter.get('/', async (req, res, next) => {
  try {
    const tenantId = req.tenantId!;
    const r = await pool.query(`select * from farms where tenant_id = $1 order by created_at desc`, [tenantId]);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

