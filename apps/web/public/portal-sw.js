/* global self, caches, fetch, Response, URL */

const CACHE_NAME = 'snapprint-portal-static-v1';

const PUBLIC_ICON_PATHS = new Set([
  '/favicon.ico',
  '/favicon.png',
  '/icon.png',
  '/apple-icon.png',
  '/portal.webmanifest',
]);

function isCacheablePublicAsset(url) {
  if (url.origin !== self.location.origin) return false;
  if (url.pathname.startsWith('/_next/static/')) return true;
  if (url.pathname.startsWith('/favicon/')) return true;
  if (url.pathname.startsWith('/brand/')) return true;
  return PUBLIC_ICON_PATHS.has(url.pathname);
}

function buildOfflineHtmlResponse() {
  const html = [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />',
    '<title>SnapPrint Shop Portal — Offline</title>',
    '<style>',
    'body{margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:24px;font-family:system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;}',
    '.card{max-width:380px;width:100%;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:24px;text-align:center;box-shadow:0 8px 24px rgba(15,23,42,.08);}',
    'h1{margin:0 0 8px;font-size:18px;font-weight:700;}',
    'p{margin:0 0 18px;font-size:14px;line-height:1.5;color:#475569;}',
    'button{min-height:44px;padding:10px 18px;border:none;border-radius:10px;background:#0284c7;color:#fff;font-size:14px;font-weight:700;cursor:pointer;}',
    '</style>',
    '</head>',
    '<body>',
    '<main class="card">',
    '<h1>You are offline</h1>',
    '<p>SnapPrint Shop Portal requires an active internet connection for orders, counter payments, and printing.</p>',
    '<button type="button" onclick="window.location.reload()">Retry Connection</button>',
    '</main>',
    '</body>',
    '</html>',
  ].join('');
  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('snapprint-portal-static-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate' && url.pathname.startsWith('/portal')) {
    event.respondWith(fetch(request).catch(() => buildOfflineHtmlResponse()));
    return;
  }

  if (!isCacheablePublicAsset(url)) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response && response.ok && response.type === 'basic') {
          const copy = response.clone();
          void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});
