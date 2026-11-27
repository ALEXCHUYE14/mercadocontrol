import { beforeEach, describe, expect, it } from 'vitest';
import { resetDb } from '../../helpers/db';
import { db } from '@/lib/db/dexie';
import { addProduct, archiveProduct, updateProduct } from '@/lib/db/repository';
import { cleanBarcode, findByBarcode, isValidBarcode, parseBarcodeInput } from '@/lib/logic/barcode';

beforeEach(resetDb);

const base = { category_id: null, unit: 'unidad' as const, quantity: 10, unit_cost: 2, sale_price: 3 };
const patchOf = (name: string) => ({ name, category_id: null, sale_price: 3, min_stock: 0 });

describe('código de barras (lógica)', () => {
  it('limpia espacios/saltos del lector y valida el formato', () => {
    expect(cleanBarcode(' 7751 234567890\n')).toBe('7751234567890');
    expect(isValidBarcode('7751234567890')).toBe(true);
    expect(isValidBarcode('ab')).toBe(false);
    expect(isValidBarcode('<script>')).toBe(false);
    expect(parseBarcodeInput('')).toEqual({ ok: true, value: null });
    expect(parseBarcodeInput('12 34 5')).toEqual({ ok: true, value: '12345' });
    expect(parseBarcodeInput('ñ@#').ok).toBe(false);
  });

  it('findByBarcode solo encuentra productos activos con el código exacto', () => {
    const list = [
      { id: 'a', barcode: '111', is_active: false },
      { id: 'b', barcode: '111', is_active: true },
      { id: 'c', barcode: null, is_active: true },
    ];
    expect(findByBarcode(list, ' 111 ')?.id).toBe('b');
    expect(findByBarcode(list, '222')).toBeNull();
    expect(findByBarcode(list, '')).toBeNull();
  });
});

describe('código de barras (repositorio)', () => {
  it('sin código, el producto no lleva la columna (compatible con servidor sin 0005)', async () => {
    const p = await addProduct({ ...base, name: 'Arroz' });
    expect('barcode' in p).toBe(false);
  });

  it('se guarda limpio y no se repite entre productos activos', async () => {
    const p = await addProduct({ ...base, name: 'Arroz', barcode: ' 7751234567890 ' });
    expect(p.barcode).toBe('7751234567890');
    await expect(addProduct({ ...base, name: 'Azúcar', barcode: '7751234567890' })).rejects.toThrow(/Arroz/);
    const other = await addProduct({ ...base, name: 'Azúcar' });
    await expect(updateProduct(other.id, { ...patchOf('Azúcar'), barcode: '7751234567890' })).rejects.toThrow(/Arroz/);
  });

  it('un producto archivado libera su código', async () => {
    const p = await addProduct({ ...base, name: 'Arroz', barcode: '7751234567890' });
    await archiveProduct(p.id);
    await expect(addProduct({ ...base, name: 'Arroz nuevo', barcode: '7751234567890' })).resolves.toBeDefined();
  });

  it('editar: conservar el mismo código no falla ni lo reenvía; vacío lo quita', async () => {
    const p = await addProduct({ ...base, name: 'Arroz', barcode: '7751234567890' });
    await db().syncQueue.clear();
    await updateProduct(p.id, { ...patchOf('Arroz'), barcode: '7751234567890' });
    expect(Object.keys((await db().syncQueue.toArray())[0].payload)).not.toContain('barcode');
    await db().syncQueue.clear();
    const u = await updateProduct(p.id, { ...patchOf('Arroz'), barcode: '' });
    expect(u.barcode).toBeNull();
    expect((await db().syncQueue.toArray())[0].payload).toMatchObject({ barcode: null });
  });

  it('rechaza códigos con caracteres no permitidos', async () => {
    await expect(addProduct({ ...base, name: 'x', barcode: 'abc<script>' })).rejects.toThrow(/código/i);
  });
});
