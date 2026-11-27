import { describe, expect, it } from 'vitest';
import { MAX_PHOTO_DATA_URL, centerSquare, isValidProductPhoto, processProductPhoto } from '@/lib/media/productPhoto';

const JPG =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

describe('isValidProductPhoto', () => {
  it('acepta un data URL JPEG', () => {
    expect(isValidProductPhoto(JPG)).toBe(true);
  });

  it('rechaza SVG, URLs externas, javascript: y valores que no son texto', () => {
    expect(isValidProductPhoto('data:image/svg+xml;base64,PHN2Zy8+')).toBe(false);
    expect(isValidProductPhoto('https://evil.example/x.jpg')).toBe(false);
    expect(isValidProductPhoto('javascript:alert(1)')).toBe(false);
    expect(isValidProductPhoto(null)).toBe(false);
    expect(isValidProductPhoto(42)).toBe(false);
  });

  it('rechaza fotos demasiado pesadas', () => {
    const big = 'data:image/jpeg;base64,' + 'A'.repeat(MAX_PHOTO_DATA_URL);
    expect(isValidProductPhoto(big)).toBe(false);
  });
});

describe('centerSquare', () => {
  it('recorta al centro el lado menor', () => {
    expect(centerSquare(400, 300)).toEqual({ sx: 50, sy: 0, side: 300 });
    expect(centerSquare(300, 500)).toEqual({ sx: 0, sy: 100, side: 300 });
  });
  it('rechaza tamaños inválidos', () => {
    expect(() => centerSquare(0, 10)).toThrow();
  });
});

describe('processProductPhoto', () => {
  it('rechaza archivos que no son imagen o demasiado pesados', async () => {
    await expect(processProductPhoto(new File(['x'], 'a.pdf', { type: 'application/pdf' }))).rejects.toThrow(/JPG/);
    const huge = new File([new Uint8Array(11 * 1024 * 1024)], 'a.jpg', { type: 'image/jpeg' });
    await expect(processProductPhoto(huge)).rejects.toThrow(/pesada/);
  });
});
