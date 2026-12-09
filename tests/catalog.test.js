import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kwOf, queryTokens, kwQueryToken, matchesTokens, createCatalogFirstSearch } from '../public/js/books/catalog.js';

test('kwOf: palavras de título e autor, normalizadas e sem repetidas', () => {
  assert.deepEqual(kwOf('A Hora da Estrela', 'Clarice Lispector'), ['hora', 'da', 'estrela', 'clarice', 'lispector']);
  assert.deepEqual(kwOf('Dom Casmurro', 'Machado de Assis'), ['dom', 'casmurro', 'machado', 'de', 'assis']);
  assert.ok(kwOf('x'.repeat(80) + ' ' + Array.from({ length: 60 }, (_, i) => 'w' + i).join(' '), '').length <= 40);
  assert.equal(kwOf('x'.repeat(80), '')[0].length, 40);
});

test('kwQueryToken usa a palavra completa mais longa', () => {
  assert.equal(kwQueryToken(queryTokens('Clarice Lispector')), 'clarice'); // "lispector" pode estar pela metade
  assert.equal(kwQueryToken(queryTokens('lispector')), 'lispector');
  assert.equal(kwQueryToken(queryTokens('casmurro machado de')), 'casmurro');
  assert.equal(kwQueryToken(queryTokens('de')), '');
});

test('matchesTokens: toda palavra digitada começa alguma palavra do título ou autor', () => {
  const r = { title: 'Dom Casmurro', author: 'Machado de Assis' };
  assert.ok(matchesTokens(r, queryTokens('casm mach')));
  assert.ok(matchesTokens(r, queryTokens('Machado')));
  assert.ok(!matchesTokens(r, queryTokens('casmurro lispector')));
});

const cat = (list, calls) => async (q, isb) => { calls.push(['cat', q, isb]); return list; };
const ext = (list, calls) => async q => { calls.push(['ext', q]); return list; };
const DC = { title: 'Dom Casmurro', author: 'Machado de Assis', cid: 'i9788582850350', isbn: '9788582850350' };
const DC_EXT = { title: 'Dom Casmurro', author: 'Machado de Assis', src: 'Open Library' };
const QB = { title: 'Quincas Borba', author: 'Machado de Assis', src: 'Google Books' };

test('ISBN-13 no catálogo: mostra só o catálogo e não consulta fora', async () => {
  const calls = [], s = createCatalogFirstSearch({ catalog: cat([DC], calls), external: ext([DC_EXT], calls) });
  const r = await s.first('978-85-8285-035-0');
  assert.deepEqual(r, { res: [DC], more: false });
  assert.deepEqual(calls, [['cat', '978-85-8285-035-0', '9788582850350']]);
});

test('ISBN-10 no catálogo é achado pelo ISBN-13 equivalente', async () => {
  const calls = [], s = createCatalogFirstSearch({ catalog: cat([DC], calls), external: ext([], calls) });
  await s.first('8582850352');
  assert.equal(calls[0][2], '9788582850350');
});

test('ISBN fora do catálogo: consulta as fontes externas', async () => {
  const calls = [], s = createCatalogFirstSearch({ catalog: cat([], calls), external: ext([DC_EXT], calls) });
  assert.deepEqual(await s.first('9788582850350'), { res: [DC_EXT], more: false });
  assert.deepEqual(calls.map(c => c[0]), ['cat', 'ext']);
});

test('título no catálogo: mostra o catálogo e oferece buscar em outras fontes', async () => {
  const calls = [], s = createCatalogFirstSearch({ catalog: cat([DC], calls), external: ext([DC_EXT, QB], calls) });
  const r = await s.first('dom casmurro');
  assert.deepEqual(r, { res: [DC], more: true });
  assert.deepEqual(calls.map(c => c[0]), ['cat']);
  // "Buscar em outras fontes": sem repetir o que o catálogo já mostrou
  assert.deepEqual(await s.more('dom casmurro', r.res), [DC, QB]);
});

test('autor sem nada no catálogo: vai direto às fontes externas', async () => {
  const calls = [], s = createCatalogFirstSearch({ catalog: cat([], calls), external: ext([QB], calls) });
  assert.deepEqual(await s.first('machado de assis'), { res: [QB], more: false });
});

test('catálogo com erro (offline sem cache) cai nas fontes externas; externas com erro dão lista vazia', async () => {
  const errs = [];
  const s = createCatalogFirstSearch({ catalog: async () => { throw new Error('offline'); }, external: async () => { throw new Error('fora'); }, onError: e => errs.push(e.message) });
  assert.deepEqual(await s.first('duna'), { res: [], more: false });
  assert.deepEqual(errs, ['offline', 'fora']);
});

test('limites: catálogo até 10, com outras fontes até 16', async () => {
  const many = p => Array.from({ length: 20 }, (_, i) => ({ title: p + i, author: 'A' }));
  const s = createCatalogFirstSearch({ catalog: async () => many('c'), external: async () => many('e') });
  const r = await s.first('livro');
  assert.equal(r.res.length, 10);
  assert.equal((await s.more('livro', r.res)).length, 16);
});
