'use client';

import { Input } from '@/components/ui/input';
import { parseMoney } from '@/lib/logic/cart';
import { formatPEN } from '@/lib/utils';
import type { UnitMeasure } from '@/types';

export interface WholesaleDraft {
  minQty: string;
  price: string;
}

export const EMPTY_WHOLESALE: WholesaleDraft = { minQty: '', price: '' };

export type WholesaleResult =
  | { ok: true; wholesale_price: number | null; wholesale_min_qty: number | null }
  | { ok: false; error: string };

/** Valida lo escrito. Ambos vacíos = sin precio por mayor. PURO. */
export function resolveWholesale(d: WholesaleDraft, retailPrice: number | null): WholesaleResult {
  const minEmpty = d.minQty.trim() === '';
  const priceEmpty = d.price.trim() === '';
  if (minEmpty && priceEmpty) return { ok: true, wholesale_price: null, wholesale_min_qty: null };
  const min = parseMoney(d.minQty);
  const price = parseMoney(d.price);
  if (min === null || min <= 0) return { ok: false, error: 'Escribe desde qué cantidad aplica' };
  if (price === null) return { ok: false, error: 'Escribe el precio por mayor' };
  if (retailPrice !== null && price > retailPrice) {
    return { ok: false, error: 'El precio por mayor debería ser menor o igual al precio normal' };
  }
  return { ok: true, wholesale_price: price, wholesale_min_qty: min };
}

export function draftFromProduct(p: { wholesale_price?: number | null; wholesale_min_qty?: number | null }): WholesaleDraft {
  return typeof p.wholesale_price === 'number' && typeof p.wholesale_min_qty === 'number'
    ? { minQty: String(p.wholesale_min_qty), price: String(p.wholesale_price) }
    : EMPTY_WHOLESALE;
}

/** "Por mayor: desde [10] kg a S/ [2.50]" — opcional. */
export function WholesaleFields({
  value,
  onChange,
  unit,
  result,
  idPrefix,
}: {
  value: WholesaleDraft;
  onChange: (v: WholesaleDraft) => void;
  unit: UnitMeasure;
  result: WholesaleResult;
  idPrefix: string;
}) {
  const set = (patch: Partial<WholesaleDraft>) => onChange({ ...value, ...patch });
  const active = result.ok && result.wholesale_price !== null;

  return (
    <div className="space-y-2 rounded-2xl border-2 border-border/70 p-3">
      <p className="text-sm font-semibold text-muted-foreground">Precio por mayor (opcional)</p>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor={`${idPrefix}-min`} className="mb-1 block text-xs font-semibold text-muted-foreground">
            Desde ({unit})
          </label>
          <Input id={`${idPrefix}-min`} inputMode="decimal" value={value.minQty} onChange={(e) => set({ minQty: e.target.value })} placeholder="10" className="px-3" />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-price`} className="mb-1 block text-xs font-semibold text-muted-foreground">
            Precio por {unit} (S/)
          </label>
          <Input id={`${idPrefix}-price`} inputMode="decimal" value={value.price} onChange={(e) => set({ price: e.target.value })} placeholder="0.00" className="px-3" />
        </div>
      </div>
      {!result.ok ? (
        <p role="alert" className="text-xs font-semibold text-alerta">{result.error}</p>
      ) : active ? (
        <p className="text-xs text-muted-foreground">
          Al vender {result.wholesale_min_qty} {unit} o más, el precio cambia solo a {formatPEN(result.wholesale_price as number)}.
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">Para restaurantes, bodegas o clientes que llevan cantidad.</p>
      )}
    </div>
  );
}
