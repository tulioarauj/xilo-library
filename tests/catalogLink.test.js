import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nz, validIsbn13, isbn13to10, editionKey, kwOf, copyKey, recordFromCopy, linkPatch } from '../functions/catalogLink.js';
import * as T from '../public/js/books/text.js';
import * as D from '../public/js/books/duplicates.js';
import * as I from '../public/js/books/isbn.js';
import * as C from '../public/js/books/catalog.js';

const SAMPLES = [
  { title: 'Nem sinal de asas', author: 'Marcela Dantés', isbn: '' },
  { title: 'Caminho para o grito', author: 'Jarid Arraes', isbn: '978-85-01-11512-9', pub: 'Alfaguara', pyear: 2023 },
  { title: 'Virgínia mordida', author: 'Jeovanna Vieira', isbn: '8535914846' },
  { title: 'Dom Casmurro', author: 'Machado de Assis', isbn: '9788582850350', pub: 'Penguin-Companhia', pyear: 2016, ed: '1ª' },
  { title: 'Ação & Reação: um título bem comprido!', author: 'Fulano de Tal', isbn: '123' },
];

test('mesmas chaves e normalização do app', () => {
  for (const b of SAMPLES) {
    assert.equal(nz(b.title), T.nz(b.title));
    assert.equal(validIsbn13(b.isbn), D.validIsbn13(b.isbn));
    assert.equal(isbn13to10(validIsbn13(b.isbn)), I.isbn13to10(D.validIsbn13(b.isbn)));
    const k = { title: b.title, author: b.author, isbn13: D.validIsbn13(b.isbn), pub: b.pub, year: b.pyear, ed: b.ed };
    assert.equal(editionKey(k), D.editionKey(k));
    assert.equal(copyKey(b), D.editionKey(k));
    assert.deepEqual(kwOf(b.title, b.author), C.kwOf(b.title, b.author));
  }
  assert.equal(copyKey({ title: '  ', author: 'X' }), '');
});

test('registro novo igual ao do app, em nome da dona da cópia', () => {
  const b = { ...SAMPLES[3], pages: 256, cover: 'https://x/c.jpg', lang: 'pt', gen: ['classicos'] };
  const r = recordFromCopy(b, { uid: 'u1', name: 'Mônica', now: 5 });
  const app = C.catRecord({ ...b, cover: b.cover }, { isbn: D.validIsbn13(b.isbn), isbn10: I.isbn13to10(D.validIsbn13(b.isbn)), uid: 'u1', name: 'Mônica', now: 5 });
  for (const k of ['title', 'author', 'pages', 'cover', 'isbn', 't', 'kw', 'by', 'byName', 'at', 'v', 'pub', 'pyear', 'lang', 'ed', 'isbn10', 'src']) assert.deepEqual(r[k], app[k], k);
  assert.equal(recordFromCopy({ title: 'A', author: 'B', cover: 'javascript:x' }, { uid: 'u' }).cover, '');
});

test('linkPatch: completa a cópia e o registro sem trocar nada', () => {
  const c = { v: 3, title: 'T', author: 'A', pages: 200, cover: '', pub: 'Ed' };
  const { copy, cat } = linkPatch({ title: 'T', author: 'A', pages: 0, cover: 'https://x/1.jpg', status: 'read', page: 0 }, 'k', c);
  assert.deepEqual(copy, { cid: 'k', cv: 3, pages: 200, pub: 'Ed', page: 200 });
  assert.deepEqual(cat, { cover: 'https://x/1.jpg' });
  const r2 = linkPatch({ title: 'T', author: 'A', cover: '' }, 'k', { ...c, cover: 'https://x/2.jpg' });
  assert.equal(r2.copy.cover, 'https://x/2.jpg'); assert.deepEqual(r2.cat, {});
});

test('link original da capa grande vai junto para o registro e para as cópias', async () => {
  const { copyPatch, CAT_FIELDS } = await import('../functions/shared/catalogSync.js');
  assert.ok(CAT_FIELDS.includes('bigSrc') && CAT_FIELDS.includes('bigFp'));
  const b = { title: 'T', author: 'A', cover: 'data:image/jpeg;base64,XYZ', bigSrc: 'https://x/big.jpg', bigFp: 'XYZ' };
  const r = recordFromCopy(b, { uid: 'u', now: 1 }), app = C.catRecord(b, { uid: 'u', now: 1 });
  assert.equal(r.bigSrc, 'https://x/big.jpg'); assert.equal(app.bigSrc, r.bigSrc); assert.equal(app.bigFp, 'XYZ');
  assert.equal(C.catRecord({ ...b, bigSrc: 'javascript:x' }, { uid: 'u' }).bigSrc, undefined);
  const up = copyPatch({ cv: 1, cover: '' }, { v: 2, cover: b.cover, bigSrc: b.bigSrc, bigFp: b.bigFp });
  assert.equal(up.bigSrc, b.bigSrc); assert.equal(up.bigFp, 'XYZ');
});
