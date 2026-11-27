'use client';

import { useState } from 'react';
import { PackagePlus, TrendingDown, TrendingUp } from 'lucide-react';
import { Sheet } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ErrorNote, Segmented } from '@/components/ui/feedback';
import { BulkPurchaseFields } from '@/components/inventory/BulkPurchaseFields';
import {
  EMPTY_SUPPLIER,
  SupplierPurchaseFields,
  toPurchaseInput,
  type SupplierDraft,
} from '@/components/suppliers/SupplierPurchaseFields';
import { useRestock } from '@/hooks/useProducts';
import { usePriceTrend } from '@/hooks/useSuppliers';
import { can } from '@/lib/auth/permissions';
import { marginPct, weightedAvgCost } from '@/lib/logic/pricing';
import { EMPTY_BULK, resolveBulk, resolveUnits, type BulkDraft } from '@/lib/logic/purchase';
import { cn, errorMessage, formatPEN, formatQty } from '@/lib/utils';
import { useAppStore } from '@/stores/useAppStore';
import type { Product } from '@/types';

/** Reabastecer: suma stock, recalcula el costo promedio y (opcional) registra la compra al proveedor. */
export function RestockModal({ product, open, onClose }: { product: Product | null; open: boolean; onClose: () => void }) {
  if (!open || !product) return null;
  return <RestockBody key={product.id} product={product} onClose={onClose} />;
}

function RestockBody({ product, onClose }: { product: Product; onClose: () => void }) {
  const restock = useRestock();
  const role = useAppStore((s) => s.role);
  const { data: trend } = usePriceTrend(product.id);
  const [mode, setMode] = useState<'unidad' | 'bulto'>('unidad');
  const [qty, setQty] = useState('');
  const [cost, setCost] = useState('');
  const [bulk, setBulk] = useState<BulkDraft>(EMPTY_BULK);
  const [supplier, setSupplier] = useState<SupplierDraft>(EMPTY_SUPPLIER);
  const [error, setError] = useState<string | null>(null);

  const resolved = mode === 'bulto' ? resolveBulk(bulk) : resolveUnits(qty, cost);
  const purchase = toPurchaseInput(supplier, resolved?.total ?? null);
  const canSave = !!resolved && purchase.ok && !restock.isPending;

  const newAvg = resolved ? weightedAvgCost(product.current_stock, product.avg_cost, resolved.quantity, resolved.unitCost) : null;
  const newMargin = newAvg !== null ? marginPct(product.sale_price, newAvg) : null;
  const vsLast =
    resolved && trend?.last && trend.last.unitCost > 0
      ? Math.round(((resolved.unitCost - trend.last.unitCost) / trend.last.unitCost) * 1000) / 10
      : null;

  const save = async () => {
    if (!canSave || !resolved || !purchase.ok) return;
    setError(null);
    try {
      await restock.mutateAsync({
        productId: product.id,
        quantity: resolved.quantity,
        unitCost: resolved.unitCost,
        purchase: purchase.purchase,
      });
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Sheet open onClose={onClose} title={`Reabastecer · ${product.name}`}>
      <div className="space-y-4">
        <p className="rounded-xl bg-secondary/70 px-3 py-2 text-sm text-muted-foreground">
          Tienes <b className="text-foreground">{formatQty(product.current_stock, product.unit)}</b> · costo promedio{' '}
          <b className="text-foreground">{formatPEN(product.avg_cost)}</b> el {product.unit}
          {trend?.last && (
            <>
              {' '}· última compra a <b className="text-foreground">{formatPEN(trend.last.unitCost)}</b> (
              {new Date(trend.last.date).toLocaleDateString('es-PE', { day: 'numeric', month: 'short' })})
            </>
          )}
        </p>

        <Segmented<'unidad' | 'bulto'>
          label="Forma de compra"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'unidad', label: `Por ${product.unit}` },
            { value: 'bulto', label: 'Por saco o caja' },
          ]}
        />

        {mode === 'bulto' ? (
          <BulkPurchaseFields value={bulk} onChange={setBulk} unit={product.unit} idPrefix="restock-bulk" />
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="restock-qty" className="mb-1 block text-sm font-semibold text-muted-foreground">
                Cantidad ({product.unit})
              </label>
              <Input id="restock-qty" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="0" />
            </div>
            <div>
              <label htmlFor="restock-cost" className="mb-1 block text-sm font-semibold text-muted-foreground">
                Costo por {product.unit} (S/)
              </label>
              <Input id="restock-cost" inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="0.00" />
            </div>
          </div>
        )}

        {vsLast !== null && Math.abs(vsLast) >= 0.1 && (
          <p
            role="status"
            className={cn(
              'flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold',
              vsLast > 0 ? 'bg-atencion/10 text-atencion' : 'bg-fresco/10 text-emerald-700 dark:text-emerald-300'
            )}
          >
            {vsLast > 0 ? <TrendingUp className="h-4 w-4" aria-hidden /> : <TrendingDown className="h-4 w-4" aria-hidden />}
            {vsLast > 0 ? `Subió ${vsLast}%` : `Bajó ${Math.abs(vsLast)}%`} frente a tu última compra
          </p>
        )}

        {newAvg !== null && newMargin !== null && (
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-secondary/70 px-3 py-2 text-sm">
            <div>
              <p className="text-xs text-muted-foreground">Nuevo costo promedio</p>
              <p className="font-bold tabular">{formatPEN(newAvg)}</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-muted-foreground">Margen con tu precio ({formatPEN(product.sale_price)})</p>
              <p className={cn('font-bold tabular', newMargin < 0 ? 'text-alerta' : newMargin >= 20 ? 'text-fresco' : 'text-atencion')}>
                {newMargin}%
              </p>
            </div>
          </div>
        )}

        {can(role, 'suppliers') && (
          <SupplierPurchaseFields value={supplier} onChange={setSupplier} total={resolved?.total ?? null} />
        )}

        <ErrorNote message={error ?? (!purchase.ok && supplier.supplierId && resolved ? purchase.error : null)} />

        <Button size="lg" className="w-full" onClick={save} disabled={!canSave}>
          <PackagePlus className="h-5 w-5" /> {restock.isPending ? 'Guardando…' : 'Agregar al stock'}
        </Button>
      </div>
    </Sheet>
  );
}
