// Regras do Storage (fotos de perfil) no emulador: npm run test:rules
import { after, before, beforeEach, describe, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteObject, getBytes, ref, uploadBytes } from 'firebase/storage';

let env;
before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-xilo',
    storage: { rules: readFileSync(new URL('../storage.rules', import.meta.url), 'utf8') },
  });
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => { await env.clearStorage(); });

const st = (uid, verified = true) => env.authenticatedContext(uid, { email: `${uid}@ex.com`, email_verified: verified }).storage();
const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const put = (s, path, type = 'image/jpeg', data = jpg) => uploadBytes(ref(s, path), data, { contentType: type });

describe('cópias das capas', () => {
  test('quem está logado lê; ninguém grava pelo app', async () => {
    await env.withSecurityRulesDisabled(c => uploadBytes(ref(c.storage(), 'covers/abc'), jpg, { contentType: 'image/jpeg' }));
    await assertSucceeds(getBytes(ref(st('ana'), 'covers/abc')));
    await assertFails(getBytes(ref(st('ana', false), 'covers/abc')));
    await assertFails(getBytes(ref(env.unauthenticatedContext().storage(), 'covers/abc')));
    await assertFails(put(st('ana'), 'covers/xyz'));
    await assertFails(deleteObject(ref(st('ana'), 'covers/abc')));
  });
});

describe('fotos de perfil', () => {
  test('só a própria pessoa envia, em JPEG de até 2 MB, no caminho fixo', async () => {
    await assertSucceeds(put(st('ana'), 'avatars/ana/foto.jpg'));
    await assertSucceeds(put(st('ana'), 'avatars/ana/foto.jpg'));                       // trocar a foto
    await assertFails(put(st('bia'), 'avatars/ana/foto.jpg'));
    await assertFails(put(st('ana', false), 'avatars/ana/foto.jpg'));
    await assertFails(put(st('ana'), 'avatars/ana/outra.jpg'));
    await assertFails(put(st('ana'), 'avatars/ana/foto.jpg', 'image/svg+xml'));
    await assertFails(put(st('ana'), 'avatars/ana/foto.jpg', 'image/jpeg', new Uint8Array(2 * 1024 * 1024 + 1)));
    await assertFails(put(st('ana'), 'qualquer/coisa.jpg'));
  });

  test('quem está logado vê; só a dona apaga', async () => {
    await env.withSecurityRulesDisabled(c => uploadBytes(ref(c.storage(), 'avatars/ana/foto.jpg'), jpg, { contentType: 'image/jpeg' }));
    await assertSucceeds(getBytes(ref(st('bia'), 'avatars/ana/foto.jpg')));
    await assertFails(getBytes(ref(env.unauthenticatedContext().storage(), 'avatars/ana/foto.jpg')));
    await assertFails(deleteObject(ref(st('bia'), 'avatars/ana/foto.jpg')));
    await assertSucceeds(deleteObject(ref(st('ana'), 'avatars/ana/foto.jpg')));
  });
});
