// Conta: criar com e-mail (e confirmar), entrar, erros de login, esqueci a senha, sair, baixar meus dados e excluir a conta.
import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { PROJECT, auth, db, newUser, openApp, signIn, addManual, tab, sheet, toast, uniq, waitDoc } from './helpers.js';

const AUTH = `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`;
// Links que o emulador de Auth "enviaria" por e-mail
const oobLinks = async (email, type) => (await (await fetch(`${AUTH}/emulator/v1/projects/${PROJECT}/oobCodes`)).json()).oobCodes.filter(c => c.email === email && c.requestType === type);

test('criar conta com e-mail, confirmar e entrar', async ({ page }) => {
  const name = uniq('Ana Souza'), email = `ana.${Date.now().toString(36)}@teste.xilo`;
  await openApp(page);
  await expect(page.getByRole('button', { name: 'Entrar com Google' })).toBeVisible();
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await page.locator('[data-a=lgn]').fill(name);
  await page.locator('[data-a=lge]').fill(email);
  await page.locator('#lgp').fill('123');
  await page.locator('#lgbtn').click();
  await expect(page.locator('#lgerr')).not.toBeEmpty(); // senha curta
  await page.locator('#lgp').fill('senha-forte-123');
  await page.locator('#lgbtn').click();

  await expect(page.getByRole('heading', { name: 'Confirme seu e-mail' })).toBeVisible();
  await page.getByRole('button', { name: 'Já confirmei' }).click();
  await expect(toast(page)).toContainText('Ainda não confirmado');

  // Abre o link do e-mail de confirmação
  await expect.poll(async () => (await oobLinks(email, 'VERIFY_EMAIL')).length).toBeGreaterThan(0);
  const [link] = await oobLinks(email, 'VERIFY_EMAIL');
  expect((await fetch(link.oobLink)).ok).toBe(true);

  await page.getByRole('button', { name: 'Já confirmei' }).click();
  await expect(page.getByRole('heading', { name: 'Esta semana' })).toBeVisible();
  const u = await auth.getUserByEmail(email);
  const prof = await waitDoc(`profiles/${u.uid}`);
  expect(prof.name).toBe(name);
  expect(prof.uid).toBe(u.uid);
});

test('entrar: senha errada, conta inexistente e e-mail não confirmado', async ({ page }) => {
  const u = await newUser('Bruno Lima');
  await openApp(page);
  await page.getByRole('button', { name: 'Entrar com e-mail' }).click();
  await page.locator('[data-a=lge]').fill(u.email);
  await page.locator('#lgp').fill('senha-errada');
  await page.locator('#lgbtn').click();
  await expect(page.locator('#lgerr')).not.toBeEmpty();
  await expect(page.getByRole('heading', { name: 'Esta semana' })).toHaveCount(0);

  await page.locator('[data-a=lge]').fill('ninguem.' + Date.now() + '@teste.xilo');
  await page.locator('#lgp').fill('qualquer-senha');
  await page.locator('#lgbtn').click();
  await expect(page.locator('#lgerr')).not.toBeEmpty();

  const nv = await newUser('Carla Nunes', { verified: false });
  await page.locator('[data-a=lge]').fill(nv.email);
  await page.locator('#lgp').fill(nv.password);
  await page.locator('#lgbtn').click();
  await expect(page.getByRole('heading', { name: 'Confirme seu e-mail' })).toBeVisible();
  await page.getByRole('button', { name: 'Usar outra conta' }).click();
  await expect(page.getByRole('button', { name: 'Entrar com Google' })).toBeVisible();
});

test('esqueci a senha manda o link de redefinição', async ({ page }) => {
  const u = await newUser('Davi Rocha');
  await openApp(page);
  await page.getByRole('button', { name: 'Entrar com e-mail' }).click();
  await page.getByRole('button', { name: 'Esqueci a senha' }).click();
  await expect(page.getByRole('heading', { name: 'Esqueci a senha' })).toBeVisible();
  await page.locator('[data-a=lge]').fill(u.email);
  await page.getByRole('button', { name: 'Enviar link' }).click();
  await expect(toast(page)).toContainText('enviamos um link');
  await expect.poll(async () => (await oobLinks(u.email, 'PASSWORD_RESET')).length).toBe(1);
});

test('sair volta para a tela de entrada e a sessão continua ao recarregar', async ({ page }) => {
  const u = await newUser('Elisa Prado');
  await signIn(page, u);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Esta semana' })).toBeVisible();
  await tab(page, 'Perfil');
  await page.getByRole('button', { name: 'Configurações' }).click();
  await expect(sheet(page).getByText(u.email)).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Sair' }).click();
  await expect(page.getByRole('button', { name: 'Entrar com Google' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Menu' })).toBeHidden();
});

test('baixar meus dados traz a biblioteca em JSON', async ({ page }) => {
  const u = await newUser('Fábio Melo');
  await signIn(page, u);
  const title = uniq('Livro exportado');
  await addManual(page, { title, author: 'Autora Teste', pages: 120 });
  await tab(page, 'Perfil');
  await page.getByRole('button', { name: 'Configurações' }).click();
  const dl = page.waitForEvent('download');
  await sheet(page).getByRole('button', { name: 'Baixar meus dados' }).click();
  const file = await (await dl).path();
  const data = JSON.parse(await readFile(file, 'utf8'));
  expect(JSON.stringify(data)).toContain(title);
  expect(JSON.stringify(data)).toContain(u.email);
});

test('excluir a conta apaga a biblioteca e o login, e o catálogo fica sem o nome', async ({ page }) => {
  const u = await newUser('Gabi Torres');
  await signIn(page, u);
  const title = uniq('Livro da Gabi');
  await addManual(page, { title, author: 'Autor Qualquer', pages: 90 });
  await expect.poll(async () => (await db.collection('catalog').where('title', '==', title).get()).size).toBe(1);

  await tab(page, 'Perfil');
  await page.getByRole('button', { name: 'Configurações' }).click();
  await sheet(page).getByRole('button', { name: 'Excluir minha conta' }).click();
  const go = sheet(page).locator('[data-a=delgo]');
  await expect(go).toBeDisabled();
  await sheet(page).locator('[data-a=dconf]').fill('EXCLUIR');
  await sheet(page).locator('#dpw').fill(u.password);
  await expect(go).toBeEnabled();
  await go.click();

  await expect(page.getByRole('button', { name: 'Entrar com Google' })).toBeVisible({ timeout: 30_000 });
  await expect(toast(page)).toContainText('Sua conta foi excluída');
  await expect(auth.getUser(u.uid)).rejects.toThrow();
  expect((await db.collection(`users/${u.uid}/books`).get()).size).toBe(0);
  expect((await db.doc(`profiles/${u.uid}`).get()).exists).toBe(false);
  const rec = (await db.collection('catalog').where('title', '==', title).get()).docs[0].data();
  expect(rec.by).not.toBe(u.uid);
  expect(rec.byName).not.toBe(u.name);
});
