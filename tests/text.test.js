import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nz, slug, tKey } from '../public/js/books/text.js';

test('nz tira acentos, pontuação e caixa', () => {
  assert.equal(nz('  Memórias Póstumas de Brás Cubas! '), 'memorias postumas de bras cubas');
  assert.equal(nz(null), '');
});

test('slug liga palavras com hífen e corta em 60', () => {
  assert.equal(slug('O Cortiço'), 'o-cortico');
  assert.equal(slug('a'.repeat(80)).length, 60);
});

test('tKey é a chave antiga do catálogo (sem mudança)', () => {
  assert.equal(tKey('Dom Casmurro', 'Machado de Assis'), 'tdom-casmurro_machado-de-assis');
  // Mesmo título e autor com acentos e caixa diferentes geram a mesma chave
  assert.equal(tKey('DOM CASMURRO', 'machado de assís'), tKey('Dom Casmurro', 'Machado de Assis'));
});
