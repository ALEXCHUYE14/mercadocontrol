import { beforeEach, describe, expect, it } from 'vitest';
import { resetDb } from '../../helpers/db';
import { db } from '@/lib/db/dexie';
import { addProduct, restockProduct } from '@/lib/db/repository';
import { addSupplier, getPriceTrend, getSupplierOverview, registerSupplierPayment } from '@/lib/db/suppliers';

beforeEach(resetDb);

const queue = async () => (await db().syncQueue.orderBy('createdAt').toArray()).map((q) => `${q.entity}:${q.op}`);

describe('proveedores', () => {
  it('no permite nombres repetidos (sin importar tildes ni mayúsculas)', async () => {
    await addSupplier({ name: 'Don Julio' });
    await expect(addSupplier({ name: '  don   julio ' })).rejects.toThrow(/ya existe/i);
    await expect(addSupplier({ name: '   ' })).rejects.toThrow();
  });

  it('reabastecer con proveedor registra la compra DESPUÉS del log y calcula la deuda', async () => {
    const s = await addSupplier({ name: 'Julio' });
    const p = await addProduct({ name: 'Papa', category_id: null, unit: 'kg', quantity: 10, unit_cost: 1, sale_price: 2 });
    await db().syncQueue.clear();
    await restockProduct(p.id, 100, 1.2, { supplierId: s.id, total: 120, amountPaid: 20 });
    expect(await queue()).toEqual(['inventory_logs:insert', 'purchases:insert']);
    const o = await getSupplierOverview();
    expect(o.balances[0].balance).toBe(100);
    expect(o.purchases[0]).toMatchObject({ product_id: p.id, product_name: 'Papa', quantity: 100, unit_cost: 1.2 });
  });

  it('alta de producto con proveedor: la compra va después del producto en la cola', async () => {
    const s = await addSupplier({ name: 'Julio' });
    await db().syncQueue.clear();
    await addProduct({
      name: 'Camote', category_id: null, unit: 'kg', quantity: 50, unit_cost: 1, sale_price: 2,
      purchase: { supplierId: s.id, amountPaid: 0 },
    });
    expect(await queue()).toEqual(['products:insert', 'purchases:insert']);
    expect((await getSupplierOverview()).balances[0].balance).toBe(50);
  });

  it('rechaza pagado > total o proveedor ajeno, sin dejar cambios a medias', async () => {
    const s = await addSupplier({ name: 'Julio' });
    const p = await addProduct({ name: 'Papa', category_id: null, unit: 'kg', quantity: 10, unit_cost: 1, sale_price: 2 });
    await expect(restockProduct(p.id, 10, 1, { supplierId: s.id, total: 10, amountPaid: 11 })).rejects.toThrow(/mayor/);
    await db().suppliers.update(s.id, { owner_id: 'otro' });
    await expect(restockProduct(p.id, 10, 1, { supplierId: s.id })).rejects.toThrow(/proveedor/i);
    // La transacción se revirtió: el stock no cambió
    expect((await db().products.get(p.id))?.current_stock).toBe(10);
  });

  it('pagos: no más de la deuda; ninguno si no se debe', async () => {
    const s = await addSupplier({ name: 'Julio' });
    const p = await addProduct({ name: 'Papa', category_id: null, unit: 'kg', quantity: 10, unit_cost: 1, sale_price: 2 });
    await expect(registerSupplierPayment({ supplierId: s.id, amount: 5 })).rejects.toThrow(/no le debes/i);
    await restockProduct(p.id, 10, 3, { supplierId: s.id, amountPaid: 0 });
    await expect(registerSupplierPayment({ supplierId: s.id, amount: 31 })).rejects.toThrow(/supera/);
    await registerSupplierPayment({ supplierId: s.id, amount: 30, method: 'yape' });
    expect((await getSupplierOverview()).balances[0].balance).toBe(0);
  });

  it('historial de precios desde las entradas del producto', async () => {
    const p = await addProduct({ name: 'Papa', category_id: null, unit: 'kg', quantity: 10, unit_cost: 1, sale_price: 2 });
    await new Promise((r) => setTimeout(r, 5));
    await restockProduct(p.id, 10, 1.5);
    const t = await getPriceTrend(p.id);
    expect(t.last?.unitCost).toBe(1.5);
    expect(t.changePct).toBe(50);
  });

  it('el cajero no puede gestionar proveedores ni reabastecer', async () => {
    const s = await addSupplier({ name: 'Julio' });
    const p = await addProduct({ name: 'Papa', category_id: null, unit: 'kg', quantity: 10, unit_cost: 1, sale_price: 2 });
    await db().meta.put({ key: 'role', value: 'cajero' });
    await expect(addSupplier({ name: 'Otro' })).rejects.toThrow(/permiso/);
    await expect(registerSupplierPayment({ supplierId: s.id, amount: 1 })).rejects.toThrow(/permiso/);
    await expect(restockProduct(p.id, 1, 1)).rejects.toThrow(/permiso/);
  });
});
