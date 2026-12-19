import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bigCover, coverKey, isbnCover, sheetHTML, storyData, STYLES, wrapLines } from '../public/js/story.js';
import { bigCover as bigCoverFn, coverPath, coverUrlOk, fetchCover, MAX_BYTES, storyUrl, isbnCovers, googleSmall, isGooglePlaceholder, googleIsbnApi, googleIsbnCover } from '../functions/cover.js';

const tr = (s, v = {}) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const len = s => s.length; // "largura" = número de letras

test('quebra de linhas: cabe, quebra e corta com reticências', () => {
  assert.deepEqual(wrapLines(len, 'Dom Casmurro', 20, 2), ['Dom Casmurro']);
  assert.deepEqual(wrapLines(len, 'O Senhor dos Anéis', 10, 2), ['O Senhor', 'dos Anéis']);
  const l = wrapLines(len, 'um livro com um título bem comprido para testar', 12, 2);
  assert.equal(l.length, 2);
  assert.ok(l[1].endsWith('…') && l.every(x => x.length <= 12), JSON.stringify(l));
  assert.deepEqual(wrapLines(len, 'Supercalifragilístico', 8, 1), ['Superca…']);
  assert.deepEqual(wrapLines(len, '', 10, 2), []);
});

test('capa grande da Open Library; as outras ficam como estão', () => {
  assert.equal(bigCover('https://covers.openlibrary.org/b/id/647501-M.jpg'), 'https://covers.openlibrary.org/b/id/647501-L.jpg');
  assert.equal(bigCover('https://covers.openlibrary.org/b/isbn/9788535911664-S.jpg'), 'https://covers.openlibrary.org/b/isbn/9788535911664-L.jpg');
  assert.equal(bigCover('http://books.google.com/books/content?id=x&printsec=frontcover&img=1&zoom=1&edge=curl&source=gbs_api'),
    'https://books.google.com/books/content?id=x&printsec=frontcover&img=1&source=gbs_api&fife=w800');
  const w = 'https://upload.wikimedia.org/a.jpg';
  assert.equal(bigCover(w), w);
  assert.equal(bigCover(undefined), '');
});

test('textos da imagem e a fita de cada status', () => {
  const base = { title: 'Uzumaki', author: 'Junji Itō', rating: 4, fmts: ['p'], cover: '' };
  const lido = storyData({ ...base, status: 'read', reads: [{ s: '2026-11-01', f: '2026-12-03' }] }, { name: 'Ana', lang: 'pt', tr });
  assert.equal(lido.status, 'Lido em dezembro de 2026');
  assert.equal(lido.who, 'Ana leu');
  assert.equal(lido.kind, 'read');
  assert.equal(lido.on, 'NO');
  // Leitura antiga só com o ano, e releitura (vale a última terminada)
  assert.equal(storyData({ ...base, status: 'read', reads: [{ s: '', f: '2019' }] }, { name: 'Ana', lang: 'pt', tr }).status, 'Lido em 2019');
  assert.equal(storyData({ ...base, status: 'read', reads: [] }, { name: 'Ana', lang: 'pt', tr }).status, 'Lido');
  const lendo = storyData({ ...base, status: 'reading', page: 120, pages: 471, reads: [{ s: '2026-12-01', f: '' }] }, { name: 'Ana', lang: 'pt', tr });
  assert.equal(lendo.status, 'Lendo · página 120 de 471');
  assert.equal(lendo.who, 'Ana está lendo');
  assert.equal(lendo.kind, 'reading');
  const quero = storyData({ ...base, status: 'want', reads: [] }, { name: 'Ana', lang: 'pt', tr });
  assert.deepEqual([quero.status, quero.who, quero.kind], ['Quero ler', 'Ana quer ler', 'want']);
  const abandonado = storyData({ ...base, status: 'dropped', reads: [{ s: '', f: '', x: '2026-02-01' }] }, { name: 'Ana', lang: 'pt', tr });
  assert.deepEqual([abandonado.status, abandonado.who, abandonado.kind], ['Abandonado', 'Ana abandonou', '']);
  // Sem nome: sem a linha de cima; status desconhecido: sem fita
  assert.equal(storyData({ ...base, status: 'read' }, { name: '', lang: 'pt', tr }).who, '');
  assert.equal(storyData({ ...base, status: 'x' }, { name: 'Ana', lang: 'pt', tr }).kind, '');
  // Mês no idioma do app
  assert.equal(storyData({ ...base, status: 'read', reads: [{ f: '2026-03-10' }] }, { name: 'Ana', lang: 'en', tr }).status, 'Lido em March 2026');
});

