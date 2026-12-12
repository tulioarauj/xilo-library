import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anonPatch, chunks, exportData, confirmOk } from '../public/js/account.js';

test('anonPatch: limpa só o que é da pessoa', () => {
  assert.deepEqual(anonPatch({ by: 'u1', byName: 'Ana', from: '' }, 'u1'), { by: '', byName: '' });
  assert.deepEqual(anonPatch({ by: 'adm', byName: 'Admin', from: 'u1' }, 'u1'), { from: '' });
  assert.deepEqual(anonPatch({ by: 'u1', from: 'u1' }, 'u1'), { by: '', byName: '', from: '' });
  assert.equal(anonPatch({ by: 'outro', from: '' }, 'u1'), null);
  assert.equal(anonPatch(null, 'u1'), null);
});

test('chunks: divide em lotes', () => {
  assert.deepEqual(chunks([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(chunks([], 2), []);
});

test('exportData: reúne os dados da pessoa', () => {
  const d = exportData({
    user: { uid: 'u1', email: 'a@b.c', displayName: 'Ana' }, profile: { name: 'Ana', photo: '' }, goal: 300, yg: { 2026: 20 },
    books: [{ id: 1 }], sessions: [{ id: 's' }], notes: { 1: 'oi' }, lists: [{ id: 'l1', name: 'TikTok', priv: true, books: [1], at: 5 }],
    friends: [{ uid: 'u2', name: 'Bia', photo: 'x' }], loans: [], now: new Date('2026-12-09T12:00:00Z'),
  });
  assert.equal(d.exportedAt, '2026-12-09T12:00:00.000Z');
  assert.equal(d.account.email, 'a@b.c');
  assert.deepEqual(d.lists, [{ id: 'l1', name: 'TikTok', private: true, books: [1] }]);
  assert.deepEqual(d.friends, [{ uid: 'u2', name: 'Bia' }]);
  assert.equal(d.goals.weeklyPages, 300);
  assert.deepEqual(d.blocked, []);
  assert.deepEqual(d.reportsSent, []);
});

test('exportData: bloqueios e denúncias enviadas', () => {
  const d = exportData({
    user: { uid: 'u1' }, blocked: [{ uid: 'u3', name: 'Caio', photo: 'p', at: 1 }],
    reports: [{ by: 'u1', kind: 'user', target: 'u3', name: 'Caio', reason: 'harass', text: '', at: 2 }],
  });
  assert.deepEqual(d.blocked, [{ uid: 'u3', name: 'Caio' }]);
  assert.deepEqual(d.reportsSent, [{ kind: 'user', target: 'u3', name: 'Caio', reason: 'harass', text: '', at: 2 }]);
});

test('confirmOk: exige a palavra EXCLUIR', () => {
  assert.equal(confirmOk(' excluir '), true);
  assert.equal(confirmOk('exclui'), false);
});

test('checkAuthForm: valida e-mail, nome e senha', async () => {
  const { checkAuthForm } = await import('../public/js/account.js');
  assert.equal(checkAuthForm('in', { email: 'x', pw: '123456' }), 'E-mail inválido.');
  assert.equal(checkAuthForm('in', { email: 'a@b.co', pw: '' }), 'Digite sua senha.');
  assert.equal(checkAuthForm('up', { email: 'a@b.co', pw: '123456' }), 'Digite seu nome.');
  assert.equal(checkAuthForm('up', { name: 'Ana', email: 'a@b.co', pw: '123' }), 'A senha precisa de pelo menos 6 caracteres.');
  assert.equal(checkAuthForm('up', { name: 'Ana', email: 'a@b.co', pw: '123456' }), '');
  assert.equal(checkAuthForm('reset', { email: 'a@b.co' }), '');
});

test('authMsg: traduz os códigos do Firebase', async () => {
  const { authMsg } = await import('../public/js/account.js');
  assert.equal(authMsg('auth/invalid-credential'), 'E-mail ou senha incorretos.');
  assert.match(authMsg('auth/email-already-in-use'), /Já existe uma conta/);
  assert.equal(authMsg('auth/qualquer'), 'Não foi possível entrar. Tente de novo.');
});

test('exportação lista os aparelhos com notificações sem o código de envio', async () => {
  const { exportData } = await import('../public/js/account.js');
  const d = exportData({ user: { uid: 'u' }, devices: [{ token: 'segredo', label: 'Chrome · Android', at: 5 }] });
  assert.deepEqual(d.pushDevices, [{ label: 'Chrome · Android', at: 5 }]);
  assert.equal(JSON.stringify(d).includes('segredo'), false);
});
