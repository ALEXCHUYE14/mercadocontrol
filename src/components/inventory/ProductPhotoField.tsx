'use client';

import { useRef, useState } from 'react';
import { Camera, ImagePlus, Trash2 } from 'lucide-react';
import { isValidProductPhoto, processProductPhoto } from '@/lib/media/productPhoto';
import { cn } from '@/lib/utils';

/**
 * Foto opcional del producto. En el celular ofrece cámara o galería; en la PC, el
 * explorador de archivos. La imagen se procesa en el dispositivo (no se sube a terceros).
 */
export function ProductPhotoField({
  value,
  onChange,
  name,
}: {
  value: string | null;
  onChange: (dataUrl: string | null) => void;
  name: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const has = isValidProductPhoto(value);

  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // permite elegir la misma foto otra vez
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      onChange(await processProductPhoto(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo usar la foto');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <p className="mb-1.5 text-sm font-semibold text-muted-foreground">Foto (opcional)</p>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={busy}
          aria-label={has ? `Cambiar foto de ${name || 'producto'}` : `Tomar foto de ${name || 'producto'}`}
          className={cn(
            'relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 transition-colors active:scale-95',
            has ? 'border-border' : 'border-dashed border-input text-muted-foreground hover:border-fresco hover:text-fresco'
          )}
        >
          {has ? (
            <img src={value} alt="" className="h-full w-full object-cover" />
          ) : busy ? (
            <span className="h-6 w-6 animate-spin rounded-full border-[3px] border-fresco/25 border-t-fresco" />
          ) : (
            <Camera className="h-7 w-7" />
          )}
        </button>

        <div className="min-w-0 flex-1 space-y-1.5">
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={busy}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-sm font-bold text-emerald-700 hover:bg-fresco/10 dark:text-emerald-400"
          >
            <ImagePlus className="h-4 w-4" /> {busy ? 'Procesando…' : has ? 'Cambiar foto' : 'Tomar o elegir foto'}
          </button>
          {has && (
            <button
              type="button"
              onClick={() => onChange(null)}
              disabled={busy}
              className="ml-1 inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-sm font-semibold text-alerta hover:bg-alerta/10"
            >
              <Trash2 className="h-4 w-4" /> Quitar
            </button>
          )}
          {!has && !error && (
            <p className="px-3 text-xs text-muted-foreground">Ayuda a reconocer el producto de un vistazo.</p>
          )}
          {error && (
            <p role="alert" className="px-3 text-xs font-semibold text-alerta">
              {error}
            </p>
          )}
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        onChange={pick}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
      />
    </div>
  );
}
