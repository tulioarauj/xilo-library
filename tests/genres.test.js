import { test } from 'node:test';
import assert from 'node:assert/strict';
import { genresFromSubjects, cleanGenres, genreName, GENRES, sortedGenres } from '../public/js/books/genres.js';
import { catRecord, missingInCatalog } from '../public/js/books/catalog.js';

test('genresFromSubjects: não ficção', () => {
  assert.deepEqual(genresFromSubjects(['Habit', 'Self-actualization (psychology)', 'Business', 'psychology', 'Personal Growth', 'New York Times bestseller', 'BUSINESS & ECONOMICS / Organizational Behavior', 'PSYCHOLOGY / Social Psychology', 'SELF-HELP / Personal Growth / General.']),
    ['autoajuda', 'psicologia', 'negocios']);
  assert.deepEqual(genresFromSubjects(['History', 'Non-Fiction', 'Science', 'World history', 'Civilization', 'Comics & graphic novels, adaptations', 'nyt:paperback-nonfiction=2018-06-03']), ['historia']);
});

test('genresFromSubjects: ficção', () => {
  assert.deepEqual(genresFromSubjects(['Fiction, Romance, Contemporary', 'Man-woman relationships', 'Fiction', 'Contemporary Women', 'Fiction, romance, contemporary']), ['romance']);
  assert.deepEqual(genresFromSubjects(['Fiction', 'Literary', 'Novela']), ['ficcao']);
  // "history" num romance é tema, não gênero; uma adaptação em quadrinhos não vira gênero
  assert.deepEqual(genresFromSubjects(['Fiction', 'Fantasy fiction', 'Magic', 'History', 'Comics & graphic novels, general', 'Fiction, fantasy, general', 'Novela']), ['fantasia']);
});

test('genresFromSubjects: realismo mágico não vira fantasia', () => {
  assert.deepEqual(genresFromSubjects(['Fiction', 'Magic realism (Literature)', 'Families', 'Colombia, fiction', 'Magical realism']), ['realismo-magico']);
  assert.deepEqual(genresFromSubjects(['Fiction', 'Realismo mágico', 'Novela']), ['realismo-magico']);
});

test('genresFromSubjects: sem assuntos úteis', () => {
  assert.deepEqual(genresFromSubjects([]), []);
  assert.deepEqual(genresFromSubjects(['nyt:hardcover-fiction=2020-01-01', 'New York Times bestseller']), []);
});

test('cleanGenres, genreName e a lista', () => {
  assert.deepEqual(cleanGenres(['fantasia', 'x', 'fantasia', 'romance', 'terror', 'humor']), ['fantasia', 'romance', 'terror']);
  assert.equal(genreName('ficcao-cientifica', 'en'), 'Science fiction');
  assert.equal(new Set(GENRES.map(g => g.k)).size, GENRES.length);
});

test('catálogo: gênero entra no registro e conta como vazio quando a lista está vazia', () => {
  const r = catRecord({ title: 'Duna', author: 'Frank Herbert', pages: 600, cover: '', gen: ['ficcao-cientifica', 'nao-existe'] }, { uid: 'u' });
  assert.deepEqual(r.gen, ['ficcao-cientifica']);
  assert.equal('gen' in catRecord({ title: 'X', author: 'Y', pages: 1, cover: '', gen: [] }, { uid: 'u' }), false);
  assert.deepEqual(missingInCatalog({ gen: [] }, { gen: ['romance'] }, ['gen']), { gen: ['romance'] });
  assert.deepEqual(missingInCatalog({ gen: ['romance'] }, { gen: [] }, ['gen']), {});
});

test('sortedGenres: ordem alfabética do idioma, sem perder nenhum', () => {
  for (const lang of ['pt', 'en', 'es']) {
    const names = sortedGenres(lang).map(g => g[lang]);
    assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, lang, { sensitivity: 'base' })));
    assert.equal(names.length, GENRES.length);
  }
  assert.equal(sortedGenres('pt')[0].pt, 'Arte e cultura');
  assert.equal(genreName('realismo-magico', 'en'), 'Magical realism');
});
