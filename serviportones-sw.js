/* Cambiar RELEASE en cada publicación que requiera actualizar la aplicación instalada. */
const RELEASE = '20261229-mobile-alert-actions-3';
const SCOPE = self.registration.scope;
const PREFIX = 'serviportones-shell:' + new URL(SCOPE).pathname + ':';
const CACHE = PREFIX + RELEASE;
const absolute = path => new URL(path, SCOPE).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const response = await fetch(absolute('pwa-shell-assets.json'), { cache: 'reload' });
    if (!response.ok) throw new Error('No se pudo leer la lista de recursos.');
    const paths = await response.json();
    const cache = await caches.open(CACHE);
    try {
      // Limitar solicitudes simultáneas durante la descarga de la versión nueva.
      for (let i = 0; i < paths.length; i += 12) {
        await cache.addAll(paths.slice(i, i + 12).map(path => new Request(absolute(path), { cache: 'reload' })));
      }
      const shell = await cache.match(absolute('index.html'));
      if (!shell || !(await shell.text()).includes('name="serviportones-release" content="' + RELEASE + '"')) {
        throw new Error('La versión del archivo principal aún no está disponible.');
      }
    } catch (error) {
      await caches.delete(CACHE);
      throw error;
    }
    // Una actualización queda en espera hasta que el usuario la acepte.
  })());
});

self.addEventListener('message', event => {
  if (event.data?.type === 'SP_APPLY_UPDATE') self.skipWaiting();
});

self.addEventListener('activate', event => {
  // No borrar datos, preferencias ni cachés de otras aplicaciones.
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  const scope = new URL(SCOPE);
  if (request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const isShell = request.mode === 'navigate' &&
    (url.pathname === scope.pathname || url.pathname === scope.pathname + 'index.html');
  const isAsset = url.pathname.startsWith(scope.pathname + 'assets/') ||
    url.pathname === scope.pathname + 'manifest.webmanifest';
  if (!isShell && !isAsset) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = isShell
      ? await cache.match(absolute('index.html'))
      : await cache.match(request, { ignoreSearch: true });
    return cached || fetch(request);
  })());
});
