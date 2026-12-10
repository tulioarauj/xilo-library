import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reportDoc, reportId, reasonOk, notBlocked, REPORT_TEXT_MAX } from '../public/js/safety.js';

test('reportId: uma denúncia por pessoa e alvo', () => {
  assert.equal(reportId('u1', 'user', 'u2'), 'u1_user_u2');
  assert.equal(reportId('u1', 'book', 'abc'), 'u1_book_abc');
});

test('reasonOk: só motivos do tipo', () => {
  assert.ok(reasonOk('user', 'harass'));
  assert.ok(!reasonOk('book', 'harass'));
  assert.ok(!reasonOk('x', 'other'));
});

test('reportDoc: monta e valida', () => {
  const d = reportDoc({ by: 'u1', kind: 'user', target: 'u2', name: 'Bia', reason: 'offensive', text: '  feio  ', at: 5 });
  assert.deepEqual(d, { by: 'u1', kind: 'user', target: 'u2', name: 'Bia', reason: 'offensive', text: 'feio', at: 5 });
  assert.equal(reportDoc({ by: 'u1', kind: 'user', target: 'u1', reason: 'offensive' }), null, 'não denuncia a si mesmo');
  assert.equal(reportDoc({ by: 'u1', kind: 'user', target: 'u2', reason: 'spam' }), null, 'motivo de outro tipo');
  assert.equal(reportDoc({ by: 'u1', kind: 'book', target: 'c1', reason: 'other', text: ' ' }), null, '"Outro" pede explicação');
  assert.equal(reportDoc({ by: 'u1', kind: 'book', target: 'c1', reason: 'other', text: 'x'.repeat(900) }).text.length, REPORT_TEXT_MAX);
});

test('notBlocked: esconde bloqueados', () => {
  const l = [{ uid: 'a' }, { uid: 'b' }, { uid: 'c' }];
  assert.deepEqual(notBlocked(l, [{ uid: 'b' }]).map(x => x.uid), ['a', 'c']);
  assert.deepEqual(notBlocked([{ from: 'a' }, { from: 'b' }], [{ uid: 'a' }], 'from'), [{ from: 'b' }]);
  assert.deepEqual(notBlocked(l, null), l);
});

test('upsertReq: o mesmo pedido não duplica', async () => {
  const { upsertReq } = await import('../public/js/safety.js');
  const r = { from: 'a', to: 'b', at: 1 };
  let l = upsertReq([], r);
  l = upsertReq(l, { ...r, at: 2 });
  assert.equal(l.length, 1);
  assert.equal(l[0].at, 2);
  assert.equal(upsertReq(l, { from: 'a', to: 'c' }).length, 2);
});

test('upsertFriend: o mesmo amigo não duplica', async () => {
  const { upsertFriend } = await import('../public/js/safety.js');
  const l = upsertFriend(upsertFriend([{ uid: 'x' }], { uid: 'b', name: 'B' }), { uid: 'b', name: 'B2' });
  assert.deepEqual(l.map(f => f.uid), ['x', 'b']);
  assert.equal(l[1].name, 'B2');
});
