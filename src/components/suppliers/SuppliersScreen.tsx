'use client';

import { useMemo, useState } from 'react';
import { Banknote, ChevronRight, Phone, Plus, Search, Truck } from 'lucide-react';
import { PageHeader, EmptyState, ErrorNote, Spinner } from '@/components/ui/feedback';
import { Sheet } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { MetricCard } from '@/components/dashboard/MetricCard';
import { useAddSupplier, useSupplierOverview, useSupplierPayment } from '@/hooks/useSuppliers';
import { parseMoney } from '@/lib/logic/cart';
import { supplierLedger, totalPayable, type SupplierBalance } from '@/lib/logic/suppliers';
import { PAYMENT_METHODS, formatTicketDate } from '@/lib/logic/ticket';
import { cn, errorMessage, formatPEN } from '@/lib/utils';
import type { CashMethod } from '@/types';

const CASH_METHODS = PAYMENT_METHODS.filter((m) => m.value !== 'fiado') as { value: CashMethod; label: string }[];

function normalize(s: string): string {
  return s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

/** Solo dígitos y "+" para el enlace tel: (nunca se arma un href con texto libre). */
function telHref(phone: string): string | null {
  const digits = phone.replace(/[^\d+]/g, '');
  return digits.length >= 6 ? `tel:${digits}` : null;
}

export function SuppliersScreen() {
  const { data, isLoading } = useSupplierOverview();
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const total = useMemo(() => totalPayable(data?.balances ?? []), [data]);
  const withDebt = (data?.balances ?? []).filter((b) => b.balance > 0).length;
  const list = useMemo(() => {
    const q = normalize(query.trim());
    return (data?.balances ?? []).filter((b) => !q || normalize(b.supplier.name).includes(q));
  }, [data, query]);
  const selected = data?.balances.find((b) => b.supplier.id === selectedId) ?? null;

  return (
    <>
      <PageHeader
        title="Proveedores"
        subtitle="A quién le compras y cuánto le debes"
        action={
          <Button size="sm" variant="soft" onClick={() => setAdding(true)}>
            <Plus className="h-4 w-4" /> Proveedor
          </Button>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3">
        <MetricCard label="Por pagar" value={formatPEN(total)} icon={Banknote} tone="alerta" />
        <MetricCard label="Proveedores con deuda" value={String(withDebt)} icon={Truck} tone="atencion" />
      </div>

      {isLoading ? (
        <div className="flex justify-center py-10">
          <Spinner />
        </div>
      ) : !data?.balances.length ? (
        <EmptyState
          icon={Truck}
          title="Aún no registras proveedores"
          text="Agrega a quien te vende la mercadería. Al reabastecer un producto podrás elegirlo y anotar si le quedaste debiendo."
        />
      ) : (
        <div className="space-y-3">
          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar proveedor…"
              aria-label="Buscar proveedor"
              className="min-h-touch w-full rounded-xl border-2 border-input bg-card pl-12 pr-4 text-lg focus-visible:border-fresco focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fresco/25"
            />
          </div>
          <ul className="divide-y divide-border/70 overflow-hidden rounded-2xl border border-border/70 bg-card shadow-card">
            {list.map((b) => (
              <li key={b.supplier.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(b.supplier.id)}
                  className="flex min-h-[64px] w-full items-center gap-3 px-4 py-3 text-left active:bg-secondary"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary">
                    <Truck className="h-5 w-5 text-muted-foreground" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{b.supplier.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      Compras por {formatPEN(b.bought)}
                      {b.lastActivity ? ` · último movimiento ${formatTicketDate(b.lastActivity).split(' ')[0]}` : ''}
                    </span>
                  </span>
                  <span className={cn('shrink-0 font-extrabold tabular', b.balance > 0 ? 'text-alerta' : 'text-fresco')}>
                    {b.balance > 0 ? formatPEN(b.balance) : 'Al día'}
                  </span>
                  <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
                </button>
              </li>
            ))}
            {list.length === 0 && <li className="py-8 text-center text-muted-foreground">Sin coincidencias</li>}
          </ul>
        </div>
      )}

      {selected && <SupplierSheet key={selected.supplier.id} balance={selected} onClose={() => setSelectedId(null)} />}
      {adding && <NewSupplierSheet onClose={() => setAdding(false)} />}
    </>
  );
}

function NewSupplierSheet({ onClose }: { onClose: () => void }) {
  const add = useAddSupplier();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setError(null);
    try {
      await add.mutateAsync({ name, phone, note });
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Sheet open onClose={onClose} title="Nuevo proveedor">
      <div className="space-y-4">
        <Field label="Nombre" htmlFor="ns-name">
          <Input id="ns-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus placeholder="Ej. Don Julio – Mercado Mayorista" />
        </Field>
        <Field label="Celular (opcional)" htmlFor="ns-phone">
          <Input id="ns-phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} />
        </Field>
        <Field label="Nota (opcional)" htmlFor="ns-note" hint="Ej. Trae papa los martes y viernes">
          <Input id="ns-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={160} />
        </Field>
        <ErrorNote message={error} />
        <Button size="lg" className="w-full" onClick={save} disabled={!name.trim() || add.isPending}>
          {add.isPending ? 'Guardando…' : 'Guardar proveedor'}
        </Button>
      </div>
    </Sheet>
  );
}

function SupplierSheet({ balance, onClose }: { balance: SupplierBalance; onClose: () => void }) {
  const { data } = useSupplierOverview();
  const pay = useSupplierPayment();
  const [amountText, setAmountText] = useState('');
  const [method, setMethod] = useState<CashMethod>('efectivo');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const { supplier } = balance;
  const amount = parseMoney(amountText);
  const owes = balance.balance > 0;
  const tooMuch = amount !== null && amount > balance.balance + 1e-9;
  const canPay = owes && amount !== null && amount > 0 && !tooMuch && !pay.isPending;
  const tel = supplier.phone ? telHref(supplier.phone) : null;

  const ledger = useMemo(
    () => supplierLedger(supplier.id, data?.purchases ?? [], data?.payments ?? []),
    [supplier.id, data]
  );

  const submit = async () => {
    if (!canPay || amount === null) return;
    setError(null);
    setDone(null);
    try {
      await pay.mutateAsync({ supplierId: supplier.id, amount, method });
      setDone(`Pago de ${formatPEN(amount)} registrado`);
      setAmountText('');
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Sheet open onClose={onClose} title={supplier.name}>
      <div className="space-y-5">
        <div className="flex items-center justify-between rounded-2xl bg-secondary/70 p-4">
          <span className="font-semibold text-muted-foreground">Le debes</span>
          <span className={cn('text-3xl font-extrabold tabular', owes ? 'text-alerta' : 'text-fresco')}>
            {formatPEN(balance.balance)}
          </span>
        </div>

        {(supplier.note || tel) && (
          <div className="space-y-2 text-sm">
            {supplier.note && <p className="text-muted-foreground">{supplier.note}</p>}
            {tel && (
              <a href={tel} className="inline-flex min-h-[44px] items-center gap-2 font-bold text-emerald-700 dark:text-emerald-400">
                <Phone className="h-4 w-4" /> Llamar al {supplier.phone}
              </a>
            )}
          </div>
        )}

        {owes && (
          <div className="space-y-3">
            <Field label="Registrar pago (S/)" htmlFor="sp-amount" error={tooMuch ? 'Supera la deuda' : amountText && amount === null ? 'Monto inválido' : null}>
              <Input id="sp-amount" inputMode="decimal" placeholder="0.00" value={amountText} onChange={(e) => setAmountText(e.target.value)} aria-invalid={tooMuch} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setAmountText(balance.balance.toFixed(2))}>
                Pagar todo
              </Button>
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
            <ErrorNote message={error} />
            {done && <p role="status" className="rounded-xl bg-fresco/10 px-3 py-2 text-sm font-semibold text-fresco">{done}</p>}
            <Button size="lg" className="w-full" onClick={submit} disabled={!canPay}>
              <Banknote className="h-5 w-5" /> {pay.isPending ? 'Guardando…' : 'Registrar pago'}
            </Button>
          </div>
        )}
        {!owes && done && <p role="status" className="rounded-xl bg-fresco/10 px-3 py-2 text-sm font-semibold text-fresco">{done}</p>}

        <section>
          <h3 className="mb-2 font-extrabold">Compras y pagos</h3>
          {ledger.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Sin movimientos. Al reabastecer un producto, elige a este proveedor para registrar la compra.
            </p>
          ) : (
            <ul className="divide-y divide-border/70 rounded-2xl border border-border/70">
              {ledger.map((e) => (
                <li key={`${e.kind}-${e.id}`} className="flex items-center justify-between gap-3 px-3 py-2.5">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{e.label}</span>
                    <span className="block text-xs text-muted-foreground">
                      {formatTicketDate(e.date)}
                      {e.detail ? ` · ${e.detail}` : ''}
                    </span>
                  </span>
                  <span className={cn('shrink-0 font-bold tabular', e.amount < 0 ? 'text-fresco' : e.amount > 0 ? 'text-alerta' : 'text-muted-foreground')}>
                    {e.amount < 0 ? '−' : e.amount > 0 ? '+' : ''}
                    {formatPEN(Math.abs(e.amount))}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Sheet>
  );
}
