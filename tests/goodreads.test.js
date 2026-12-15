import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, grIsbn, grDate, grTitle, grFormat, grText, parseGoodreads, planImport, countStatus, toBook, importIds } from '../public/js/books/goodreads.js';

// Cabeçalho real do goodreads_library_export.csv
const HEAD = 'Book Id,Title,Author,Author l-f,Additional Authors,ISBN,ISBN13,My Rating,Average Rating,Publisher,Binding,Number of Pages,Year Published,Original Publication Year,Date Read,Date Added,Bookshelves,Bookshelves with positions,Exclusive Shelf,My Review,Spoiler,Private Notes,Read Count,Owned Copies';
const row = o => {
  const d = { id: '1', title: '', author: '', isbn: '=""', isbn13: '=""', rating: '0', pub: '', binding: '', pages: '', year: '', oyear: '', read: '', added: '', shelves: '', excl: 'to-read', review: '', notes: '', count: '0', owned: '0', ...o };
  const q = v => (/[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v);
  return [d.id, d.title, d.author, '', '', d.isbn, d.isbn13, d.rating, '4.1', d.pub, d.binding, d.pages, d.year, d.oyear, d.read, d.added, d.shelves, '', d.excl, d.review, '', d.notes, d.count, d.owned].map(q).join(',');
};
const SAMPLE = '﻿' + [HEAD,
  row({ id: '11', title: 'Dom Casmurro', author: 'Machado de Assis', isbn: '="8508040040"', isbn13: '="9788508040049"', rating: '5', pub: 'Ática', binding: 'Paperback', pages: '208', year: '1997', oyear: '1899', read: '2024/03/10', added: '2024/01/02', shelves: 'classicos, favorites', excl: 'read', review: 'Capitu<br/>traiu?', notes: 'Reler em 2026', count: '2' }),
  row({ id: '12', title: 'Duna (Crônicas de Duna, #1)', author: 'Frank Herbert', isbn13: '="9788576573135"', binding: 'Kindle Edition', pages: '680', added: '2025/02/01', shelves: 'currently-reading, ficcao-cientifica', excl: 'currently-reading' }),
  row({ id: '13', title: 'Ulysses', author: 'James Joyce', binding: 'Hardcover', read: '', added: '2023/05/05', shelves: 'dnf', excl: 'dnf' }),
  row({ id: '14', title: 'Sapiens', author: 'Yuval Noah Harari', binding: 'Audible Audio', added: '2025/06/01', shelves: 'to-read, ficcao-cientifica', excl: 'to-read' }),
  row({ id: '15', title: 'O Hobbit', author: 'J.R.R. Tolkien', excl: 'read', count: '1' }),
  row({ id: '16', title: '', author: 'Sem título' }),
].join('\r\n') + '\r\n';

test('parseCsv: aspas, vírgulas, aspas dobradas e quebras de linha dentro do campo', () => {
  assert.deepEqual(parseCsv('a,b\r\n"x, y","diz ""oi""\nfim"\n\n'), [['a', 'b'], ['x, y', 'diz "oi"\nfim']]);
  assert.deepEqual(parseCsv('﻿a,,c'), [['a', '', 'c']]);
  assert.deepEqual(parseCsv(''), []);
});

test('grIsbn, grDate, grTitle, grFormat e grText', () => {
  assert.equal(grIsbn('="9788508040049"'), '9788508040049');
  assert.equal(grIsbn('=""'), '');
  assert.equal(grDate('2024/03/10'), '2024-03-10');
  assert.equal(grDate('2024/3/5'), '2024-03-05');
  assert.equal(grDate('ontem'), '');
  assert.equal(grTitle('Duna (Crônicas de Duna, #1)'), 'Duna');
  assert.equal(grTitle('Dom Casmurro (Edição Comentada)'), 'Dom Casmurro (Edição Comentada)');
  assert.equal(grFormat('Kindle Edition'), 'e');
  assert.equal(grFormat('Audible Audio'), 'a');
  assert.equal(grFormat('Mass Market Paperback'), 'p');
  assert.equal(grFormat(''), '');
  assert.equal(grText('Linha 1<br/><br/><br/>Linha 2 &amp; <i>fim</i>'), 'Linha 1\n\nLinha 2 & fim');
});

test('parseGoodreads: lê livros, status, estantes, notas e datas', () => {
  const { items, shelves, error } = parseGoodreads(SAMPLE);
  assert.equal(error, undefined);
  assert.equal(items.length, 5, 'linha sem título é ignorada');
  const [dom, duna, uly, sap, hob] = items;
  assert.equal(dom.isbn, '9788508040049');
  assert.equal(dom.status, 'read');
  assert.equal(dom.rating, 5);
  assert.equal(dom.fav, true, 'estante favorites vira ♥');
  assert.deepEqual(dom.shelves, ['Classicos']);
  assert.equal(dom.dateRead, '2024-03-10');
  assert.equal(dom.readCount, 2);
  assert.equal(dom.pyear, 1997);
  assert.equal(dom.note, 'Capitu\ntraiu?\n\nReler em 2026');
  assert.equal(duna.title, 'Duna');
  assert.equal(duna.status, 'reading');
  assert.equal(duna.fmt, 'e');
  assert.deepEqual(duna.shelves, ['Ficcao cientifica']);
  assert.equal(uly.status, 'dropped');
  assert.deepEqual(uly.shelves, [], 'estante de abandono não vira lista');
  assert.equal(sap.status, 'want');
  assert.equal(hob.isbn, '');
  assert.deepEqual(shelves, ['Classicos', 'Ficcao cientifica']);
  assert.deepEqual(countStatus(items), { want: 1, reading: 1, read: 2, dropped: 1 });
});

test('parseGoodreads: estante exclusiva própria fica "Quero ler" e vira lista', () => {
  const { items, shelves } = parseGoodreads([HEAD, row({ title: 'X', author: 'Y', excl: 'wishlist', shelves: 'wishlist' })].join('\n'));
  assert.equal(items[0].status, 'want');
  assert.deepEqual(items[0].shelves, ['Wishlist']);
  assert.deepEqual(shelves, ['Wishlist']);
});

test('parseGoodreads: arquivo vazio ou de outro formato', () => {
  assert.deepEqual(parseGoodreads(''), { error: 'empty' });
  assert.deepEqual(parseGoodreads('nome,autor\nA,B'), { error: 'format' });
});

test('planImport: pula o que já está na biblioteca (ISBN ou título e autor) e repetidos no arquivo', () => {
  const { items } = parseGoodreads(SAMPLE);
  const mine = [{ title: 'Outro título', author: 'Outro', isbn: '9788508040049' }, { title: 'o hobbit', author: 'J. R. R. Tolkien' }];
  const { add, skip } = planImport([...items, items[1]], mine);
  assert.deepEqual(skip.map(x => x.title), ['Dom Casmurro', 'O Hobbit', 'Duna']);
  assert.deepEqual(add.map(x => x.title), ['Duna', 'Ulysses', 'Sapiens']);
});

test('toBook: lido com data, releituras e formato', () => {
  const { items } = parseGoodreads(SAMPLE);
  const b = toBook(items[0], { id: 7, today: '2026-12-13' });
  assert.equal(b.id, 7);
  assert.equal(b.status, 'read');
  assert.deepEqual(b.reads, [{ s: '', f: '2024-03-10' }]);
  assert.equal(b.year, 2024);
  assert.equal(b.prev, 1, 'Read Count 2 = esta leitura + 1 anterior');
  assert.equal(b.page, 208);
  assert.deepEqual(b.fmts, ['p']);
  assert.equal(b.fav, true);
  assert.equal(b.rating, 5);
  assert.equal(b.isbn, '9788508040049');
  assert.equal(b.pub, 'Ática');
  assert.equal('note' in b, false, 'notas ficam fora do livro (users/{uid}/notes)');
});

test('toBook: lido sem data, lendo, abandonado e quero ler', () => {
  const { items } = parseGoodreads(SAMPLE);
  const opts = { id: 1, today: '2026-12-13', unknown: 'Autor desconhecido' };
  const hob = toBook(items[4], opts);
  assert.deepEqual(hob.reads, []);
  assert.equal(hob.prev, 1);
  assert.equal(hob.year, 0);
  const duna = toBook(items[1], opts);
  assert.deepEqual(duna.reads, [{ s: '2025-02-01', f: '' }]);
  assert.equal(duna.page, 0);
  const uly = toBook(items[2], opts);
  assert.equal(uly.status, 'dropped');
  assert.deepEqual(uly.reads, [{ s: '', f: '', x: '2023-05-05' }]);
  assert.equal(uly.year, 2023);
  const sap = toBook(items[3], opts);
  assert.deepEqual(sap.fmts, [], 'quero ler sem exemplar não marca formato');
  assert.deepEqual(toBook({ ...items[3], owned: true }, opts).fmts, ['a']);
  assert.equal(toBook({ ...items[3], author: '' }, opts).author, 'Autor desconhecido');
});

test('importIds: usa a data em que entrou no Goodreads e não repete ids', () => {
  const now = Date.parse('2026-12-13T00:00:00Z');
  const ids = importIds([{ dateAdded: '2024-01-02' }, { dateAdded: '' }, { dateAdded: '2030-01-01' }], [], now, () => 0);
  assert.equal(ids[0], Date.parse('2024-01-02T12:00:00Z') * 1000);
  assert.equal(ids[1], now * 1000);
  assert.equal(ids[2], now * 1000 + 1, 'data no futuro vira agora, sem repetir o id anterior');
  const taken = [Date.parse('2024-01-02T12:00:00Z') * 1000];
  assert.equal(importIds([{ dateAdded: '2024-01-02' }], taken, now, () => 0)[0], taken[0] + 1);
});
