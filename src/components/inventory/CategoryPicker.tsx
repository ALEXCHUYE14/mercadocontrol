'use client';

import { useMemo } from 'react';
import type { Category } from '@/types';
import { categoryColor, sameCategory, uniqueCategories } from '@/lib/logic/categories';
import { cn } from '@/lib/utils';

/**
 * Selector de categoría en mosaico, sin emojis: un punto de color + el nombre.
 * Muestra cada categoría una sola vez aunque en la base haya repetidas.
 */
export function CategoryPicker({
  categories,
  value,
  onChange,
  label = 'Categoría',
  compact = false,
}: {
  categories: Category[] | undefined;
  value: string | null;
  onChange: (id: string | null) => void;
  label?: string;
  compact?: boolean;
}) {
  const all = useMemo(() => categories ?? [], [categories]);
  const options = useMemo(() => uniqueCategories(all), [all]);
  const selected = useMemo(() => all.find((c) => c.id === value) ?? null, [all, value]);

  return (
    <div role="group" aria-label={label}>
      <p className="mb-1.5 text-sm font-semibold text-muted-foreground">{label}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((c) => {
          const active = sameCategory(c, selected);
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={active}
              // Si ya estaba elegida (aunque sea su duplicada) se quita; si no, se elige esta
              onClick={() => onChange(active ? null : c.id)}
              className={cn(
                'flex items-center gap-2 rounded-full border-2 px-3.5 font-semibold transition-colors active:scale-95',
                compact ? 'min-h-[44px] text-sm' : 'min-h-[48px]',
                active ? 'border-fresco bg-fresco/10 text-fresco' : 'border-border hover:border-muted-foreground/40'
              )}
            >
              <span
                aria-hidden
                className="h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white/70 dark:ring-black/30"
                style={{ backgroundColor: categoryColor(c) }}
              />
              {c.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}
