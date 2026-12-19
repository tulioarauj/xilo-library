import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anonCopy, isCatalogSub, SOURCE, TARGET } from '../tools/copiar-staging.mjs';

test('copiar-staging: destino é o staging, nunca a produção', () => {
  assert.equal(SOURCE, 'xilo-library');
  assert.equal(TARGET, 'xilo-library-staging');
});

test('anonCopy: tira quem cadastrou, editou e sugeriu, e mantém o resto', () => {
  assert.deepEqual(anonCopy({ title: '1984', by: 'u1', byName: 'Ana', v: 3 }), { title: '1984', by: '', byName: '', v: 3 });
  assert.deepEqual(anonCopy({ kind: 'approve', by: 'adm', byName: 'Admin', from: 'u2', v: 2 }), { kind: 'approve', by: '', byName: '', from: '', v: 2 });
  assert.deepEqual(anonCopy({ title: 'x' }), { title: 'x' });
  const d = { by: 'u1' }; anonCopy(d); assert.equal(d.by, 'u1');
});

test('isCatalogSub: só history e imports de catalog/{cid}', () => {
  assert.ok(isCatalogSub('catalog/abc/history/h1'));
  assert.ok(isCatalogSub('catalog/abc/imports/i1'));
  assert.ok(!isCatalogSub('users/u1/history/h1'));
  assert.ok(!isCatalogSub('catalog/abc/outra/x'));
});
