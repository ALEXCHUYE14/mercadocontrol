'use client';

import { useMemo, useState } from 'react';
import { Plus, Trash2, WalletCards } from 'lucide-react';
import { PageHeader, EmptyState, ErrorNote, Spinner } from '@/components/ui/feedback';
import { Sheet } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { MetricCard } from '@/components/dashboard/MetricCard';
import { useAddExpense, useDeleteExpense, useExpensesRange } from '@/hooks/useExpenses';
import { parseMoney } from '@/lib/logic/cart';
import { PRESET_LABELS, resolveRange, toDateInput, type RangePreset } from '@/lib/logic/dateRange';
import { EXPENSE_CATEGORIES, expenseLabel, expensesByCategory, sumExpenses } from '@/lib/logic/expenses';
import { PAYMENT_METHODS, formatTicketDate, paymentLabel } from '@/lib/logic/ticket';
import { cn, errorMessage, formatPEN } from '@/lib/utils';
import type { CashMethod, Expense, ExpenseCategory } from '@/types';

const PRESETS: RangePreset[] = ['hoy', '7d', 'mes', '30d'];
const CASH_METHODS = PAYMENT_METHODS.filter((m) => m.value !== 'fiado') as { value: CashMethod; label: string }[];

export function ExpensesScreen() {
  const [preset, setPreset] = useState<RangePreset>('mes');
  const [adding, setAdding] = useState(false);
  const [toDelete, setToDelete] = useState<Expense | null>(null);

  const resolved = useMemo(() => resolveRange(preset, new Date()), [preset]);
  const range = resolved.ok ? resolved.range : null;
  const { data: list, isLoading } = useExpensesRange(range?.from ?? null, range?.to ?? null);

  const total = useMemo(() => sumExpenses(list ?? []), [list]);
  const byCat = useMemo(() => expensesByCategory(list ?? []), [list]);

  return (
    <>
      <PageHeader
        title="Gastos"
        subtitle="Lo que cuesta mantener tu puesto"
        action={
          <Button size="sm" variant="soft" onClick={() => setAdding(true)}>
            <Plus className="h-4 w-4" /> Gasto
          </Button>
        }
      />

      <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={preset === p}
            onClick={() => setPreset(p)}
            className={cn(
              'min-h-[48px] shrink-0 rounded-full border-2 px-4 font-semibold transition-colors active:scale-95',
              preset === p ? 'border-bosque bg-bosque text-bosque-fg' : 'border-border bg-card'
            )}
          >
            {PRESET_LABELS[p]}
          </button>
        ))}
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3">
        <MetricCard label="Gastos del período" value={formatPEN(total)} icon={WalletCards} tone="alerta" hint={range?.label} />
        <MetricCard label="Registros" value={String(list?.length ?? 0)} icon={WalletCards} tone="atencion" hint="La ganancia neta la ves en Reportes" />
      </div>

      {isLoading ? (
        <div className="flex justify-center py-10">
          <Spinner />
        </div>
      ) : !list?.length ? (
        <EmptyState
          icon={WalletCards}
          title="Sin gastos en este período"
          text="Anota el alquiler, el flete, las bolsas o el pago al ayudante. Así sabrás cuánto ganas de verdad."
          action={
            <Button size="sm" onClick={() => setAdding(true)}>
              <Plus className="h-4 w-4" /> Registrar gasto
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Por tipo de gasto</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2.5">
                {byCat.map((c) => (
                  <li key={c.category}>
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="font-semibold">{expenseLabel(c.category)}</span>
                      <span className="font-extrabold tabular">{formatPEN(c.total)}</span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full bg-alerta/70"
                        style={{ width: `${total > 0 ? Math.max(3, Math.round((c.total / total) * 100)) : 0}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <ul className="divide-y divide-border/70 overflow-hidden rounded-2xl border border-border/70 bg-card shadow-card">
            {list.map((e) => (
              <li key={e.id} className="flex items-center gap-3 px-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{expenseLabel(e.category)}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {formatTicketDate(e.created_at)} · {paymentLabel(e.payment_method)}
                    {e.note ? ` · ${e.note}` : ''}
                  </span>
                </span>
                <span className="shrink-0 font-extrabold tabular text-alerta">{formatPEN(e.amount)}</span>
                <button
                  type="button"
                  aria-label={`Eliminar gasto de ${formatPEN(e.amount)}`}
                  onClick={() => setToDelete(e)}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-alerta/10 hover:text-alerta"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {adding && <NewExpenseSheet onClose={() => setAdding(false)} />}
      {toDelete && <DeleteExpenseSheet expense={toDelete} onClose={() => setToDelete(null)} />}
    </>
  );
}

function NewExpenseSheet({ onClose }: { onClose: () => void }) {
  const add = useAddExpense();
  const [category, setCategory] = useState<ExpenseCategory | null>(null);
  const [amountText, setAmountText] = useState('');
  const [method, setMethod] = useState<CashMethod>('efectivo');
  const [date, setDate] = useState(() => toDateInput(new Date()));
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const amount = parseMoney(amountText);
  const canSave = !!category && amount !== null && amount > 0 && !add.isPending;

  const save = async () => {
    if (!canSave || !category || amount === null) return;
    setError(null);
    try {
      await add.mutateAsync({ category, amount, method, note, date });
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Sheet open onClose={onClose} title="Registrar gasto">
      <div className="space-y-4">
        <div role="group" aria-label="Tipo de gasto">
          <p className="mb-1.5 text-sm font-semibold text-muted-foreground">¿En qué gastaste?</p>
          <div className="grid grid-cols-2 gap-2">
            {EXPENSE_CATEGORIES.map((c) => (
              <button
                key={c.value}
                type="button"
                aria-pressed={category === c.value}
                onClick={() => setCategory(c.value)}
                title={c.hint}
                className={cn(
                  'min-h-[52px] rounded-xl border-2 px-3 text-left text-sm font-semibold leading-tight active:scale-[0.98]',
                  category === c.value ? 'border-fresco bg-fresco/10 text-fresco' : 'border-border'
                )}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Monto (S/)" htmlFor="exp-amount" error={amountText && amount === null ? 'Monto inválido' : null}>
            <Input id="exp-amount" inputMode="decimal" value={amountText} onChange={(e) => setAmountText(e.target.value)} placeholder="0.00" aria-invalid={!!amountText && amount === null} />
          </Field>
          <Field label="Fecha" htmlFor="exp-date">
            <Input id="exp-date" type="date" max={toDateInput(new Date())} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Cómo pagaste">
          {CASH_METHODS.map((m) => (
            <button
              key={m.value}
              type="button"
              aria-pressed={method === m.value}
              onClick={() => setMethod(m.value)}
              className={cn(
                'min-h-[44px] rounded-full border-2 px-3 text-sm font-semibold active:scale-95',
                method === m.value ? 'border-fresco bg-fresco/10 text-fresco' : 'border-border'
              )}
            >
              {m.label}
            </button>
          ))}
        </div>

        <Field label="Nota (opcional)" htmlFor="exp-note">
          <Input id="exp-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={160} placeholder="Ej. Flete de 3 sacos de papa" />
        </Field>

        <ErrorNote message={error} />
        <Button size="lg" className="w-full" onClick={save} disabled={!canSave}>
          <Plus className="h-5 w-5" /> {add.isPending ? 'Guardando…' : 'Guardar gasto'}
        </Button>
      </div>
    </Sheet>
  );
}

function DeleteExpenseSheet({ expense, onClose }: { expense: Expense; onClose: () => void }) {
  const del = useDeleteExpense();
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    setError(null);
    try {
      await del.mutateAsync(expense.id);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Sheet open onClose={onClose} title="Eliminar gasto">
      <div className="space-y-4">
        <p className="text-muted-foreground">
          Se eliminará el gasto de <b className="text-foreground">{formatPEN(expense.amount)}</b> en{' '}
          <b className="text-foreground">{expenseLabel(expense.category)}</b> del {formatTicketDate(expense.created_at)}.
        </p>
        <ErrorNote message={error} />
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" onClick={onClose} disabled={del.isPending}>
            Cancelar
          </Button>
          <Button variant="danger" onClick={confirm} disabled={del.isPending}>
            {del.isPending ? 'Eliminando…' : 'Sí, eliminar'}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
