// Faz o app abrir sem internet: guarda uma cópia dos ARQUIVOS DO APP (nunca dos seus dados).
// Ao abrir, usa a cópia e busca a versão nova por trás; ela aparece na próxima abertura.
const CACHE = 'milt-finance';
const ARQUIVOS = ['./', 'index.html', 'estilo.css', 'manifest.webmanifest', 'fontes/outfit.woff2',
  ...['simbolo.png', 'nome-branco.png', 'icone-180.png', 'icone-192.png', 'casa.svg', 'barras.svg',
    'carteira.svg', 'engrenagem.svg', 'sino.svg'].map(f => `marca/${f}`),
  ...['app', 'tema', 'html', 'formato', 'modelo', 'categorizador', 'importador', 'leitorPdf', 'calculos',
    'cofre', 'pluggy', 'sincronizador', 'telas/bancos', 'telas/entrada', 'telas/mes', 'telas/transacoes', 'telas/importar', 'telas/contas',
    'telas/simular', 'telas/ajustes'].map(f => `js/${f}.js`),
  'bibliotecas/pdfjs/pdf.min.mjs', 'bibliotecas/pdfjs/pdf.worker.min.mjs'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS.map(f => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(CACHE).then(async cache => {
    const guardado = await cache.match(e.request, { ignoreSearch: true });
    const daRede = fetch(e.request.url, { cache: 'no-cache' }).then(resposta => {
      if (resposta.ok) cache.put(e.request, resposta.clone());
      return resposta;
    });
    if (!guardado) return daRede;
    e.waitUntil(daRede.catch(() => {})); // sem internet: segue com a cópia
    return guardado;
  }));
});
