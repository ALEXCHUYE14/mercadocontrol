-- =============================================================================
-- MercadoControl · Migración 0005
--   · Productos: código de barras y precio por mayor (columnas opcionales)
--   · Proveedores, compras y pagos a proveedores (cuentas por pagar)
--   · Gastos del puesto (para la ganancia neta)
--   · Categorías propias visibles también para los cajeros del puesto
-- Ejecutar en Supabase Studio -> SQL Editor, DESPUÉS de 0004.
-- Es idempotente: se puede volver a ejecutar sin efectos secundarios.
--
-- Importante: hasta ejecutar esta migración, la app guarda estos datos en el
-- dispositivo y los sube automáticamente en cuanto el servidor esté actualizado.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Productos: código de barras y precio por mayor
-- -----------------------------------------------------------------------------
alter table public.products add column if not exists barcode           text;
alter table public.products add column if not exists wholesale_price   numeric(12, 4);
alter table public.products add column if not exists wholesale_min_qty numeric(12, 3);

alter table public.products drop constraint if exists products_barcode_format;
alter table public.products add constraint products_barcode_format
  check (barcode is null or barcode ~ '^[A-Za-z0-9._\-]{3,64}$');

alter table public.products drop constraint if exists products_wholesale_valid;
alter table public.products add constraint products_wholesale_valid
  check (
    (wholesale_price is null and wholesale_min_qty is null)
    or (wholesale_price >= 0 and wholesale_min_qty > 0)
  );

-- Búsqueda rápida al escanear (la unicidad la controla la app entre productos activos)
create index if not exists idx_products_owner_barcode
  on public.products (owner_id, barcode) where barcode is not null;

-- -----------------------------------------------------------------------------
-- 2. Proveedores
-- -----------------------------------------------------------------------------
create table if not exists public.suppliers (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles (id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 80),
  phone      text check (phone is null or char_length(phone) <= 20),
  note       text check (note is null or char_length(note) <= 160),
  created_at timestamptz not null default now()
);

create table if not exists public.purchases (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null references public.profiles (id) on delete cascade,
  supplier_id  uuid references public.suppliers (id) on delete set null,
  product_id   uuid references public.products (id) on delete set null,
  product_name text not null,
  unit         unit_measure not null,
  quantity     numeric(12, 3) not null check (quantity > 0),
  unit_cost    numeric(12, 4) not null check (unit_cost >= 0),
  total        numeric(12, 2) not null check (total >= 0),
  amount_paid  numeric(12, 2) not null default 0 check (amount_paid >= 0),
  note         text check (note is null or char_length(note) <= 160),
  created_at   timestamptz not null default now(),
  constraint purchases_paid_le_total check (amount_paid <= total)
);

create table if not exists public.supplier_payments (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null references public.profiles (id) on delete cascade,
  supplier_id    uuid not null references public.suppliers (id) on delete cascade,
  amount         numeric(12, 2) not null check (amount > 0),
  payment_method text not null default 'efectivo'
                 check (payment_method in ('efectivo', 'yape', 'plin', 'tarjeta', 'otro')),
  note           text check (note is null or char_length(note) <= 160),
  created_at     timestamptz not null default now()
);

create index if not exists idx_suppliers_owner           on public.suppliers (owner_id);
create index if not exists idx_purchases_owner_date      on public.purchases (owner_id, created_at desc);
create index if not exists idx_purchases_supplier        on public.purchases (supplier_id);
create index if not exists idx_purchases_product         on public.purchases (product_id);
create index if not exists idx_supplier_payments_supplier on public.supplier_payments (supplier_id, created_at desc);

-- -----------------------------------------------------------------------------
-- 3. Gastos del puesto
-- -----------------------------------------------------------------------------
create table if not exists public.expenses (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null references public.profiles (id) on delete cascade,
  category       text not null
                 check (category in ('alquiler', 'transporte', 'empaques', 'estiba', 'servicios', 'personal', 'otro')),
  amount         numeric(12, 2) not null check (amount > 0),
  payment_method text not null default 'efectivo'
                 check (payment_method in ('efectivo', 'yape', 'plin', 'tarjeta', 'otro')),
  note           text check (note is null or char_length(note) <= 160),
  created_at     timestamptz not null default now()
);

create index if not exists idx_expenses_owner_date on public.expenses (owner_id, created_at desc);

-- -----------------------------------------------------------------------------
-- 4. RLS: proveedores, compras, pagos y gastos son SOLO del dueño
--    (el cajero no los ve ni los modifica)
-- -----------------------------------------------------------------------------
alter table public.suppliers         enable row level security;
alter table public.purchases         enable row level security;
alter table public.supplier_payments enable row level security;
alter table public.expenses          enable row level security;

do $$
declare t text;
begin
  foreach t in array array['suppliers', 'purchases', 'supplier_payments', 'expenses']
  loop
    execute format('drop policy if exists "%1$s_select_own" on public.%1$s;', t);
    execute format('create policy "%1$s_select_own" on public.%1$s for select using (owner_id = auth.uid());', t);

    execute format('drop policy if exists "%1$s_insert_own" on public.%1$s;', t);
    execute format('create policy "%1$s_insert_own" on public.%1$s for insert with check (owner_id = auth.uid());', t);

    execute format('drop policy if exists "%1$s_update_own" on public.%1$s;', t);
    execute format('create policy "%1$s_update_own" on public.%1$s for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());', t);

    execute format('drop policy if exists "%1$s_delete_own" on public.%1$s;', t);
    execute format('create policy "%1$s_delete_own" on public.%1$s for delete using (owner_id = auth.uid());', t);
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- 5. Categorías propias: el cajero también debe verlas (sus productos las usan)
--    Escritura: sigue siendo solo del dueño (políticas de 0001 sin cambios).
-- -----------------------------------------------------------------------------
drop policy if exists "categories_select" on public.categories;
create policy "categories_select" on public.categories
  for select using (owner_id is null or public.fn_can_read_stall(owner_id));

alter table public.categories drop constraint if exists categories_name_length;
alter table public.categories add constraint categories_name_length
  check (char_length(btrim(name)) between 1 and 40) not valid;

-- =============================================================================
-- FIN DE LA MIGRACIÓN 0005
-- =============================================================================