test('janela: quatro estilos, o escolhido marcado, link só quando pedido', () => {
  const esc = s => String(s).replace(/[&<>"]/g, '');
  const h = sheetHTML({ style: 'revista', url: 'blob:x', alt: 'Uzumaki', tr, canShare: true, esc, link: true });
  assert.equal(STYLES.length, 4);
  assert.equal((h.match(/data-a="ststyle"/g) || []).length, 4);
  assert.match(h, /data-v="revista" role="radio" aria-checked="true"/);
  assert.match(h, /data-a="stlink"/);
  assert.match(h, /<img src="blob:x" alt="Uzumaki">/);
  const w = sheetHTML({ style: 'card', url: '', alt: '', tr, canShare: false, esc, link: false });
  assert.match(w, /Montando a imagem…/);
  assert.match(w, /data-a="stshare" disabled>Baixar imagem/);
  assert.doesNotMatch(w, /stlink/);
});

test('function de capas: só hosts de capa, por https', () => {
  assert.ok(coverUrlOk('https://books.google.com/books/content?id=x&printsec=frontcover&img=1&zoom=1'));
  assert.ok(coverUrlOk('http://books.google.com/books/content?id=x')); // a API do Google ainda manda http
  assert.ok(coverUrlOk('https://covers.openlibrary.org/b/id/1-L.jpg'));
  assert.ok(coverUrlOk('https://ia800603.us.archive.org/view_archive.php?x=1'));
  assert.ok(coverUrlOk('https://lh3.googleusercontent.com/abc'));
  for (const u of ['http://covers.openlibrary.org/b/id/1-L.jpg', 'https://exemplo.com/a.jpg', 'https://169.254.169.254/', 'https://metadata.google.internal/',
    'https://books.google.com.evil.com/x', 'https://user:pw@books.google.com/x', 'https://books.google.com:8443/x', 'javascript:alert(1)', '', null])
    assert.equal(coverUrlOk(u), false, String(u));
});

const res = (status, headers = {}, body = '') => ({
  status, ok: status >= 200 && status < 300, headers: { get: k => headers[k.toLowerCase()] ?? null },
  arrayBuffer: async () => new TextEncoder().encode(body).buffer,
});

test('function de capas: segue redirecionamento só para hosts da lista; só imagem', async () => {
  const seen = [];
  const ok = await fetchCover('http://books.google.com/books/content?id=x', async u => {
    seen.push(u);
    return u.includes('books.google.com') ? res(302, { location: 'https://books.googleusercontent.com/c?id=x' }) : res(200, { 'content-type': 'image/jpeg' }, 'JPEG');
  });
  assert.deepEqual(seen, ['https://books.google.com/books/content?id=x', 'https://books.googleusercontent.com/c?id=x']);
  assert.deepEqual(ok, { type: 'image/jpeg', data: Buffer.from('JPEG').toString('base64') });
  await assert.rejects(fetchCover('https://covers.openlibrary.org/b/id/1-L.jpg', async () => res(302, { location: 'https://exemplo.com/x.jpg' })), /host/);
  await assert.rejects(fetchCover('https://covers.openlibrary.org/b/id/1-L.jpg', async () => res(200, { 'content-type': 'text/html' }, '<html>')), /tipo/);
  await assert.rejects(fetchCover('https://covers.openlibrary.org/b/id/1-L.jpg', async () => res(200, { 'content-type': 'image/png', 'content-length': String(MAX_BYTES + 1) })), /grande/);
  await assert.rejects(fetchCover('https://covers.openlibrary.org/b/id/1-L.jpg', async () => res(404)), /status 404/);
  await assert.rejects(fetchCover('https://covers.openlibrary.org/b/id/1-L.jpg', async u => res(302, { location: u })), /redirecionamentos/);
});

test('app e servidor chegam ao mesmo caminho da cópia e à mesma capa grande', async () => {
  for (const u of ['https://covers.openlibrary.org/b/id/647501-M.jpg', 'https://books.google.com/books/content?id=Kok2EAAAQBAJ&printsec=frontcover&img=1&zoom=1&source=gbs_api', 'http://books.google.com/x', '']) {
    assert.equal(bigCover(u), bigCoverFn(u));
    assert.equal(await coverKey(bigCover(u)), coverPath(bigCoverFn(u)));
  }
  assert.match(await coverKey('x'), /^covers\/[0-9a-f]{40}$/);
});

test('isbnCover: capa grande da Open Library pelo ISBN-13, e o servidor aceita buscar', () => {
  const u = isbnCover('9786586047073');
  assert.equal(u, 'https://covers.openlibrary.org/b/isbn/9786586047073-L.jpg?default=false');
  assert.ok(coverUrlOk(u));
  assert.equal(isbnCover(''), '');
  assert.equal(isbnCover(undefined), '');
  assert.equal(isbnCover('123'), '');
});

test('storyUrl: o servidor copia o link grande (bigSrc) quando a capa é a cópia pequena dele', () => {
  const small = 'data:image/jpeg;base64,' + 'A'.repeat(40) + 'fimDaCapaPequena0123456789abcdef';
  const amz = 'https://m.media-amazon.com/images/P/8568846350.01.LZZZZZZZ.jpg';
  assert.equal(storyUrl({ cover: small, bigSrc: amz, bigFp: small.slice(-32) }), amz);
  assert.ok(coverUrlOk(amz));
  // capa trocada depois: o bigSrc antigo não vale mais
  assert.equal(storyUrl({ cover: 'https://covers.openlibrary.org/b/id/1-M.jpg', bigSrc: amz, bigFp: small.slice(-32) }), 'https://covers.openlibrary.org/b/id/1-L.jpg');
  assert.equal(storyUrl({ cover: small }), small);
  assert.equal(coverUrlOk(storyUrl({ cover: small })), false);
  assert.equal(storyUrl(undefined), '');
});

test('isbnCovers: Open Library e Amazon pelo ISBN, hosts que o servidor aceita', () => {
  const L = isbnCovers('9788535911664', '8535911669');
  assert.deepEqual(L, ['https://covers.openlibrary.org/b/isbn/9788535911664-L.jpg?default=false', 'https://m.media-amazon.com/images/P/8535911669.01.LZZZZZZZ.jpg']);
  assert.ok(L.every(coverUrlOk));
  assert.deepEqual(isbnCovers('9798535911664', ''), ['https://covers.openlibrary.org/b/isbn/9798535911664-L.jpg?default=false']);
  assert.deepEqual(isbnCovers(''), []);
  assert.deepEqual(isbnCovers(undefined), []);
});

test('googleIsbnCover: capa grande do Google Livros na busca pelo ISBN (botão do admin)', () => {
  assert.equal(googleIsbnApi('9788535911664'), 'https://www.googleapis.com/books/v1/volumes?q=isbn:9788535911664&maxResults=1');
  const u = googleIsbnCover({ items: [{ volumeInfo: {} }, { volumeInfo: { imageLinks: { smallThumbnail: 'http://books.google.com/books/content?id=a&zoom=5', thumbnail: 'http://books.google.com/books/content?id=a&printsec=frontcover&img=1&zoom=1&edge=curl&source=gbs_api' } } }] });
  assert.equal(u, 'https://books.google.com/books/content?id=a&printsec=frontcover&img=1&source=gbs_api&fife=w800');
  assert.ok(coverUrlOk(u));
  assert.equal(googleIsbnCover({ items: [{ volumeInfo: { imageLinks: { thumbnail: 'https://exemplo.com/capa.jpg' } } }] }), '');
  assert.equal(googleIsbnCover({ totalItems: 0 }), '');
  assert.equal(googleIsbnCover(null), '');
});

test('coverUrlOk: Skeelo e miniaturas do Google (gstatic) entram na lista; outros gstatic não', () => {
  assert.ok(coverUrlOk('https://static.skeelo.com/capas/livro.jpg'));
  assert.ok(coverUrlOk('https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9Gc'));
  assert.equal(coverUrlOk('https://www.gstatic.com/x.jpg'), false);
  assert.equal(coverUrlOk('https://evil.skeelo.com.example.com/x.jpg'), false);
});

test('Google: o PNG "image not available" não é capa, e a miniatura (zoom=1) é o plano B', async () => {
  const g = 'https://books.google.com/books/content?id=x&printsec=frontcover&img=1&source=gbs_api&fife=w800';
  assert.ok(isGooglePlaceholder(g, 'image/png'));
  assert.equal(isGooglePlaceholder(g, 'image/jpeg'), false);
  assert.equal(isGooglePlaceholder('https://covers.openlibrary.org/b/id/1-L.jpg', 'image/png'), false);
  const res = (status, h = {}, body = '') => new Response(body, { status, headers: h });
  await assert.rejects(fetchCover(g, async () => res(200, { 'content-type': 'image/png' }, 'PNG')), /sem capa/);
  assert.equal(googleSmall(g), 'https://books.google.com/books/content?id=x&printsec=frontcover&img=1&source=gbs_api&zoom=1');
  assert.equal(googleSmall('http://books.google.com/books/content?id=y&zoom=1&edge=curl'), 'https://books.google.com/books/content?id=y&zoom=1');
  assert.equal(googleSmall('https://covers.openlibrary.org/b/id/1-L.jpg'), '');
});
