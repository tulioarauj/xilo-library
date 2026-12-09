import { test } from 'node:test';
import assert from 'node:assert/strict';
import { edition, mergeEditions, yearOf, langOf, httpsUrl, fullTitle, toLegacy, dedupeKey } from '../public/js/books/normalizer.js';

test('edition limpa e completa os campos', () => {
  const e = edition({ title: '  O  Cortiço ', authors: 'Aluísio Azevedo', isbn: '85-08-00000-X', year: 'March 1890', language: '/languages/por', pages: '320.4', cover: 'javascript:alert(1)' });
  assert.equal(e.title, 'O Cortiço'); assert.deepEqual(e.authors, ['Aluísio Azevedo']);
  assert.equal(e.year, 1890); assert.equal(e.language, 'pt'); assert.equal(e.pages, 320); assert.equal(e.cover, '');
  assert.equal(e.isbn13.length, 13); assert.equal(e.description, '');
});

test('livro sem ISBN continua válido', () => {
  const e = edition({ title: 'Caderno de receitas da avó', authors: ['Maria'] });
  assert.equal(e.isbn13, ''); assert.equal(e.isbn10, ''); assert.equal(e.title, 'Caderno de receitas da avó');
});

test('ISBN-10 e ISBN-13 equivalentes ficam os dois preenchidos', () => {
  assert.equal(edition({ isbn13: '9780306406157' }).isbn10, '0306406152');
  assert.equal(edition({ isbn: '0306406152' }).isbn13, '9780306406157');
});

test('yearOf, langOf e httpsUrl', () => {
  assert.equal(yearOf('2003-05-01'), 2003); assert.equal(yearOf('s.d.'), 0);
  assert.equal(langOf('pt-BR'), 'pt'); assert.equal(langOf('spa'), 'es'); assert.equal(langOf('xx-yy-zz'), '');
  assert.equal(httpsUrl('http://books.google.com/x?id=1'), 'https://books.google.com/x?id=1');
  assert.equal(httpsUrl('data:image/png;base64,xx'), '');
});

test('mergeEditions escolhe cada campo pela ordem de preferência e mantém título e subtítulo juntos', () => {
  const a = edition({ title: 'A', subtitle: 'sub A', pages: 0, source: { p: 'openlibrary', kind: 'edition' } });
  const b = edition({ title: 'B', subtitle: 'sub B', pages: 99, authors: ['X'], source: { p: 'brasilapi' } });
  const m = mergeEditions([b, a]);
  assert.equal(m.title, 'A'); assert.equal(m.subtitle, 'sub A'); assert.equal(m.pages, 99); assert.deepEqual(m.authors, ['X']);
  assert.equal(mergeEditions([]), null);
});

test('fullTitle não repete subtítulo e respeita título com ":"', () => {
  assert.equal(fullTitle({ title: 'Duna', subtitle: 'livro 1' }), 'Duna: livro 1');
  assert.equal(fullTitle({ title: 'Duna: livro 1', subtitle: 'livro 1' }), 'Duna: livro 1');
  assert.equal(fullTitle({ title: 'Duna livro 1', subtitle: 'Livro 1' }), 'Duna livro 1');
});

test('toLegacy e dedupeKey', () => {
  const e = edition({ title: 'Duna', authors: ['Frank Herbert', 'Outro'], pages: 680 });
  assert.deepEqual(toLegacy(e), { title: 'Duna', author: 'Frank Herbert', pages: 680, cover: '' });
  assert.deepEqual(toLegacy(e, { isbn: '9780441013593' }), { isbn: '9780441013593', title: 'Duna', author: 'Frank Herbert', pages: 680, cover: '' });
  assert.equal(dedupeKey(e), dedupeKey(edition({ title: 'DUNA', authors: ['frank herbert'] })));
});
