import { Router } from 'express';
import { pool } from '../db/pool.js';

export const mobileRouter = Router();

function ensureTenant(req: { tenantId?: string }) {
  if (!req.tenantId) throw new Error('Tenant required');
  return req.tenantId;
}

// ---------- Mobile data entry helpers ----------
// Store a notification (used by app + backend workflows)
mobileRouter.post('/notifications', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { user_id, notification_type, title, message, severity, entity_type, entity_id, data } = req.body ?? {};
    if (!notification_type || !title) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'notification_type and title are required' } });
    }
    const r = await pool.query(
      `insert into mobile_notifications (tenant_id, user_id, notification_type, title, message, severity, entity_type, entity_id, data)
       values ($1,$2,$3,$4,$5,$6,$7,$8,coalesce($9,'{}'::jsonb)) returning *`,
      [tenantId, user_id ?? null, notification_type, title, message ?? null, severity ?? null, entity_type ?? null, entity_id ?? null, data ? JSON.stringify(data) : null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

mobileRouter.get('/notifications', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const userId = req.query.user_id as string | undefined;
    const unreadOnly = req.query.unread === 'true';
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (userId) {
      params.push(userId);
      where += ` and user_id = $${params.length}`;
    }
    if (unreadOnly) {
      where += ` and read_ts is null`;
    }
    const r = await pool.query(`select * from mobile_notifications ${where} order by created_ts desc limit 200`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

mobileRouter.patch('/notifications/:id/read', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`update mobile_notifications set read_ts = now() where id = $1 and tenant_id = $2 returning id`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Notification not found' } });
    res.json({ read: true });
  } catch (err) {
    next(err);
  }
});

// ---------- Device registration (for push notifications later) ----------
mobileRouter.post('/devices', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { user_id, platform, device_id, push_token, app_version, os_version, last_seen_ts, active } = req.body ?? {};
    if (!platform) return res.status(400).json({ error: { code: 'VALIDATION', message: 'platform is required' } });
    const r = await pool.query(
      `insert into mobile_devices (tenant_id, user_id, platform, device_id, push_token, app_version, os_version, last_seen_ts, active)
       values ($1,$2,$3,$4,$5,$6,$7,$8,coalesce($9,true)) returning *`,
      [tenantId, user_id ?? null, platform, device_id ?? null, push_token ?? null, app_version ?? null, os_version ?? null, last_seen_ts ?? null, active ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

mobileRouter.get('/devices', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const userId = req.query.user_id as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (userId) {
      params.push(userId);
      where += ` and user_id = $${params.length}`;
    }
    const r = await pool.query(`select * from mobile_devices ${where} order by created_at desc`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

mobileRouter.patch('/devices/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { push_token, app_version, os_version, last_seen_ts, active } = req.body ?? {};
    const r = await pool.query(
      `update mobile_devices set push_token = coalesce($2, push_token), app_version = coalesce($3, app_version), os_version = coalesce($4, os_version),
        last_seen_ts = coalesce($5, last_seen_ts), active = coalesce($6, active)
       where id = $1 and tenant_id = $7 returning *`,
      [req.params.id, push_token ?? null, app_version ?? null, os_version ?? null, last_seen_ts ?? null, active ?? null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Device not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- Photo documentation / attachments ----------
mobileRouter.post('/attachments', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { entity_type, entity_id, filename, content_type, size_bytes, data_base64, captured_ts, captured_by, notes } = req.body ?? {};
    if (!entity_type || !content_type || !data_base64) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'entity_type, content_type, data_base64 are required' } });
    }
    // Basic safety limit: ~2MB base64 payload (adjust later)
    if (typeof data_base64 === 'string' && data_base64.length > 3_000_000) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'attachment too large (max ~2MB)' } });
    }
    const r = await pool.query(
      `insert into mobile_attachments (tenant_id, entity_type, entity_id, filename, content_type, size_bytes, data_base64, captured_ts, captured_by, notes)
       values ($1,$2,$3,$4,$5,$6,$7,coalesce($8,now()),$9,$10) returning id, tenant_id, entity_type, entity_id, filename, content_type, size_bytes, captured_ts, captured_by, notes, created_at`,
      [tenantId, entity_type, entity_id ?? null, filename ?? null, content_type, size_bytes ?? null, data_base64, captured_ts ?? null, captured_by ?? null, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

mobileRouter.get('/attachments', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const entityType = req.query.entity_type as string | undefined;
    const entityId = req.query.entity_id as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (entityType) {
      params.push(entityType);
      where += ` and entity_type = $${params.length}`;
    }
    if (entityId) {
      params.push(entityId);
      where += ` and entity_id = $${params.length}::uuid`;
    }
    const r = await pool.query(
      `select id, tenant_id, entity_type, entity_id, filename, content_type, size_bytes, captured_ts, captured_by, notes, created_at
       from mobile_attachments ${where} order by captured_ts desc limit 100`,
      params
    );
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

mobileRouter.get('/attachments/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const includeData = req.query.include_data === 'true';
    const r = await pool.query(
      includeData
        ? `select * from mobile_attachments where id = $1 and tenant_id = $2`
        : `select id, tenant_id, entity_type, entity_id, filename, content_type, size_bytes, captured_ts, captured_by, notes, created_at from mobile_attachments where id = $1 and tenant_id = $2`,
      [req.params.id, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Attachment not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- Barcode scanning ----------
mobileRouter.post('/barcode-scans', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { scanned_ts, scanned_by, barcode, rfid_tag, sku, stock_item_id, location_id, context } = req.body ?? {};
    if (!barcode && !rfid_tag && !sku) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'barcode, rfid_tag, or sku is required' } });
    }
    const r = await pool.query(
      `insert into mobile_barcode_scans (tenant_id, scanned_ts, scanned_by, barcode, rfid_tag, sku, stock_item_id, location_id, context)
       values ($1,coalesce($2,now()),$3,$4,$5,$6,$7,$8,coalesce($9,'{}'::jsonb)) returning *`,
      [tenantId, scanned_ts ?? null, scanned_by ?? null, barcode ?? '', rfid_tag ?? null, sku ?? null, stock_item_id ?? null, location_id ?? null, context ? JSON.stringify(context) : null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

mobileRouter.get('/barcode-scans', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const from = req.query.from as string | undefined;
    const to = req.query.to as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (from) {
      params.push(from);
      where += ` and scanned_ts >= $${params.length}::timestamptz`;
    }
    if (to) {
      params.push(to);
      where += ` and scanned_ts <= $${params.length}::timestamptz`;
    }
    const r = await pool.query(`select * from mobile_barcode_scans ${where} order by scanned_ts desc limit 500`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

// ---------- Approval workflows ----------
mobileRouter.post('/approvals', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { requested_by, approval_type, entity_type, entity_id, summary, payload } = req.body ?? {};
    if (!approval_type || !entity_type || !entity_id) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'approval_type, entity_type, entity_id are required' } });
    }
    const r = await pool.query(
      `insert into approval_requests (tenant_id, requested_by, approval_type, entity_type, entity_id, summary, payload)
       values ($1,$2,$3,$4,$5,$6,coalesce($7,'{}'::jsonb)) returning *`,
      [tenantId, requested_by ?? null, approval_type, entity_type, entity_id, summary ?? null, payload ? JSON.stringify(payload) : null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

mobileRouter.get('/approvals', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const status = req.query.status as string | undefined;
    const type = req.query.approval_type as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (status) {
      params.push(status);
      where += ` and status = $${params.length}`;
    }
    if (type) {
      params.push(type);
      where += ` and approval_type = $${params.length}`;
    }
    const r = await pool.query(`select * from approval_requests ${where} order by request_ts desc limit 200`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

mobileRouter.post('/approvals/:id/actions', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const approvalId = req.params.id;
    const { actor_user_id, action, comment } = req.body ?? {};
    if (!action) return res.status(400).json({ error: { code: 'VALIDATION', message: 'action is required' } });
    const ar = await pool.query(`select id, status from approval_requests where id = $1 and tenant_id = $2`, [approvalId, tenantId]);
    if (ar.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Approval request not found' } });

    const act = await pool.query(
      `insert into approval_actions (approval_request_id, actor_user_id, action, comment) values ($1,$2,$3,$4) returning *`,
      [approvalId, actor_user_id ?? null, action, comment ?? null]
    );

    if (action === 'approve' || action === 'reject' || action === 'cancel') {
      const newStatus = action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'cancelled';
      await pool.query(`update approval_requests set status = $1 where id = $2 and tenant_id = $3`, [newStatus, approvalId, tenantId]);
    }

    res.status(201).json(act.rows[0]);
  } catch (err) {
    next(err);
  }
});

mobileRouter.get('/approvals/:id/actions', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const approvalId = req.params.id;
    const ar = await pool.query(`select id from approval_requests where id = $1 and tenant_id = $2`, [approvalId, tenantId]);
    if (ar.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Approval request not found' } });
    const r = await pool.query(`select * from approval_actions where approval_request_id = $1 order by action_ts`, [approvalId]);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

