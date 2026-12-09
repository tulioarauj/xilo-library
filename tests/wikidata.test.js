import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHttp } from '../public/js/books/http.js';
import { createBookSearch, DEFAULT_PROVIDERS } from '../public/js/books/search.js';
import { createWikidataProvider, isbnGroupLen, isbnHyphenations, isbn10Hyphenations } from '../public/js/books/providers/wikidata.js';
import { mockFetch } from './helpers.js';

test('isbnGroupLen pelas faixas de grupo', () => {
  assert.equal(isbnGroupLen('9780306406157'), 1); // inglês
  assert.equal(isbnGroupLen('9788535914849'), 2); // Brasil (85)
  assert.equal(isbnGroupLen('9786555320000'), 2); // Brasil (65)
  assert.equal(isbnGroupLen('9786071234567'), 3); // México (607)
  assert.equal(isbnGroupLen('9789871234567'), 3); // Argentina (987)
  assert.equal(isbnGroupLen('9791012345678'), 2); // França (979-10)
});

test('hifenizações possíveis incluem a correta', () => {
  const h = isbnHyphenations('9788594066060');
  assert.ok(h.includes('978-85-94066-06-0'));
  assert.equal(h.length, 6); // grupo de 2 dígitos: editora de 1 a 6
  assert.ok(isbn10Hyphenations('9788594066060', '8594066061').includes('85-94066-06-1'));
  assert.equal(isbnHyphenations('9789912345678').length, 4); // grupo de 4 dígitos
});

const ENTITY = {
  id: 'Q1', labels: { pt: { value: 'Rótulo' } },
  claims: {
    P1476: [{ mainsnak: { datavalue: { value: { text: 'Memórias Póstumas', language: 'pt' } } } }],
    P50: [{ mainsnak: { datavalue: { value: { id: 'Q311145' } } } }],
    P123: [{ mainsnak: { datavalue: { value: { id: 'Q9' } } } }],
    P577: [{ mainsnak: { datavalue: { value: { time: '+2019-00-00T00:00:00Z' } } } }],
    P407: [{ mainsnak: { datavalue: { value: { id: 'Q5146' } } } }],
    P1104: [{ mainsnak: { datavalue: { value: { amount: '+320' } } } }]
  }
};
const routes = [
  [/list=search.*P212/, { status: 200, body: { query: { search: [{ title: 'Q1' }] } } }],
  [/wbgetentities.*ids=Q1&/, { status: 200, body: { entities: { Q1: ENTITY } } }],
  [/wbgetentities.*ids=Q311145/, { status: 200, body: { entities: { Q311145: { labels: { pt: { value: 'Machado de Assis' } } }, Q9: { labels: { en: { value: 'Antofágica' } } } } } }]
];

test('ISBN no Wikidata vira edição normalizada (dados CC0, fonte Wikidata)', async () => {
  const f = mockFetch(routes);
  const s = createBookSearch({ http: createHttp({ fetch: f }), providers: [createWikidataProvider()], onError: () => {} });
  const e = await s.byIsbn('9788594066060');
  assert.equal(e.title, 'Memórias Póstumas'); assert.deepEqual(e.authors, ['Machado de Assis']);
  assert.equal(e.publisher, 'Antofágica'); assert.equal(e.year, 2019); assert.equal(e.language, 'pt'); assert.equal(e.pages, 320);
  assert.deepEqual(e.source, { p: 'wikidata', kind: 'edition', id: 'Q1' });
  const u = decodeURIComponent(f.calls[0]);
  assert.ok(u.includes('P212=978-85-94066-06-0'));
  assert.ok(f.calls.every(x => x.includes('origin=*')));
});

test('ISBN fora do Wikidata: tenta ISBN-10 e devolve vazio sem quebrar', async () => {
  const f = mockFetch([[/list=search/, { status: 200, body: { query: { search: [] } } }]]);
  const s = createBookSearch({ http: createHttp({ fetch: f }), providers: [createWikidataProvider()] });
  assert.equal(await s.byIsbn('9788594066060'), null);
  assert.ok(f.calls.some(u => decodeURIComponent(u).includes('P957=')));
});

test('consulta longa é dividida em partes de até 300 caracteres', async () => {
  const f = mockFetch([[/list=search/, { status: 200, body: { query: { search: [] } } }]]);
  const s = createBookSearch({ http: createHttp({ fetch: f }), providers: [createWikidataProvider()] });
  await s.byIsbn('9789912345675'); // grupo 4 dígitos
  await s.byIsbn('9798123456781'); // 979-8, grupo de 1 dígito
  for (const u of f.calls) assert.ok(new URL(u).searchParams.get('srsearch').length <= 300);
});

test('Wikidata fora do ar não impede as outras fontes; entra antes do Google na junção', async () => {
  const f = mockFetch([[/wikidata/, new Error('offline')], [/openlibrary\.org\/isbn/, { status: 200, body: { title: 'Duna', number_of_pages: 600 } }], [/./, { status: 404 }]]);
  const s = createBookSearch({ http: createHttp({ fetch: f }), providers: [...DEFAULT_PROVIDERS, createWikidataProvider()], onError: () => {} });
  const [r] = await s.external('9788576573135');
  assert.equal(r.title, 'Duna'); assert.equal(r.src, 'Open Library');
});
