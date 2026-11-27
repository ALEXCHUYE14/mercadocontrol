'use client';

// =============================================================================
// Gastos del puesto (alquiler, transporte, bolsas…). Solo el dueño los gestiona.
// =============================================================================

import { db } from '@/lib/db/dexie';
import { assertCan, assertPositive, currentOwnerId, enqueue } from '@/lib/db/internal';
import { requestSync } from '@/lib/db/sync';
import { parseDateInput, toDateInput } from '@/lib/logic/dateRange';
import { isExpenseCategory } from '@/lib/logic/expenses';
import { CASH_METHODS } from '@/lib/db/suppliers';
import { round2, uuid } from '@/lib/utils';
import type { CashMethod, Expense, ExpenseCategory } from '@/types';

const MAX_AMOUNT = 1_000_000;

export interface NewExpenseInput {
  category: ExpenseCategory;
  amount: number;
  method?: CashMethod;
  note?: string | null;
  /** 'AAAA-MM-DD' (hora local). Vacío = ahora. No se aceptan fechas futuras. */
  date?: string | null;
}

/** Fecha del gasto: hoy -> ahora; otro día -> mediodía local de ese día (evita saltos de zona horaria). */
export function expenseTimestamp(date: string | null | undefined, now: Date = new Date()): string {
  if (!date || date === toDateInput(now)) return now.toISOString();
  const d = parseDateInput(date);
  if (!d) throw new Error('La fecha no es válida');
  if (d.getTime() > now.getTime()) throw new Error('La fecha no puede ser futura');
  d.setHours(12, 0, 0, 0);
  return d.toISOString();
}

export async function addExpense(input: NewExpenseInput): Promise<Expense> {
  if (!isExpenseCategory(input.category)) throw new Error('Elige el tipo de gasto');
  assertPositive(input.amount, 'El monto');
  const amount = round2(input.amount);
  if (amount <= 0) throw new Error('El monto debe ser de al menos S/ 0.01');
  if (amount > MAX_AMOUNT) throw new Error('El monto es demasiado alto. Revísalo');
  const method = input.method ?? 'efectivo';
  if (!CASH_METHODS.includes(method)) throw new Error('Método de pago inválido');
  const created_at = expenseTimestamp(input.date);
  let expense!: Expense;

  await db().transaction('rw', [db().meta, db().expenses, db().syncQueue], async () => {
    await assertCan('expenses');
    const owner = await currentOwnerId();
    expense = {
      id: uuid(),
      owner_id: owner,
      category: input.category,
      amount,
      payment_method: method,
      note: input.note?.trim().replace(/\s+/g, ' ').slice(0, 160) || null,
      created_at,
    };
    await db().expenses.put(expense);
    await enqueue('expenses', 'insert', expense);
  });
  requestSync();
  return expense;
}

export async function deleteExpense(id: string): Promise<void> {
  await db().transaction('rw', [db().meta, db().expenses, db().syncQueue], async () => {
    await assertCan('expenses');
    const owner = await currentOwnerId();
    const e = await db().expenses.get(id);
    if (!e || e.owner_id !== owner) throw new Error('Gasto no encontrado');
    await db().expenses.delete(id);
    await enqueue('expenses', 'delete', { id, owner_id: owner });
  });
  requestSync();
}

/** Gastos del rango [from, to) en ms, del más reciente al más antiguo. */
export async function getExpensesBetween(fromMs: number, toMs: number): Promise<Expense[]> {
  const owner = await currentOwnerId();
  // Se compara en milisegundos: las fechas del servidor llegan como "…+00:00" y las
  // locales como "…Z"; compararlas como texto fallaría en los bordes del rango.
  const time = (e: Expense) => new Date(e.created_at).getTime();
  return (await db().expenses.where('owner_id').equals(owner).toArray())
    .filter((e) => {
      const t = time(e);
      return t >= fromMs && t < toMs;
    })
    .sort((a, b) => time(b) - time(a));
}
