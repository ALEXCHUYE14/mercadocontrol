'use client';

import { Input } from '@/components/ui/input';
import { PACK_LABELS, resolveBulk, type BulkDraft } from '@/lib/logic/purchase';
import { cn, formatPEN, formatQty } from '@/lib/utils';
import type { UnitMeasure } from '@/types';

/**
 * Compra por bulto: "2 sacos de 50 kg a S/ 60 cada uno". Muestra al instante la
 * conversión a la unidad de venta para que el costo por kg quede bien registrado.
 */
export function BulkPurchaseFields({
  value,
  onChange,
  unit,
  idPrefix,
}: {
  value: BulkDraft;
  onChange: (v: BulkDraft) => void;
  unit: UnitMeasure;
  idPrefix: string;
}) {
  const set = (patch: Partial<BulkDraft>) => onChange({ ...value, ...patch });
  const resolved = resolveBulk(value);
  const label = value.label;

  return (
    <div className="space-y-3 rounded-2xl border-2 border-dashed border-border p-3">
      <div>
        <p className="mb-1.5 text-sm font-semibold text-muted-foreground">¿Cómo te lo vendieron?</p>
        <div className="flex flex-wrap gap-2">
          {PACK_LABELS.map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={label === l}
              onClick={() => set({ label: l })}
              className={cn(
                'min-h-[44px] rounded-full border-2 px-3.5 text-sm font-semibold capitalize active:scale-95',
                label === l ? 'border-fresco bg-fresco/10 text-fresco' : 'border-border'
              )}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div>
          <label htmlFor={`${idPrefix}-packs`} className="mb-1 block text-xs font-semibold text-muted-foreground">
            ¿Cuántos {label}s?
          </label>
          <Input id={`${idPrefix}-packs`} inputMode="decimal" value={value.packs} onChange={(e) => set({ packs: e.target.value })} placeholder="2" className="px-3" />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-per`} className="mb-1 block text-xs font-semibold text-muted-foreground">
            {unit} por {label}
          </label>
          <Input id={`${idPrefix}-per`} inputMode="decimal" value={value.perPack} onChange={(e) => set({ perPack: e.target.value })} placeholder="50" className="px-3" />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-price`} className="mb-1 block text-xs font-semibold text-muted-foreground">
            S/ por {label}
          </label>
          <Input id={`${idPrefix}-price`} inputMode="decimal" value={value.packPrice} onChange={(e) => set({ packPrice: e.target.value })} placeholder="60" className="px-3" />
        </div>
      </div>

      <p
        role="status"
        className={cn(
          'rounded-xl px-3 py-2 text-sm',
          resolved ? 'bg-fresco/10 font-semibold text-emerald-800 dark:text-emerald-300' : 'bg-secondary/70 text-muted-foreground'
        )}
      >
        {resolved
          ? `= ${formatQty(resolved.quantity, unit)} a ${formatPEN(resolved.unitCost)} el ${unit} · total ${formatPEN(resolved.total)}`
          : `Completa los tres datos y calculamos el costo por ${unit}.`}
      </p>
    </div>
  );
}
