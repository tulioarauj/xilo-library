// Acessibilidade: campos com rótulo ligado, grupos de botões com nome, busca de amigos com nome
// e seções da ficha que voltam fechadas ao abrir outro livro.
import { test, expect } from '@playwright/test';
import { openApp, signIn, newUser, seedBook, openBook, tab, sheet, uniq } from './helpers.js';

test('campos do cadastro e da busca de amigos têm nome', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Criar conta' }).click();
  for (const name of ['Nome', 'E-mail', 'Senha']) await expect(page.getByLabel(name, { exact: true })).toBeVisible();

  const u = await newUser(uniq('Lia Rocha'));
  const p2 = await page.context().newPage();
  await signIn(p2, u);
  await tab(p2, 'Perfil');
  await expect(p2.getByRole('searchbox', { name: /Nome ou e-mail/ })).toBeVisible();
});

test('formulário do livro: campos e grupos de botões com nome', async ({ page }) => {
  const u = await newUser(uniq('Rui Braga'));
  await signIn(page, u);
  await tab(page, 'Biblioteca');
  await page.getByRole('button', { name: 'Adicionar livro' }).click();
  const s = sheet(page);
  for (const name of ['Título', 'Autor', 'Páginas']) await expect(s.getByLabel(name, { exact: true })).toBeVisible();
  for (const name of ['Status', 'Formatos que você tem']) await expect(s.getByRole('group', { name })).toBeVisible();
  await expect(s.getByRole('group', { name: 'Status' }).getByRole('button', { name: 'Lendo', exact: true })).toBeVisible();
});

test('seção aberta numa ficha volta fechada ao abrir outro livro', async ({ page }) => {
  const u = await newUser(uniq('Ivo Prado'));
  const a = await seedBook(u.uid, { title: uniq('Primeiro livro'), author: 'A' });
  const b = await seedBook(u.uid, { title: uniq('Segundo livro'), author: 'B' });
  await signIn(page, u);
  await openBook(page, a.title);
  const lend = () => sheet(page).getByRole('button', { name: /^Empréstimo/ });
  await lend().click();
  await expect(lend()).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await openBook(page, b.title);
  await expect(lend()).toHaveAttribute('aria-expanded', 'false');
});
