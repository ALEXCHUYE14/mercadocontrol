import { describe, expect, it } from 'vitest';
import { bulkPurchase, hasWholesale, unitPriceFor } from '@/lib/logic/pricing';
import { resolveBulk, resolveUnits } from '@/lib/logic/purchase';

describe('bulkPurchase', () => {
  it('convierte sacos a la unidad de venta', () => {
    expect(bulkPurchase(2, 50, 60)).toEqual({ quantity: 100, unitCost: 1.2, total: 120 });
  });
  it('conserva 4 decimales en el costo unitario y el total exacto', () => {
    expect(bulkPurchase(1, 3, 10)).toEqual({ quantity: 3, unitCost: 3.3333, total: 10 });
  });
  it('rechaza datos inválidos', () => {
    expect(bulkPurchase(0, 50, 60)).toBeNull();
    expect(bulkPurchase(2, 0, 60)).toBeNull();
    expect(bulkPurchase(2, 50, -1)).toBeNull();
    expect(bulkPurchase(NaN, 50, 60)).toBeNull();
  });
});

describe('resolveBulk / resolveUnits', () => {
  it('lee los textos escritos (coma o punto)', () => {
    expect(resolveBulk({ label: 'saco', packs: '2', perPack: '50', packPrice: '60,00' })).toEqual({ quantity: 100, unitCost: 1.2, total: 120 });
    expect(resolveUnits('10', '2.5')).toEqual({ quantity: 10, unitCost: 2.5, total: 25 });
  });
  it('null si falta algo o es inválido', () => {
    expect(resolveBulk({ label: 'caja', packs: '', perPack: '50', packPrice: '60' })).toBeNull();
    expect(resolveUnits('0', '2')).toBeNull();
    expect(resolveUnits('abc', '2')).toBeNull();
  });
});

describe('precio por mayor', () => {
  const p = { sale_price: 3, wholesale_price: 2.5, wholesale_min_qty: 10 };
  it('aplica el precio por mayor desde la cantidad mínima', () => {
    expect(unitPriceFor(p, 9.5)).toBe(3);
    expect(unitPriceFor(p, 10)).toBe(2.5);
    expect(unitPriceFor(p, 25)).toBe(2.5);
  });
  it('sin precio por mayor (o incompleto) usa el normal', () => {
    expect(unitPriceFor({ sale_price: 3 }, 100)).toBe(3);
    expect(unitPriceFor({ sale_price: 3, wholesale_price: 2, wholesale_min_qty: null }, 100)).toBe(3);
    expect(hasWholesale({ wholesale_price: 2, wholesale_min_qty: 0 })).toBe(false);
  });
});
