import { test } from 'node:test';
import assert from 'node:assert/strict';
import { acceptedPush, editPush, loanPush, requestPush } from '../functions/notify.js';

test('pedido de amizade avisa quem recebeu', () => {
  const n = requestPush({ from: 'ana', to: 'bia', fromName: 'Ana Souza' });
  assert.equal(n.to, 'bia');
  assert.equal(n.body, 'Ana Souza quer ser seu amigo no Xilo.');
  assert.equal(n.link, '/?notif=1');
  assert.equal(requestPush({ from: 'ana', to: 'ana' }), null);
  assert.equal(requestPush(undefined), null);
});

test('amizade aceita avisa só quem pediu (lado com acc: 1)', () => {
  assert.equal(acceptedPush('ana', 'bia', { name: 'Bia', acc: 1 }).to, 'ana');
  assert.equal(acceptedPush('ana', 'bia', { name: 'Bia', acc: 1 }).body, 'Bia aceitou seu pedido de amizade.');
  assert.equal(acceptedPush('bia', 'ana', { name: 'Ana' }), null); // o lado de quem aceitou não avisa ninguém
});

test('empréstimo avisa quem pegou emprestado', () => {
  const n = loanPush({ owner: 'ana', ownerName: 'Ana', borrower: 'bia', bookId: 7, title: 'Dom Casmurro' });
  assert.equal(n.to, 'bia');
  assert.equal(n.body, 'Ana registrou que emprestou “Dom Casmurro” para você.');
  assert.equal(loanPush({ owner: 'ana', borrower: 'ana' }), null);
});

test('correção no catálogo avisa quem cadastrou, uma vez por sugestão', () => {
  const e = { cid: 'c1', owner: 'ana', by: 'bia', byName: 'Bia', title: 'Dom Casmurro', at: 5 };
  assert.equal(editPush(undefined, e).to, 'ana');
  assert.equal(editPush({ ...e, at: 3 }, e).to, 'ana');      // sugestão alterada
  assert.equal(editPush(e, e), null);                         // reentrega, nada novo
  assert.equal(editPush(e, undefined), null);                 // apagada
  assert.equal(editPush(undefined, { ...e, by: 'ana' }), null);
});

test('textos longos e nomes vazios', () => {
  const n = loanPush({ owner: 'a', borrower: 'b', ownerName: '', title: 'x'.repeat(100) });
  assert.match(n.body, /^Alguém registrou que emprestou “x{59}…” para você\.$/);
});
