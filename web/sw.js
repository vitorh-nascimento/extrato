// Rede primeiro, cache só quando offline: atualização chega sem trocar versão.
const CACHE = 'extrato';
const ARQUIVOS = ['./', 'styles.css', 'app.js', 'ui.js', 'dados.js', 'logic.js', 'folhetos.js', 'radar.js', 'sync.js', 'firebase-config.js', 'manifest.webmanifest', 'icon.svg', 'privacidade.html'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS)));
});

// Endereço com busca pode trazer texto compartilhado do WhatsApp (share_target): não fica no cache.
// Versões antigas guardavam; aqui eles saem.
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    for (const r of await c.keys()) if (new URL(r.url).search) await c.delete(r);
  }));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // /__/ são as páginas de login do Firebase: nunca do cache.
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/__/') || url.pathname.startsWith('/api/')) return;
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        if (r.ok && !url.search) {
          const copia = r.clone();
          e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copia)));
        }
        return r;
      })
      .catch(async () => (await caches.match(e.request)) ?? Response.error()),
  );
});
