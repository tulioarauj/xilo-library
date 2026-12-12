import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DIST, shouldClose } from '../public/js/sheetdrag.js';

test('arrastar a janela: longe ou rápido fecha; perto e devagar volta', () => {
  assert.equal(shouldClose(DIST + 1, 2000), true);   // longe, mesmo devagar
  assert.equal(shouldClose(80, 100), true);          // puxão rápido
  assert.equal(shouldClose(60, 400), false);         // perto e devagar
  assert.equal(shouldClose(20, 5), false);           // quase nada, mesmo rápido
  assert.equal(shouldClose(0, 0), false);
});
