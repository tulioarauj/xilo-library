// Perfil: nome, bio e redes (o amigo vê as redes; a bio é pública), foto (ajustar, enviar ao Storage, remover),
// QR code e sino de notificações vazio.
import { test, expect } from '@playwright/test';
import { deflateSync } from 'node:zlib';
import { db, bucket, newUser, signIn, tab, sheet, toast, uniq, befriend, seedProfile, secondPage } from './helpers.js';

/** PNG de 64×64 de uma cor, sem dependências (o recorte precisa de uma imagem de verdade). */
function png(w = 64, h = 64) {
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = b => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set([30, 106, 75], y * (w * 3 + 1) + 1 + x * 3);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/** Escolhe a foto e espera a reação do app (`depois`), repetindo se não houver nenhuma. Logo após o login os dados
 *  ainda chegam e cada render() redesenha a ficha: o <input> pode ser trocado no meio, e o change do input antigo,
 *  fora da página, não chega ao listener do document (falhava às vezes no CI). */
async function escolherFoto(page, arquivo, depois) {
  await expect(sheet(page).getByRole('heading', { name: 'Editar perfil' })).toBeVisible();
  await expect(async () => {
    await sheet(page).locator('[data-a=phfile]').setInputFiles(arquivo);
    await depois(2000);
  }).toPass({ timeout: 20000 });
}

test('editar nome, bio e redes; o amigo vê', async ({ page, browser }, testInfo) => {
  const u = await newUser(uniq('Gilda Perfil')), amiga = await newUser(uniq('Heloísa Amiga'));
  await befriend(u, amiga);
  await signIn(page, u);
  await tab(page, 'Perfil');
  await page.getByRole('button', { name: 'Adicionar bio e redes' }).click();
  await expect(sheet(page).getByRole('heading', { name: 'Editar perfil' })).toBeVisible();
  const nome = uniq('Gilda Nova');
  await sheet(page).getByLabel('Nome').fill(nome);
  await sheet(page).getByLabel('Bio').fill('Leio de tudo um pouco.');
  await expect(sheet(page).locator('#pbioc')).toHaveText('22/120');
  await sheet(page).locator('[data-a=pnet][data-k=ig]').fill('https://www.instagram.com/gilda.le/');
  await sheet(page).locator('[data-a=pnet][data-k=gr]').fill('https://exemplo.com/gilda');
  await sheet(page).getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(toast(page)).toContainText('Confira: Goodreads');
  await sheet(page).locator('[data-a=pnet][data-k=gr]').fill('');
  await sheet(page).getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(toast(page)).toContainText('Perfil salvo.');
  await expect(page.getByRole('heading', { name: nome })).toBeVisible();
  await expect(page.getByText('Leio de tudo um pouco.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Instagram' })).toHaveAttribute('href', 'https://www.instagram.com/gilda.le');

  await expect.poll(async () => (await db.doc(`profiles/${u.uid}`).get()).data()).toMatchObject({ name: nome, bio: 'Leio de tudo um pouco.' });
  expect((await db.doc(`users/${u.uid}/shared/links`).get()).data()).toEqual({ ig: 'gilda.le' });

  const pa = await secondPage(browser, testInfo);
  await signIn(pa, amiga);
  await tab(pa, 'Perfil');
  await pa.getByRole('button', { name: nome }).click();
  await expect(pa.getByText('Leio de tudo um pouco.')).toBeVisible();
  await expect(pa.getByRole('link', { name: 'Instagram' })).toBeVisible();
  await pa.context().close();
});

test('a foto ajustada vai para o Storage em JPEG', async ({ page }) => {
  const u = await newUser(uniq('Inês Foto'));
  await signIn(page, u);
  await tab(page, 'Perfil');
  await page.getByRole('button', { name: 'Configurações' }).click();
  await sheet(page).getByRole('button', { name: 'Editar perfil' }).click();
  const dlg = page.getByRole('dialog', { name: 'Ajustar foto' });
  await escolherFoto(page, { name: 'eu.png', mimeType: 'image/png', buffer: png() }, timeout => expect(dlg).toBeVisible({ timeout }));
  await dlg.getByRole('button', { name: 'Usar foto' }).click();
  await expect(dlg).toBeHidden();
  const file = bucket.file(`avatars/${u.uid}/foto.jpg`);
  await expect.poll(async () => (await file.exists())[0]).toBe(true);
  expect((await file.getMetadata())[0].contentType).toBe('image/jpeg');
  // O link no perfil não dá para conferir aqui: o emulador devolve link http e as regras só aceitam https
  // (o que as regras aceitam está em rules-tests/firestore.spec.js)
});

test('remover a foto apaga o arquivo e limpa o perfil', async ({ page }) => {
  const u = await newUser(uniq('Jussara Foto'));
  await bucket.file(`avatars/${u.uid}/foto.jpg`).save(png(), { contentType: 'image/jpeg' });
  await seedProfile(u, { photo: 'https://firebasestorage.googleapis.com/v0/b/demo-xilo.appspot.com/o/avatars%2Fx%2Ffoto.jpg?alt=media' });
  await signIn(page, u);
  await tab(page, 'Perfil');
  await page.getByRole('button', { name: 'Configurações' }).click();
  await sheet(page).getByRole('button', { name: 'Editar perfil' }).click();
  await sheet(page).getByRole('button', { name: 'Remover foto' }).click();
  await expect(toast(page)).toContainText('Foto removida.');
  await expect.poll(async () => (await db.doc(`profiles/${u.uid}`).get()).data()?.photo).toBe('');
  await expect.poll(async () => (await bucket.file(`avatars/${u.uid}/foto.jpg`).exists())[0]).toBe(false);
});

test('foto que não é imagem é recusada', async ({ page }) => {
  await signIn(page, await newUser(uniq('João Foto')));
  await tab(page, 'Perfil');
  await page.getByRole('button', { name: 'Adicionar bio e redes' }).click();
  await escolherFoto(page, { name: 'nota.txt', mimeType: 'text/plain', buffer: Buffer.from('oi') },
    timeout => expect(toast(page)).toContainText('Escolha uma imagem.', { timeout }));
});

test('meu QR code mostra o link de convite', async ({ page }) => {
  const u = await newUser(uniq('Kátia QR'));
  await signIn(page, u);
  await tab(page, 'Perfil');
  await page.getByRole('button', { name: 'Meu QR code' }).click();
  await expect(sheet(page).getByText(`?add=${u.uid}`)).toBeVisible();
  await expect(sheet(page).getByRole('img', { name: 'QR' })).toBeVisible();
});

test('sino sem notificações', async ({ page }) => {
  await signIn(page, await newUser(uniq('Lúcia Sino')));
  await tab(page, 'Perfil');
  await page.getByRole('button', { name: 'Notificações' }).click();
  await expect(sheet(page).getByText('Nenhuma notificação por enquanto.')).toBeVisible();
});
