'use client';

import { useState } from 'react';
import { AlertTriangle, Archive, Save } from 'lucide-react';
import { Sheet } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { ErrorNote } from '@/components/ui/feedback';
import { CategoryPicker } from '@/components/inventory/CategoryPicker';
import { ProductPhotoField } from '@/components/inventory/ProductPhotoField';
import { BarcodeField } from '@/components/inventory/BarcodeField';
import { parseBarcodeInput } from '@/lib/logic/barcode';
import { WholesaleFields, draftFromProduct, resolveWholesale, type WholesaleDraft } from '@/components/inventory/WholesaleFields';
import { useArchiveProduct, useCategories, useUpdateProduct } from '@/hooks/useProducts';
import { parseMoney } from '@/lib/logic/cart';
import { errorMessage, formatPEN, formatQty } from '@/lib/utils';
import type { Product } from '@/types';

/** Edita nombre, categoría, precio y stock mínimo. El stock y el costo cambian solo con movimientos. */
export function EditProductModal({
  product,
  open,
  onClose,
}: {
  product: Product | null;
  open: boolean;
  onClose: () => void;
}) {
  if (!open || !product) return null;
  return <EditBody key={product.id} product={product} onClose={onClose} />;
}

function EditBody({ product, onClose }: { product: Product; onClose: () => void }) {
  const { data: categories } = useCategories();
  const update = useUpdateProduct();
  const archive = useArchiveProduct();
  const [name, setName] = useState(product.name);
  const [categoryId, setCategoryId] = useState<string | null>(product.category_id);
  const [price, setPrice] = useState(String(product.sale_price));
  const [minStock, setMinStock] = useState(product.min_stock > 0 ? String(product.min_stock) : '');
  const [photo, setPhoto] = useState<string | null>(product.photo_url ?? null);
  const [wholesale, setWholesale] = useState<WholesaleDraft>(() => draftFromProduct(product));
  const [barcodeText, setBarcodeText] = useState(product.barcode ?? '');
  const barcode = parseBarcodeInput(barcodeText);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const priceValue = parseMoney(price);
  const minValue = minStock.trim() === '' ? 0 : parseMoney(minStock);
  const wholesaleResult = resolveWholesale(wholesale, priceValue);
  const canSave =
    name.trim().length > 0 && priceValue !== null && minValue !== null && wholesaleResult.ok && barcode.ok && !update.isPending;
  const belowCost = priceValue !== null && product.avg_cost > 0 && priceValue < product.avg_cost;

  const save = async () => {
    if (!canSave || priceValue === null || minValue === null || !wholesaleResult.ok || !barcode.ok) return;
    setError(null);
    try {
      await update.mutateAsync({
        productId: product.id,
        patch: {
          name,
          category_id: categoryId,
          sale_price: priceValue,
          min_stock: minValue,
          photo_url: photo,
          wholesale_price: wholesaleResult.wholesale_price,
          wholesale_min_qty: wholesaleResult.wholesale_min_qty,
          barcode: barcode.value,
        },
      });
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const doArchive = async () => {
    setError(null);
    try {
      await archive.mutateAsync(product.id);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Sheet open onClose={onClose} title="Editar producto">
      <div className="space-y-4">
        <p className="rounded-xl bg-secondary/70 px-3 py-2 text-sm text-muted-foreground">
          Stock <b className="text-foreground">{formatQty(product.current_stock, product.unit)}</b> · Costo{' '}
          <b className="text-foreground">{formatPEN(product.avg_cost)}</b>. Para cambiarlos usa Vender, Merma o Reabastecer.
        </p>

        <Field label="Nombre" htmlFor="edit-name">
          <Input id="edit-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
        </Field>

        <CategoryPicker categories={categories} value={categoryId} onChange={setCategoryId} compact />

        <ProductPhotoField value={photo} onChange={setPhoto} name={name} />

        <BarcodeField id="edit-barcode" value={barcodeText} onChange={setBarcodeText} />

        <div className="grid grid-cols-2 gap-3">
          <Field label="Precio de venta (S/)" htmlFor="edit-price" error={priceValue === null ? 'Precio inválido' : null}>
            <Input id="edit-price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} aria-invalid={priceValue === null} />
          </Field>
          <Field label="Stock mínimo" htmlFor="edit-min" hint="Vacío = valor por defecto" error={minValue === null ? 'Cantidad inválida' : null}>
            <Input id="edit-min" inputMode="decimal" value={minStock} onChange={(e) => setMinStock(e.target.value)} aria-invalid={minValue === null} />
          </Field>
        </div>

        <WholesaleFields value={wholesale} onChange={setWholesale} unit={product.unit} result={wholesaleResult} idPrefix="edit-wholesale" />

        {belowCost && priceValue !== null && (
          <p role="status" className="flex items-start gap-2 rounded-xl bg-atencion/10 px-3 py-2 text-sm font-semibold text-atencion">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            Vendes por debajo del costo: pierdes {formatPEN(product.avg_cost - priceValue)} por {product.unit}.
          </p>
        )}

        <ErrorNote message={error} />

        <Button size="lg" className="w-full" onClick={save} disabled={!canSave}>
          <Save className="h-5 w-5" /> {update.isPending ? 'Guardando…' : 'Guardar cambios'}
        </Button>

        {confirmArchive ? (
          <div className="space-y-2 rounded-2xl border-2 border-alerta/30 bg-alerta/5 p-3">
            <p className="text-sm font-bold text-alerta">
              El producto dejará de mostrarse. Tus ventas anteriores se conservan.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={() => setConfirmArchive(false)} disabled={archive.isPending}>
                Cancelar
              </Button>
              <Button variant="danger" onClick={doArchive} disabled={archive.isPending}>
                {archive.isPending ? 'Eliminando…' : 'Sí, eliminar'}
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="ghost" className="w-full text-alerta" onClick={() => setConfirmArchive(true)}>
            <Archive className="h-5 w-5" /> Eliminar producto
          </Button>
        )}
      </div>
    </Sheet>
  );
}
