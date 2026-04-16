import { Router } from 'express';
import { pool } from '../db/pool.js';

export const biosecurityRouter = Router();

// Create biosecurity log
biosecurityRouter.post('/', async (req, res, next) => {
  try {
    const tenantId = req.tenantId!;
    const { farm_id, log_type, entry_time, exit_time, name, company, license_plate, sanitization_checked, notes } = req.body ?? {};

    if (!farm_id || !log_type) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'farm_id and log_type are required' } });
    }

    // Verify farm ownership
    const farmCheck = await pool.query('select id from farms where id = $1 and tenant_id = $2', [farm_id, tenantId]);
    if (farmCheck.rowCount === 0) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Farm not found' } });
    }

    const r = await pool.query(
      `insert into biosecurity_logs 
       (tenant_id, farm_id, log_type, entry_time, exit_time, name, company, license_plate, sanitization_checked, notes)
       values ($1, $2, $3, coalesce($4, now()), $5, $6, $7, $8, coalesce($9, false), $10)
       returning *`,
      [
        tenantId,
        farm_id,
        log_type,
        entry_time,
        exit_time ?? null,
        name ?? null,
        company ?? null,
        license_plate ?? null,
        sanitization_checked,
        notes ?? null
      ]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// List biosecurity logs
biosecurityRouter.get('/', async (req, res, next) => {
  try {
    const tenantId = req.tenantId!;
    const { farm_id, log_type, start_date, end_date } = req.query;

    let query = `select * from biosecurity_logs where tenant_id = $1`;
    const params: any[] = [tenantId];
    let pIdx = 2;

    if (farm_id) {
      query += ` and farm_id = $${pIdx++}`;
      params.push(farm_id);
    }
    if (log_type) {
      query += ` and log_type = $${pIdx++}`;
      params.push(log_type);
    }
    if (start_date) {
        query += ` and entry_time >= $${pIdx++}`;
        params.push(start_date);
    }
    if (end_date) {
        query += ` and entry_time <= $${pIdx++}`;
        params.push(end_date);
    }

    query += ` order by entry_time desc limit 100`;

    const r = await pool.query(query, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});
