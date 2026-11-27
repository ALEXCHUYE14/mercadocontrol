/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [
      {
        // Cabeceras de seguridad básicas para toda la app
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          // Micrófono (dictado por voz) y cámara (escanear códigos de barras) solo para esta
          // app: ningún sitio externo incrustado puede usarlos. Sin geolocalización.
          { key: 'Permissions-Policy', value: 'microphone=(self), camera=(self), geolocation=()' },
        ],
      },
      // Los headers permiten que el Service Worker controle todo el scope
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
    ];
  },
};

export default nextConfig;
