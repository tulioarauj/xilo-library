import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyPatch } from '../functions/catalogSync.js';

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
