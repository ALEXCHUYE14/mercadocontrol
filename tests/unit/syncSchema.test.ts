import { describe, expect, it } from 'vitest';
import { needsSchema5 } from '@/lib/db/sync';

describe('needsSchema5', () => {
  it('tablas nuevas requieren la migración 0005', () => {
    for (const entity of ['suppliers', 'purchases', 'supplier_payments', 'expenses'] as const) {
      expect(needsSchema5({ entity, payload: {} })).toBe(true);
    }
  });
  it('productos solo si llevan campos nuevos', () => {
    expect(needsSchema5({ entity: 'products', payload: { id: 'x', name: 'Papa' } })).toBe(false);
    expect(needsSchema5({ entity: 'products', payload: { id: 'x', barcode: null } })).toBe(true);
    expect(needsSchema5({ entity: 'products', payload: { id: 'x', wholesale_price: 2 } })).toBe(true);
  });
  it('lo existente no espera', () => {
    expect(needsSchema5({ entity: 'sales', payload: {} })).toBe(false);
    expect(needsSchema5({ entity: 'categories', payload: {} })).toBe(false);
  });
});
