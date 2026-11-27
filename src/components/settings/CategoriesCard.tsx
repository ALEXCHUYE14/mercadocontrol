'use client';

import { useMemo, useState } from 'react';
import { Lock, Pencil, Plus, Trash2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { ErrorNote, Segmented } from '@/components/ui/feedback';
import { Sheet } from '@/components/ui/sheet';
import { useCategories } from '@/hooks/useProducts';
import { useAddCategory, useCategoryUsage, useDeleteCategory, useUpdateCategory } from '@/hooks/useCategoryAdmin';
import { MAX_CATEGORY_NAME, MAX_SHELF_LIFE_DAYS } from '@/lib/db/categories';
import {
  CATEGORY_COLORS,
  FRESHNESS_PACE,
  categoryColor,
  paceOf,
  uniqueCategories,
  type FreshnessPace,
} from '@/lib/logic/categories';
import { cn, errorMessage } from '@/lib/utils';
import type { Category } from '@/types';

/** Categorías: las globales son de solo lectura; las propias se crean, editan y eliminan. */
export function CategoriesCard() {
  const { data: categories } = useCategories();
  const { data: usage } = useCategoryUsage();
  const [editing, setEditing] = useState<Category | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);

  const list = useMemo(() => uniqueCategories(categories ?? []), [categories]);
  // getCategories ya devuelve solo las globales y las del dueño actual
  const own = list.filter((c) => c.owner_id !== null);
  const globals = list.filter((c) => c.owner_id === null);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Categorías</CardTitle>
        <p className="text-sm text-muted-foreground">
          La vida útil de cada categoría decide cuándo un producto pasa a «Prioritario» o «Urgente».
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {own.length > 0 && (
          <ul className="divide-y divide-border/70 rounded-2xl border border-border/70">
            {own.map((c) => (
              <li key={c.id} className="flex items-center gap-3 px-3 py-2">
                <span aria-hidden className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: categoryColor(c) }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{c.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {c.avg_shelf_life_days} día(s) · {usage?.get(c.id) ?? 0} producto(s)
                  </span>
                </span>
                <button
                  type="button"
                  aria-label={`Editar ${c.name}`}
                  onClick={() => setEditing(c)}
                  className="flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label={`Eliminar ${c.name}`}
                  onClick={() => setDeleting(c)}
                  className="flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground hover:bg-alerta/10 hover:text-alerta"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <Button variant="soft" className="w-full" onClick={() => setEditing('new')}>
          <Plus className="h-5 w-5" /> Nueva categoría
        </Button>

        <details className="rounded-2xl bg-secondary/50 px-3 py-2">
          <summary className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm font-semibold text-muted-foreground">
            <Lock className="h-4 w-4" aria-hidden /> Categorías del sistema ({globals.length})
          </summary>
          <ul className="space-y-1.5 pb-2 pt-1 text-sm">
            {globals.map((c) => (
              <li key={c.id} className="flex items-center gap-2">
                <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: categoryColor(c) }} />
                <span className="flex-1">{c.name}</span>
                <span className="text-muted-foreground">{c.avg_shelf_life_days} día(s)</span>
              </li>
            ))}
          </ul>
          <p className="pb-2 text-xs text-muted-foreground">
            No se pueden editar. Si necesitas otra vida útil, crea tu propia categoría (ej. «Frutas de temporada»).
          </p>
        </details>
      </CardContent>

      {editing && (
        <CategorySheet key={editing === 'new' ? 'new' : editing.id} category={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
      )}
      {deleting && (
        <DeleteCategorySheet category={deleting} count={usage?.get(deleting.id) ?? 0} onClose={() => setDeleting(null)} />
      )}
    </Card>
  );
}

function CategorySheet({ category, onClose }: { category: Category | null; onClose: () => void }) {
  const add = useAddCategory();
  const update = useUpdateCategory();
  const [name, setName] = useState(category?.name ?? '');
  const [color, setColor] = useState(
    category?.color && CATEGORY_COLORS.includes(category.color) ? category.color : CATEGORY_COLORS[3]
  );
  const [daysText, setDaysText] = useState(String(category?.avg_shelf_life_days ?? 7));
  const [pace, setPace] = useState<FreshnessPace>(category ? paceOf(category) : 'normal');
  const [error, setError] = useState<string | null>(null);

  const days = Number(daysText);
  const daysValid = /^\d+$/.test(daysText.trim()) && days >= 1 && days <= MAX_SHELF_LIFE_DAYS;
  const busy = add.isPending || update.isPending;
  const canSave = name.trim().length > 0 && daysValid && !busy;

  const save = async () => {
    if (!canSave) return;
    setError(null);
    const input = { name, color, shelfLifeDays: days, pace };
    try {
      if (category) await update.mutateAsync({ id: category.id, input });
      else await add.mutateAsync(input);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Sheet open onClose={onClose} title={category ? 'Editar categoría' : 'Nueva categoría'}>
      <div className="space-y-4">
        <Field label="Nombre" htmlFor="cat-name">
          <Input id="cat-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={MAX_CATEGORY_NAME} placeholder="Ej. Menestras" autoFocus />
        </Field>

        <div role="group" aria-label="Color">
          <p className="mb-1.5 text-sm font-semibold text-muted-foreground">Color</p>
          <div className="flex flex-wrap gap-2">
            {CATEGORY_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={color === c}
                aria-label={`Color ${c}`}
                onClick={() => setColor(c)}
                className={cn(
                  'h-11 w-11 rounded-full border-4 transition-transform active:scale-90',
                  color === c ? 'border-foreground' : 'border-transparent'
                )}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>

        <Field
          label="¿Cuántos días dura fresco?"
          htmlFor="cat-days"
          hint="Desde que llega al puesto hasta que ya no se puede vender"
          error={daysText && !daysValid ? `Entre 1 y ${MAX_SHELF_LIFE_DAYS} días` : null}
        >
          <Input id="cat-days" inputMode="numeric" value={daysText} onChange={(e) => setDaysText(e.target.value)} aria-invalid={!!daysText && !daysValid} />
        </Field>

        <div>
          <p className="mb-1.5 text-sm font-semibold text-muted-foreground">¿Cuándo avisarte?</p>
          <Segmented<FreshnessPace>
            label="Cuándo avisar"
            value={pace}
            onChange={setPace}
            options={(Object.keys(FRESHNESS_PACE) as FreshnessPace[]).map((k) => ({ value: k, label: FRESHNESS_PACE[k].label }))}
          />
          <p className="mt-1.5 text-xs text-muted-foreground">{FRESHNESS_PACE[pace].hint}</p>
        </div>

        <ErrorNote message={error} />
        <Button size="lg" className="w-full" onClick={save} disabled={!canSave}>
          {busy ? 'Guardando…' : category ? 'Guardar cambios' : 'Crear categoría'}
        </Button>
      </div>
    </Sheet>
  );
}

function DeleteCategorySheet({ category, count, onClose }: { category: Category; count: number; onClose: () => void }) {
  const del = useDeleteCategory();
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    setError(null);
    try {
      await del.mutateAsync(category.id);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Sheet open onClose={onClose} title="Eliminar categoría">
      <div className="space-y-4">
        <p className="text-muted-foreground">
          Se eliminará <b className="text-foreground">{category.name}</b>.
          {count > 0
            ? ` ${count} producto(s) quedarán sin categoría; podrás asignarles otra desde Editar producto.`
            : ' Ningún producto la usa.'}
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
