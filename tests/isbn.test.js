import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanIsbn, isb13, isValidIsbn10, isValidIsbn13, isbn13to10, parseIsbn } from '../public/js/books/isbn.js';

test('cleanIsbn tira espaços e hífens e põe X maiúsculo', () => {
  assert.equal(cleanIsbn(' 85-359-0277-x '), '853590277X');
  assert.equal(cleanIsbn(null), '');
});

test('ISBN-10 válido e inválido', () => {
  assert.ok(isValidIsbn10('0306406152'));
  assert.ok(isValidIsbn10('0-8044-2957-X'));
  assert.ok(!isValidIsbn10('0306406153'));
  assert.ok(!isValidIsbn10('030640615'));
});

test('ISBN-13 válido e inválido', () => {
  assert.ok(isValidIsbn13('978-0-306-40615-7'));
  assert.ok(isValidIsbn13('9798886451740'));
  assert.ok(!isValidIsbn13('9780306406158'));
  assert.ok(!isValidIsbn13('1234567890123'));
});

test('isb13 mantém o comportamento atual', () => {
  assert.equal(isb13('0306406152'), '9780306406157');
  assert.equal(isb13('0-8044-2957-X'), '9780804429573');
  assert.equal(isb13('9780306406157'), '9780306406157');
  // Não confere o dígito verificador (igual ao app antes da mudança)
  assert.equal(isb13('9780306406158'), '9780306406158');
  assert.equal(isb13('1234567890123'), '');
  assert.equal(isb13('Dom Casmurro'), '');
  assert.equal(isb13(''), '');
});

test('ISBN-10 e ISBN-13 equivalentes se convertem nos dois sentidos', () => {
  assert.equal(isbn13to10('9780306406157'), '0306406152');
  assert.equal(isbn13to10('9780804429573'), '080442957X');
  assert.equal(isbn13to10(isb13('8535902775')), '8535902775');
  // 979 não tem ISBN-10
  assert.equal(isbn13to10('9798886451740'), '');
});

test('parseIsbn reconhece, converte e marca a validade', () => {
  assert.deepEqual(parseIsbn('0306406152'), { isbn13: '9780306406157', isbn10: '0306406152', valid: true });
  assert.deepEqual(parseIsbn('978-0-306-40615-7'), { isbn13: '9780306406157', isbn10: '0306406152', valid: true });
  assert.deepEqual(parseIsbn('9780306406158'), { isbn13: '9780306406158', isbn10: '', valid: false });
  assert.equal(parseIsbn('Machado de Assis'), null);
});
