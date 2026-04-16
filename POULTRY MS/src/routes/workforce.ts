import { Router } from 'express';
import { pool } from '../db/pool.js';

export const workforceRouter = Router();

function ensureTenant(req: { tenantId?: string }) {
  if (!req.tenantId) throw new Error('Tenant required');
  return req.tenantId;
}

async function ensureEmployee(tenantId: string, employeeId: string) {
  const r = await pool.query(`select id from employees where id = $1 and tenant_id = $2`, [employeeId, tenantId]);
  return r.rowCount > 0;
}

async function ensureTask(tenantId: string, taskId: string) {
  const r = await pool.query(`select id from tasks where id = $1 and tenant_id = $2`, [taskId, tenantId]);
  return r.rowCount > 0;
}

// ---------- Employee profiles ----------
workforceRouter.post('/employees', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { employee_no, first_name, last_name, phone, email, role, hire_date, status, emergency_contact, notes } = req.body ?? {};
    if (!first_name || !last_name) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'first_name and last_name are required' } });
    }
    const r = await pool.query(
      `insert into employees (tenant_id, employee_no, first_name, last_name, phone, email, role, hire_date, status, emergency_contact, notes)
       values ($1,$2,$3,$4,$5,$6,$7,$8::date,coalesce($9,'active'),coalesce($10,'{}'::jsonb),$11) returning *`,
      [
        tenantId,
        employee_no ?? null,
        first_name,
        last_name,
        phone ?? null,
        email ?? null,
        role ?? null,
        hire_date ?? null,
        status ?? null,
        emergency_contact ? JSON.stringify(emergency_contact) : null,
        notes ?? null,
      ]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

workforceRouter.get('/employees', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const status = req.query.status as string | undefined;
    const q = req.query.q as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (status) {
      params.push(status);
      where += ` and status = $${params.length}`;
    }
    if (q) {
      params.push(`%${q}%`);
      where += ` and (first_name ilike $${params.length} or last_name ilike $${params.length} or coalesce(employee_no,'') ilike $${params.length})`;
    }
    const r = await pool.query(`select * from employees ${where} order by last_name, first_name`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

workforceRouter.get('/employees/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from employees where id = $1 and tenant_id = $2`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Employee not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

workforceRouter.patch('/employees/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { employee_no, first_name, last_name, phone, email, role, hire_date, status, emergency_contact, notes } = req.body ?? {};
    const r = await pool.query(
      `update employees set employee_no = coalesce($2, employee_no), first_name = coalesce($3, first_name), last_name = coalesce($4, last_name), phone = coalesce($5, phone),
        email = coalesce($6, email), role = coalesce($7, role), hire_date = coalesce($8::date, hire_date), status = coalesce($9, status),
        emergency_contact = coalesce($10, emergency_contact), notes = coalesce($11, notes)
       where id = $1 and tenant_id = $12 returning *`,
      [
        req.params.id,
        employee_no ?? null,
        first_name ?? null,
        last_name ?? null,
        phone ?? null,
        email ?? null,
        role ?? null,
        hire_date ?? null,
        status ?? null,
        emergency_contact ? JSON.stringify(emergency_contact) : null,
        notes ?? null,
        tenantId,
      ]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Employee not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- Shifts ----------
workforceRouter.post('/shifts', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { code, name, start_time, end_time, notes } = req.body ?? {};
    if (!code || !name || !start_time || !end_time) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'code, name, start_time, end_time are required' } });
    }
    const r = await pool.query(
      `insert into shifts (tenant_id, code, name, start_time, end_time, notes) values ($1,$2,$3,$4::time,$5::time,$6) returning *`,
      [tenantId, code, name, start_time, end_time, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

workforceRouter.get('/shifts', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from shifts where tenant_id = $1 order by code`, [tenantId]);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

// ---------- Shift assignments ----------
workforceRouter.post('/shift-assignments', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { employee_id, shift_id, work_date, farm_id, site_id, house_id, notes } = req.body ?? {};
    if (!employee_id || !shift_id || !work_date) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'employee_id, shift_id, work_date are required' } });
    }
    const emp = await ensureEmployee(tenantId, employee_id);
    if (!emp) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Employee not found' } });
    const s = await pool.query(`select id from shifts where id = $1 and tenant_id = $2`, [shift_id, tenantId]);
    if (s.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Shift not found' } });
    const r = await pool.query(
      `insert into shift_assignments (tenant_id, employee_id, shift_id, work_date, farm_id, site_id, house_id, notes)
       values ($1,$2,$3,$4::date,$5,$6,$7,$8) returning *`,
      [tenantId, employee_id, shift_id, work_date, farm_id ?? null, site_id ?? null, house_id ?? null, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

workforceRouter.get('/shift-assignments', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const workDate = req.query.work_date as string | undefined;
    const employeeId = req.query.employee_id as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where sa.tenant_id = $1';
    if (workDate) {
      params.push(workDate);
      where += ` and sa.work_date = $${params.length}::date`;
    }
    if (employeeId) {
      params.push(employeeId);
      where += ` and sa.employee_id = $${params.length}`;
    }
    const r = await pool.query(
      `select sa.*, e.first_name, e.last_name, s.code as shift_code, s.name as shift_name
       from shift_assignments sa
       join employees e on e.id = sa.employee_id
       join shifts s on s.id = sa.shift_id
       ${where}
       order by sa.work_date desc, e.last_name, e.first_name`,
      params
    );
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

// ---------- Attendance ----------
workforceRouter.post('/attendance', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { employee_id, work_date, check_in_ts, check_out_ts, status, notes } = req.body ?? {};
    if (!employee_id || !work_date) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'employee_id and work_date are required' } });
    }
    const emp = await ensureEmployee(tenantId, employee_id);
    if (!emp) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Employee not found' } });
    const r = await pool.query(
      `insert into attendance_records (tenant_id, employee_id, work_date, check_in_ts, check_out_ts, status, notes)
       values ($1,$2,$3::date,$4,$5,coalesce($6,'present'),$7) returning *`,
      [tenantId, employee_id, work_date, check_in_ts ?? null, check_out_ts ?? null, status ?? null, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

workforceRouter.get('/attendance', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const from = req.query.from as string | undefined;
    const to = req.query.to as string | undefined;
    const employeeId = req.query.employee_id as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where a.tenant_id = $1';
    if (from) {
      params.push(from);
      where += ` and a.work_date >= $${params.length}::date`;
    }
    if (to) {
      params.push(to);
      where += ` and a.work_date <= $${params.length}::date`;
    }
    if (employeeId) {
      params.push(employeeId);
      where += ` and a.employee_id = $${params.length}`;
    }
    const r = await pool.query(
      `select a.*, e.first_name, e.last_name
       from attendance_records a
       join employees e on e.id = a.employee_id
       ${where}
       order by a.work_date desc, e.last_name, e.first_name`,
      params
    );
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

workforceRouter.patch('/attendance/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { check_in_ts, check_out_ts, status, notes } = req.body ?? {};
    const r = await pool.query(
      `update attendance_records set check_in_ts = coalesce($2, check_in_ts), check_out_ts = coalesce($3, check_out_ts), status = coalesce($4, status), notes = coalesce($5, notes)
       where id = $1 and tenant_id = $6 returning *`,
      [req.params.id, check_in_ts ?? null, check_out_ts ?? null, status ?? null, notes ?? null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Attendance record not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- Performance evaluation ----------
workforceRouter.post('/performance-reviews', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { employee_id, review_date, period_from, period_to, reviewer, score, summary, strengths, improvements } = req.body ?? {};
    if (!employee_id) return res.status(400).json({ error: { code: 'VALIDATION', message: 'employee_id is required' } });
    const emp = await ensureEmployee(tenantId, employee_id);
    if (!emp) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Employee not found' } });
    const r = await pool.query(
      `insert into performance_reviews (tenant_id, employee_id, review_date, period_from, period_to, reviewer, score, summary, strengths, improvements)
       values ($1,$2,coalesce($3::date,current_date),$4::date,$5::date,$6,$7,$8,$9,$10) returning *`,
      [tenantId, employee_id, review_date ?? null, period_from ?? null, period_to ?? null, reviewer ?? null, score ?? null, summary ?? null, strengths ?? null, improvements ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

workforceRouter.get('/performance-reviews', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const employeeId = req.query.employee_id as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where pr.tenant_id = $1';
    if (employeeId) {
      params.push(employeeId);
      where += ` and pr.employee_id = $${params.length}`;
    }
    const r = await pool.query(
      `select pr.*, e.first_name, e.last_name
       from performance_reviews pr
       join employees e on e.id = pr.employee_id
       ${where}
       order by pr.review_date desc`,
      params
    );
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

// ---------- Tasks ----------
workforceRouter.post('/tasks', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { title, description, task_type, priority, status, due_date, farm_id, site_id, house_id, batch_id } = req.body ?? {};
    if (!title) return res.status(400).json({ error: { code: 'VALIDATION', message: 'title is required' } });
    const r = await pool.query(
      `insert into tasks (tenant_id, title, description, task_type, priority, status, due_date, farm_id, site_id, house_id, batch_id)
       values ($1,$2,$3,$4,coalesce($5,'medium'),coalesce($6,'open'),$7::date,$8,$9,$10,$11) returning *`,
      [tenantId, title, description ?? null, task_type ?? null, priority ?? null, status ?? null, due_date ?? null, farm_id ?? null, site_id ?? null, house_id ?? null, batch_id ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

workforceRouter.get('/tasks', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const status = req.query.status as string | undefined;
    const dueFrom = req.query.due_from as string | undefined;
    const dueTo = req.query.due_to as string | undefined;
    const employeeId = req.query.employee_id as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where t.tenant_id = $1';
    if (status) {
      params.push(status);
      where += ` and t.status = $${params.length}`;
    }
    if (dueFrom) {
      params.push(dueFrom);
      where += ` and t.due_date >= $${params.length}::date`;
    }
    if (dueTo) {
      params.push(dueTo);
      where += ` and t.due_date <= $${params.length}::date`;
    }
    if (employeeId) {
      params.push(employeeId);
      where += ` and exists (select 1 from task_assignments ta where ta.task_id = t.id and ta.employee_id = $${params.length})`;
    }
    const r = await pool.query(`select * from tasks t ${where} order by t.due_date nulls last, t.created_at desc`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

workforceRouter.patch('/tasks/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { title, description, task_type, priority, status, due_date, farm_id, site_id, house_id, batch_id } = req.body ?? {};
    const r = await pool.query(
      `update tasks set title = coalesce($2, title), description = coalesce($3, description), task_type = coalesce($4, task_type),
        priority = coalesce($5, priority), status = coalesce($6, status), due_date = coalesce($7::date, due_date),
        farm_id = coalesce($8, farm_id), site_id = coalesce($9, site_id), house_id = coalesce($10, house_id), batch_id = coalesce($11, batch_id)
       where id = $1 and tenant_id = $12 returning *`,
      [req.params.id, title ?? null, description ?? null, task_type ?? null, priority ?? null, status ?? null, due_date ?? null, farm_id ?? null, site_id ?? null, house_id ?? null, batch_id ?? null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Task not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- Task assignments ----------
workforceRouter.post('/tasks/:id/assign', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const taskId = req.params.id;
    if (!(await ensureTask(tenantId, taskId))) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Task not found' } });
    const { employee_id } = req.body ?? {};
    if (!employee_id) return res.status(400).json({ error: { code: 'VALIDATION', message: 'employee_id is required' } });
    const emp = await ensureEmployee(tenantId, employee_id);
    if (!emp) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Employee not found' } });
    const r = await pool.query(
      `insert into task_assignments (tenant_id, task_id, employee_id) values ($1,$2,$3) returning *`,
      [tenantId, taskId, employee_id]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

workforceRouter.patch('/task-assignments/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { status, completed_at, notes } = req.body ?? {};
    const r = await pool.query(
      `update task_assignments set status = coalesce($2, status), completed_at = coalesce($3, completed_at), notes = coalesce($4, notes)
       where id = $1 and tenant_id = $5 returning *`,
      [req.params.id, status ?? null, completed_at ?? null, notes ?? null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Task assignment not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- SOPs + compliance ----------
workforceRouter.post('/sops', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { code, name, version, description, active } = req.body ?? {};
    if (!code || !name) return res.status(400).json({ error: { code: 'VALIDATION', message: 'code and name are required' } });
    const r = await pool.query(
      `insert into sops (tenant_id, code, name, version, description, active)
       values ($1,$2,$3,coalesce($4,1),$5,coalesce($6,true)) returning *`,
      [tenantId, code, name, version ?? null, description ?? null, active ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

workforceRouter.get('/sops', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from sops where tenant_id = $1 order by code, version desc`, [tenantId]);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

workforceRouter.post('/sop-compliance', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { sop_id, employee_id, task_id, compliance_date, status, evidence, notes } = req.body ?? {};
    if (!sop_id) return res.status(400).json({ error: { code: 'VALIDATION', message: 'sop_id is required' } });
    const sop = await pool.query(`select id from sops where id = $1 and tenant_id = $2`, [sop_id, tenantId]);
    if (sop.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'SOP not found' } });
    if (employee_id && !(await ensureEmployee(tenantId, employee_id))) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Employee not found' } });
    if (task_id && !(await ensureTask(tenantId, task_id))) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Task not found' } });
    const r = await pool.query(
      `insert into sop_compliance_records (tenant_id, sop_id, employee_id, task_id, compliance_date, status, evidence, notes)
       values ($1,$2,$3,$4,coalesce($5::date,current_date),coalesce($6,'compliant'),coalesce($7,'{}'::jsonb),$8) returning *`,
      [tenantId, sop_id, employee_id ?? null, task_id ?? null, compliance_date ?? null, status ?? null, evidence ? JSON.stringify(evidence) : null, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- Training ----------
workforceRouter.post('/training/courses', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { code, name, description, validity_days, active } = req.body ?? {};
    if (!code || !name) return res.status(400).json({ error: { code: 'VALIDATION', message: 'code and name are required' } });
    const r = await pool.query(
      `insert into training_courses (tenant_id, code, name, description, validity_days, active)
       values ($1,$2,$3,$4,$5,coalesce($6,true)) returning *`,
      [tenantId, code, name, description ?? null, validity_days ?? null, active ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

workforceRouter.get('/training/courses', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from training_courses where tenant_id = $1 order by code`, [tenantId]);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

workforceRouter.post('/training/records', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { employee_id, course_id, completed_date, expires_date, score, certificate_ref, notes } = req.body ?? {};
    if (!employee_id || !course_id) return res.status(400).json({ error: { code: 'VALIDATION', message: 'employee_id and course_id are required' } });
    if (!(await ensureEmployee(tenantId, employee_id))) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Employee not found' } });
    const c = await pool.query(`select id from training_courses where id = $1 and tenant_id = $2`, [course_id, tenantId]);
    if (c.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course not found' } });
    const r = await pool.query(
      `insert into training_records (tenant_id, employee_id, course_id, completed_date, expires_date, score, certificate_ref, notes)
       values ($1,$2,$3,coalesce($4::date,current_date),$5::date,$6,$7,$8) returning *`,
      [tenantId, employee_id, course_id, completed_date ?? null, expires_date ?? null, score ?? null, certificate_ref ?? null, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

workforceRouter.get('/training/records', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const employeeId = req.query.employee_id as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tr.tenant_id = $1';
    if (employeeId) {
      params.push(employeeId);
      where += ` and tr.employee_id = $${params.length}`;
    }
    const r = await pool.query(
      `select tr.*, e.first_name, e.last_name, c.code as course_code, c.name as course_name
       from training_records tr
       join employees e on e.id = tr.employee_id
       join training_courses c on c.id = tr.course_id
       ${where}
       order by tr.completed_date desc`,
      params
    );
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

// ---------- Safety protocols ----------
workforceRouter.post('/safety/protocols', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { code, name, version, description, active } = req.body ?? {};
    if (!code || !name) return res.status(400).json({ error: { code: 'VALIDATION', message: 'code and name are required' } });
    const r = await pool.query(
      `insert into safety_protocols (tenant_id, code, name, version, description, active)
       values ($1,$2,$3,coalesce($4,1),$5,coalesce($6,true)) returning *`,
      [tenantId, code, name, version ?? null, description ?? null, active ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

workforceRouter.get('/safety/protocols', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from safety_protocols where tenant_id = $1 order by code, version desc`, [tenantId]);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

workforceRouter.post('/safety/acknowledgements', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { protocol_id, employee_id, notes } = req.body ?? {};
    if (!protocol_id || !employee_id) return res.status(400).json({ error: { code: 'VALIDATION', message: 'protocol_id and employee_id are required' } });
    const p = await pool.query(`select id from safety_protocols where id = $1 and tenant_id = $2`, [protocol_id, tenantId]);
    if (p.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Protocol not found' } });
    if (!(await ensureEmployee(tenantId, employee_id))) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Employee not found' } });
    const r = await pool.query(
      `insert into safety_acknowledgements (tenant_id, protocol_id, employee_id, notes) values ($1,$2,$3,$4) returning *`,
      [tenantId, protocol_id, employee_id, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

workforceRouter.post('/safety/incidents', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { incident_ts, severity, description, employee_id, farm_id, site_id, house_id, actions_taken } = req.body ?? {};
    if (!description) return res.status(400).json({ error: { code: 'VALIDATION', message: 'description is required' } });
    if (employee_id && !(await ensureEmployee(tenantId, employee_id))) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Employee not found' } });
    const r = await pool.query(
      `insert into safety_incidents (tenant_id, incident_ts, severity, description, employee_id, farm_id, site_id, house_id, actions_taken)
       values ($1,coalesce($2,now()),$3,$4,$5,$6,$7,$8,$9) returning *`,
      [tenantId, incident_ts ?? null, severity ?? null, description, employee_id ?? null, farm_id ?? null, site_id ?? null, house_id ?? null, actions_taken ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

workforceRouter.get('/safety/incidents', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const from = req.query.from as string | undefined;
    const to = req.query.to as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (from) {
      params.push(from);
      where += ` and incident_ts >= $${params.length}::timestamptz`;
    }
    if (to) {
      params.push(to);
      where += ` and incident_ts <= $${params.length}::timestamptz`;
    }
    const r = await pool.query(`select * from safety_incidents ${where} order by incident_ts desc`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

