import { beforeEach, describe, expect, it } from 'vitest';
import { resetDb } from '../../helpers/db';
import { db } from '@/lib/db/dexie';
import { addExpense, deleteExpense, expenseTimestamp, getExpensesBetween } from '@/lib/db/expenses';
import { expensesByCategory, netProfit, sumExpenses } from '@/lib/logic/expenses';
import type { ExpenseCategory } from '@/types';

beforeEach(resetDb);

describe('gastos', () => {
  it('registra, encola y lista dentro del rango', async () => {
    const e = await addExpense({ category: 'transporte', amount: 12.5, note: '  Flete   papa ' });
    expect(e).toMatchObject({ amount: 12.5, payment_method: 'efectivo', note: 'Flete papa' });
    const q = await db().syncQueue.toArray();
    expect(q.map((x) => `${x.entity}:${x.op}`)).toEqual(['expenses:insert']);
    const list = await getExpensesBetween(Date.now() - 60_000, Date.now() + 60_000);
    expect(list.map((x) => x.id)).toEqual([e.id]);
  });

  it('rechaza montos inválidos, tipo desconocido y fechas futuras', async () => {
    await expect(addExpense({ category: 'alquiler', amount: 0 })).rejects.toThrow();
    await expect(addExpense({ category: 'alquiler', amount: -5 })).rejects.toThrow();
    await expect(addExpense({ category: 'hack' as ExpenseCategory, amount: 5 })).rejects.toThrow(/tipo/);
    await expect(addExpense({ category: 'alquiler', amount: 5, date: '2999-01-01' })).rejects.toThrow(/futura/);
    await expect(addExpense({ category: 'alquiler', amount: 5, date: '2026-02-31' })).rejects.toThrow(/válida/);
  });

  it('un gasto de otro día queda a mediodía local de ese día', () => {
    const now = new Date(2026, 10, 27, 9, 0, 0);
    const iso = expenseTimestamp('2026-11-20', now);
    const d = new Date(iso);
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 10, 20, 12]);
    expect(expenseTimestamp('2026-11-27', now)).toBe(now.toISOString());
  });

  it('el rango compara fechas como tiempo (sirve con el formato del servidor)', async () => {
    const e = await addExpense({ category: 'alquiler', amount: 100 });
    // Así llegan las fechas desde Postgres
    await db().expenses.update(e.id, { created_at: new Date(Date.now() - 1000).toISOString().replace('Z', '+00:00') });
    expect(await getExpensesBetween(Date.now() - 60_000, Date.now())).toHaveLength(1);
  });

  it('eliminar: encola el borrado; no se puede borrar uno ajeno', async () => {
    const e = await addExpense({ category: 'empaques', amount: 3 });
    await deleteExpense(e.id);
    expect(await db().expenses.count()).toBe(0);
    expect((await db().syncQueue.toArray()).map((x) => x.op)).toEqual(['insert', 'delete']);
    const other = await addExpense({ category: 'empaques', amount: 3 });
    await db().expenses.update(other.id, { owner_id: 'otro' });
    await expect(deleteExpense(other.id)).rejects.toThrow(/no encontrado/);
  });

  it('el cajero no puede registrar ni borrar gastos', async () => {
    const e = await addExpense({ category: 'empaques', amount: 3 });
    await db().meta.put({ key: 'role', value: 'cajero' });
    await expect(addExpense({ category: 'otro', amount: 1 })).rejects.toThrow(/permiso/);
    await expect(deleteExpense(e.id)).rejects.toThrow(/permiso/);
  });
});

describe('cálculos de gastos', () => {
  it('suma, agrupa por tipo y calcula la ganancia neta', () => {
    const list = [
      { category: 'alquiler' as const, amount: 100 },
      { category: 'transporte' as const, amount: 10.1 },
      { category: 'transporte' as const, amount: 5.2 },
    ];
    expect(sumExpenses(list)).toBe(115.3);
    expect(expensesByCategory(list)).toEqual([
      { category: 'alquiler', total: 100, count: 1 },
      { category: 'transporte', total: 15.3, count: 2 },
    ]);
    expect(netProfit(80, 115.3)).toBe(-35.3);
  });
});
