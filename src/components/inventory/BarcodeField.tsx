'use client';

import { useState } from 'react';
import { ScanLine } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { BarcodeScannerSheet, useCanScanBarcodes } from '@/components/inventory/BarcodeScanner';
import { parseBarcodeInput } from '@/lib/logic/barcode';

/** Código de barras (opcional): escrito, leído con lector USB o escaneado con la cámara. */
export function BarcodeField({ value, onChange, id }: { value: string; onChange: (v: string) => void; id: string }) {
  const [scanning, setScanning] = useState(false);
  const scanSupported = useCanScanBarcodes();
  const parsed = parseBarcodeInput(value);

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-muted-foreground">
        Código de barras (opcional)
      </label>
      <div className="flex gap-2">
        <Input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          // Los lectores USB "teclean" el código y envían Enter: no debe enviar el formulario
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault();
          }}
          inputMode="numeric"
          autoComplete="off"
          maxLength={64}
          placeholder="Ej. 7751234567890"
          aria-invalid={!parsed.ok}
          className="flex-1"
        />
        {scanSupported && (
          <button
            type="button"
            onClick={() => setScanning(true)}
            aria-label="Escanear con la cámara"
            className="flex min-h-touch w-14 shrink-0 items-center justify-center rounded-xl border-2 border-input text-muted-foreground hover:border-fresco hover:text-fresco"
          >
            <ScanLine className="h-6 w-6" />
          </button>
        )}
      </div>
      {!parsed.ok ? (
        <p role="alert" className="mt-1 text-xs font-semibold text-alerta">{parsed.error}</p>
      ) : (
        <p className="mt-1 text-xs text-muted-foreground">Para abarrotes y productos envasados: al vender, escanéalo y se agrega solo.</p>
      )}
      <BarcodeScannerSheet
        open={scanning}
        onClose={() => setScanning(false)}
        onDetected={(code) => {
          onChange(code);
          setScanning(false);
        }}
      />
    </div>
  );
}
