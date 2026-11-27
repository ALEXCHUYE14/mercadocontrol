import { beforeEach, describe, expect, it } from 'vitest';
import { resetDb } from '../../helpers/db';
import { db } from '@/lib/db/dexie';
import { addProduct, updateProduct } from '@/lib/db/repository';
import { resolveWholesale } from '@/components/inventory/WholesaleFields';

beforeEach(resetDb);

const base = { category_id: null, unit: 'kg' as const, quantity: 50, unit_cost: 2, sale_price: 3 };

describe('precio por mayor (repositorio)', () => {
  it('sin precio por mayor, el producto NO lleva esas columnas (compatible con servidor sin 0005)', async () => {
    const p = await addProduct({ ...base, name: 'Papa' });
    expect('wholesale_price' in p).toBe(false);
    const q = (await db().syncQueue.toArray())[0];
    expect(Object.keys(q.payload)).not.toContain('wholesale_price');
  });

  it('con precio por mayor se guarda y se encola', async () => {
    const p = await addProduct({ ...base, name: 'Papa', wholesale_price: 2.5, wholesale_min_qty: 10 });
    expect(p).toMatchObject({ wholesale_price: 2.5, wholesale_min_qty: 10 });
  });

  it('valida: ambos o ninguno, precio >= 0 y mínimo > 0', async () => {
    await expect(addProduct({ ...base, name: 'x', wholesale_price: 2 })).rejects.toThrow(/cantidad mínima/);
    await expect(addProduct({ ...base, name: 'x', wholesale_price: 2, wholesale_min_qty: 0 })).rejects.toThrow();
    await expect(addProduct({ ...base, name: 'x', wholesale_price: -1, wholesale_min_qty: 5 })).rejects.toThrow();
  });

  it('editar: solo viaja si cambió; ambos null lo quita', async () => {
    const p = await addProduct({ ...base, name: 'Papa' });
    const patch = { name: 'Papa', category_id: null, sale_price: 3, min_stock: 0 };
    await db().syncQueue.clear();
    await updateProduct(p.id, { ...patch, wholesale_price: null, wholesale_min_qty: null });
    expect(Object.keys((await db().syncQueue.toArray())[0].payload)).not.toContain('wholesale_price');

    await db().syncQueue.clear();
    await updateProduct(p.id, { ...patch, wholesale_price: 2.5, wholesale_min_qty: 10 });
    expect((await db().syncQueue.toArray())[0].payload).toMatchObject({ wholesale_price: 2.5, wholesale_min_qty: 10 });

    await db().syncQueue.clear();
    const u = await updateProduct(p.id, { ...patch, wholesale_price: null, wholesale_min_qty: null });
    expect(u.wholesale_price).toBeNull();
    expect((await db().syncQueue.toArray())[0].payload).toMatchObject({ wholesale_price: null, wholesale_min_qty: null });
  });
});

describe('resolveWholesale (formulario)', () => {
  it('vacío = sin precio por mayor', () => {
    expect(resolveWholesale({ minQty: '', price: '' }, 3)).toEqual({ ok: true, wholesale_price: null, wholesale_min_qty: null });
  });
  it('exige ambos datos y que no supere el precio normal', () => {
    expect(resolveWholesale({ minQty: '10', price: '' }, 3).ok).toBe(false);
    expect(resolveWholesale({ minQty: '0', price: '2' }, 3).ok).toBe(false);
    expect(resolveWholesale({ minQty: '10', price: '4' }, 3).ok).toBe(false);
    expect(resolveWholesale({ minQty: '10', price: '2,5' }, 3)).toEqual({ ok: true, wholesale_price: 2.5, wholesale_min_qty: 10 });
  });
});
