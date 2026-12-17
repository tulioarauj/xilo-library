// Geral: idiomas, aviso de versão nova, sem internet, convite para instalar, páginas estáticas e compartilhar livro.
import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { newUser, signIn, openApp, openBook, sheet, toast, uniq, seedBook, seedCatalog, bookOf } from './helpers.js';

test.describe('em inglês', () => {
  test.use({ locale: 'en-US' });
  test('a tela de entrada e o menu seguem o idioma do aparelho', async ({ page }) => {
    await openApp(page);
    await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await page.getByRole('button', { name: 'Sign in with email' }).click();
    await page.locator('[data-a=lge]').fill((await newUser(uniq('Ivy English'))).email);
    await page.locator('#lgp').fill('senha-forte-123');
    await page.locator('#lgbtn').click();
    await expect(page.getByRole('heading', { name: 'This week' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Menu' }).getByRole('button', { name: 'Library' })).toBeVisible();
  });
});

test.describe('em espanhol', () => {
  test.use({ locale: 'es-ES' });
  test('a tela de entrada em espanhol', async ({ page }) => {
    await openApp(page);
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await expect(page.getByRole('button', { name: /Google/ })).not.toHaveText(/Entrar com Google/);
  });
});

test('aviso de versão nova aparece e pode ser dispensado', async ({ page }) => {
  await page.route(/\/js\/version\.js\?t=/, r => r.fulfill({ contentType: 'text/javascript', body: "export const VERSION = '99.0.0';" }));
  await signIn(page, await newUser(uniq('Lia Versão')));
  const bar = page.locator('#upd');
  await expect(bar).toContainText('Tem versão nova do Xilo Lib.', { timeout: 15_000 });
  await bar.getByRole('button', { name: 'Agora não' }).click();
  await expect(bar).toHaveCount(0);
});

test('sem internet: aviso na tela e as mudanças vão quando a conexão volta', async ({ page, context }) => {
  const u = await newUser(uniq('Mara Offline'));
  const b = await seedBook(u.uid, { title: uniq('Livro offline'), author: 'Nó' });
  await signIn(page, u);
  await context.setOffline(true);
  await expect(page.locator('#off')).toContainText('Sem conexão');
  await openBook(page, b.title);
  await sheet(page).getByRole('button', { name: '5/5' }).click();
  await expect(sheet(page).getByRole('button', { name: '5/5' })).toHaveClass(/y/);
  await page.waitForTimeout(1000);
  expect((await bookOf(u.uid, b.title)).rating).toBe(0);
  await context.setOffline(false);
  await expect(page.locator('#off')).toBeHidden();
  await expect.poll(async () => (await bookOf(u.uid, b.title)).rating, { timeout: 30_000 }).toBe(5);
});

test('compartilhar livro no computador copia o link', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const u = await newUser(uniq('Nara Link'));
  const title = uniq('Para compartilhar');
  const cid = await seedCatalog({ title, author: 'Olavo', pages: 10 });
  await seedBook(u.uid, { title, author: 'Olavo', pages: 10, cid, cv: 1 });
  await page.addInitScript(() => { Object.defineProperty(navigator, 'share', { value: undefined }); Object.defineProperty(navigator, 'canShare', { value: undefined }); });
  await signIn(page, u);
  await openBook(page, title);
  await sheet(page).getByRole('button', { name: 'Compartilhar livro' }).click();
  await expect(toast(page)).toContainText('Link copiado.');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`http://127.0.0.1:5055/?livro=${cid}`);
});

test('convite para instalar no Android aparece e "agora não" esconde', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('xiloEmu', '1'));
  await page.goto('/');
  const inst = page.getByRole('dialog', { name: 'Instalar o Xilo Lib' });
  await expect(inst).toBeVisible({ timeout: 10_000 });
  await inst.getByRole('button', { name: 'Agora não' }).click();
  await expect(inst).toHaveCount(0);
  expect(await page.evaluate(() => !!localStorage.getItem('xiloInst'))).toBe(true);
});

test('privacidade, termos e novidades abrem; novidades traz a versão atual', async ({ page }) => {
  const version = (await readFile(new URL('../../public/js/version.js', import.meta.url), 'utf8')).match(/VERSION = '([\d.]+)'/)[1];
  for (const [path, h] of [['/privacidade.html', 'Privacidade'], ['/termos.html', 'Termos de uso'], ['/novidades.html', 'Novidades']]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: h })).toBeVisible();
  }
  await expect(page.getByText(version).first()).toBeVisible();
  await openApp(page);
  await expect(page.getByRole('link', { name: new RegExp(`Xilo Lib ${version.replace(/\./g, '\\.')}`) })).toBeVisible();
});
