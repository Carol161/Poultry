import { Router } from 'express';
import { pool } from '../db/pool.js';

export const salesRouter = Router();

function ensureTenant(req: { tenantId?: string }) {
  if (!req.tenantId) throw new Error('Tenant required');
  return req.tenantId;
}

// ---------- Customer Management ----------
salesRouter.post('/customers', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { code, name, contact_info, address, billing_address, credit_limit, payment_terms, status } = req.body ?? {};
    if (!code || !name) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'code and name are required' } });
    }
    const r = await pool.query(
      `insert into customers (tenant_id, code, name, contact_info, address, billing_address, credit_limit, payment_terms, status)
       values ($1,$2,$3,coalesce($4,'{}'::jsonb),$5,$6,$7,$8,coalesce($9,'active')) returning *`,
      [tenantId, code, name, contact_info ? JSON.stringify(contact_info) : null, address ?? null, billing_address ?? null, credit_limit ?? null, payment_terms ?? null, status ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

salesRouter.get('/customers', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const status = req.query.status as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (status) {
      params.push(status);
      where += ` and c.status = $${params.length}`;
    }
    const r = await pool.query(`select * from customers c ${where} order by name`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

salesRouter.get('/customers/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from customers where id = $1 and tenant_id = $2`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Customer not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

salesRouter.patch('/customers/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { code, name, contact_info, address, billing_address, credit_limit, payment_terms, status } = req.body ?? {};
    const r = await pool.query(
      `update customers set code = coalesce($2, code), name = coalesce($3, name), contact_info = coalesce($4, contact_info), address = coalesce($5, address), billing_address = coalesce($6, billing_address), credit_limit = coalesce($7, credit_limit), payment_terms = coalesce($8, payment_terms), status = coalesce($9, status)
       where id = $1 and tenant_id = $10 returning *`,
      [req.params.id, code ?? null, name ?? null, contact_info ? JSON.stringify(contact_info) : null, address ?? null, billing_address ?? null, credit_limit ?? null, payment_terms ?? null, status ?? null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Customer not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- Customer credit (usage = outstanding invoices - payments; holds) ----------
salesRouter.get('/customers/:id/credit', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const cust = await pool.query(`select id, credit_limit from customers where id = $1 and tenant_id = $2`, [req.params.id, tenantId]);
    if (cust.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Customer not found' } });
    const outstanding = await pool.query(
      `select coalesce(sum(i.total_amount), 0) - coalesce((select sum(p.amount) from payments p where p.invoice_id in (select id from invoices where customer_id = $1 and tenant_id = $2)), 0) as outstanding
       from invoices i where i.customer_id = $1 and i.tenant_id = $2 and i.status not in ('cancelled','paid')`,
      [req.params.id, tenantId]
    );
    const holds = await pool.query(
      `select id, amount, reason, created_at from credit_holds where customer_id = $1 and tenant_id = $2 and released_at is null`,
      [req.params.id, tenantId]
    );
    const usage = Number(outstanding.rows[0]?.outstanding ?? 0);
    const limit = cust.rows[0].credit_limit != null ? Number(cust.rows[0].credit_limit) : null;
    res.json({
      customer_id: req.params.id,
      credit_limit: limit,
      outstanding: usage,
      available: limit != null ? Math.max(0, limit - usage) : null,
      holds: holds.rows,
    });
  } catch (err) {
    next(err);
  }
});

// ---------- Credit holds ----------
salesRouter.post('/credit-holds', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { customer_id, sales_order_id, amount, reason } = req.body ?? {};
    if (!customer_id || amount == null) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'customer_id and amount are required' } });
    }
    const cust = await pool.query(`select id from customers where id = $1 and tenant_id = $2`, [customer_id, tenantId]);
    if (cust.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Customer not found' } });
    const r = await pool.query(
      `insert into credit_holds (tenant_id, customer_id, sales_order_id, amount, reason) values ($1,$2,$3,$4,$5) returning *`,
      [tenantId, customer_id, sales_order_id ?? null, amount, reason ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

salesRouter.patch('/credit-holds/:id/release', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(
      `update credit_holds set released_at = now() where id = $1 and tenant_id = $2 returning id`,
      [req.params.id, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Credit hold not found' } });
    res.json({ released: true });
  } catch (err) {
    next(err);
  }
});

// ---------- Price management ----------
salesRouter.post('/price-list', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { stock_item_id, product_code, effective_from, effective_to, unit_price, currency, price_type, notes } = req.body ?? {};
    if (unit_price == null) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'unit_price is required' } });
    }
    const r = await pool.query(
      `insert into price_list (tenant_id, stock_item_id, product_code, effective_from, effective_to, unit_price, currency, price_type, notes)
       values ($1,$2,$3,coalesce($4::date, current_date),$5::date,$6,coalesce($7,'USD'),$8,$9) returning *`,
      [tenantId, stock_item_id ?? null, product_code ?? null, effective_from ?? null, effective_to ?? null, unit_price, currency ?? null, price_type ?? null, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

salesRouter.get('/price-list', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const stockItemId = req.query.stock_item_id as string | undefined;
    const productCode = req.query.product_code as string | undefined;
    const asOf = req.query.as_of as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (stockItemId) {
      params.push(stockItemId);
      where += ` and stock_item_id = $${params.length}`;
    }
    if (productCode) {
      params.push(productCode);
      where += ` and product_code = $${params.length}`;
    }
    if (asOf) {
      params.push(asOf);
      where += ` and effective_from <= $${params.length}::date and (effective_to is null or effective_to >= $${params.length}::date)`;
    }
    const r = await pool.query(`select * from price_list ${where} order by effective_from desc`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

salesRouter.get('/price-list/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from price_list where id = $1 and tenant_id = $2`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Price list entry not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

salesRouter.patch('/price-list/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { effective_from, effective_to, unit_price, currency, price_type, notes } = req.body ?? {};
    const r = await pool.query(
      `update price_list set effective_from = coalesce($2::date, effective_from), effective_to = coalesce($3::date, effective_to), unit_price = coalesce($4, unit_price), currency = coalesce($5, currency), price_type = coalesce($6, price_type), notes = coalesce($7, notes)
       where id = $1 and tenant_id = $8 returning *`,
      [req.params.id, effective_from ?? null, effective_to ?? null, unit_price ?? null, currency ?? null, price_type ?? null, notes ?? null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Price list entry not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ---------- Sales orders (order history, delivery scheduling) ----------
salesRouter.post('/orders', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { customer_id, order_number, order_date, status, delivery_scheduled_date, delivery_scheduled_slot, delivery_address, total_amount, currency, notes } = req.body ?? {};
    if (!customer_id || !order_number) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'customer_id and order_number are required' } });
    }
    const cust = await pool.query(`select id from customers where id = $1 and tenant_id = $2`, [customer_id, tenantId]);
    if (cust.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Customer not found' } });
    const r = await pool.query(
      `insert into sales_orders (tenant_id, customer_id, order_number, order_date, status, delivery_scheduled_date, delivery_scheduled_slot, delivery_address, total_amount, currency, notes)
       values ($1,$2,$3,coalesce($4::date, current_date),coalesce($5,'draft'),$6::date,$7,$8,$9,coalesce($10,'USD'),$11) returning *`,
      [tenantId, customer_id, order_number, order_date ?? null, status ?? null, delivery_scheduled_date ?? null, delivery_scheduled_slot ?? null, delivery_address ?? null, total_amount ?? null, currency ?? null, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

salesRouter.get('/orders', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const customerId = req.query.customer_id as string | undefined;
    const status = req.query.status as string | undefined;
    const deliveryFrom = req.query.delivery_from as string | undefined;
    const deliveryTo = req.query.delivery_to as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where o.tenant_id = $1';
    if (customerId) {
      params.push(customerId);
      where += ` and o.customer_id = $${params.length}`;
    }
    if (status) {
      params.push(status);
      where += ` and o.status = $${params.length}`;
    }
    if (deliveryFrom) {
      params.push(deliveryFrom);
      where += ` and o.delivery_scheduled_date >= $${params.length}::date`;
    }
    if (deliveryTo) {
      params.push(deliveryTo);
      where += ` and o.delivery_scheduled_date <= $${params.length}::date`;
    }
    const r = await pool.query(
      `select o.*, c.name as customer_name, c.code as customer_code from sales_orders o join customers c on c.id = o.customer_id ${where} order by o.order_date desc, o.order_number`,
      params
    );
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

salesRouter.get('/orders/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(
      `select o.*, c.name as customer_name, c.code as customer_code from sales_orders o join customers c on c.id = o.customer_id where o.id = $1 and o.tenant_id = $2`,
      [req.params.id, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Order not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

salesRouter.patch('/orders/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { order_date, status, delivery_scheduled_date, delivery_scheduled_slot, delivery_address, total_amount, currency, notes } = req.body ?? {};
    const r = await pool.query(
      `update sales_orders set order_date = coalesce($2::date, order_date), status = coalesce($3, status), delivery_scheduled_date = coalesce($4::date, delivery_scheduled_date), delivery_scheduled_slot = coalesce($5, delivery_scheduled_slot), delivery_address = coalesce($6, delivery_address), total_amount = coalesce($7, total_amount), currency = coalesce($8, currency), notes = coalesce($9, notes)
       where id = $1 and tenant_id = $10 returning *`,
      [req.params.id, order_date ?? null, status ?? null, delivery_scheduled_date ?? null, delivery_scheduled_slot ?? null, delivery_address ?? null, total_amount ?? null, currency ?? null, notes ?? null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Order not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

salesRouter.post('/orders/:id/lines', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const orderId = req.params.id;
    const order = await pool.query(`select id from sales_orders where id = $1 and tenant_id = $2`, [orderId, tenantId]);
    if (order.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Order not found' } });
    const { stock_item_id, product_code, description, quantity, unit_price, amount } = req.body ?? {};
    if (quantity == null || unit_price == null) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'quantity and unit_price are required' } });
    }
    const amt = amount != null ? amount : Number(quantity) * Number(unit_price);
    const r = await pool.query(
      `insert into sales_order_lines (sales_order_id, stock_item_id, product_code, description, quantity, unit_price, amount) values ($1,$2,$3,$4,$5,$6,$7) returning *`,
      [orderId, stock_item_id ?? null, product_code ?? null, description ?? null, quantity, unit_price, amt]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

salesRouter.get('/orders/:id/lines', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(
      `select l.* from sales_order_lines l join sales_orders o on o.id = l.sales_order_id where o.id = $1 and o.tenant_id = $2 order by l.created_at`,
      [req.params.id, tenantId]
    );
    if (r.rowCount === 0) {
      const order = await pool.query(`select id from sales_orders where id = $1 and tenant_id = $2`, [req.params.id, tenantId]);
      if (order.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Order not found' } });
    }
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

// ---------- Invoices ----------
salesRouter.post('/invoices', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { customer_id, sales_order_id, invoice_number, invoice_date, due_date, status, total_amount, currency, notes } = req.body ?? {};
    if (!customer_id || !invoice_number || total_amount == null) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'customer_id, invoice_number, total_amount are required' } });
    }
    const cust = await pool.query(`select id from customers where id = $1 and tenant_id = $2`, [customer_id, tenantId]);
    if (cust.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Customer not found' } });
    const due = due_date ?? invoice_date ?? new Date().toISOString().slice(0, 10);
    const r = await pool.query(
      `insert into invoices (tenant_id, customer_id, sales_order_id, invoice_number, invoice_date, due_date, status, total_amount, currency, notes)
       values ($1,$2,$3,$4,coalesce($5::date, current_date),$6::date,coalesce($7,'draft'),$8,coalesce($9,'USD'),$10) returning *`,
      [tenantId, customer_id, sales_order_id ?? null, invoice_number, invoice_date ?? null, due, status ?? null, total_amount, currency ?? null, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

salesRouter.get('/invoices', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const customerId = req.query.customer_id as string | undefined;
    const status = req.query.status as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where i.tenant_id = $1';
    if (customerId) {
      params.push(customerId);
      where += ` and i.customer_id = $${params.length}`;
    }
    if (status) {
      params.push(status);
      where += ` and i.status = $${params.length}`;
    }
    const r = await pool.query(
      `select i.*, c.name as customer_name, c.code as customer_code from invoices i join customers c on c.id = i.customer_id ${where} order by i.invoice_date desc, i.invoice_number`,
      params
    );
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

salesRouter.get('/invoices/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(
      `select i.*, c.name as customer_name, c.code as customer_code from invoices i join customers c on c.id = i.customer_id where i.id = $1 and i.tenant_id = $2`,
      [req.params.id, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Invoice not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

salesRouter.patch('/invoices/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { invoice_date, due_date, status, total_amount, currency, notes } = req.body ?? {};
    const r = await pool.query(
      `update invoices set invoice_date = coalesce($2::date, invoice_date), due_date = coalesce($3::date, due_date), status = coalesce($4, status), total_amount = coalesce($5, total_amount), currency = coalesce($6, currency), notes = coalesce($7, notes)
       where id = $1 and tenant_id = $8 returning *`,
      [req.params.id, invoice_date ?? null, due_date ?? null, status ?? null, total_amount ?? null, currency ?? null, notes ?? null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Invoice not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

salesRouter.post('/invoices/:id/lines', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const invoiceId = req.params.id;
    const inv = await pool.query(`select id from invoices where id = $1 and tenant_id = $2`, [invoiceId, tenantId]);
    if (inv.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Invoice not found' } });
    const { sales_order_line_id, description, quantity, unit_price, amount } = req.body ?? {};
    if (!description || quantity == null || unit_price == null) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'description, quantity, unit_price are required' } });
    }
    const amt = amount != null ? amount : Number(quantity) * Number(unit_price);
    const r = await pool.query(
      `insert into invoice_lines (invoice_id, sales_order_line_id, description, quantity, unit_price, amount) values ($1,$2,$3,$4,$5,$6) returning *`,
      [invoiceId, sales_order_line_id ?? null, description, quantity, unit_price, amt]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

salesRouter.get('/invoices/:id/lines', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(
      `select l.* from invoice_lines l join invoices i on i.id = l.invoice_id where i.id = $1 and i.tenant_id = $2 order by l.created_at`,
      [req.params.id, tenantId]
    );
    const inv = await pool.query(`select id from invoices where id = $1 and tenant_id = $2`, [req.params.id, tenantId]);
    if (inv.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Invoice not found' } });
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

// ---------- Payment tracking ----------
salesRouter.post('/payments', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { invoice_id, payment_date, amount, payment_method, reference, notes } = req.body ?? {};
    if (!invoice_id || amount == null) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'invoice_id and amount are required' } });
    }
    const inv = await pool.query(`select id from invoices where id = $1 and tenant_id = $2`, [invoice_id, tenantId]);
    if (inv.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Invoice not found' } });
    const r = await pool.query(
      `insert into payments (tenant_id, invoice_id, payment_date, amount, payment_method, reference, notes)
       values ($1,$2,coalesce($3::date, current_date),$4,$5,$6,$7) returning *`,
      [tenantId, invoice_id, payment_date ?? null, amount, payment_method ?? null, reference ?? null, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

salesRouter.get('/payments', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const invoiceId = req.query.invoice_id as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where p.tenant_id = $1';
    if (invoiceId) {
      params.push(invoiceId);
      where += ` and p.invoice_id = $${params.length}`;
    }
    const r = await pool.query(
      `select p.*, i.invoice_number, i.customer_id from payments p join invoices i on i.id = p.invoice_id ${where} order by p.payment_date desc`,
      params
    );
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

// ---------- Return management ----------
salesRouter.post('/returns', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { sales_order_id, invoice_id, return_number, return_date, status, reason, total_amount, notes } = req.body ?? {};
    if (!return_number) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'return_number is required' } });
    }
    const r = await pool.query(
      `insert into sales_returns (tenant_id, sales_order_id, invoice_id, return_number, return_date, status, reason, total_amount, notes)
       values ($1,$2,$3,$4,coalesce($5::date, current_date),coalesce($6,'pending'),$7,$8,$9) returning *`,
      [tenantId, sales_order_id ?? null, invoice_id ?? null, return_number, return_date ?? null, status ?? null, reason ?? null, total_amount ?? null, notes ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

salesRouter.get('/returns', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const status = req.query.status as string | undefined;
    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (status) {
      params.push(status);
      where += ` and status = $${params.length}`;
    }
    const r = await pool.query(`select * from sales_returns ${where} order by return_date desc, return_number`, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});

salesRouter.get('/returns/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(`select * from sales_returns where id = $1 and tenant_id = $2`, [req.params.id, tenantId]);
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Return not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

salesRouter.patch('/returns/:id', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const { return_date, status, reason, total_amount, notes } = req.body ?? {};
    const r = await pool.query(
      `update sales_returns set return_date = coalesce($2::date, return_date), status = coalesce($3, status), reason = coalesce($4, reason), total_amount = coalesce($5, total_amount), notes = coalesce($6, notes)
       where id = $1 and tenant_id = $7 returning *`,
      [req.params.id, return_date ?? null, status ?? null, reason ?? null, total_amount ?? null, notes ?? null, tenantId]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Return not found' } });
    res.json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

salesRouter.post('/returns/:id/lines', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const returnId = req.params.id;
    const ret = await pool.query(`select id from sales_returns where id = $1 and tenant_id = $2`, [returnId, tenantId]);
    if (ret.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Return not found' } });
    const { sales_order_line_id, description, quantity_returned, unit_price, amount_refunded } = req.body ?? {};
    if (quantity_returned == null) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'quantity_returned is required' } });
    }
    const r = await pool.query(
      `insert into sales_return_lines (sales_return_id, sales_order_line_id, description, quantity_returned, unit_price, amount_refunded) values ($1,$2,$3,$4,$5,$6) returning *`,
      [returnId, sales_order_line_id ?? null, description ?? null, quantity_returned, unit_price ?? null, amount_refunded ?? null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

salesRouter.get('/returns/:id/lines', async (req, res, next) => {
  try {
    const tenantId = ensureTenant(req);
    const r = await pool.query(
      `select l.* from sales_return_lines l join sales_returns r on r.id = l.sales_return_id where r.id = $1 and r.tenant_id = $2 order by l.created_at`,
      [req.params.id, tenantId]
    );
    const ret = await pool.query(`select id from sales_returns where id = $1 and tenant_id = $2`, [req.params.id, tenantId]);
    if (ret.rowCount === 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Return not found' } });
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});
