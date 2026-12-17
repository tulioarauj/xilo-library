import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classify, latinName, authorName, fromSearch, enrich, missing, rejectReason, pickIsbn, isBrazilian, toCatalogDocs, SEED_NAME, worksQuery } from '../tools/seedlib.mjs';

const doc = (e = {}, x = {}) => ({
  key: '/works/OL1W', title: 'Atomic Habits', author_name: ['James Clear'], ...x,
  editions: { docs: [{ key: '/books/OL2M', title: 'Hábitos Atômicos', publisher: ['Alta Books'], publish_date: ['Oct 27, 2019'], isbn: ['8550807567', '9788550807560'], cover_i: 15087154, language: ['por'], ...e }] },
});

test('pickIsbn: ISBN-13 válido, preferindo o brasileiro', () => {
  assert.equal(pickIsbn(['9789722365598', '9788550807560']), '9788550807560');
  assert.equal(pickIsbn(['8550807567']), '9788550807560');
  assert.equal(pickIsbn(['123']), '');
  assert.equal(isBrazilian('9786559811397'), true);
  assert.equal(isBrazilian('9789722365598'), false);
});

test('fromSearch: usa a edição em português', () => {
  const e = fromSearch(doc());
  assert.equal(e.title, 'Hábitos Atômicos');
  assert.deepEqual(e.authors, ['James Clear']);
  assert.equal(e.publisher, 'Alta Books');
  assert.equal(e.year, 2019);
  assert.equal(e.isbn13, '9788550807560');
  assert.equal(e.cover, 'https://covers.openlibrary.org/b/id/15087154-M.jpg');
  assert.equal(e.source.id, 'OL2M');
  assert.equal(fromSearch({ title: 'x' }), null);
});

test('missing e rejectReason: exige título, autor, editora, ano, ISBN e capa', () => {
  assert.deepEqual(missing(fromSearch(doc())), []);
  assert.equal(rejectReason(fromSearch(doc())), '');
  assert.equal(rejectReason(fromSearch(doc({ publisher: [] }))), 'falta publisher');
  assert.equal(rejectReason(fromSearch(doc({ cover_i: -1, publish_date: [] }))), 'falta year, cover');
  assert.equal(rejectReason(fromSearch(doc({}, { author_name: [] }))), 'falta authors');
  assert.equal(rejectReason(fromSearch(doc({ isbn: ['9789722365598'] }))), 'edição de fora do Brasil');
  assert.equal(rejectReason(fromSearch(doc({ isbn: ['9789722365598'] })), { brazilOnly: false }), '');
});

test('enrich: completa páginas e ISBN-10 sem trocar o que já tem', () => {
  const e = enrich(fromSearch(doc()), { title: 'Outro título', number_of_pages: 320, publishers: ['Outra'], isbn_10: ['8550807567'], key: '/books/OL2M' });
  assert.equal(e.pages, 320);
  assert.equal(e.title, 'Hábitos Atômicos');
  assert.equal(e.publisher, 'Alta Books');
  assert.equal(e.isbn10, '8550807567');
});

test('toCatalogDocs: registro sem dono, com fonte, importação e histórico', () => {
  const { id, rec, imp, hist } = toCatalogDocs(enrich(fromSearch(doc()), { title: 'x', number_of_pages: 320 }), 1000);
  assert.equal(id, 'i9788550807560');
  assert.equal(rec.by, '');
  assert.equal(rec.v, 1);
  assert.equal(rec.pub, 'Alta Books');
  assert.equal(rec.pyear, 2019);
  assert.equal(rec.lang, 'pt');
  assert.equal(rec.pages, 320);
  assert.deepEqual(rec.src, { p: 'openlibrary', k: 'edition', id: 'OL2M' });
  assert.ok(rec.kw.includes('habitos'));
  assert.equal(imp.byName, SEED_NAME);
  assert.equal(imp.data.title, 'Hábitos Atômicos');
  assert.equal(hist.kind, 'create');
});

test('latinName: troca nome em outro alfabeto pela forma latina entre parênteses', () => {
  assert.equal(latinName('孙武 (Sun Tzu)'), 'Sun Tzu');
  assert.equal(latinName('Machado de Assis'), 'Machado de Assis');
  assert.equal(latinName('Jane Austen (1775-1817)'), 'Jane Austen (1775-1817)');
});

test('classify: mesmo ISBN existe; mesmo livro sem ISBN é conflito; outra edição é nova', () => {
  const ed = fromSearch(doc());
  const byIsbn = [{ cid: 'i9788550807560', title: 'Hábitos Atômicos', author: 'James Clear', isbn: '9788550807560' }];
  const noIsbn = [{ cid: 'thabitos-atomicos_james-clear', title: 'Hábitos atômicos', author: 'James Clear', isbn: '' }];
  const otherEd = [{ cid: 'i9786555000000', title: 'Hábitos Atômicos', author: 'James Clear', isbn: '9788543105758' }];
  assert.equal(classify(ed, byIsbn).status, 'existe');
  assert.equal(classify(ed, noIsbn).status, 'conflito');
  assert.equal(classify(ed, otherEd).status, 'novo');
  assert.equal(classify(ed, []).status, 'novo');
});

test('fromSearch e toCatalogDocs: gênero a partir dos assuntos da obra', () => {
  const e = fromSearch(doc({}, { subject: ['Self-help', 'Personal Growth', 'Habit'] }));
  assert.deepEqual(e.genres, ['autoajuda']);
  assert.deepEqual(toCatalogDocs(e, 1).rec.gen, ['autoajuda']);
  assert.equal('gen' in toCatalogDocs(fromSearch(doc()), 1).rec, false);
});

test('worksQuery: edições brasileiras das obras pedidas', () => {
  assert.equal(worksQuery(['/works/OL1W', 'OL2W']), 'language:por AND (isbn:97885* OR isbn:97865*) AND key:(/works/OL1W OR /works/OL2W)');
  assert.equal(worksQuery(['OL1W'], { brazilOnly: false }), 'language:por AND key:(/works/OL1W)');
});

test('authorName: sem vírgula e com iniciais maiúsculas', () => {
  assert.equal(authorName('COLBERT, DAVID'), 'David Colbert');
  assert.equal(authorName('KOHEI HORIKOSHI'), 'Kohei Horikoshi');
  assert.equal(authorName('MARCELO DEL GRECO'), 'Marcelo Del Greco');
  assert.equal(authorName('MACHADO DE ASSIS'), 'Machado de Assis');
  assert.equal(authorName('ASSIS, MACHADO DE'), 'Machado de Assis');
  assert.equal(authorName("O'BRIEN, TIM"), "Tim O'Brien");
  assert.equal(authorName('JOSÉ ÉDSON'), 'José Édson');
  assert.equal(authorName('Rubem A. Alves'), 'Rubem A. Alves');
  assert.equal(authorName('L. Frank Baum'), 'L. Frank Baum');
  assert.equal(authorName('Cormac McCarthy'), 'Cormac McCarthy');
  assert.equal(authorName('SANTOS FILHO, JOSÉ'), 'José Santos Filho');
});
