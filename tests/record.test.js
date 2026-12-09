import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catRecord, cleanDetails, cleanDesc, missingInCatalog, realChanges, histEntry, DETAIL_FIELDS } from '../public/js/books/catalog.js';
import { edition, mergeEditions, importSnapshot, toResult } from '../public/js/books/normalizer.js';

test('cadastro manual sem ISBN: registro válido, fonte "manual", sem campos vazios', () => {
  const r = catRecord({ title: ' Caderno da avó ', author: 'Maria', pages: '120', cover: '' }, { uid: 'u1', name: 'Ana', now: 5 });
  assert.deepEqual(r, { title: 'Caderno da avó', author: 'Maria', pages: 120, cover: '', isbn: '', t: 'caderno da avo', kw: ['caderno', 'da', 'avo', 'maria'], by: 'u1', byName: 'Ana', at: 5, v: 1, src: { p: 'manual', k: '', id: '' } });
});

test('cadastro com detalhes, ISBN e fonte externa', () => {
  const r = catRecord({ title: 'Duna', author: 'Frank Herbert', pages: 680, cover: 'https://x/c.jpg', sub: 'Livro 1', pub: 'Aleph', pyear: '2017', lang: 'Português', ed: '2ª ed.' },
    { isbn: '9788576573135', isbn10: '857657313X', desc: 'Arrakis.\n\n\n\nEspeciaria.', src: { p: 'openlibrary', k: 'edition', id: 'OL1M' }, uid: 'u1' });
  assert.equal(r.sub, 'Livro 1'); assert.equal(r.pub, 'Aleph'); assert.equal(r.pyear, 2017); assert.equal(r.lang, 'pt'); assert.equal(r.ed, '2ª ed.');
  assert.equal(r.isbn10, '857657313X'); assert.equal(r.desc, 'Arrakis.\n\nEspeciaria.');
  assert.deepEqual(r.src, { p: 'openlibrary', k: 'edition', id: 'OL1M' });
});

test('cleanDetails limita tamanhos e valida o ano', () => {
  const d = cleanDetails({ sub: 'x'.repeat(400), pyear: 'abc', lang: 'pt-BR', ed: ' 3ª  edição ' });
  assert.equal(d.sub.length, 300); assert.equal(d.pyear, 0); assert.equal(d.lang, 'pt'); assert.equal(d.ed, '3ª edição');
  assert.equal(cleanDetails({ pyear: 3000 }).pyear, 0);
  assert.equal(cleanDetails({ lang: 'Inglês' }).lang, 'en');
  assert.equal(cleanDesc('a'.repeat(6000)).length, 5000);
  assert.deepEqual(DETAIL_FIELDS, ['sub', 'pub', 'pyear', 'lang', 'ed']);
});

test('preservação de dados existentes: só sugere o que falta no catálogo, nunca troca', () => {
  const c = { title: 'Dom Casmurro', author: 'Machado de Assis', pages: 256, pub: 'Penguin', pyear: 0, ed: '' };
  const b = { title: 'Dom Casmurro (outra grafia)', author: 'M. de Assis', pages: 300, pub: 'Ática', pyear: 2016, ed: 'bolso', lang: '' };
  assert.deepEqual(missingInCatalog(c, b, ['title', 'author', 'pages', 'pub', 'pyear', 'ed', 'lang']), { pyear: 2016, ed: 'bolso' });
});

test('realChanges ignora vazio x ausente', () => {
  assert.deepEqual(realChanges({ title: 'A', sub: undefined, pyear: undefined }, { title: 'A', sub: '', pyear: 0, pub: 'X' }), { pub: 'X' });
});

test('histEntry não copia foto de capa', () => {
  const h = histEntry({ kind: 'edit', changes: { cover: 'data:image/jpeg;base64,xx', title: 'B' }, old: { cover: 'https://a/b.jpg', title: 'A' }, v: 3, by: 'u', now: 1 });
  assert.deepEqual(h, { kind: 'edit', changes: { cover: '(foto)', title: 'B' }, old: { cover: 'https://a/b.jpg', title: 'A' }, v: 3, by: 'u', byName: '', from: '', at: 1 });
});

test('importSnapshot guarda fontes e dados, menos os que vieram do Google Books', () => {
  const ol = edition({ title: 'Duna', pages: 0, publisher: 'Aleph', source: { p: 'openlibrary', kind: 'edition', id: 'OL1M' } });
  const gb = edition({ title: 'Duna (GB)', pages: 680, description: 'Do Google.', source: { p: 'googlebooks', id: 'gb1' } });
  const m = mergeEditions([ol, gb]);
  const snap = importSnapshot(m);
  assert.deepEqual(snap.sources, [{ p: 'openlibrary', k: 'edition', id: 'OL1M' }, { p: 'googlebooks', k: '', id: 'gb1' }]);
  assert.equal(snap.data.title, 'Duna'); assert.equal(snap.data.publisher, 'Aleph');
  assert.ok(!('pages' in snap.data)); assert.ok(!('description' in snap.data));
  // Resultado só do Google: nenhum dado, só a fonte
  assert.deepEqual(importSnapshot(gb).data, {});
  // BrasilAPI respondendo com dados do Google também conta como Google
  assert.deepEqual(importSnapshot(edition({ title: 'X', source: { p: 'brasilapi', kind: 'google-books', id: '1' } })).data, {});
});

test('toResult leva a edição completa para a tela de confirmação', () => {
  const e = edition({ title: 'Duna', subtitle: 'Livro 1', authors: ['Frank Herbert'], source: { p: 'openlibrary' } });
  const r = toResult(e);
  assert.equal(r.title, 'Duna: Livro 1'); assert.equal(r.edition, e);
});
