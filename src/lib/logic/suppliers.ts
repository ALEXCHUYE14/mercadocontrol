// =============================================================================
// Proveedores (cuentas por pagar) — cálculos PUROS.
// Deuda con un proveedor = Σ (total − pagado al comprar) − Σ pagos posteriores.
// No se guarda: se calcula siempre, así nunca se desincroniza.
// =============================================================================

import type { InventoryLog, Purchase, Supplier, SupplierPayment } from '@/types';

function r2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export interface SupplierBalance {
  supplier: Supplier;
  /** Total comprado */
  bought: number;
  /** Total pagado (al comprar + pagos posteriores) */
  paid: number;
  /** Lo que aún se le debe (nunca negativo) */
  balance: number;
  lastActivity: string | null;
}

type P = Pick<Purchase, 'supplier_id' | 'total' | 'amount_paid' | 'created_at'>;
type Pay = Pick<SupplierPayment, 'supplier_id' | 'amount' | 'created_at'>;

export function supplierBalances(suppliers: Supplier[], purchases: P[], payments: Pay[]): SupplierBalance[] {
  const acc = new Map<string, { bought: number; paid: number; last: string | null }>();
  const bump = (id: string, bought: number, paid: number, date: string) => {
    const a = acc.get(id) ?? { bought: 0, paid: 0, last: null };
    a.bought += bought;
    a.paid += paid;
    if (!a.last || date > a.last) a.last = date;
    acc.set(id, a);
  };
  for (const p of purchases) if (p.supplier_id) bump(p.supplier_id, p.total, p.amount_paid, p.created_at);
  for (const p of payments) bump(p.supplier_id, 0, p.amount, p.created_at);

  return suppliers
    .map((supplier) => {
      const a = acc.get(supplier.id) ?? { bought: 0, paid: 0, last: null };
      const bought = r2(a.bought);
      const paid = r2(a.paid);
      return { supplier, bought, paid, balance: Math.max(0, r2(bought - paid)), lastActivity: a.last };
    })
    .sort((x, y) => y.balance - x.balance || x.supplier.name.localeCompare(y.supplier.name, 'es'));
}

export function totalPayable(balances: SupplierBalance[]): number {
  return r2(balances.reduce((s, b) => s + b.balance, 0));
}

export interface PricePoint {
  date: string;
  unitCost: number;
}

export interface PriceTrend {
  /** Compras con costo, de la más reciente a la más antigua */
  points: PricePoint[];
  last: PricePoint | null;
  previous: PricePoint | null;
  /** Variación % del último costo frente al anterior (null si no hay dos compras) */
  changePct: number | null;
}

/** Historial de costos de compra de un producto, desde sus entradas de inventario. */
export function priceTrend(logs: Pick<InventoryLog, 'movement' | 'unit_cost' | 'created_at'>[]): PriceTrend {
  const points = logs
    .filter((l) => l.movement === 'entrada' && typeof l.unit_cost === 'number' && l.unit_cost >= 0)
    .map((l) => ({ date: l.created_at, unitCost: l.unit_cost as number }))
    .sort((a, b) => b.date.localeCompare(a.date));
  const last = points[0] ?? null;
  const previous = points[1] ?? null;
  const changePct =
    last && previous && previous.unitCost > 0
      ? Math.round(((last.unitCost - previous.unitCost) / previous.unitCost) * 1000) / 10
      : null;
  return { points, last, previous, changePct };
}

export interface SupplierLedgerEntry {
  kind: 'compra' | 'pago';
  id: string;
  date: string;
  /** Positivo = aumenta la deuda; negativo = la reduce */
  amount: number;
  label: string;
  detail: string | null;
}

/** Movimientos de un proveedor (compras y pagos), del más reciente al más antiguo. */
export function supplierLedger(
  supplierId: string,
  purchases: Pick<Purchase, 'id' | 'supplier_id' | 'product_name' | 'quantity' | 'unit' | 'total' | 'amount_paid' | 'created_at'>[],
  payments: Pick<SupplierPayment, 'id' | 'supplier_id' | 'amount' | 'payment_method' | 'created_at'>[]
): SupplierLedgerEntry[] {
  const out: SupplierLedgerEntry[] = [];
  for (const p of purchases) {
    if (p.supplier_id !== supplierId) continue;
    out.push({
      kind: 'compra',
      id: p.id,
      date: p.created_at,
      amount: r2(p.total - p.amount_paid),
      label: `${p.product_name} · ${p.quantity} ${p.unit}`,
      detail: p.amount_paid > 0 ? `Total S/ ${p.total.toFixed(2)} · pagaste S/ ${p.amount_paid.toFixed(2)}` : `Total S/ ${p.total.toFixed(2)} al crédito`,
    });
  }
  for (const p of payments) {
    if (p.supplier_id !== supplierId) continue;
    out.push({ kind: 'pago', id: p.id, date: p.created_at, amount: -p.amount, label: `Pago (${p.payment_method})`, detail: null });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}
