// =============================================================================
// Gastos del puesto (PURO): categorías, totales y ganancia neta.
// Ganancia neta = ganancia bruta de las ventas (precio − costo) − gastos del período.
// =============================================================================

import type { Expense, ExpenseCategory } from '@/types';

export const EXPENSE_CATEGORIES: { value: ExpenseCategory; label: string; hint: string }[] = [
  { value: 'alquiler', label: 'Alquiler del puesto', hint: 'Alquiler, sisa, cuota del mercado' },
  { value: 'transporte', label: 'Transporte / flete', hint: 'Taxi, mototaxi, flete de la mercadería' },
  { value: 'empaques', label: 'Bolsas y empaques', hint: 'Bolsas, papel, cajas, ligas' },
  { value: 'estiba', label: 'Estiba / carga', hint: 'Cargadores, estibadores' },
  { value: 'servicios', label: 'Luz, agua, internet', hint: 'Servicios del puesto' },
  { value: 'personal', label: 'Ayudante / personal', hint: 'Pago a ayudantes' },
  { value: 'otro', label: 'Otro gasto', hint: 'Cualquier otro gasto del negocio' },
];

const VALID = new Set<string>(EXPENSE_CATEGORIES.map((c) => c.value));

export function isExpenseCategory(v: unknown): v is ExpenseCategory {
  return typeof v === 'string' && VALID.has(v);
}

export function expenseLabel(c: ExpenseCategory): string {
  return EXPENSE_CATEGORIES.find((x) => x.value === c)?.label ?? 'Otro gasto';
}

function r2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function sumExpenses(list: Pick<Expense, 'amount'>[]): number {
  return r2(list.reduce((s, e) => s + e.amount, 0));
}

export function expensesByCategory(list: Pick<Expense, 'category' | 'amount'>[]): { category: ExpenseCategory; total: number; count: number }[] {
  const acc = new Map<ExpenseCategory, { total: number; count: number }>();
  for (const e of list) {
    const a = acc.get(e.category) ?? { total: 0, count: 0 };
    a.total += e.amount;
    a.count += 1;
    acc.set(e.category, a);
  }
  return [...acc.entries()]
    .map(([category, a]) => ({ category, total: r2(a.total), count: a.count }))
    .sort((a, b) => b.total - a.total);
}

/** Ganancia neta del período (puede ser negativa: se gastó más de lo que se ganó). */
export function netProfit(grossProfit: number, expenses: number): number {
  return r2(grossProfit - expenses);
}
