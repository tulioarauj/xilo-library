import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VERSION } from '../public/js/version.js';

test('VERSION igual à do package.json', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(VERSION, pkg.version);
  assert.match(VERSION, /^\d+\.\d+\.\d+$/);
});

test('aviso de versão nova: lê a versão do arquivo e compara', async () => {
  const { parseVersion, isNewer } = await import('../public/js/version.js');
  assert.equal(parseVersion("export const VERSION = '1.2.0';"), '1.2.0');
  assert.equal(parseVersion('<html>erro</html>'), null);
  assert.equal(parseVersion(undefined), null);
  assert.equal(isNewer('1.2.0', '1.1.2'), true);
  assert.equal(isNewer('1.10.0', '1.9.9'), true);
  assert.equal(isNewer('2.0.0', '1.99.99'), true);
  assert.equal(isNewer('1.1.2', '1.1.2'), false);
  assert.equal(isNewer('1.1.1', '1.1.2'), false);
});
