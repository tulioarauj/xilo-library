import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHttp } from '../public/js/books/http.js';
import { createBookSearch, looksLikeIsbn } from '../public/js/books/search.js';
import { mockFetch, FX } from './helpers.js';

const silent = () => {};
const LEG = ['isbn', 'title', 'author', 'pages', 'cover'];
const pick = (o, ks = LEG) => Object.fromEntries(ks.filter(k => k in o).map(k => [k, o[k]]));
const setup = (routes, opts = {}) => {
  const f = mockFetch(routes);
  return { f, s: createBookSearch({ http: createHttp({ fetch: f }), lang: 'pt', onError: silent, ...opts }) };
};
const ISBN_ROUTES = [
  [/openlibrary\.org\/isbn\//, { status: 200, body: FX.olEdition }],
  [/brasilapi\.com\.br/, { status: 200, body: FX.brasil }],
  [/openlibrary\.org\/search\.json.*q=isbn/, { status: 200, body: FX.olSearchIsbn }]
];

test('looksLikeIsbn reconhece ISBN-10, ISBN-13 e ignora texto', () => {
  assert.ok(looksLikeIsbn('85-8285-035-2'));
  assert.ok(looksLikeIsbn('978 85 8285 035 0'));
  assert.ok(!looksLikeIsbn('Dom Casmurro'));
  assert.ok(!looksLikeIsbn('12345'));
});

test('ISBN-13: junta as fontes como o app fazia (título da edição, autor da obra, páginas da edição, capa da edição)', async () => {
  const { s, f } = setup(ISBN_ROUTES);
  const r = (await s.external('978-85-8285-035-0')).map(x => pick(x));
  assert.deepEqual(r, [{ isbn: '9788582850350', title: 'Dom Casmurro: romance', author: 'Machado de Assis', pages: 256, cover: 'https://covers.openlibrary.org/b/id/8231856-M.jpg' }]);
  assert.ok(f.calls.some(u => u === 'https://openlibrary.org/isbn/9788582850350.json'));
  assert.ok(f.calls.some(u => u === 'https://brasilapi.com.br/api/isbn/v1/9788582850350'));
});

test('ISBN-10: consulta com o ISBN-10 e devolve o ISBN-13 equivalente', async () => {
  const { s, f } = setup(ISBN_ROUTES);
  const r = await s.external('8582850352');
  assert.equal(r[0].isbn, '9788582850350');
  assert.equal(r[0].title, 'Dom Casmurro: romance');
  assert.ok(f.calls.includes('https://openlibrary.org/isbn/8582850352.json'));
});

test('ISBN em mais de uma fonte: modelo único com todas as fontes e campos de cada uma', async () => {
  const { s } = setup(ISBN_ROUTES);
  const e = await s.byIsbn('9788582850350');
  assert.equal(e.title, 'Dom Casmurro'); assert.equal(e.subtitle, 'romance');
  assert.deepEqual(e.authors, ['Machado de Assis']);
  assert.equal(e.publisher, 'Penguin-Companhia'); assert.equal(e.year, 2016); assert.equal(e.language, 'pt');
  assert.equal(e.isbn13, '9788582850350'); assert.equal(e.isbn10, '8582850352');
  assert.equal(e.description, 'Bentinho e Capitu.'); // só a BrasilAPI tinha
  assert.deepEqual(e.sources.map(x => x.p + ':' + x.kind + ':' + x.id), ['openlibrary:edition:OL26331930M', 'openlibrary:work:OL1W', 'brasilapi:cbl:9788582850350']);
});

test('ISBN: sem a edição do Open Library, usa título e páginas da BrasilAPI e capa da obra só se faltar', async () => {
  const { s } = setup([ISBN_ROUTES[1], ISBN_ROUTES[2]]);
  const [r] = await s.external('9788582850350');
  assert.equal(r.title, 'Dom Casmurro'); assert.equal(r.pages, 264); assert.equal(r.cover, 'https://exemplo.com/capa.jpg');
});

test('ISBN: uma API fora do ar não impede o resultado das outras', async () => {
  const { s } = setup([[/brasilapi/, new Error('offline')], ISBN_ROUTES[0], ISBN_ROUTES[2]]);
  const [r] = await s.external('9788582850350');
  assert.equal(r.title, 'Dom Casmurro: romance'); assert.equal(r.pages, 256);
});

test('ISBN: provedor que lança erro é ignorado e registrado', async () => {
  const errs = [];
  const broken = { id: 'quebrado', async searchIsbn() { throw new Error('bug'); } };
  const f = mockFetch(ISBN_ROUTES);
  const s = createBookSearch({ http: createHttp({ fetch: f }), onError: (p, e) => errs.push(p), providers: [broken, ...(await import('../public/js/books/search.js')).DEFAULT_PROVIDERS] });
  const [r] = await s.external('9788582850350');
  assert.equal(r.title, 'Dom Casmurro: romance'); assert.deepEqual(errs, ['quebrado']);
});

test('ISBN: todas as APIs fora do ar devolvem lista vazia (o cadastro manual continua)', async () => {
  const { s } = setup([[/./, new Error('offline')]]);
  assert.deepEqual(await s.external('9788582850350'), []);
});

test('título: busca no idioma do app primeiro, depois a geral; sem repetidos', async () => {
  const { s, f } = setup([[/search\.json.*lang=por/, { status: 200, body: FX.olSearchText('pt') }], [/search\.json/, { status: 200, body: FX.olSearchText('') }]]);
  const r = await s.external('dom casmurro');
  assert.deepEqual(r.map(x => x.title), ['Dom Casmurro (ed. pt)', 'Quincas Borba', 'Dom Casmurro']);
  assert.deepEqual(pick(r[0]), { title: 'Dom Casmurro (ed. pt)', author: 'Machado de Assis', pages: 250, cover: 'https://covers.openlibrary.org/b/id/222-M.jpg' });
  assert.equal(r[1].cover, ''); assert.equal(r[1].pages, 0);
  assert.ok(f.calls[0].includes('&lang=por') && f.calls[0].endsWith('&q=dom%20casmurro'));
});

test('autor: o texto vai para a busca geral e os dados da edição são normalizados', async () => {
  const { s, f } = setup([[/search\.json/, { status: 200, body: FX.olSearchText('') }]]);
  const r = await s.byText('Machado de Assis');
  assert.ok(f.calls.every(u => u.includes('q=Machado%20de%20Assis')));
  assert.equal(r[0].publisher, 'Ática'); assert.equal(r[0].year, 1997); assert.equal(r[0].language, 'pt');
  assert.equal(r[0].isbn13, '9788508000000');
  assert.deepEqual(r[0].source, { p: 'openlibrary', kind: 'work', id: 'OL9M' });
});

test('busca com campos de edição falhando tenta de novo só com os campos da obra', async () => {
  const { s, f } = setup([[/fields=title,author_name,number_of_pages_median,cover_i,editions/, { status: 500 }], [/search\.json/, { status: 200, body: FX.olSearchIsbn }]]);
  const r = await s.external('dom casmurro');
  assert.equal(r[0].title, 'Dom Casmurro');
  assert.equal(f.calls.length, 4);
});

test('texto: Open Library fora do ar devolve lista vazia', async () => {
  const { s } = setup([[/./, { status: 503 }]]);
  assert.deepEqual(await s.external('dom casmurro'), []);
});

test('Open Library põe no máximo 10 resultados', async () => {
  const docs = Array.from({ length: 6 }, (_, i) => ({ title: 'Livro ' + i, author_name: ['A'] }));
  const docs2 = Array.from({ length: 6 }, (_, i) => ({ title: 'Outro ' + i, author_name: ['B'] }));
  const { s } = setup([[/lang=/, { status: 200, body: { docs } }], [/search\.json/, { status: 200, body: { docs: docs2 } }]]);
  assert.equal((await s.external('livro')).length, 10);
});
