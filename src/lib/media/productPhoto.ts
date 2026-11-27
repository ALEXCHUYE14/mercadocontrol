// =============================================================================
// Foto real del producto (opcional). Se recorta cuadrada al centro, se reduce y se
// guarda como data URL JPEG en products.photo_url: funciona sin internet y viaja con
// la sincronización normal del producto, sin depender de un bucket de archivos.
// =============================================================================

import { loadImage, MAX_FILE_BYTES } from '@/lib/media/qrImage';

export const PHOTO_SIDE = 320;
export const PHOTO_MIN_SIDE = 48;
/** Tope del data URL guardado. Debe coincidir con el CHECK de la migración 0004. */
export const MAX_PHOTO_DATA_URL = 150_000;

const ALLOWED = /^image\/(png|jpe?g|webp|heic|heif)$/i;
const PHOTO_DATA_URL_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

/**
 * ¿Es una foto de producto segura para mostrar? Solo data URL de imagen y de tamaño
 * razonable: un valor manipulado en el servidor nunca llega a un `src` arbitrario.
 */
export function isValidProductPhoto(value: unknown): value is string {
  return typeof value === 'string' && value.length <= MAX_PHOTO_DATA_URL && PHOTO_DATA_URL_RE.test(value);
}

/** Lado y desplazamiento del recorte cuadrado centrado. */
export function centerSquare(width: number, height: number): { sx: number; sy: number; side: number } {
  if (!(width > 0) || !(height > 0)) throw new Error('La imagen no tiene tamaño válido');
  const side = Math.min(width, height);
  return { sx: Math.round((width - side) / 2), sy: Math.round((height - side) / 2), side };
}

/** Valida, recorta y comprime la foto elegida; devuelve un data URL listo para guardar. */
export async function processProductPhoto(file: File): Promise<string> {
  // Algunos celulares envían el tipo vacío: se deja pasar y lo decide la decodificación
  if (file.type && !ALLOWED.test(file.type)) throw new Error('Usa una foto JPG, PNG o WebP');
  if (file.size > MAX_FILE_BYTES) throw new Error('La foto es muy pesada (máximo 10 MB)');

  const loaded = await loadImage(file).catch(() => {
    throw new Error('No se pudo leer la foto. Prueba con otra');
  });
  try {
    if (Math.min(loaded.width, loaded.height) < PHOTO_MIN_SIDE) {
      throw new Error('La foto es demasiado pequeña');
    }
    const { sx, sy, side } = centerSquare(loaded.width, loaded.height);
    const out = Math.min(PHOTO_SIDE, side);
    const canvas = document.createElement('canvas');
    canvas.width = out;
    canvas.height = out;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Tu navegador no puede procesar imágenes');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, out, out);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(loaded.source, sx, sy, side, side, 0, 0, out, out);

    for (const q of [0.82, 0.7, 0.55]) {
      const dataUrl = canvas.toDataURL('image/jpeg', q);
      if (isValidProductPhoto(dataUrl)) return dataUrl;
    }
    throw new Error('No se pudo reducir la foto. Prueba con otra');
  } finally {
    loaded.release();
  }
}
