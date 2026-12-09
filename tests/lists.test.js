import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FAV, cleanName, newListId, fromDoc, sortLists, toggleBook, dropBook, booksOf, listDocs } from '../public/js/books/lists.js';

test('cleanName: apara espaços e limita o tamanho', () => {
  assert.equal(cleanName('  Tik   Tok  '), 'Tik Tok');
  assert.equal(cleanName('x'.repeat(60)).length, 40);
  assert.equal(cleanName(null), '');
});

test('newListId: começa com "l" e muda com o tempo', () => {
  const a = newListId(1000, () => 0.5), b = newListId(2000, () => 0.5);
  assert.match(a, /^l[0-9a-z]+$/);
  assert.notEqual(a, b);
});

test('fromDoc: tolera dados faltando e remove ids repetidos ou inválidos', () => {
  const l = fromDoc('l1', { name: ' TikTok ', books: [3, 3, '4', 5], at: 10 }, true);
  assert.deepEqual(l, { id: 'l1', priv: true, name: 'TikTok', at: 10, books: [3, 5] });
  assert.deepEqual(fromDoc('l2', {}, false).books, []);
});

test('toggleBook: põe no topo e tira', () => {
  const l = { books: [1] };
  assert.equal(toggleBook(l, 2), true);
  assert.deepEqual(l.books, [2, 1]);
  assert.equal(toggleBook(l, 1), false);
  assert.deepEqual(l.books, [2]);
});

test('dropBook: tira o livro de todas as listas', () => {
  const ls = [{ books: [1, 2] }, { books: [2] }, { books: [3] }];
  dropBook(ls, 2);
  assert.deepEqual(ls.map(l => l.books), [[1], [], [3]]);
});

test('booksOf: ordem da lista, ignora livros apagados; Favoritos vem do coração', () => {
  const books = [{ id: 1, fav: true }, { id: 2 }, { id: 3, fav: true }];
  assert.deepEqual(booksOf({ books: [3, 9, 2] }, books).map(b => b.id), [3, 2]);
  assert.deepEqual(booksOf(FAV, books).map(b => b.id), [1, 3]);
});

test('sortLists e listDocs: privada vai para plists, sem id nem priv nos dados', () => {
  const ls = sortLists([{ id: 'b', name: 'B', at: 2, priv: true, books: [1] }, { id: 'a', name: 'A', at: 1, priv: false, books: [] }]);
  assert.deepEqual(ls.map(l => l.id), ['a', 'b']);
  assert.deepEqual(listDocs(ls), {
    'lists/a': { name: 'A', books: [], at: 1 },
    'plists/b': { name: 'B', books: [1], at: 2 },
  });
});
