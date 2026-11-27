// =============================================================================
// Códigos de barras (PURO). Se aceptan EAN/UPC/Code128/Code39 y similares: letras,
// números y . _ - (3 a 64 caracteres). Debe coincidir con el CHECK de la migración 0005.
// =============================================================================

const BARCODE_RE = /^[A-Za-z0-9._-]{3,64}$/;

/** Limpia lo leído o escrito (espacios y saltos que envían algunos lectores USB). */
export function cleanBarcode(text: string): string {
  return text.replace(/\s+/g, '').trim();
}

export function isValidBarcode(code: unknown): code is string {
  return typeof code === 'string' && BARCODE_RE.test(code);
}

/** Texto del formulario -> código válido, null (vacío) o error. */
export function parseBarcodeInput(text: string): { ok: true; value: string | null } | { ok: false; error: string } {
  const code = cleanBarcode(text);
  if (!code) return { ok: true, value: null };
  if (!isValidBarcode(code)) return { ok: false, error: 'Código inválido: usa solo letras y números (3 a 64)' };
  return { ok: true, value: code };
}

/** Busca el producto activo con ese código exacto. */
export function findByBarcode<T extends { barcode?: string | null; is_active?: boolean }>(
  products: readonly T[],
  text: string
): T | null {
  const code = cleanBarcode(text);
  if (!isValidBarcode(code)) return null;
  return products.find((p) => p.is_active !== false && p.barcode === code) ?? null;
}
