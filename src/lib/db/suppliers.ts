'use client';

// =============================================================================
// Proveedores, compras y pagos a proveedores. La deuda no se guarda: se calcula
// desde las compras y los pagos (ver lib/logic/suppliers.ts).
// =============================================================================

import { db } from '@/lib/db/dexie';
import { assertCan, assertNonNegative, assertPositive, currentOwnerId, enqueue, nowISO } from '@/lib/db/internal';
import { requestSync } from '@/lib/db/sync';
import { priceTrend, supplierBalances, type PriceTrend } from '@/lib/logic/suppliers';
import { round2, uuid } from '@/lib/utils';
import type { CashMethod, Product, Purchase, Supplier, SupplierPayment } from '@/types';

export const CASH_METHODS: CashMethod[] = ['efectivo', 'yape', 'plin', 'tarjeta', 'otro'];

function normalizeName(name: string): string {
  return name.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function cleanNote(note: string | null | undefined): string | null {
  return note?.trim().replace(/\s+/g, ' ').slice(0, 160) || null;
}

export async function getSuppliers(): Promise<Supplier[]> {
  const owner = await currentOwnerId();
  return (await db().suppliers.where('owner_id').equals(owner).toArray()).sort((a, b) =>
    a.name.localeCompare(b.name, 'es')
  );
}

export async function addSupplier(input: { name: string; phone?: string | null; note?: string | null }): Promise<Supplier> {
  const name = input.name.trim().replace(/\s+/g, ' ').slice(0, 80);
  if (!name) throw new Error('Escribe el nombre del proveedor');
  const phone = input.phone?.replace(/[^\d+ ]/g, '').trim().slice(0, 20) || null;
  let supplier!: Supplier;

  await db().transaction('rw', [db().meta, db().suppliers, db().syncQueue], async () => {
    await assertCan('suppliers');
    const owner = await currentOwnerId();
    const existing = await db().suppliers.where('owner_id').equals(owner).toArray();
    if (existing.some((s) => normalizeName(s.name) === normalizeName(name))) {
      throw new Error('Ya existe un proveedor con ese nombre');
    }
    supplier = { id: uuid(), owner_id: owner, name, phone, note: cleanNote(input.note), created_at: nowISO() };
    await db().suppliers.put(supplier);
    await enqueue('suppliers', 'insert', supplier);
  });
  requestSync();
  return supplier;
}

export interface PurchaseInput {
  supplierId: string;
  /** Lo pagado al momento (0 = todo al crédito). Por defecto se paga todo. */
  amountPaid?: number;
  /** Total real pagado/por pagar; si no viene, cantidad x costo */
  total?: number;
  note?: string | null;
}

/**
 * Registra la compra a un proveedor dentro de la transacción del reabastecimiento o
 * del alta del producto. La transacción debe incluir meta, suppliers, purchases y syncQueue.
 */
export async function recordPurchaseTx(
  owner: string,
  product: Pick<Product, 'id' | 'name' | 'unit'>,
  quantity: number,
  unitCost: number,
  input: PurchaseInput
): Promise<Purchase> {
  const supplier = await db().suppliers.get(input.supplierId);
  if (!supplier || supplier.owner_id !== owner) throw new Error('Proveedor no encontrado');
  const total = round2(input.total ?? quantity * unitCost);
  assertNonNegative(total, 'El total de la compra');
  const amountPaid = round2(input.amountPaid ?? total);
  assertNonNegative(amountPaid, 'Lo pagado');
  if (amountPaid > total + 1e-9) throw new Error('Lo pagado no puede ser mayor que el total de la compra');

  const purchase: Purchase = {
    id: uuid(),
    owner_id: owner,
    supplier_id: supplier.id,
    product_id: product.id,
    product_name: product.name,
    unit: product.unit,
    quantity,
    unit_cost: unitCost,
    total,
    amount_paid: amountPaid,
    note: cleanNote(input.note),
    created_at: nowISO(),
  };
  await db().purchases.put(purchase);
  await enqueue('purchases', 'insert', purchase);
  return purchase;
}

export interface SupplierOverview {
  balances: ReturnType<typeof supplierBalances>;
  purchases: Purchase[];
  payments: SupplierPayment[];
}

export async function getSupplierOverview(): Promise<SupplierOverview> {
  const owner = await currentOwnerId();
  const [suppliers, purchases, payments] = await Promise.all([
    getSuppliers(),
    db().purchases.where('owner_id').equals(owner).toArray(),
    db().supplier_payments.where('owner_id').equals(owner).toArray(),
  ]);
  return { balances: supplierBalances(suppliers, purchases, payments), purchases, payments };
}

/** Pago a un proveedor. No se acepta más de lo que se le debe. */
export async function registerSupplierPayment(input: {
  supplierId: string;
  amount: number;
  method?: CashMethod;
  note?: string | null;
}): Promise<SupplierPayment> {
  assertPositive(input.amount, 'El pago');
  const amount = round2(input.amount);
  if (amount <= 0) throw new Error('El pago debe ser de al menos S/ 0.01');
  const method = input.method ?? 'efectivo';
  if (!CASH_METHODS.includes(method)) throw new Error('Método de pago inválido');
  let payment!: SupplierPayment;

  await db().transaction(
    'rw',
    [db().meta, db().suppliers, db().purchases, db().supplier_payments, db().syncQueue],
    async () => {
      await assertCan('suppliers');
      const owner = await currentOwnerId();
      const supplier = await db().suppliers.get(input.supplierId);
      if (!supplier || supplier.owner_id !== owner) throw new Error('Proveedor no encontrado');
      const [purchases, payments] = await Promise.all([
        db().purchases.where('supplier_id').equals(supplier.id).toArray(),
        db().supplier_payments.where('supplier_id').equals(supplier.id).toArray(),
      ]);
      const balance = supplierBalances([supplier], purchases, payments)[0].balance;
      if (balance <= 0) throw new Error('No le debes nada a este proveedor');
      if (amount > balance + 1e-9) throw new Error(`El pago supera la deuda (S/ ${balance.toFixed(2)})`);

      payment = {
        id: uuid(),
        owner_id: owner,
        supplier_id: supplier.id,
        amount,
        payment_method: method,
        note: cleanNote(input.note),
        created_at: nowISO(),
      };
      await db().supplier_payments.put(payment);
      await enqueue('supplier_payments', 'insert', payment);
    }
  );
  requestSync();
  return payment;
}

/** Historial de costos de compra de un producto (para comparar si subió o bajó). */
export async function getPriceTrend(productId: string): Promise<PriceTrend> {
  const owner = await currentOwnerId();
  const logs = await db().inventory_logs.where('product_id').equals(productId).toArray();
  return priceTrend(logs.filter((l) => l.owner_id === owner));
}
