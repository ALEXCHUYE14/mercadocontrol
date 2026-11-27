-- =============================================================================
-- MercadoControl · Migración 0004 — Categorías sin duplicados + fotos de producto
-- Ejecutar en: Supabase Studio -> SQL Editor (después de 0003). Es idempotente:
-- se puede ejecutar más de una vez sin efectos adicionales.
--
-- Problema: el seed de 0001 usa "on conflict do nothing", pero la tabla no tenía
-- ninguna restricción única por nombre; si el script se ejecutó dos veces, cada
-- categoría global quedó repetida (Frutas, Frutas, ...).
--
-- Solución:
--   1. Re-apunta los productos de cada categoría repetida a la más antigua.
--   2. Borra las repetidas (ya sin productos asociados).
--   3. Crea un índice único (dueño + nombre) para que no vuelva a pasar.
--   4. Limita el tamaño de products.photo_url (fotos comprimidas por la app).
-- =============================================================================

-- Todo va en un único bloque DO: es atómico (si algo falla, no se aplica nada) y no
-- depende de transacciones explícitas ni de tablas temporales (el SQL Editor de
-- Supabase confirma cada sentencia por separado).
do $$
begin
  -- 1. Re-apuntar productos de cada categoría repetida a la más antigua
  with ranked as (
    select id,
           first_value(id) over (
             partition by coalesce(owner_id::text, 'global'), lower(btrim(name))
             order by created_at, id
           ) as keep_id
    from public.categories
  )
  update public.products p
     set category_id = r.keep_id
    from ranked r
   where p.category_id = r.id
     and r.id <> r.keep_id;

  -- 2. Borrar las repetidas (el orden es estable: se recalcula igual que arriba)
  with ranked as (
    select id,
           first_value(id) over (
             partition by coalesce(owner_id::text, 'global'), lower(btrim(name))
             order by created_at, id
           ) as keep_id
    from public.categories
  )
  delete from public.categories c
   using ranked r
   where c.id = r.id
     and r.id <> r.keep_id;

  -- 3. Nunca más dos categorías con el mismo nombre para el mismo dueño
  create unique index if not exists uq_categories_owner_name
    on public.categories (
      coalesce(owner_id, '00000000-0000-0000-0000-000000000000'::uuid),
      lower(btrim(name))
    );

  -- 4. Fotos: la app guarda un JPEG pequeño (data URL de ~15-60 KB, tope 150 KB).
  --    NOT VALID: no revisa filas antiguas, solo las nuevas escrituras.
  alter table public.products drop constraint if exists products_photo_url_size;
  alter table public.products
    add constraint products_photo_url_size
    check (photo_url is null or char_length(photo_url) <= 200000) not valid;
end $$;

-- Verificación (opcional): debe devolver 0 filas
-- select coalesce(owner_id::text, 'global') as dueno, lower(name), count(*)
--   from public.categories group by 1, 2 having count(*) > 1;
