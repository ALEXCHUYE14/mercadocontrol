// =============================================================================
// Utilidades de categorías y de la "ficha visual" de un producto (sin emojis).
// =============================================================================

import type { Category } from '@/types';

const key = (c: Pick<Category, 'owner_id' | 'name'>) =>
  `${c.owner_id ?? 'global'}::${c.name.trim().toLocaleLowerCase('es')}`;

/**
 * Lista para ELEGIR categoría: quita repetidas con el mismo nombre y dueño (p. ej. si el
 * seed del servidor se ejecutó dos veces). Se queda con la más antigua, de forma estable.
 * Ojo: para buscar la categoría de un producto usa la lista completa (un producto puede
 * apuntar a cualquiera de las repetidas).
 */
export function uniqueCategories(categories: readonly Category[]): Category[] {
  const byKey = new Map<string, Category>();
  for (const c of categories) {
    const k = key(c);
    const prev = byKey.get(k);
    if (!prev || older(c, prev)) byKey.set(k, c);
  }
  // Conserva el orden de entrada (ya viene ordenada por nombre)
  const keep = new Set(Array.from(byKey.values(), (c) => c.id));
  return categories.filter((c) => keep.has(c.id));
}

function older(a: Category, b: Category): boolean {
  if (a.created_at !== b.created_at) return a.created_at < b.created_at;
  return a.id < b.id;
}

/** ¿Dos categorías son "la misma" para la persona (mismo nombre y dueño)? */
export function sameCategory(a: Category | null | undefined, b: Category | null | undefined): boolean {
  if (!a || !b) return false;
  return a.id === b.id || key(a) === key(b);
}

/** Iniciales legibles de un producto: "plátano de seda" -> "PS", "Zanahoria" -> "ZA". */
export function productInitials(name: string): string {
  const STOP = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'y', 'con', 'en']);
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => w && !STOP.has(w.toLocaleLowerCase('es')));
  if (words.length === 0) return '?';
  const letters =
    words.length === 1 ? Array.from(words[0]).slice(0, 2) : [Array.from(words[0])[0], Array.from(words[1])[0]];
  return letters.join('').toLocaleUpperCase('es');
}

const HEX_RE = /^#[0-9a-f]{6}$/i;
const FALLBACK = '#64748B';

/** Color de la categoría si es un hex válido; si no (o es casi blanco), un gris neutro. */
export function categoryColor(category: Pick<Category, 'color'> | null | undefined): string {
  const c = category?.color;
  if (!c || !HEX_RE.test(c)) return FALLBACK;
  const r = parseInt(c.slice(1, 3), 16);
  const g = parseInt(c.slice(3, 5), 16);
  const b = parseInt(c.slice(5, 7), 16);
  // Luminancia aproximada: colores muy claros (p. ej. Lácteos #F8FAFC) no se verían
  if (0.299 * r + 0.587 * g + 0.114 * b > 200) return '#0EA5E9';
  return c;
}

/** Colores permitidos para categorías propias (contraste suficiente con texto blanco). */
export const CATEGORY_COLORS: readonly string[] = [
  '#EF4444', // rojo
  '#F97316', // naranja
  '#CA8A04', // mostaza
  '#16A34A', // verde
  '#065F46', // verde bosque
  '#0EA5E9', // celeste
  '#2563EB', // azul
  '#7C3AED', // morado
  '#DB2777', // rosa
  '#64748B', // gris
];

/** Cuándo pasa a "Prioritario" (amarillo) y a "Urgente" (rojo), como fracción de la vida útil. */
export const FRESHNESS_PACE = {
  rapido: { label: 'Avisar antes', hint: 'Se malogra de un día a otro', yellow: 0.4, red: 0.7 },
  normal: { label: 'Normal', hint: 'Aviso a la mitad de su vida útil', yellow: 0.5, red: 0.8 },
  lento: { label: 'Avisar más tarde', hint: 'Aguanta bien hasta el final', yellow: 0.6, red: 0.85 },
} as const;

export type FreshnessPace = keyof typeof FRESHNESS_PACE;

/** Ritmo más cercano a los umbrales guardados (para editar una categoría existente). */
export function paceOf(c: Pick<Category, 'yellow_threshold' | 'red_threshold'>): FreshnessPace {
  let best: FreshnessPace = 'normal';
  let bestDiff = Infinity;
  for (const [k, v] of Object.entries(FRESHNESS_PACE) as [FreshnessPace, (typeof FRESHNESS_PACE)[FreshnessPace]][]) {
    const diff = Math.abs(v.yellow - Number(c.yellow_threshold)) + Math.abs(v.red - Number(c.red_threshold));
    if (diff < bestDiff) {
      best = k;
      bestDiff = diff;
    }
  }
  return best;
}
