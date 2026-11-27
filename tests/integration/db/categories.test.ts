import { beforeEach, describe, expect, it } from 'vitest';
import { resetDb } from '../../helpers/db';
import { db } from '@/lib/db/dexie';
import { addProduct } from '@/lib/db/repository';
import { addCategory, countProductsByCategory, deleteCategory, updateCategory } from '@/lib/db/categories';
import { paceOf } from '@/lib/logic/categories';

beforeEach(async () => {
  await resetDb();
  // Una categoría global (del sistema), como las que siembra la app
  const now = new Date().toISOString();
  await db().categories.put({
    id: 'global-frutas', owner_id: null, name: 'Frutas', icon: null, color: '#EF4444',
    avg_shelf_life_days: 5, yellow_threshold: 0.45, red_threshold: 0.75, created_at: now, updated_at: now,
  });
});

const base = { name: 'Menestras', color: '#CA8A04', shelfLifeDays: 90, pace: 'normal' as const };

describe('categorías propias', () => {
  it('crea con umbrales del ritmo elegido y la encola', async () => {
    const c = await addCategory({ ...base, pace: 'rapido' });
    expect(c).toMatchObject({ name: 'Menestras', avg_shelf_life_days: 90, yellow_threshold: 0.4, red_threshold: 0.7 });
    expect(c.owner_id).not.toBeNull();
    const q = await db().syncQueue.toArray();
    expect(q.map((x) => `${x.entity}:${x.op}`)).toEqual(['categories:insert']);
  });

  it('no repite nombres propios ni de las categorías del sistema', async () => {
    await addCategory(base);
    await expect(addCategory({ ...base, name: ' menestras ' })).rejects.toThrow(/ya existe/i);
    await expect(addCategory({ ...base, name: 'FRUTAS' })).rejects.toThrow(/ya existe/i);
  });

  it('valida nombre, color, días y ritmo', async () => {
    await expect(addCategory({ ...base, name: '  ' })).rejects.toThrow();
    await expect(addCategory({ ...base, name: 'x'.repeat(41) })).rejects.toThrow(/40/);
    await expect(addCategory({ ...base, color: 'red;background:url(x)' })).rejects.toThrow(/color/);
    await expect(addCategory({ ...base, shelfLifeDays: 0 })).rejects.toThrow(/vida útil/);
    await expect(addCategory({ ...base, shelfLifeDays: 99999 })).rejects.toThrow(/vida útil/);
    await expect(addCategory({ ...base, pace: 'toString' as never })).rejects.toThrow(/avisar/);
  });

  it('las categorías del sistema no se editan ni se eliminan', async () => {
    const global = (await db().categories.toArray()).find((c) => c.owner_id === null)!;
    await expect(updateCategory(global.id, base)).rejects.toThrow(/propias/);
    await expect(deleteCategory(global.id)).rejects.toThrow(/propias/);
  });

  it('editar permite conservar su propio nombre', async () => {
    const c = await addCategory(base);
    const u = await updateCategory(c.id, { ...base, shelfLifeDays: 120, pace: 'lento' });
    expect(u).toMatchObject({ name: 'Menestras', avg_shelf_life_days: 120 });
    expect(paceOf(u)).toBe('lento');
  });

  it('eliminar deja sus productos sin categoría (sin encolar productos)', async () => {
    const c = await addCategory(base);
    const p = await addProduct({ name: 'Lenteja', category_id: c.id, unit: 'kg', quantity: 5, unit_cost: 4, sale_price: 6 });
    expect((await countProductsByCategory()).get(c.id)).toBe(1);
    await db().syncQueue.clear();
    expect(await deleteCategory(c.id)).toBe(1);
    expect((await db().products.get(p.id))?.category_id).toBeNull();
    expect((await db().syncQueue.toArray()).map((x) => `${x.entity}:${x.op}`)).toEqual(['categories:delete']);
  });

  it('el cajero no puede administrar categorías', async () => {
    await db().meta.put({ key: 'role', value: 'cajero' });
    await expect(addCategory(base)).rejects.toThrow(/permiso/);
  });
});
