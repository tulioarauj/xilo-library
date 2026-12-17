import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyPatch, applyCopyPatch } from '../public/js/books/catalogSync.js';
import { validIsbn13 as isbn13 } from '../public/js/books/isbn.js';

const cat = { v: 3, title: 'Duna', author: 'Frank Herbert', pages: 680, cover: 'https://x/c.jpg', pub: 'Aleph', pyear: 2017, gen: ['ficcao'] };

test('cópia antiga recebe os dados do catálogo e a versão', () => {
  const b = { id: 1, cid: 'i1', cv: 1, title: 'Duna (Crônicas, #1)', author: 'F. Herbert', pages: 600, cover: '', status: 'reading', page: 100, rating: 4 };
  assert.deepEqual(copyPatch(b, cat), { title: 'Duna', author: 'Frank Herbert', pages: 680, cover: 'https://x/c.jpg', pub: 'Aleph', pyear: 2017, gen: ['ficcao'], cv: 3 });
});

test('cópia já na versão do catálogo não muda', () => {
  assert.equal(copyPatch({ cv: 3, title: 'x' }, cat), null);
  assert.equal(copyPatch({ cv: 5 }, cat), null);
});

test('campo vazio no catálogo não apaga o da cópia', () => {
  const p = copyPatch({ cv: 1, title: 'Duna', author: 'Frank Herbert', pages: 680, cover: 'data:image/jpeg;base64,AAA', sub: 'meu' }, { ...cat, cover: '', sub: '' });
  assert.equal('cover' in p, false);
  assert.equal('sub' in p, false);
});

test('capa removida no catálogo sai da cópia que tinha a mesma', () => {
  const p = copyPatch({ cv: 2, cover: 'https://x/c.jpg' }, { ...cat, cover: '' }, cat);
  assert.equal(p.cover, '');
  const mine = copyPatch({ cv: 2, cover: 'data:image/jpeg;base64,AAA' }, { ...cat, cover: '' }, cat);
  assert.equal('cover' in mine, false);
});

test('páginas: lido fica no fim; progresso não passa do total', () => {
  assert.equal(copyPatch({ cv: 1, status: 'read', page: 600, pages: 600 }, cat).page, 680);
  assert.equal(copyPatch({ cv: 1, status: 'reading', page: 700, pages: 700 }, cat).page, 680);
  assert.equal('page' in copyPatch({ cv: 1, status: 'reading', page: 100, pages: 600 }, cat), false);
});

test('capa com link inválido no catálogo não entra', () => {
  const p = copyPatch({ cv: 1, cover: 'https://ok/a.jpg' }, { ...cat, cover: 'javascript:alert(1)' });
  assert.equal('cover' in p, false);
});

test('ISBN é do registro: a cópia recebe o do catálogo, em 13 dígitos', () => {
  assert.equal(copyPatch({ cv: 1, isbn: '' }, { v: 2, isbn: '9788571262508' }).isbn, '9788571262508');
  assert.equal(copyPatch({ cv: 1, isbn: '9788571262577' }, { v: 2, isbn: '8571262500' }).isbn, '9788571262508');
  assert.equal('isbn' in copyPatch({ cv: 1, isbn: '9788571262508' }, { v: 2, isbn: '' }), false);
  assert.equal('isbn' in copyPatch({ cv: 1, isbn: '9788571262508' }, { v: 2, isbn: 'lixo' }), false);
});

test('isbn13: converte ISBN-10 e recusa dígito errado', () => {
  assert.equal(isbn13('85-7126-250-0'), '9788571262508');
  assert.equal(isbn13('9788571262508'), '9788571262508');
  assert.equal(isbn13('9788571262509'), '');
  assert.equal(isbn13('8571262501'), '');
});

test('force: confere a cópia que já está na versão, sem mexer se nada muda', () => {
  const c = { v: 2, title: 'A ameaça interna', isbn: '9788571262508' };
  assert.equal(copyPatch({ cv: 2, title: 'A ameaça interna', isbn: '' }, c), null);
  assert.deepEqual(copyPatch({ cv: 2, title: 'A ameaça interna', isbn: '' }, c, null, { force: true }), { isbn: '9788571262508', cv: 2 });
  assert.equal(copyPatch({ cv: 2, title: 'A ameaça interna', isbn: '9788571262508' }, c, null, { force: true }), null);
});

test('capa vazia no catálogo não apaga a foto que a pessoa pôs na cópia', () => {
  const b = { cid: 'i1', cv: 1, title: 'Duna', author: 'Frank Herbert', pages: 680, cover: 'data:image/jpeg;base64,MINHA', status: 'want', page: 0 };
  const up = copyPatch(b, { ...cat, cover: '' });
  assert.equal(up.cover, undefined);
  assert.equal(up.cv, 3);
});

test('ISBN com dígito verificador errado no catálogo não vai para a cópia', () => {
  const b = { cid: 'i1', cv: 1, title: 'Duna', author: 'Frank Herbert', pages: 680, cover: 'https://x/c.jpg', pub: 'Aleph', pyear: 2017, gen: ['ficcao'], isbn: '9788576573135', status: 'want', page: 0 };
  assert.deepEqual(copyPatch(b, { ...cat, isbn: '9788576573136' }), { cv: 3 });
});

test('applyCopyPatch muda o objeto da cópia e diz se mudou', () => {
  const b = { cid: 'i1', cv: 1, title: 'Duna', author: 'F. Herbert', pages: 680, cover: '', status: 'read', page: 600 };
  assert.equal(applyCopyPatch(b, cat), true);
  assert.equal(b.author, 'Frank Herbert'); assert.equal(b.page, 680); assert.equal(b.cv, 3);
  assert.equal(applyCopyPatch(b, cat), false);
});
