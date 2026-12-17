// Painel admin (Function adminData): números, busca e edição de registros, apagar registro sem cópias, denúncias,
// correções pendentes e "Ligar livros fora do catálogo" (Function linkCopies). Quem não é admin não vê o painel.
import { test, expect } from '@playwright/test';
import { db, newUser, signIn, tab, sheet, toast, uniq, seedBook, seedCatalog, makeAdmin, waitDoc } from './helpers.js';

async function openPanel(page) {
  await tab(page, 'Perfil');
  await page.getByRole('button', { name: 'Configurações' }).click();
  await sheet(page).getByRole('button', { name: 'Painel admin' }).click();
  await expect(sheet(page).getByRole('heading', { name: 'Painel admin' })).toBeVisible();
}

async function adminIn(page, name) {
  const u = await newUser(uniq(name));
  await makeAdmin(u.uid);
  await signIn(page, u);
  return u;
}

test('quem não é admin não vê o painel', async ({ page }) => {
  await signIn(page, await newUser(uniq('Pessoa Comum')));
  await tab(page, 'Perfil');
  await page.getByRole('button', { name: 'Configurações' }).click();
  await expect(sheet(page).getByRole('heading', { name: 'Configurações' })).toBeVisible();
  await expect(sheet(page).getByRole('button', { name: 'Painel admin' })).toHaveCount(0);
});

test('o painel carrega os números pelo servidor', async ({ page }) => {
  await adminIn(page, 'Admin Números');
  await openPanel(page);
  // A primeira chamada da Function no emulador pode demorar
  await expect(sheet(page).getByRole('heading', { name: 'Pessoas' })).toBeVisible({ timeout: 45_000 });
  await expect(sheet(page).getByRole('button', { name: /cadastradas/ })).toBeVisible();
  await expect(sheet(page).getByRole('button', { name: /^\d+ no catálogo$/ })).toBeVisible();
  await expect(sheet(page).getByText('Não consegui')).toHaveCount(0);
  await sheet(page).getByRole('button', { name: /cadastradas/ }).click();
  await expect(sheet(page).getByRole('heading', { name: 'Pessoas' })).toBeVisible();
  await expect(sheet(page).getByPlaceholder('Buscar por nome ou e-mail')).toBeVisible();
});

test('buscar um registro, corrigir e ver no histórico', async ({ page }) => {
  const title = uniq('Registro para corrigir');
  const cid = await seedCatalog({ title, author: 'Dora Lins', pages: 100 });
  await adminIn(page, 'Admin Edita');
  await openPanel(page);
  await sheet(page).getByRole('button', { name: 'Buscar no catálogo' }).click();
  await sheet(page).getByPlaceholder('Título, autor ou ISBN').fill(title);
  await sheet(page).getByRole('button', { name: new RegExp(title) }).click();
  await expect(sheet(page).getByRole('heading', { name: 'Registro do catálogo' })).toBeVisible();
  await expect(sheet(page).getByText('ninguém', { exact: false }).or(sheet(page).getByText('0 pessoas têm este livro'))).toBeVisible({ timeout: 45_000 });

  await sheet(page).locator('[data-a=admf][data-k=pages]').fill('132');
  await sheet(page).getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(toast(page)).toContainText('Registro salvo.');
  const c = await waitDoc(`catalog/${cid}`, d => d.data()?.v === 2);
  expect(c.pages).toBe(132);
  await expect(sheet(page).getByText(/v2/).first()).toBeVisible();

  // ISBN inválido não salva
  await sheet(page).locator('[data-a=admf][data-k=isbn]').fill('123');
  await sheet(page).getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(toast(page)).toContainText('Confira os campos');
});

