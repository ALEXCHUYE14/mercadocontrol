// =============================================================================
// Cálculos de costo/precio: Promedio Ponderado de Costo (PPC) y márgenes.
// Espejo cliente de la lógica del trigger fn_apply_inventory_movement.
// =============================================================================

/**
 * Recalcula el Costo Promedio Ponderado tras una nueva entrada de mercadería.
 *   PPC' = (stock*PPC + qty*costoUnitario) / (stock + qty)
 */
export function weightedAvgCost(
  currentStock: number,
  currentAvgCost: number,
  incomingQty: number,
  incomingUnitCost: number
): number {
  const total = currentStock + incomingQty;
  if (total <= 0) return currentAvgCost;
  return round(
    (currentStock * currentAvgCost + incomingQty * incomingUnitCost) / total,
    4
  );
}

/** Margen bruto unitario (precio venta - PPC). */
export function unitMargin(salePrice: number, avgCost: number): number {
  return round(salePrice - avgCost, 2);
}

/** Margen porcentual sobre el precio de venta. */
export function marginPct(salePrice: number, avgCost: number): number {
  if (salePrice <= 0) return 0;
  return round(((salePrice - avgCost) / salePrice) * 100, 1);
}

/** Capital inmovilizado en un producto (stock * PPC). */
export function inventoryValue(stock: number, avgCost: number): number {
  return round(stock * avgCost, 2);
}

/**
 * Compra por bulto (saco, caja, java…) convertida a la unidad en que se vende.
 * Ej.: 2 sacos de 50 kg a S/ 60 c/u -> 100 kg a S/ 1.20 el kg (total S/ 120).
 * Devuelve null si algún dato no es válido.
 */
export function bulkPurchase(
  packs: number,
  unitsPerPack: number,
  pricePerPack: number
): { quantity: number; unitCost: number; total: number } | null {
  if (!Number.isFinite(packs) || packs <= 0) return null;
  if (!Number.isFinite(unitsPerPack) || unitsPerPack <= 0) return null;
  if (!Number.isFinite(pricePerPack) || pricePerPack < 0) return null;
  const quantity = round(packs * unitsPerPack, 3);
  if (quantity <= 0) return null;
  return {
    quantity,
    unitCost: round(pricePerPack / unitsPerPack, 4),
    total: round(packs * pricePerPack, 2),
  };
}

/** ¿El producto tiene un precio por mayor válido configurado? */
export function hasWholesale(p: {
  wholesale_price?: number | null;
  wholesale_min_qty?: number | null;
}): p is { wholesale_price: number; wholesale_min_qty: number } {
  return (
    typeof p.wholesale_price === 'number' &&
    typeof p.wholesale_min_qty === 'number' &&
    Number.isFinite(p.wholesale_price) &&
    p.wholesale_price >= 0 &&
    Number.isFinite(p.wholesale_min_qty) &&
    p.wholesale_min_qty > 0
  );
}

/** Precio unitario según la cantidad: por mayor desde el mínimo configurado. */
export function unitPriceFor(
  p: { sale_price: number; wholesale_price?: number | null; wholesale_min_qty?: number | null },
  quantity: number
): number {
  if (hasWholesale(p) && quantity + 1e-9 >= p.wholesale_min_qty) return p.wholesale_price;
  return p.sale_price;
}

function round(n: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round((n + Number.EPSILON) * f) / f;
}
