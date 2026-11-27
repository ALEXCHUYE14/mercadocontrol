'use client';

import { useMemo, useState } from 'react';
import { Check, Plus, Truck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { ErrorNote, Segmented } from '@/components/ui/feedback';
import { useAddSupplier, useSupplierOverview } from '@/hooks/useSuppliers';
import type { PurchaseInput } from '@/lib/db/suppliers';
import { parseMoney } from '@/lib/logic/cart';
import { cn, errorMessage, formatPEN } from '@/lib/utils';

export type PayMode = 'todo' | 'credito' | 'parte';

export interface SupplierDraft {
  supplierId: string | null;
  payMode: PayMode;
  /** Solo en "parte": cuánto se pagó */
  paidText: string;
}

export const EMPTY_SUPPLIER: SupplierDraft = { supplierId: null, payMode: 'todo', paidText: '' };

/** Convierte lo elegido en la compra a registrar (o null si no se eligió proveedor). PURO. */
export function toPurchaseInput(
  d: SupplierDraft,
  total: number | null
): { ok: true; purchase: PurchaseInput | null } | { ok: false; error: string } {
  if (!d.supplierId) return { ok: true, purchase: null };
  if (total === null || !Number.isFinite(total) || total < 0) return { ok: false, error: 'Completa cantidad y costo' };
  if (d.payMode === 'todo') return { ok: true, purchase: { supplierId: d.supplierId, total, amountPaid: total } };
  if (d.payMode === 'credito') return { ok: true, purchase: { supplierId: d.supplierId, total, amountPaid: 0 } };
  const paid = parseMoney(d.paidText);
  if (paid === null) return { ok: false, error: 'Escribe cuánto pagaste' };
  if (paid > total + 1e-9) return { ok: false, error: 'Lo pagado no puede ser mayor que el total' };
  return { ok: true, purchase: { supplierId: d.supplierId, total, amountPaid: paid } };
}

/** "¿A quién le compraste?" (opcional): proveedor y cuánto se le pagó. */
export function SupplierPurchaseFields({
  value,
  onChange,
  total,
}: {
  value: SupplierDraft;
  onChange: (v: SupplierDraft) => void;
  total: number | null;
}) {
  const { data } = useSupplierOverview();
  const addSupplier = useAddSupplier();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<SupplierDraft>) => onChange({ ...value, ...patch });

  const balances = useMemo(() => data?.balances ?? [], [data]);
  const debt = total !== null && value.payMode !== 'todo' ? debtAfter(value, total) : 0;

  const create = async () => {
    setError(null);
    try {
      const s = await addSupplier.mutateAsync({ name, phone });
      set({ supplierId: s.id });
      setCreating(false);
      setName('');
      setPhone('');
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border-2 border-border/70 p-3">
      <p className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
        <Truck className="h-4 w-4" aria-hidden /> ¿A quién le compraste? (opcional)
      </p>

      {creating ? (
        <div className="space-y-3">
          <Field label="Nombre del proveedor" htmlFor="new-supplier-name">
            <Input id="new-supplier-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus placeholder="Ej. Don Julio – Mercado Mayorista" />
          </Field>
          <Field label="Celular (opcional)" htmlFor="new-supplier-phone">
            <Input id="new-supplier-phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} />
          </Field>
          <ErrorNote message={error} />
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" size="sm" onClick={() => setCreating(false)}>
              Cancelar
            </Button>
            <Button size="sm" onClick={create} disabled={!name.trim() || addSupplier.isPending}>
              {addSupplier.isPending ? 'Guardando…' : 'Guardar proveedor'}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={!value.supplierId}
            onClick={() => set({ supplierId: null })}
            className={cn(
              'min-h-[44px] rounded-full border-2 px-3.5 text-sm font-semibold active:scale-95',
              !value.supplierId ? 'border-fresco bg-fresco/10 text-fresco' : 'border-border'
            )}
          >
            Sin proveedor
          </button>
          {balances.map(({ supplier, balance }) => (
            <button
              key={supplier.id}
              type="button"
              aria-pressed={value.supplierId === supplier.id}
              onClick={() => set({ supplierId: supplier.id })}
              className={cn(
                'flex min-h-[44px] items-center gap-1.5 rounded-full border-2 px-3.5 text-sm font-semibold active:scale-95',
                value.supplierId === supplier.id ? 'border-fresco bg-fresco/10 text-fresco' : 'border-border'
              )}
            >
              {value.supplierId === supplier.id && <Check className="h-4 w-4" aria-hidden />}
              {supplier.name}
              {balance > 0 && <span className="text-xs font-bold text-alerta">· debes {formatPEN(balance)}</span>}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="flex min-h-[44px] items-center gap-1.5 rounded-full border-2 border-dashed border-input px-3.5 text-sm font-semibold text-muted-foreground hover:border-fresco hover:text-fresco"
          >
            <Plus className="h-4 w-4" aria-hidden /> Nuevo
          </button>
        </div>
      )}

      {value.supplierId && !creating && (
        <div className="space-y-3">
          <Segmented<PayMode>
            label="Pago al proveedor"
            value={value.payMode}
            onChange={(v) => set({ payMode: v })}
            options={[
              { value: 'todo', label: 'Pagué todo' },
              { value: 'parte', label: 'Una parte' },
              { value: 'credito', label: 'Debo todo' },
            ]}
          />
          {value.payMode === 'parte' && (
            <Field label="¿Cuánto pagaste? (S/)" htmlFor="supplier-paid">
              <Input id="supplier-paid" inputMode="decimal" value={value.paidText} onChange={(e) => set({ paidText: e.target.value })} />
            </Field>
          )}
          {total !== null && (
            <p className="text-sm text-muted-foreground">
              Total de la compra <b className="text-foreground tabular">{formatPEN(total)}</b>
              {debt > 0 && (
                <>
                  {' '}· quedas debiendo <b className="text-alerta tabular">{formatPEN(debt)}</b>
                </>
              )}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function debtAfter(d: SupplierDraft, total: number): number {
  if (d.payMode === 'credito') return total;
  const paid = parseMoney(d.paidText);
  if (paid === null) return 0;
  return Math.max(0, Math.round((total - paid) * 100) / 100);
}