test('apagar do catálogo só vale para registro que ninguém tem', async ({ page }) => {
  const sem = uniq('Registro sem dono'), com = uniq('Registro com cópia');
  const cidSem = await seedCatalog({ title: sem, author: 'Eli Rosa', pages: 10 });
  const cidCom = await seedCatalog({ title: com, author: 'Eli Rosa', pages: 10 });
  const alguem = await newUser(uniq('Tem Cópia'));
  await seedBook(alguem.uid, { title: com, author: 'Eli Rosa', pages: 10, cid: cidCom, cv: 1 });
  await adminIn(page, 'Admin Apaga');
  await openPanel(page);
  await sheet(page).getByRole('button', { name: 'Buscar no catálogo' }).click();

  await sheet(page).getByPlaceholder('Título, autor ou ISBN').fill(com);
  await sheet(page).getByRole('button', { name: new RegExp(com) }).click();
  await expect(sheet(page).getByText('1 pessoa tem este livro')).toBeVisible({ timeout: 45_000 });
  await expect(sheet(page).getByRole('button', { name: 'Apagar do catálogo' })).toHaveCount(0);
  await sheet(page).getByRole('button', { name: /‹/ }).click();

  await sheet(page).getByPlaceholder('Título, autor ou ISBN').fill(sem);
  await sheet(page).getByRole('button', { name: new RegExp(sem) }).click();
  await sheet(page).getByRole('button', { name: 'Apagar do catálogo' }).click();
  await sheet(page).getByRole('button', { name: 'Toque de novo para apagar do catálogo' }).click();
  await expect(toast(page)).toContainText('Registro apagado do catálogo.');
  await expect.poll(async () => (await db.doc(`catalog/${cidSem}`).get()).exists).toBe(false);
  expect((await db.doc(`catalog/${cidCom}`).get()).exists).toBe(true);
});

test('denúncias: ver e resolver', async ({ page }) => {
  const title = uniq('Livro denunciado');
  const cid = await seedCatalog({ title, author: 'F', pages: 1 });
  await db.doc(`reports/x_book_${cid}`).set({ by: 'x', kind: 'book', target: cid, name: title, reason: 'offensive', text: 'capa estranha', at: Date.now() });
  await adminIn(page, 'Admin Modera');
  await openPanel(page);
  await sheet(page).getByRole('button', { name: /^Denúncias/ }).click();
  const card = sheet(page).locator('.arow', { hasText: title });
  await expect(card).toContainText('capa estranha');
  await card.getByRole('button', { name: 'Resolver' }).click();
  await card.getByRole('button', { name: 'Confirmar' }).click();
  await expect(toast(page)).toContainText('Denúncia resolvida.');
  await expect.poll(async () => (await db.doc(`reports/x_book_${cid}`).get()).exists).toBe(false);
});

test('admin vê e aprova correções de registros de outras pessoas', async ({ page }) => {
  const title = uniq('Correção para o admin');
  const cid = await seedCatalog({ title, author: 'G', pages: 50 }, { uid: 'dona-ausente', name: 'Dona Ausente' });
  await db.doc(`catEdits/${cid}_alguem`).set({ cid, owner: 'dona-ausente', by: 'alguem', byName: 'Alguém', title, changes: { pages: 55 }, old: { pages: 50 }, at: Date.now() });
  await adminIn(page, 'Admin Aprova');
  await tab(page, 'Perfil');
  const card = page.locator('.card', { hasText: title });
  await expect(card).toContainText('sugerida por Alguém');
  await card.getByRole('button', { name: 'Aprovar' }).click();
  const c = await waitDoc(`catalog/${cid}`, d => d.data()?.v === 2);
  expect(c.pages).toBe(55);
});

test('ligar ao catálogo os livros que ficaram fora (pelo servidor)', async ({ page }) => {
  const alguem = await newUser(uniq('Livro Solto'));
  const title = uniq('Fora do catálogo');
  const b = await seedBook(alguem.uid, { title, author: 'Hugo Sá', pages: 77 });
  await adminIn(page, 'Admin Liga');
  await openPanel(page);
  await sheet(page).getByRole('button', { name: 'Ferramentas' }).click();
  await sheet(page).getByRole('button', { name: /Ligar livros fora do catálogo/ }).click();
  await expect(toast(page)).toContainText(/ligados? ao catálogo/, { timeout: 60_000 });
  const linked = await waitDoc(`users/${alguem.uid}/books/${b.id}`, d => !!d.data()?.cid);
  expect((await db.doc(`catalog/${linked.cid}`).get()).data().title).toBe(title);
});
