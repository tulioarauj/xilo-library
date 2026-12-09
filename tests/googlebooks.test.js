import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHttp } from '../public/js/books/http.js';
import { createBookSearch, DEFAULT_PROVIDERS } from '../public/js/books/search.js';
import { createGoogleBooksProvider, fromVolume, gbCover } from '../public/js/books/providers/googlebooks.js';
import { mockFetch, memStorage, FX } from './helpers.js';

const vol = (id, title, authors, extra = {}) => ({ id, volumeInfo: { title, authors, ...extra } });
const GB_DUNA = {
  items: [vol('gb1', 'Duna', ['Frank Herbert'], {
    subtitle: 'Edição especial', publisher: 'Aleph', publishedDate: '2017-03-01', pageCount: 680, language: 'pt-BR', description: 'Arrakis.',
    industryIdentifiers: [{ type: 'ISBN_10', identifier: '857657313X' }, { type: 'ISBN_13', identifier: '9788576573135' }],
    imageLinks: { thumbnail: 'http://books.google.com/books/content?id=gb1&printsec=frontcover&img=1&zoom=1&edge=curl&source=gbs_api' }
  })]
};
const setup = (routes, { key = '', storage = null } = {}) => {
  const f = mockFetch(routes), errs = [];
  const s = createBookSearch({ http: createHttp({ fetch: f, storage, limits: { googlebooks: { ttl: 36e5, store: false } } }), lang: 'pt', onError: p => errs.push(p), providers: [...DEFAULT_PROVIDERS, createGoogleBooksProvider({ key })] });
  return { f, s, errs };
};

test('fromVolume normaliza o volume do Google Books', () => {
  const e = fromVolume(GB_DUNA.items[0]);
  assert.equal(e.title, 'Duna'); assert.equal(e.subtitle, 'Edição especial'); assert.deepEqual(e.authors, ['Frank Herbert']);
  assert.equal(e.publisher, 'Aleph'); assert.equal(e.year, 2017); assert.equal(e.language, 'pt'); assert.equal(e.pages, 680);
  assert.equal(e.isbn13, '9788576573135'); assert.equal(e.isbn10, '857657313X');
  assert.equal(e.cover, 'https://books.google.com/books/content?id=gb1&printsec=frontcover&img=1&zoom=1&source=gbs_api');
  assert.deepEqual(e.source, { p: 'googlebooks', kind: '', id: 'gb1' });
  assert.equal(gbCover('javascript:x'), '');
});

test('ISBN só no Google Books: o resultado vem dele, com a atribuição', async () => {
  const { s, f } = setup([[/googleapis\.com\/books\/v1\/volumes\?q=isbn%3A9788576573135/, { status: 200, body: GB_DUNA }]]);
  const [r] = await s.external('978-85-7657-313-5');
  assert.equal(r.isbn, '9788576573135'); assert.equal(r.title, 'Duna: Edição especial'); assert.equal(r.author, 'Frank Herbert');
  assert.equal(r.pages, 680); assert.equal(r.publisher, 'Aleph'); assert.equal(r.year, 2017); assert.equal(r.lang, 'pt');
  assert.equal(r.src, 'Google Books'); assert.equal(r.google, true);
  assert.ok(!f.calls.some(u => u.includes('key=')), 'sem chave não manda key');
});

test('ISBN-10 no Google Books', async () => {
  const { s, f } = setup([[/googleapis.*isbn%3A857657313X/, { status: 200, body: GB_DUNA }]]);
  const [r] = await s.external('857657313-X');
  assert.equal(r.isbn, '9788576573135'); assert.equal(r.title, 'Duna: Edição especial');
  assert.ok(f.calls.some(u => u.includes('isbn%3A857657313X')));
});

test('ISBN em várias fontes: Google só completa o que falta e entra na lista de fontes', async () => {
  const { s } = setup([
    [/openlibrary\.org\/isbn\//, { status: 200, body: { ...FX.olEdition, number_of_pages: 0 } }],
    [/brasilapi/, { status: 404 }],
    [/openlibrary\.org\/search\.json/, { status: 200, body: { docs: [] } }],
    [/googleapis/, { status: 200, body: { items: [vol('gbX', 'Dom Casmurro (Google)', ['Machado de Assis'], { pageCount: 300, description: 'Do Google.' })] } }]
  ]);
  const e = await s.byIsbn('9788582850350');
  assert.equal(e.title, 'Dom Casmurro'); // do Open Library
  assert.deepEqual(e.authors, ['Machado de Assis']); assert.equal(e.pages, 300); assert.equal(e.description, 'Do Google.');
  const [r] = await s.external('9788582850350');
  assert.equal(r.src, 'Open Library · Google Books'); assert.equal(r.google, true);
});

test('título: Google entra depois do Open Library, até 6, sem repetir o que o Open Library já trouxe', async () => {
  const items = [vol('a', 'Dom Casmurro', ['Machado de Assis']), ...Array.from({ length: 8 }, (_, i) => vol('g' + i, 'Livro G' + i, ['X']))];
  const { s } = setup([[/openlibrary.*search\.json/, { status: 200, body: FX.olSearchIsbn }], [/googleapis/, { status: 200, body: { items } }]]);
  const r = await s.external('dom casmurro');
  assert.deepEqual(r.map(x => x.title), ['Dom Casmurro', 'Livro G0', 'Livro G1', 'Livro G2', 'Livro G3', 'Livro G4', 'Livro G5']);
  assert.equal(r[0].src, 'Open Library'); assert.equal(r[1].src, 'Google Books');
});

test('autor: a busca de texto vai também para o Google', async () => {
  const { s, f } = setup([[/openlibrary/, { status: 200, body: { docs: [] } }], [/googleapis/, { status: 200, body: GB_DUNA }]]);
  const r = await s.external('Frank Herbert');
  assert.equal(r[0].author, 'Frank Herbert');
  assert.ok(f.calls.some(u => u.includes('googleapis') && u.includes('q=Frank%20Herbert')));
});

test('Google fora da cota (429) não impede o Open Library', async () => {
  const { s } = setup([[/openlibrary.*search\.json/, { status: 200, body: FX.olSearchIsbn }], [/googleapis/, { status: 429 }]]);
  const r = await s.external('dom casmurro');
  assert.deepEqual(r.map(x => x.src), ['Open Library']);
});

test('com chave, manda key; respostas do Google não vão para o localStorage', async () => {
  const st = memStorage();
  const { s, f } = setup([[/googleapis/, { status: 200, body: GB_DUNA }], [/./, { status: 200, body: { docs: [] } }]], { key: 'ABC 1', storage: st });
  await s.external('duna');
  assert.ok(f.calls.some(u => u.includes('googleapis') && u.endsWith('&key=ABC%201')));
  for (let i = 0; i < st.length; i++) assert.ok(!st.key(i).includes('googleapis'));
  assert.ok([...Array(st.length).keys()].some(i => st.key(i).includes('openlibrary')));
});
