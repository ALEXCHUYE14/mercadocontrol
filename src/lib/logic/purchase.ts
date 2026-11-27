// =============================================================================
// Formulario de compra (PURO): por unidad de venta o por bulto (saco, caja…).
// La UI guarda textos; aquí se validan y se convierten a cantidad y costo unitario.
// =============================================================================

import { parseMoney } from '@/lib/logic/cart';
import { bulkPurchase } from '@/lib/logic/pricing';

export const PACK_LABELS = ['saco', 'caja', 'java', 'bolsa', 'bandeja', 'paquete'] as const;
export type PackLabel = (typeof PACK_LABELS)[number];

export interface BulkDraft {
  label: PackLabel;
  /** ¿Cuántos sacos/cajas compraste? */
  packs: string;
  /** ¿Cuántas unidades de venta (kg, unidades…) trae cada uno? */
  perPack: string;
  /** ¿Cuánto pagaste por cada uno? */
  packPrice: string;
}

export const EMPTY_BULK: BulkDraft = { label: 'saco', packs: '', perPack: '', packPrice: '' };

export interface ResolvedPurchase {
  quantity: number;
  unitCost: number;
  total: number;
}

/** Compra por bulto -> cantidad y costo por unidad de venta; null si falta o no es válido. */
export function resolveBulk(d: BulkDraft): ResolvedPurchase | null {
  const packs = parseMoney(d.packs);
  const perPack = parseMoney(d.perPack);
  const price = parseMoney(d.packPrice);
  if (packs === null || perPack === null || price === null) return null;
  return bulkPurchase(packs, perPack, price);
}

/** Compra directa en la unidad de venta; null si falta o no es válido. */
export function resolveUnits(qtyText: string, costText: string): ResolvedPurchase | null {
  const quantity = parseMoney(qtyText);
  const unitCost = parseMoney(costText);
  if (quantity === null || unitCost === null || quantity <= 0) return null;
  return { quantity, unitCost, total: Math.round((quantity * unitCost + Number.EPSILON) * 100) / 100 };
}
