// Service worker do Clyps: deixa o app instalável e abre rápido.
// Nunca guarda nada de /api (login, vídeos, cortes): isso sempre vem do servidor.
const VERSION = 'clyps-v1';
const SHELL = ['/', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  // Páginas: tenta a rede (versão nova depois de cada deploy); sem internet, abre a última guardada.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && res.headers.get('content-type')?.includes('text/html')) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put('/', copy));
          }
          return res;
        })
        .catch(() => caches.match('/').then((r) => r || offlinePage())),
    );
    return;
  }

  // Arquivos do build (/assets têm nome com hash) e ícones: do cache, senão da rede.
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(VERSION).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
  }
});

function offlinePage() {
  return new Response(
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>Clyps</title><body style="font-family:Arial,sans-serif;background:#f5f8fd;color:#17233a;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center">' +
      '<div><h1 style="font-size:28px">Sem conexão</h1><p>O Clyps precisa de internet para fazer os cortes.<br>Confira a conexão e tente de novo.</p>' +
      '<button onclick="location.reload()" style="background:#2463eb;color:#fff;border:0;border-radius:999px;padding:12px 22px;font-weight:700">Tentar de novo</button></div>',
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  );
}
