'use client';

// =============================================================================
// Categorías propias del dueño (las globales son de solo lectura). Cada una define
// la vida útil que usa el semáforo de frescura de sus productos.
// =============================================================================

import { db } from '@/lib/db/dexie';
import { assertCan, currentOwnerId, enqueue, nowISO } from '@/lib/db/internal';
import { recalcAllFreshness } from '@/lib/db/repository';
import { requestSync } from '@/lib/db/sync';
import { CATEGORY_COLORS, FRESHNESS_PACE, type FreshnessPace } from '@/lib/logic/categories';
import { uuid } from '@/lib/utils';
import type { Category } from '@/types';

export const MAX_CATEGORY_NAME = 40;
export const MAX_SHELF_LIFE_DAYS = 3650;

export interface CategoryInput {
  name: string;
  color: string;
  /** Días que dura fresco un producto típico de esta categoría */
  shelfLifeDays: number;
  pace: FreshnessPace;
}

function normalizeName(name: string): string {
  return name.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function validate(input: CategoryInput): { name: string; color: string; days: number; yellow: number; red: number } {
  const name = input.name.trim().replace(/\s+/g, ' ');
  if (!name) throw new Error('Escribe el nombre de la categoría');
  if (name.length > MAX_CATEGORY_NAME) throw new Error(`El nombre admite hasta ${MAX_CATEGORY_NAME} caracteres`);
  if (!CATEGORY_COLORS.includes(input.color)) throw new Error('Elige un color de la lista');
  const days = Math.round(input.shelfLifeDays);
  if (!Number.isFinite(days) || days < 1 || days > MAX_SHELF_LIFE_DAYS) {
    throw new Error(`La vida útil debe estar entre 1 y ${MAX_SHELF_LIFE_DAYS} días`);
  }
  // hasOwnProperty: evita claves heredadas como "toString"
  if (!Object.prototype.hasOwnProperty.call(FRESHNESS_PACE, input.pace)) throw new Error('Elige cuándo avisar');
  const pace = FRESHNESS_PACE[input.pace];
  return { name, color: input.color, days, yellow: pace.yellow, red: pace.red };
}

/** El nombre no puede repetir una categoría global ni otra propia (salvo la misma). */
async function assertUniqueName(owner: string, name: string, exceptId?: string): Promise<void> {
  const all = await db().categories.toArray();
  const clash = all.some(
    (c) =>
      c.id !== exceptId &&
      (c.owner_id === null || c.owner_id === owner) &&
      normalizeName(c.name) === normalizeName(name)
  );
  if (clash) throw new Error('Ya existe una categoría con ese nombre');
}

export async function addCategory(input: CategoryInput): Promise<Category> {
  const v = validate(input);
  let category!: Category;
  await db().transaction('rw', [db().meta, db().categories, db().syncQueue], async () => {
    await assertCan('manageCategories');
    const owner = await currentOwnerId();
    await assertUniqueName(owner, v.name);
    const now = nowISO();
    category = {
      id: uuid(),
      owner_id: owner,
      name: v.name,
      icon: null,
      color: v.color,
      avg_shelf_life_days: v.days,
      yellow_threshold: v.yellow,
      red_threshold: v.red,
      created_at: now,
      updated_at: now,
    };
    await db().categories.put(category);
    await enqueue('categories', 'insert', category);
  });
  requestSync();
  return category;
}

export async function updateCategory(id: string, input: CategoryInput): Promise<Category> {
  const v = validate(input);
  let updated!: Category;
  await db().transaction('rw', [db().meta, db().categories, db().syncQueue], async () => {
    await assertCan('manageCategories');
    const owner = await currentOwnerId();
    const c = await db().categories.get(id);
    // Las globales (owner_id null) no se editan: son de todos los puestos
    if (!c || c.owner_id !== owner) throw new Error('Solo puedes editar tus propias categorías');
    await assertUniqueName(owner, v.name, id);
    updated = {
      ...c,
      name: v.name,
      color: v.color,
      avg_shelf_life_days: v.days,
      yellow_threshold: v.yellow,
      red_threshold: v.red,
      updated_at: nowISO(),
    };
    await db().categories.put(updated);
    await enqueue('categories', 'update', updated);
  });
  requestSync();
  await recalcAllFreshness(); // la nueva vida útil cambia el semáforo de sus productos
  return updated;
}

/**
 * Elimina una categoría propia. Sus productos quedan "sin categoría" (en el servidor lo
 * hace la FK con ON DELETE SET NULL; aquí se refleja igual, sin encolar productos).
 */
export async function deleteCategory(id: string): Promise<number> {
  let affected = 0;
  await db().transaction('rw', [db().meta, db().categories, db().products, db().syncQueue], async () => {
    await assertCan('manageCategories');
    const owner = await currentOwnerId();
    const c = await db().categories.get(id);
    if (!c || c.owner_id !== owner) throw new Error('Solo puedes eliminar tus propias categorías');
    const products = await db().products.where('category_id').equals(id).toArray();
    for (const p of products) {
      if (p.owner_id !== owner) continue;
      await db().products.update(p.id, { category_id: null });
      affected++;
    }
    await db().categories.delete(id);
    await enqueue('categories', 'delete', { id, owner_id: owner });
  });
  requestSync();
  if (affected) await recalcAllFreshness();
  return affected;
}

/** Cuántos productos activos usan cada categoría (para avisar antes de eliminar). */
export async function countProductsByCategory(): Promise<Map<string, number>> {
  const owner = await currentOwnerId();
  const map = new Map<string, number>();
  for (const p of await db().products.where('owner_id').equals(owner).toArray()) {
    if (!p.is_active || !p.category_id) continue;
    map.set(p.category_id, (map.get(p.category_id) ?? 0) + 1);
  }
  return map;
}
