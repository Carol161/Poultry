import { Router } from 'express';
import { pool } from '../db/pool.js';

export const environmentRouter = Router();

function ensureTenant(req: { tenantId?: string }) {
  if (!req.tenantId) throw new Error('Tenant required');
  return req.tenantId;
}

async function ensureHouseBelongsToTenant(houseId: string, tenantId: string) {
  const r = await pool.query(
    `select h.id from houses h join sites s on s.id = h.site_id join farms f on f.id = s.farm_id where h.id = $1 and f.tenant_id = $2`,
    [houseId, tenantId]
  );
  if (r.rowCount === 0) throw new Error('House not found');
}

// ---------- IoT devices ----------
environmentRouter.post('/devices', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { house_id, name, device_type, provider, external_id, status, meta } = req.body ?? {};
    if (!name || !device_type) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'name and device_type are required' } });
    }
    if (house_id) await ensureHouseBelongsToTenant(house_id, tenantId);
    const r = await pool.query(
      `insert into env_devices (tenant_id, house_id, name, device_type, provider, external_id, status, meta)
       values ($1,$2,$3,$4,$5,$6,coalesce($7,'active'),coalesce($8,'{}'::jsonb))
       returning *`,
      [tenantId, house_id ?? null, name, device_type, provider ?? null, external_id ?? null, status ?? null, meta ? JSON.stringify(meta) : null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

environmentRouter.get('/devices', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const houseId = req.query.house_id as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (houseId) {
      params.push(houseId);
      where += ` and house_id = $${params.length}`;
    }
    const r = await pool.query(`select * from env_devices ${where} order by name`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

environmentRouter.get('/devices/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from env_devices where id = $1 and tenant_id = $2`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Device not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

environmentRouter.patch('/devices/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { house_id, name, device_type, provider, external_id, status, meta } = req.body ?? {};
    const r = await pool.query(
      `update env_devices set house_id = coalesce($2, house_id), name = coalesce($3, name), device_type = coalesce($4, device_type),
         provider = coalesce($5, provider), external_id = coalesce($6, external_id), status = coalesce($7, status), meta = coalesce($8, meta)
       where id = $1 and tenant_id = $9 returning *`,
      [req.params.id, house_id ?? null, name ?? null, device_type ?? null, provider ?? null, external_id ?? null, status ?? null, meta ? JSON.stringify(meta) : null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Device not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

environmentRouter.delete('/devices/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`delete from env_devices where id = $1 and tenant_id = $2 returning id`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Device not found' } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

// ---------- IoT sensors ----------
environmentRouter.post('/sensors', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { device_id, house_id, metric_code, name, calibration_due, meta } = req.body ?? {};
    if (!device_id || !metric_code) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'device_id and metric_code are required' } });
    }
    const dev = await pool.query(`select id from env_devices where id = $1 and tenant_id = $2`, [device_id, tenantId]);
    if (dev.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Device not found' } });
    if (house_id) await ensureHouseBelongsToTenant(house_id, tenantId);
    const r = await pool.query(
      `insert into env_sensors (device_id, house_id, metric_code, name, calibration_due, meta)
       values ($1,$2,$3,$4,$5,coalesce($6,'{}'::jsonb)) returning *`,
      [device_id, house_id ?? null, metric_code, name ?? null, calibration_due ?? null, meta ? JSON.stringify(meta) : null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

environmentRouter.get('/sensors', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const deviceId = req.query.device_id as string | undefined;
    const houseId = req.query.house_id as string | undefined;
    const params: unknown[] = [tenantId];
    let joinWhere = 'd.tenant_id = $1';
    if (deviceId) {
      params.push(deviceId);
      joinWhere += ` and s.device_id = $${params.length}`;
    }
    if (houseId) {
      params.push(houseId);
      joinWhere += ` and s.house_id = $${params.length}`;
    }
    const r = await pool.query(
      `select s.*, d.name as device_name, m.name as metric_name, m.unit
       from env_sensors s join env_devices d on d.id = s.device_id left join metrics m on m.code = s.metric_code
       where ${joinWhere} order by s.metric_code`,
      params
    );
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

environmentRouter.get('/sensors/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(
      `select s.* from env_sensors s join env_devices d on d.id = s.device_id where s.id = $1 and d.tenant_id = $2`,
      [req.params.id, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Sensor not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

environmentRouter.patch('/sensors/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { house_id, metric_code, name, calibration_due, meta } = req.body ?? {};
    const r = await pool.query(
      `update env_sensors s set house_id = coalesce($2, s.house_id), metric_code = coalesce($3, s.metric_code), name = coalesce($4, s.name), calibration_due = coalesce($5, s.calibration_due), meta = coalesce($6, s.meta)
       from env_devices d where s.device_id = d.id and d.tenant_id = $7 and s.id = $1 returning s.*`,
      [req.params.id, house_id ?? null, metric_code ?? null, name ?? null, calibration_due ?? null, meta ? JSON.stringify(meta) : null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Sensor not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- Setpoint profiles ----------
environmentRouter.post('/setpoints', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { bird_type, age_day, metric_code, min_value, max_value } = req.body ?? {};
    if (!bird_type || age_day === undefined || age_day === null || !metric_code) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'bird_type, age_day, metric_code are required' } });
    }
    const r = await pool.query(
      `insert into setpoint_profiles (tenant_id, bird_type, age_day, metric_code, min_value, max_value)
       values ($1,$2,$3,$4,$5,$6)
       on conflict (tenant_id, bird_type, age_day, metric_code) do update set min_value = excluded.min_value, max_value = excluded.max_value
       returning *`,
      [tenantId, bird_type, age_day, metric_code, min_value ?? null, max_value ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

environmentRouter.get('/setpoints', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const birdType = req.query.bird_type as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (birdType) {
      params.push(birdType);
      where += ` and bird_type = $${params.length}`;
    }
    const r = await pool.query(`select * from setpoint_profiles ${where} order by bird_type, age_day, metric_code`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

environmentRouter.get('/setpoints/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from setpoint_profiles where id = $1 and tenant_id = $2`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Setpoint not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

environmentRouter.patch('/setpoints/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { bird_type, age_day, metric_code, min_value, max_value } = req.body ?? {};
    const r = await pool.query(
      `update setpoint_profiles set bird_type = coalesce($2, bird_type), age_day = coalesce($3, age_day), metric_code = coalesce($4, metric_code), min_value = coalesce($5, min_value), max_value = coalesce($6, max_value)
       where id = $1 and tenant_id = $7 returning *`,
      [req.params.id, bird_type ?? null, age_day ?? null, metric_code ?? null, min_value ?? null, max_value ?? null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Setpoint not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

environmentRouter.delete('/setpoints/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`delete from setpoint_profiles where id = $1 and tenant_id = $2 returning id`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Setpoint not found' } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

// ---------- Alarm rules ----------
environmentRouter.post('/alarms', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { scope_type, scope_id, metric_code, condition, severity, notify_roles, cooldown_minutes, active } = req.body ?? {};
    if (!scope_type || !scope_id || !metric_code || !condition) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'scope_type, scope_id, metric_code, condition are required' } });
    }
    const r = await pool.query(
      `insert into alarm_rules (tenant_id, scope_type, scope_id, metric_code, condition, severity, notify_roles, cooldown_minutes, active)
       values ($1,$2,$3,$4,$5,coalesce($6,'medium'),coalesce($7,'[]'::jsonb),coalesce($8,30),coalesce($9,true))
       returning *`,
      [tenantId, scope_type, scope_id, metric_code, JSON.stringify(condition), severity ?? null, notify_roles ? JSON.stringify(notify_roles) : null, cooldown_minutes ?? null, active]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

environmentRouter.get('/alarms', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const scopeType = req.query.scope_type as string | undefined;
    const scopeId = req.query.scope_id as string | undefined;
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
    const r = await pool.query(`select * from alarm_rules ${where} and active = true order by scope_type, scope_id`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

environmentRouter.get('/alarms/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from alarm_rules where id = $1 and tenant_id = $2`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Alarm rule not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

environmentRouter.patch('/alarms/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { scope_type, scope_id, metric_code, condition, severity, notify_roles, cooldown_minutes, active } = req.body ?? {};
    const r = await pool.query(
      `update alarm_rules set scope_type = coalesce($2, scope_type), scope_id = coalesce($3, scope_id), metric_code = coalesce($4, metric_code),
         condition = coalesce($5, condition), severity = coalesce($6, severity), notify_roles = coalesce($7, notify_roles), cooldown_minutes = coalesce($8, cooldown_minutes), active = coalesce($9, active)
       where id = $1 and tenant_id = $10 returning *`,
      [req.params.id, scope_type ?? null, scope_id ?? null, metric_code ?? null, condition ? JSON.stringify(condition) : null, severity ?? null, notify_roles ? JSON.stringify(notify_roles) : null, cooldown_minutes ?? null, active, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Alarm rule not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

environmentRouter.delete('/alarms/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`delete from alarm_rules where id = $1 and tenant_id = $2 returning id`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Alarm rule not found' } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

// ---------- Ventilation schedules ----------
environmentRouter.post('/ventilation', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { house_id, name, schedule, active } = req.body ?? {};
    if (!name || !schedule) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'name and schedule are required' } });
    }
    if (house_id) await ensureHouseBelongsToTenant(house_id, tenantId);
    const r = await pool.query(
      `insert into ventilation_schedules (tenant_id, house_id, name, schedule, active)
       values ($1,$2,$3,$4,coalesce($5,true)) returning *`,
      [tenantId, house_id ?? null, name, JSON.stringify(schedule), active]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

environmentRouter.get('/ventilation', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const houseId = req.query.house_id as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (houseId) {
      params.push(houseId);
      where += ` and house_id = $${params.length}`;
    }
    const r = await pool.query(`select * from ventilation_schedules ${where} order by name`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

environmentRouter.get('/ventilation/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from ventilation_schedules where id = $1 and tenant_id = $2`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Ventilation schedule not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

environmentRouter.patch('/ventilation/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { house_id, name, schedule, active } = req.body ?? {};
    const r = await pool.query(
      `update ventilation_schedules set house_id = coalesce($2, house_id), name = coalesce($3, name), schedule = coalesce($4, schedule), active = coalesce($5, active)
       where id = $1 and tenant_id = $6 returning *`,
      [req.params.id, house_id ?? null, name ?? null, schedule ? JSON.stringify(schedule) : null, active, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Ventilation schedule not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- Lighting programs ----------
environmentRouter.post('/lighting', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { name, bird_type, program, active } = req.body ?? {};
    if (!name || !program) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'name and program are required' } });
    }
    const r = await pool.query(
      `insert into lighting_programs (tenant_id, name, bird_type, program, active)
       values ($1,$2,$3,$4,coalesce($5,true)) returning *`,
      [tenantId, name, bird_type ?? null, JSON.stringify(program), active]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

environmentRouter.get('/lighting', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from lighting_programs where tenant_id = $1 order by name`, [tenantId]);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

environmentRouter.get('/lighting/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from lighting_programs where id = $1 and tenant_id = $2`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Lighting program not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

environmentRouter.patch('/lighting/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { name, bird_type, program, active } = req.body ?? {};
    const r = await pool.query(
      `update lighting_programs set name = coalesce($2, name), bird_type = coalesce($3, bird_type), program = coalesce($4, program), active = coalesce($5, active)
       where id = $1 and tenant_id = $6 returning *`,
      [req.params.id, name ?? null, bird_type ?? null, program ? JSON.stringify(program) : null, active, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Lighting program not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// House lighting assignments
environmentRouter.post('/lighting/assignments', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { house_id, lighting_program_id, effective_from } = req.body ?? {};
    if (!house_id || !lighting_program_id) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'house_id and lighting_program_id are required' } });
    }
    await ensureHouseBelongsToTenant(house_id, tenantId);
    const prog = await pool.query(`select id from lighting_programs where id = $1 and tenant_id = $2`, [lighting_program_id, tenantId]);
    if (prog.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Lighting program not found' } });
    await pool.query(
      `insert into house_lighting_assignments (house_id, lighting_program_id, effective_from) values ($1,$2,coalesce($3,current_date))
       on conflict (house_id, lighting_program_id) do update set effective_from = excluded.effective_from`,
      [house_id, lighting_program_id, effective_from ?? null]
    );
    const r = await pool.query(`select * from house_lighting_assignments where house_id = $1 and lighting_program_id = $2`, [house_id, lighting_program_id]);
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

environmentRouter.get('/lighting/assignments', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const houseId = req.query.house_id as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'f.tenant_id = $1';
    if (houseId) {
      params.push(houseId);
      where += ` and a.house_id = $${params.length}`;
    }
    const r = await pool.query(
      `select a.*, l.name as lighting_program_name, l.bird_type
       from house_lighting_assignments a
       join houses h on h.id = a.house_id
       join sites s on s.id = h.site_id
       join farms f on f.id = s.farm_id
       join lighting_programs l on l.id = a.lighting_program_id
       where ${where}
       order by a.effective_from desc`,
      params
    );
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

environmentRouter.delete('/lighting/assignments', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const houseId = req.query.house_id as string;
    const programId = req.query.lighting_program_id as string;
    if (!houseId || !programId) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'house_id and lighting_program_id query params required' } });
    }
    await ensureHouseBelongsToTenant(houseId, tenantId);
    const r = await pool.query(
      `delete from house_lighting_assignments a using houses h, sites s, farms f
       where a.house_id = h.id and h.site_id = s.id and s.farm_id = f.id and f.tenant_id = $1 and a.house_id = $2 and a.lighting_program_id = $3
       returning a.house_id, a.lighting_program_id`,
      [tenantId, houseId, programId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Assignment not found' } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

// ---------- Climate control rules ----------
environmentRouter.post('/climate-rules', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { house_id, priority, condition_metric, condition_op, condition_value, condition_value_2, action_type, action_value, active } = req.body ?? {};
    if (!condition_metric || !condition_op || !action_type || !action_value) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'condition_metric, condition_op, action_type, action_value are required' } });
    }
    if (house_id) await ensureHouseBelongsToTenant(house_id, tenantId);
    const r = await pool.query(
      `insert into climate_control_rules (tenant_id, house_id, priority, condition_metric, condition_op, condition_value, condition_value_2, action_type, action_value, active)
       values ($1,$2,coalesce($3,0),$4,$5,$6,$7,$8,$9,coalesce($10,true)) returning *`,
      [tenantId, house_id ?? null, priority ?? null, condition_metric, condition_op, condition_value ?? null, condition_value_2 ?? null, action_type, JSON.stringify(action_value), active]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

environmentRouter.get('/climate-rules', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const houseId = req.query.house_id as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (houseId) {
      params.push(houseId);
      where += ` and house_id = $${params.length}`;
    }
    const r = await pool.query(`select * from climate_control_rules ${where} and active = true order by priority desc, id`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

environmentRouter.get('/climate-rules/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from climate_control_rules where id = $1 and tenant_id = $2`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Climate rule not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

environmentRouter.patch('/climate-rules/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { house_id, priority, condition_metric, condition_op, condition_value, condition_value_2, action_type, action_value, active } = req.body ?? {};
    const r = await pool.query(
      `update climate_control_rules set house_id = coalesce($2, house_id), priority = coalesce($3, priority), condition_metric = coalesce($4, condition_metric), condition_op = coalesce($5, condition_op),
         condition_value = coalesce($6, condition_value), condition_value_2 = coalesce($7, condition_value_2), action_type = coalesce($8, action_type), action_value = coalesce($9, action_value), active = coalesce($10, active)
       where id = $1 and tenant_id = $11 returning *`,
      [req.params.id, house_id ?? null, priority ?? null, condition_metric ?? null, condition_op ?? null, condition_value ?? null, condition_value_2 ?? null, action_type ?? null, action_value ? JSON.stringify(action_value) : null, active, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Climate rule not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

environmentRouter.delete('/climate-rules/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`delete from climate_control_rules where id = $1 and tenant_id = $2 returning id`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Climate rule not found' } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

// ---------- Water flow thresholds ----------
environmentRouter.post('/water-thresholds', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { house_id, min_flow_per_hour, alert_if_below, notes } = req.body ?? {};
    if (!house_id) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'house_id is required' } });
    }
    await ensureHouseBelongsToTenant(house_id, tenantId);
    const r = await pool.query(
      `insert into water_flow_thresholds (house_id, min_flow_per_hour, alert_if_below, notes)
       values ($1,$2,coalesce($3,true),$4)
       on conflict (house_id) do update set min_flow_per_hour = excluded.min_flow_per_hour, alert_if_below = excluded.alert_if_below, notes = excluded.notes
       returning *`,
      [house_id, min_flow_per_hour ?? null, alert_if_below, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

environmentRouter.get('/water-thresholds', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const houseId = req.query.house_id as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'f.tenant_id = $1';
    if (houseId) {
      params.push(houseId);
      where += ` and w.house_id = $${params.length}`;
    }
    const r = await pool.query(
      `select w.*, h.code as house_code
       from water_flow_thresholds w
       join houses h on h.id = w.house_id
       join sites s on s.id = h.site_id
       join farms f on f.id = s.farm_id
       where ${where}`,
      params
    );
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

environmentRouter.get('/water-thresholds/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(
      `select w.* from water_flow_thresholds w join houses h on h.id = w.house_id join sites s on s.id = h.site_id join farms f on f.id = s.farm_id
       where w.id = $1 and f.tenant_id = $2`,
      [req.params.id, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Water threshold not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

environmentRouter.patch('/water-thresholds/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { min_flow_per_hour, alert_if_below, notes } = req.body ?? {};
    const r = await pool.query(
      `update water_flow_thresholds w set min_flow_per_hour = coalesce($2, min_flow_per_hour), alert_if_below = coalesce($3, alert_if_below), notes = coalesce($4, notes)
       from houses h, sites s, farms f where w.house_id = h.id and h.site_id = s.id and s.farm_id = f.id and f.tenant_id = $5 and w.id = $1
       returning w.*`,
      [req.params.id, min_flow_per_hour ?? null, alert_if_below, notes ?? null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Water threshold not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});
