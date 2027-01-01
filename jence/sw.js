// Deixa o Jence abrir sem internet. Busca sempre a versão nova; sem rede, usa a cópia guardada.
// Guarda só os arquivos do app, nunca o que ela anotou.
const CACHE = 'jence';
const ARQUIVOS = ['./', 'estilo.css', 'manifest.webmanifest', 'fontes/fredoka.woff2', 'fontes/nunito.woff2',
  'marca/icone-180.png', 'marca/icone-192.png',
  ...['app', 'telas', 'anotar', 'calculos', 'bolsa', 'armazem', 'exemplo', 'formato', 'html'].map(f => `js/${f}.js`)];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS.map(f => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(CACHE).then(async cache => {
    try {
      const resposta = await fetch(e.request.url, { cache: 'no-cache' });
      if (resposta.ok) await cache.put(e.request, resposta.clone());
      return resposta;
    } catch (erro) {
      const copia = await cache.match(e.request, { ignoreSearch: true });
      if (copia) return copia;
      throw erro;
    }
  }));
});
