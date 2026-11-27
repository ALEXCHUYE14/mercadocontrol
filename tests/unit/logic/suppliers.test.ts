import { describe, expect, it } from 'vitest';
import { priceTrend, supplierBalances, supplierLedger, totalPayable } from '@/lib/logic/suppliers';
import type { Supplier } from '@/types';

const sup = (id: string, name: string): Supplier => ({ id, owner_id: 'o', name, phone: null, note: null, created_at: '2026-01-01' });

describe('supplierBalances', () => {
  it('deuda = compras − pagado al comprar − pagos posteriores', () => {
    const [b] = supplierBalances(
      [sup('s1', 'Julio')],
      [
        { supplier_id: 's1', total: 120, amount_paid: 20, created_at: '2026-01-02' },
        { supplier_id: 's1', total: 50, amount_paid: 50, created_at: '2026-01-03' },
      ],
      [{ supplier_id: 's1', amount: 30, created_at: '2026-01-04' }]
    );
    expect(b).toMatchObject({ bought: 170, paid: 100, balance: 70, lastActivity: '2026-01-04' });
  });

  it('nunca negativo, ignora compras sin proveedor y ordena por deuda', () => {
    const list = supplierBalances(
      [sup('a', 'Ana'), sup('b', 'Beto')],
      [
        { supplier_id: 'b', total: 10, amount_paid: 0, created_at: 'x' },
        { supplier_id: null, total: 999, amount_paid: 0, created_at: 'x' },
      ],
      [{ supplier_id: 'a', amount: 5, created_at: 'x' }]
    );
    expect(list.map((x) => [x.supplier.id, x.balance])).toEqual([['b', 10], ['a', 0]]);
    expect(totalPayable(list)).toBe(10);
  });
});

describe('priceTrend', () => {
  it('toma solo entradas con costo y calcula la variación', () => {
    const t = priceTrend([
      { movement: 'entrada', unit_cost: 2, created_at: '2026-01-01' },
      { movement: 'salida', unit_cost: null, created_at: '2026-01-02' },
      { movement: 'entrada', unit_cost: 2.5, created_at: '2026-01-03' },
    ]);
    expect(t.last?.unitCost).toBe(2.5);
    expect(t.previous?.unitCost).toBe(2);
    expect(t.changePct).toBe(25);
  });
  it('sin compras previas no hay variación', () => {
    expect(priceTrend([]).changePct).toBeNull();
  });
});

describe('supplierLedger', () => {
  it('lista compras (lo que quedó debiendo) y pagos del proveedor', () => {
    const l = supplierLedger(
      's1',
      [{ id: 'p1', supplier_id: 's1', product_name: 'Papa', quantity: 100, unit: 'kg', total: 120, amount_paid: 20, created_at: '2026-01-02' }],
      [{ id: 'y1', supplier_id: 's1', amount: 30, payment_method: 'yape', created_at: '2026-01-03' }]
    );
    expect(l.map((e) => [e.kind, e.amount])).toEqual([['pago', -30], ['compra', 100]]);
  });
});
