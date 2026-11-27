'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ScanLine } from 'lucide-react';
import { Sheet } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cleanBarcode, isValidBarcode } from '@/lib/logic/barcode';

// API nativa del navegador (Chrome/Edge en Android, entre otros). No está en los tipos de TS.
interface DetectedBarcode {
  rawValue: string;
}
interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement): Promise<DetectedBarcode[]>;
}
interface BarcodeDetectorCtor {
  new (opts?: { formats?: string[] }): BarcodeDetectorLike;
  getSupportedFormats?: () => Promise<string[]>;
}

const WANTED_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'qr_code'];

function getDetectorCtor(): BarcodeDetectorCtor | null {
  if (typeof window === 'undefined') return null;
  const ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
  return ctor ?? null;
}

/** ¿Este dispositivo puede escanear con la cámara? */
export function canScanBarcodes(): boolean {
  return (
    !!getDetectorCtor() &&
    typeof navigator !== 'undefined' &&
    !!navigator.mediaDevices &&
    typeof navigator.mediaDevices.getUserMedia === 'function'
  );
}

const noopSubscribe = () => () => {};

/** Igual que canScanBarcodes(), pero seguro para el render (en el servidor siempre es false). */
export function useCanScanBarcodes(): boolean {
  return useSyncExternalStore(noopSubscribe, canScanBarcodes, () => false);
}

function cameraError(err: unknown): string {
  const name = err instanceof DOMException ? err.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Permite el acceso a la cámara en tu navegador para escanear.';
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No se encontró una cámara en este dispositivo.';
  if (name === 'NotReadableError') return 'La cámara está ocupada por otra app. Ciérrala e inténtalo de nuevo.';
  return 'No se pudo abrir la cámara. Escribe el código a mano.';
}

/**
 * Escáner de códigos de barras. Solo se monta abierto: al cerrarse detiene la cámara.
 * También acepta el código escrito a mano (o con un lector USB, que "teclea" el código).
 */
export function BarcodeScannerSheet({
  open,
  onClose,
  onDetected,
  title = 'Escanear código',
}: {
  open: boolean;
  onClose: () => void;
  onDetected: (code: string) => void;
  title?: string;
}) {
  if (!open) return null;
  return <ScannerBody onClose={onClose} onDetected={onDetected} title={title} />;
}

function ScannerBody({
  onClose,
  onDetected,
  title,
}: {
  onClose: () => void;
  onDetected: (code: string) => void;
  title: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const doneRef = useRef(false);
  const onDetectedRef = useRef(onDetected);
  useEffect(() => {
    onDetectedRef.current = onDetected;
  });
  const [status, setStatus] = useState<'starting' | 'scanning' | 'error' | 'unsupported'>(() =>
    canScanBarcodes() ? 'starting' : 'unsupported'
  );
  const [error, setError] = useState<string | null>(null);
  const [manual, setManual] = useState('');

  useEffect(() => {
    const Ctor = getDetectorCtor();
    if (!Ctor || !canScanBarcodes()) return;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    let cancelled = false;

    (async () => {
      try {
        const supported = (await Ctor.getSupportedFormats?.()) ?? WANTED_FORMATS;
        const formats = WANTED_FORMATS.filter((f) => supported.includes(f));
        const detector = new Ctor(formats.length ? { formats } : undefined);
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled) return;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play().catch(() => {});
        setStatus('scanning');

        let busy = false;
        timer = setInterval(async () => {
          if (busy || doneRef.current || video.readyState < 2) return;
          busy = true;
          try {
            const found = await detector.detect(video);
            const code = found.map((f) => cleanBarcode(f.rawValue)).find(isValidBarcode);
            if (code && !doneRef.current) {
              doneRef.current = true;
              navigator.vibrate?.(60);
              onDetectedRef.current(code);
            }
          } catch {
            /* un fotograma ilegible no es un error */
          } finally {
            busy = false;
          }
        }, 250);
      } catch (err) {
        if (!cancelled) {
          setStatus('error');
          setError(cameraError(err));
        }
      }
    })();

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop()); // apaga la cámara siempre
    };
  }, []);

  const submitManual = (e: React.FormEvent) => {
    e.preventDefault();
    const code = cleanBarcode(manual);
    if (!isValidBarcode(code)) {
      setError('Código inválido: usa solo letras y números (3 a 64).');
      return;
    }
    doneRef.current = true;
    onDetected(code);
  };

  return (
    <Sheet open onClose={onClose} title={title}>
      <div className="space-y-4">
        {status !== 'unsupported' && status !== 'error' && (
          <div className="relative overflow-hidden rounded-2xl bg-black">
            <video ref={videoRef} playsInline muted className="aspect-[4/3] w-full object-cover" />
            <div aria-hidden className="pointer-events-none absolute inset-x-8 top-1/2 h-0.5 -translate-y-1/2 bg-alerta/80 shadow-[0_0_12px_rgb(239_68_68)]" />
            <p className="absolute inset-x-0 bottom-2 text-center text-sm font-semibold text-white/90">
              {status === 'starting' ? 'Abriendo cámara…' : 'Apunta al código de barras'}
            </p>
          </div>
        )}
        {status === 'unsupported' && (
          <p className="rounded-xl bg-secondary/70 px-3 py-2 text-sm text-muted-foreground">
            Este navegador no puede leer códigos con la cámara. Escríbelo abajo o usa un lector USB/Bluetooth.
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-xl bg-alerta/10 px-3 py-2 text-sm font-semibold text-alerta">
            {error}
          </p>
        )}

        <form onSubmit={submitManual} className="flex gap-2">
          <Input
            aria-label="Código de barras"
            inputMode="numeric"
            autoComplete="off"
            value={manual}
            onChange={(e) => setManual(e.target.value)}
            placeholder="Escribe el código"
            maxLength={64}
            className="flex-1"
          />
          <Button type="submit" disabled={!manual.trim()}>
            <ScanLine className="h-5 w-5" /> Usar
          </Button>
        </form>
      </div>
    </Sheet>
  );
}
