// O service worker guarda os módulos do app para abrir sem internet: um módulo fora da lista quebra o app offline.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

test('todo módulo de public/js está na lista SHELL do sw.js', () => {
  const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  const shell = JSON.parse(sw.match(/const SHELL = (\[[^\]]*\])/)[1].replace(/'/g, '"'));
  const mods = readdirSync(new URL('../public/js/', import.meta.url), { recursive: true }).map(f => 'js/' + String(f).replace(/\\/g, '/')).filter(f => f.endsWith('.js'));
  assert.deepEqual(mods.filter(m => !shell.includes(m)), []);
});
