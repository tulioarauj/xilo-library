import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avatarPath, cleanPhoto, googlePhotoLarge, isGooglePhoto, withVersion } from '../public/js/photo.js';

test('foto aceita só https', () => {
  const ok = 'https://firebasestorage.googleapis.com/v0/b/x/o/avatars%2Fa%2Ffoto.jpg?alt=media&token=t';
  assert.equal(cleanPhoto(ok), ok);
  assert.equal(cleanPhoto('http://exemplo.com/a.jpg'), '');
  assert.equal(cleanPhoto('javascript:alert(1)'), '');
  assert.equal(cleanPhoto('https://x.com/"onerror=1'), '');
  assert.equal(cleanPhoto('https://x.com/' + 'a'.repeat(2000)), '');
  assert.equal(cleanPhoto(null), '');
});

test('reconhece a foto do Google e pede a versão de 512 px', () => {
  const g = 'https://lh3.googleusercontent.com/a/ACg8ocK=s96-c';
  assert.equal(isGooglePhoto(g), true);
  assert.equal(isGooglePhoto('https://googleusercontent.com.mal.com/a'), false);
  assert.equal(isGooglePhoto('https://firebasestorage.googleapis.com/v0/b/x/o/a'), false);
  assert.equal(isGooglePhoto(''), false);
  assert.equal(googlePhotoLarge(g), 'https://lh3.googleusercontent.com/a/ACg8ocK=s512-c');
  assert.equal(googlePhotoLarge('https://lh3.googleusercontent.com/a/x'), 'https://lh3.googleusercontent.com/a/x');
});

test('caminho do arquivo e versão no link', () => {
  assert.equal(avatarPath('abc'), 'avatars/abc/foto.jpg');
  assert.equal(withVersion('https://a/o/x?alt=media&token=t', 5), 'https://a/o/x?alt=media&token=t&v=5');
  assert.equal(withVersion('https://a/x', 5), 'https://a/x?v=5');
});
