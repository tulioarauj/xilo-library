import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mutualFriends } from '../functions/friends.js';

const ab = { from: 'a', to: 'b', fromName: 'Ana', fromPhoto: 'https://x/a.jpg', toName: 'Bia (antigo)', toPhoto: '', at: 1 };
const ba = { from: 'b', to: 'a', fromName: 'Bia', fromPhoto: 'https://x/b.jpg', toName: 'Ana', toPhoto: '', at: 2 };

test('pedidos cruzados viram amizade dos dois lados, com acc nos dois', () => {
  assert.deepEqual(mutualFriends(ab, ba, 9), {
    'users/a/friends/b': { name: 'Bia', photo: 'https://x/b.jpg', at: 9, acc: 1 },
    'users/b/friends/a': { name: 'Ana', photo: 'https://x/a.jpg', at: 9, acc: 1 },
  });
});

test('nome e foto vêm de quem é a pessoa (o pedido dela), senão do outro pedido', () => {
  const r = mutualFriends({ ...ab, fromName: '' }, { ...ba, fromPhoto: '' }, 9);
  assert.equal(r['users/b/friends/a'].name, 'Ana');
  assert.equal(r['users/a/friends/b'].photo, '');
});

test('pedidos que não são um o contrário do outro não viram amizade', () => {
  assert.equal(mutualFriends(ab, { ...ba, to: 'c' }), null);
  assert.equal(mutualFriends(ab, ab), null);
  assert.equal(mutualFriends(ab, null), null);
  assert.equal(mutualFriends({ ...ab, to: 'a' }, { ...ba, from: 'a' }), null);
});
