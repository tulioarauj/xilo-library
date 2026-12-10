import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NETS, normLink, linkHref, cleanLinks, normBio, BIO_MAX } from '../public/js/links.js';

test('normLink: aceita @usuario, usuario ou o link do perfil', () => {
  assert.equal(normLink('ig', '@marina.le'), 'marina.le');
  assert.equal(normLink('ig', 'marina.le'), 'marina.le');
  assert.equal(normLink('ig', 'https://www.instagram.com/marina.le/?hl=pt'), 'marina.le');
  assert.equal(normLink('tt', 'tiktok.com/@marinaleaqui'), 'marinaleaqui');
  assert.equal(normLink('x', 'https://twitter.com/marina'), 'marina');
  assert.equal(normLink('yt', 'https://www.youtube.com/@canal_da_marina'), 'canal_da_marina');
});

test('normLink: vazio é "" e lixo é null', () => {
  assert.equal(normLink('ig', '   '), '');
  assert.equal(normLink('ig', 'marina le'), null);
  assert.equal(normLink('ig', 'https://evil.com/x'), null);
  assert.equal(normLink('ig', 'a"onmouseover="x'), null);
  assert.equal(normLink('zz', 'marina'), null);
});

test('normLink: Skoob, Goodreads e outro link exigem o site certo e viram https', () => {
  assert.equal(normLink('sk', 'skoob.com.br/usuario/123-marina'), 'https://skoob.com.br/usuario/123-marina');
  assert.equal(normLink('gr', 'http://www.goodreads.com/user/show/1-marina'), 'https://www.goodreads.com/user/show/1-marina');
  assert.equal(normLink('gr', 'https://goodreads.com.evil.net/x'), null);
  assert.equal(normLink('sk', 'https://www.goodreads.com/x'), null);
  assert.equal(normLink('web', 'meublog.com.br'), 'https://meublog.com.br');
  assert.equal(normLink('web', 'javascript:alert(1)'), null);
  assert.equal(normLink('web', 'https://a.com/"><script>'), null);
});

test('linkHref: monta o link e recusa valores adulterados no Firestore', () => {
  assert.equal(linkHref('ig', 'marina.le'), 'https://www.instagram.com/marina.le');
  assert.equal(linkHref('tt', 'marina'), 'https://www.tiktok.com/@marina');
  assert.equal(linkHref('x', 'marina'), 'https://x.com/marina');
  assert.equal(linkHref('yt', 'marina'), 'https://www.youtube.com/@marina');
  assert.equal(linkHref('ig', '../../evil'), '');
  assert.equal(linkHref('web', 'javascript:alert(1)'), '');
  assert.equal(linkHref('sk', 'https://evil.com'), '');
  assert.equal(linkHref('ig', 42), '');
});

test('cleanLinks: só chaves conhecidas e valores válidos', () => {
  assert.deepEqual(cleanLinks({ ig: 'marina', x: 'bad value', foo: 'bar', web: 'https://a.com' }), { ig: 'marina', web: 'https://a.com' });
  assert.deepEqual(cleanLinks(null), {});
});

test('normBio: junta espaços e corta no limite', () => {
  assert.equal(normBio('  Leio\n\nfantasia  '), 'Leio fantasia');
  assert.equal(normBio('x'.repeat(500)).length, BIO_MAX);
  assert.equal(normBio(undefined), '');
});

test('NETS: chaves únicas e ícone em todas', () => {
  assert.equal(new Set(NETS.map(n => n.k)).size, NETS.length);
  for (const n of NETS) assert.ok(n.d);
});
