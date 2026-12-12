// Service worker do Xilo Lib: deixa o app abrir sem internet.
// - Página (index.html), estilos (css/) e módulos do app (js/): rede primeiro, cópia guardada se estiver offline
//   (assim atualizações chegam na hora e a página nunca roda com módulos de outra versão).
// - Ícones e manifest: cache primeiro.
// - Bibliotecas externas com versão fixa (Firebase SDK, fontes, ZXing, QR): cache primeiro.
// Os dados não passam por aqui: o Firestore guarda os próprios dados no aparelho.
// Ao mudar ícones ou a lista abaixo, troque a versão para descartar o cache antigo.
const V = 'xilo-v29';
const SHELL = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/i18n.js', 'manifest.webmanifest', 'favicon.ico', 'favicon-32.png', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-192.png', 'icon-maskable-512.png', 'icon.svg', 'js/books/isbn.js', 'js/books/text.js', 'js/books/http.js', 'js/books/normalizer.js', 'js/books/search.js', 'js/books/providers/openlibrary.js', 'js/books/providers/brasilapi.js', 'js/books/providers/googlebooks.js', 'js/books/catalog.js', 'js/books/duplicates.js', 'js/books/providers/wikidata.js', 'js/books/lists.js', 'js/account.js', 'js/books/genres.js', 'js/links.js', 'js/safety.js', 'js/version.js', 'js/photo.js', 'js/cropper.js'];
const CDN = /^https:\/\/(www\.gstatic\.com\/firebasejs\/|fonts\.googleapis\.com\/|fonts\.gstatic\.com\/|cdn\.jsdelivr\.net\/npm\/)/;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const put = (req, res) => { const c = res.clone(); caches.open(V).then(x => x.put(req, c)); return res; };

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);

  if (u.origin === location.origin) {
    if (u.pathname.startsWith('/__/')) return; // rotas reservadas do Firebase (login)
    if (r.mode === 'navigate' || u.pathname.endsWith('/index.html')) {
      e.respondWith(
        fetch(r).then(res => (res.ok ? put('index.html', res) : res))
          .catch(() => caches.match('index.html'))
      );
      return;
    }
    if (u.pathname.startsWith('/js/') || u.pathname.startsWith('/css/')) {
      e.respondWith(fetch(r).then(res => (res.ok ? put(r, res) : res)).catch(() => caches.match(r)));
      return;
    }
    e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => (res.ok ? put(r, res) : res))));
    return;
  }

  if (CDN.test(r.url)) {
    e.respondWith(
      caches.match(r).then(m => m || fetch(r).then(res => (res.ok || res.type === 'opaque' ? put(r, res) : res)))
    );
  }
});
