-- Sales & Distribution Module (customers, orders, pricing, invoices, payments, returns)
-- Apply after 010_inventory_supply_chain.sql

-- -------------------------
-- Customer database
-- -------------------------
CREATE TABLE IF NOT EXISTS customers (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code            TEXT NOT NULL,
  name            TEXT NOT NULL,
  contact_info    JSONB NOT NULL DEFAULT '{}'::jsonb,
  address         TEXT,
  billing_address TEXT,
  credit_limit    NUMERIC(14,2),
  payment_terms   TEXT,
  status          TEXT NOT NULL DEFAULT 'active',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

CREATE INDEX IF NOT EXISTS idx_customers_tenant ON customers(tenant_id);

-- -------------------------
-- Price management (per product/SKU or product code)
-- -------------------------
CREATE TABLE IF NOT EXISTS price_list (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  stock_item_id   UUID REFERENCES stock_items(id) ON DELETE SET NULL,
  product_code    TEXT,
  effective_from  DATE NOT NULL DEFAULT CURRENT_DATE,
  effective_to    DATE,
  unit_price      NUMERIC(14,4) NOT NULL,
  currency        TEXT NOT NULL DEFAULT 'USD',
  price_type      TEXT, -- list/promotional/customer_specific
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_price_list_tenant ON price_list(tenant_id);
CREATE INDEX IF NOT EXISTS idx_price_list_item ON price_list(stock_item_id);
CREATE INDEX IF NOT EXISTS idx_price_list_dates ON price_list(effective_from, effective_to);

-- -------------------------
-- Sales orders (order history, delivery scheduling)
-- -------------------------
CREATE TABLE IF NOT EXISTS sales_orders (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id               UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  customer_id              UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  order_number             TEXT NOT NULL,
  order_date               DATE NOT NULL DEFAULT CURRENT_DATE,
  status                   TEXT NOT NULL DEFAULT 'draft', -- draft/confirmed/picking/shipped/delivered/cancelled
  delivery_scheduled_date   DATE,
  delivery_scheduled_slot  TEXT,
  delivery_address         TEXT,
  total_amount             NUMERIC(14,2),
  currency                 TEXT NOT NULL DEFAULT 'USD',
  notes                    TEXT,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, order_number)
);

CREATE INDEX IF NOT EXISTS idx_sales_orders_tenant ON sales_orders(tenant_id);
CREATE INDEX IF NOT EXISTS idx_sales_orders_customer ON sales_orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_sales_orders_status ON sales_orders(status);
CREATE INDEX IF NOT EXISTS idx_sales_orders_delivery ON sales_orders(delivery_scheduled_date);

CREATE TABLE IF NOT EXISTS sales_order_lines (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sales_order_id  UUID NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
  stock_item_id   UUID REFERENCES stock_items(id) ON DELETE SET NULL,
  product_code    TEXT,
  description     TEXT,
  quantity        NUMERIC(14,4) NOT NULL,
  unit_price      NUMERIC(14,4) NOT NULL,
  amount          NUMERIC(14,2) NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sales_order_lines_order ON sales_order_lines(sales_order_id);

-- -------------------------
-- Credit management (holds: reserve credit when order is confirmed)
-- Usage = sum of unpaid invoice totals minus payments; compare to credit_limit on customers.
-- -------------------------
CREATE TABLE IF NOT EXISTS credit_holds (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  customer_id     UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  sales_order_id  UUID REFERENCES sales_orders(id) ON DELETE SET NULL,
  amount          NUMERIC(14,2) NOT NULL,
  reason          TEXT,
  released_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_credit_holds_tenant ON credit_holds(tenant_id);
CREATE INDEX IF NOT EXISTS idx_credit_holds_customer ON credit_holds(customer_id);

-- -------------------------
-- Invoices
-- -------------------------
CREATE TABLE IF NOT EXISTS invoices (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  customer_id     UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  sales_order_id  UUID REFERENCES sales_orders(id) ON DELETE SET NULL,
  invoice_number  TEXT NOT NULL,
  invoice_date    DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date        DATE NOT NULL,
  status          TEXT NOT NULL DEFAULT 'draft', -- draft/sent/paid/partial/overdue/cancelled
  total_amount    NUMERIC(14,2) NOT NULL,
  currency        TEXT NOT NULL DEFAULT 'USD',
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, invoice_number)
);

CREATE INDEX IF NOT EXISTS idx_invoices_tenant ON invoices(tenant_id);
CREATE INDEX IF NOT EXISTS idx_invoices_customer ON invoices(customer_id);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);
CREATE INDEX IF NOT EXISTS idx_invoices_due ON invoices(due_date);

CREATE TABLE IF NOT EXISTS invoice_lines (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id          UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  sales_order_line_id UUID REFERENCES sales_order_lines(id) ON DELETE SET NULL,
  description         TEXT NOT NULL,
  quantity            NUMERIC(14,4) NOT NULL,
  unit_price          NUMERIC(14,4) NOT NULL,
  amount              NUMERIC(14,2) NOT NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_invoice_lines_invoice ON invoice_lines(invoice_id);

-- -------------------------
-- Payment tracking
-- -------------------------
CREATE TABLE IF NOT EXISTS payments (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  invoice_id      UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  payment_date    DATE NOT NULL DEFAULT CURRENT_DATE,
  amount          NUMERIC(14,2) NOT NULL,
  payment_method  TEXT, -- cash/bank_transfer/cheque/card/other
  reference       TEXT,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payments_tenant ON payments(tenant_id);
CREATE INDEX IF NOT EXISTS idx_payments_invoice ON payments(invoice_id);

-- -------------------------
-- Return management
-- -------------------------
CREATE TABLE IF NOT EXISTS sales_returns (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  sales_order_id  UUID REFERENCES sales_orders(id) ON DELETE SET NULL,
  invoice_id      UUID REFERENCES invoices(id) ON DELETE SET NULL,
  return_number   TEXT NOT NULL,
  return_date     DATE NOT NULL DEFAULT CURRENT_DATE,
  status          TEXT NOT NULL DEFAULT 'pending', -- pending/approved/processed/cancelled
  reason          TEXT,
  total_amount    NUMERIC(14,2),
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, return_number)
);

CREATE INDEX IF NOT EXISTS idx_sales_returns_tenant ON sales_returns(tenant_id);
CREATE INDEX IF NOT EXISTS idx_sales_returns_order ON sales_returns(sales_order_id);

CREATE TABLE IF NOT EXISTS sales_return_lines (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sales_return_id     UUID NOT NULL REFERENCES sales_returns(id) ON DELETE CASCADE,
  sales_order_line_id UUID REFERENCES sales_order_lines(id) ON DELETE SET NULL,
  description         TEXT,
  quantity_returned   NUMERIC(14,4) NOT NULL,
  unit_price          NUMERIC(14,4),
  amount_refunded     NUMERIC(14,2),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sales_return_lines_return ON sales_return_lines(sales_return_id);
