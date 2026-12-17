// As Cloud Functions usam cópias de public/js/books em functions/shared/ (tools/sync-shared.mjs).
// Este teste falha se alguém mudar o original e esquecer de rodar npm run sync:shared.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { SHARED, expected, outPath } from '../tools/sync-shared.mjs';

test('functions/shared está igual a public/js/books (rode npm run sync:shared)', () => {
  for (const f of SHARED) assert.equal(readFileSync(outPath(f), 'utf8'), expected(f), f);
});

test('functions/shared só tem os arquivos copiados', () => {
  assert.deepEqual(readdirSync(new URL('../functions/shared/', import.meta.url)).sort(), [...SHARED].sort());
});
