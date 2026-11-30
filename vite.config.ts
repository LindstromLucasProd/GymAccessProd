import type { IncomingMessage, ServerResponse } from 'node:http';
import { createServer, defineConfig, loadEnv, type Plugin, type ViteDevServer } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * Vite no corre las funciones de la carpeta api/ (eso lo hace Vercel). Este plugin atiende /api/asistente y /api/personal
 * con las mismas funciones, en `dev` y también en `preview` (el build instalable como PWA), leyendo las variables de
 * .env.local (ANTHROPIC_API_KEY, SUPABASE_SERVICE_ROLE_KEY y las del asistente van sin el prefijo VITE_: nunca llegan al navegador).
 */
type Middlewares = { use: (ruta: string, fn: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => void };

function atenderApi(middlewares: Middlewares, cargar: (archivo: string) => Promise<Record<string, unknown>>) {
  // Solo estas funciones (los nombres no salen de la URL: nada de cargar archivos arbitrarios).
  const FUNCIONES: Record<string, string> = { asistente: '/api/asistente.ts', personal: '/api/personal.ts' };
  middlewares.use('/api', async (req, res, next) => {
    const archivo = FUNCIONES[(req.url ?? '').replace(/^\//, '').split(/[?#/]/)[0]];
    if (!archivo) return next();
    try {
      const trozos: Buffer[] = [];
      for await (const t of req) trozos.push(t as Buffer);
      const metodo = req.method ?? 'GET';
      const request = new Request(`http://localhost${(req as { originalUrl?: string }).originalUrl ?? '/api'}`, {
        method: metodo,
        headers: { 'content-type': String(req.headers['content-type'] ?? ''), authorization: String(req.headers.authorization ?? '') },
        body: metodo === 'GET' || metodo === 'HEAD' ? undefined : Buffer.concat(trozos),
      });
      const mod = await cargar(archivo);
      const r = await (mod.default as { fetch: (r: Request) => Promise<Response> }).fetch(request);
      res.statusCode = r.status;
      r.headers.forEach((v, k) => res.setHeader(k, v));
      res.end(Buffer.from(await r.arrayBuffer()));
    } catch (e) {
      res.statusCode = 500;
      res.setHeader('content-type', 'application/json');
      console.error(e);
      res.end(JSON.stringify({ error: 'servidor', mensaje: 'Error en la función local (ver la consola de Vite).' }));
    }
  });
}

function cargarEnv(mode: string) {
  for (const [k, v] of Object.entries(loadEnv(mode, process.cwd(), ''))) if (process.env[k] === undefined) process.env[k] = v;
}

function apiLocal(): Plugin {
  return {
    name: 'api-local',
    configureServer(server) {
      cargarEnv(server.config.mode);
      atenderApi(server.middlewares, (archivo) => server.ssrLoadModule(archivo));
    },
    configurePreviewServer(server) {
      cargarEnv(server.config.mode);
      // En preview no hay compilador de TypeScript: se levanta uno de Vite sin plugins, solo para cargar api/*.ts.
      let vite: Promise<ViteDevServer> | null = null;
      const cargar = async (archivo: string) => {
        vite ??= createServer({
          configFile: false,
          root: process.cwd(),
          logLevel: 'error',
          server: { middlewareMode: true, hmr: false, ws: false },
          appType: 'custom',
        });
        return (await vite).ssrLoadModule(archivo);
      };
      server.httpServer?.once('close', () => void vite?.then((v) => v.close()));
      atenderApi(server.middlewares, cargar);
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    apiLocal(),
    // App instalable (PWA). El service worker solo existe en el build: probar con `build` + `preview`.
    VitePWA({
      // Una versión nueva no se aplica sola: la app muestra "Actualizar" (ver PwaUpdate.tsx).
      registerType: 'prompt',
      includeAssets: ['favicon.png', 'favicon-32.png', 'apple-touch-icon.png'],
      manifest: {
        id: '/',
        name: 'GymAccess',
        short_name: 'GymAccess',
        description: 'Tu cuota, tu rutina y tu historial de entrenamientos.',
        lang: 'es-AR',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#0B0B0B',
        theme_color: '#0B0B0B',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Cualquier ruta (/historial, /admin, /puerta…) abre la app aunque no haya conexión.
        navigateFallback: '/index.html',
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // Las pantallas de carga de iPhone las usa iOS solo al instalar: no se precargan en todos los celulares.
        // ExcelJS (~1 MB) lo usa solo el administrador al descargar un informe: no se precarga en los celulares de los alumnos.
        globIgnores: ['splash/**', 'assets/exceljs*'],
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          // Fotos de las máquinas: nombre único por foto (nunca cambia), así que se guardan para verse rápido y sin conexión.
          // Es lo único de Supabase que se guarda: no tienen datos de nadie.
          {
            urlPattern: ({ url }) =>
              url.hostname.endsWith('.supabase.co') && url.pathname.startsWith('/storage/v1/object/public/ejercicios/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'fotos-ejercicios',
              expiration: { maxEntries: 150, maxAgeSeconds: 60 * 60 * 24 * 60 },
              cacheableResponse: { statuses: [200] },
            },
          },
          // Logos del gimnasio: cada logo tiene nombre único (nunca se pisa), así que no hay forma de ver uno viejo.
          {
            urlPattern: ({ url }) => url.hostname.endsWith('.supabase.co') && url.pathname.startsWith('/storage/v1/object/public/marca/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'logos-marca',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [200] },
            },
          },
          // Datos (Supabase): SIEMPRE por red. Nunca mostrar una cuota o una rutina vieja guardada en caché.
          { urlPattern: ({ url }) => url.hostname.endsWith('.supabase.co'), handler: 'NetworkOnly' },
          // Tipografías de Google: se guardan para que la app se vea bien sin conexión.
          {
            urlPattern: ({ url }) => url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'fuentes', expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 } },
          },
        ],
      },
    }),
  ],
  // `vite preview` publicado con `tailscale serve` (HTTPS en *.ts.net) para instalar la PWA desde el celular.
  preview: { allowedHosts: ['.ts.net'] },
});
