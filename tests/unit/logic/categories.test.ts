import { describe, expect, it } from 'vitest';
import { categoryColor, productInitials, sameCategory, uniqueCategories } from '@/lib/logic/categories';
import type { Category } from '@/types';

function cat(id: string, name: string, created_at: string, owner_id: string | null = null): Category {
  return {
    id, owner_id, name, icon: null, color: '#10B981', avg_shelf_life_days: 5,
    yellow_threshold: 0.45, red_threshold: 0.75, created_at, updated_at: created_at,
  };
}

describe('uniqueCategories', () => {
  it('deja una sola categoría por nombre (la más antigua) y conserva el orden', () => {
    const list = [
      cat('b', 'Frutas', '2026-02-01'),
      cat('a', 'Frutas', '2026-01-01'),
      cat('c', 'Verduras', '2026-01-01'),
      cat('d', 'verduras ', '2026-03-01'),
    ];
    expect(uniqueCategories(list).map((c) => c.id)).toEqual(['a', 'c']);
  });

  it('no mezcla categorías de distintos dueños', () => {
    const list = [cat('g', 'Frutas', '2026-01-01'), cat('o', 'Frutas', '2026-01-01', 'dueño-1')];
    expect(uniqueCategories(list)).toHaveLength(2);
  });

  it('sin duplicados devuelve la misma lista', () => {
    const list = [cat('a', 'Frutas', '2026-01-01'), cat('b', 'Hierbas', '2026-01-01')];
    expect(uniqueCategories(list)).toEqual(list);
  });
});

describe('sameCategory', () => {
  it('trata como iguales a las duplicadas por nombre', () => {
    expect(sameCategory(cat('a', 'Frutas', 'x'), cat('b', 'frutas', 'y'))).toBe(true);
    expect(sameCategory(cat('a', 'Frutas', 'x'), cat('b', 'Verduras', 'y'))).toBe(false);
    expect(sameCategory(cat('a', 'Frutas', 'x'), null)).toBe(false);
  });
});

describe('productInitials', () => {
  it('usa las dos primeras palabras significativas', () => {
    expect(productInitials('plátano de seda')).toBe('PS');
    expect(productInitials('Papa blanca')).toBe('PB');
  });
  it('con una sola palabra toma dos letras', () => {
    expect(productInitials('Zanahoria')).toBe('ZA');
    expect(productInitials('beterraga')).toBe('BE');
  });
  it('nombre vacío no rompe', () => {
    expect(productInitials('   ')).toBe('?');
  });
});

describe('categoryColor', () => {
  it('devuelve el hex válido de la categoría', () => {
    expect(categoryColor({ color: '#EF4444' })).toBe('#EF4444');
  });
  it('reemplaza colores casi blancos, inválidos o ausentes', () => {
    expect(categoryColor({ color: '#F8FAFC' })).not.toBe('#F8FAFC');
    expect(categoryColor({ color: 'red; background:url(x)' })).toBe('#64748B');
    expect(categoryColor(null)).toBe('#64748B');
  });
});
