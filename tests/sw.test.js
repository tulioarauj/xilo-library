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

// Fotos de perfil: o service worker só guarda a imagem (link com alt=media e token, que abre sem login).
// A consulta de metadados do getDownloadURL (mesmo caminho, sem alt=media) precisa do login: se o service worker
// a pegasse e pedisse de novo sem o cabeçalho Authorization, o Storage negaria (403) e trocar a foto falharia.
test('o service worker só pega a imagem da foto de perfil, não os metadados', () => {
  const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  const AVATAR = new Function(sw.match(/const AVATAR = ([^\n]*);/)[0] + ' return AVATAR')();
  const base = 'https://firebasestorage.googleapis.com/v0/b/xilo-library.firebasestorage.app/o/avatars%2Fabc123%2Ffoto.jpg';
  assert.ok(AVATAR.test(base + '?alt=media&token=1f2e3d&v=1798037779794'));
  assert.ok(AVATAR.test(base + '?token=1f2e3d&alt=media'));
  assert.ok(!AVATAR.test(base), 'metadados (getDownloadURL)');
  assert.ok(!AVATAR.test(base + '?v=1'));
  assert.ok(!AVATAR.test('https://firebasestorage.googleapis.com/v0/b/x/o/covers%2Fab.jpg?alt=media'));
});
