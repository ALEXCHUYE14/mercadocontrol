import type { Metadata } from 'next';
import { LoginForm } from '@/components/auth/LoginForm';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Ingresar' };

/**
 * Marca: recorte de la bolsa del logo tomado de /img/portada.jpg (1408×768).
 * Se usa la misma imagen que el Service Worker ya guarda, así funciona sin internet.
 * La bolsa ocupa ~x 520-890 / y 110-500 en la imagen original.
 */
function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn('block shrink-0 overflow-hidden rounded-[14px] bg-white ring-1 ring-black/5', className)}
      style={{
        backgroundImage: 'url(/img/portada.jpg)',
        backgroundRepeat: 'no-repeat',
        backgroundSize: '380% auto',
        backgroundPosition: '50% 32%',
      }}
    />
  );
}

/** Líneas del ticket de muestra: producto, cantidad, importe y estado de frescura. */
const TICKET_LINES = [
  { name: 'Palta fuerte', qty: '2 kg', amount: '16.00', tone: 'bg-semaforo-verde' },
  { name: 'Tomate italiano', qty: '3 kg', amount: '10.50', tone: 'bg-semaforo-verde' },
  { name: 'Plátano de isla', qty: '1 mano', amount: '6.00', tone: 'bg-semaforo-amarillo' },
  { name: 'Fresa', qty: '1 kg', amount: '9.00', tone: 'bg-semaforo-rojo' },
];

const FRESHNESS = [
  { tone: 'bg-semaforo-verde', label: 'Fresco' },
  { tone: 'bg-semaforo-amarillo', label: 'Vender pronto' },
  { tone: 'bg-semaforo-rojo', label: 'Rematar hoy' },
];

function SampleTicket() {
  return (
    <figure
      aria-label="Ejemplo de ticket de venta con el estado de frescura de cada producto"
      className="relative w-[300px] -rotate-[2.5deg] rounded-t-md bg-[#FCFCF9] px-6 pb-7 pt-6 text-[#1B2A24] shadow-[0_30px_60px_-20px_rgb(0_0_0/0.55)]"
    >
      <div className="text-center">
        <p className="text-[15px] font-extrabold">Frutas Doña María</p>
        <p className="mt-0.5 text-xs text-[#5B6B64]">Puesto 48 · Mercado Central</p>
      </div>

      <div className="my-4 border-t border-dashed border-[#1B2A24]/25" />

      <ul className="space-y-2.5 text-[13px]">
        {TICKET_LINES.map((l) => (
          <li key={l.name} className="flex items-center gap-2.5">
            <span className={cn('h-2 w-2 shrink-0 rounded-full', l.tone)} />
            <span className="min-w-0 flex-1 truncate font-medium">{l.name}</span>
            <span className="text-[#5B6B64]">{l.qty}</span>
            <span className="tabular w-12 text-right font-semibold">{l.amount}</span>
          </li>
        ))}
      </ul>

      <div className="my-4 border-t border-dashed border-[#1B2A24]/25" />

      <div className="flex items-baseline justify-between">
        <span className="text-sm font-semibold">Total</span>
        <span className="tabular text-xl font-extrabold">S/ 41.50</span>
      </div>
      <p className="mt-1 text-right text-xs text-[#5B6B64]">Pagado con Yape</p>

      {/* Borde dentado del papel térmico */}
      <span
        aria-hidden
        className="absolute inset-x-0 -bottom-[7px] h-2"
        style={{
          background:
            'linear-gradient(-45deg, transparent 5px, #FCFCF9 0) 0 0 / 10px 10px repeat-x, linear-gradient(45deg, transparent 5px, #FCFCF9 0) 0 0 / 10px 10px repeat-x',
        }}
      />
    </figure>
  );
}

export default function LoginPage() {
  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* Panel de marca (solo escritorio) */}
      <section className="relative hidden overflow-hidden bg-[#063B2E] text-white lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-14">
        {/*
          Foto de fondo: puesto de frutas. <img> a propósito (archivo estático de /public que el
          Service Worker guarda en caché para uso sin internet). Es decorativa: alt vacío.
        */}
        <img
          src="/img/mercado-fondo.jpg"
          alt=""
          aria-hidden
          width={736}
          height={1209}
          loading="eager"
          decoding="async"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[center_60%]"
        />
        {/* Velo verde: mantiene la identidad de marca y garantiza contraste del texto blanco */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgb(6_59_46/0.92)_0%,rgb(6_59_46/0.78)_45%,rgb(6_59_46/0.55)_75%,rgb(6_59_46/0.9)_100%)]"
        />

        <div className="relative flex items-center gap-3">
          <BrandMark className="h-11 w-11" />
          <span className="text-lg font-extrabold tracking-tight">MercadoControl</span>
        </div>

        <div className="relative max-w-[28rem]">
          <h2 className="text-[2.5rem] font-extrabold leading-[1.08] tracking-[-0.02em] xl:text-[2.85rem]">
            Tu puesto en orden, desde la primera venta del día.
          </h2>
          <p className="mt-5 max-w-sm text-[17px] leading-relaxed text-emerald-50/75">
            Registra ventas, cobra con Yape o Plin y sabe qué producto rematar antes de que se pierda. Sigue
            funcionando aunque se caiga el internet.
          </p>
        </div>

        {/* El ticket solo aparece si hay alto suficiente, para no apretar el titular */}
        <div className="relative hidden justify-end pr-2 [@media(min-height:820px)]:flex">
          <SampleTicket />
        </div>

        <ul className="relative flex flex-wrap gap-x-6 gap-y-2 text-sm text-emerald-50/80">
          {FRESHNESS.map((f) => (
            <li key={f.label} className="flex items-center gap-2">
              <span className={cn('h-2.5 w-2.5 rounded-full ring-2 ring-white/15', f.tone)} />
              {f.label}
            </li>
          ))}
        </ul>
      </section>

      {/* Formulario */}
      <section className="relative flex flex-col px-5 pb-8 pt-5 sm:px-8 lg:px-12 lg:py-10">
        <div className="flex items-center justify-between">
          {/* Marca compacta en móvil (en escritorio la lleva el panel) */}
          <div className="flex items-center gap-2.5 lg:invisible">
            <BrandMark className="h-10 w-10" />
            <span className="text-base font-extrabold tracking-tight">MercadoControl</span>
          </div>
          <ThemeToggle />
        </div>

        <div className="flex flex-1 items-start justify-center pt-10 sm:items-center sm:pt-0">
          <div className="w-full max-w-[400px] py-6">
            <LoginForm />
          </div>
        </div>
      </section>
    </main>
  );
}
