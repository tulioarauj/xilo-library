// Listas de leitura: criar (para amigos ou só para mim), adicionar livros pela lista, pela ficha e pelo catálogo,
// renomear, mudar quem vê e apagar.
import { test, expect } from '@playwright/test';
import { db, newUser, signIn, openBook, tab, sheet, toast, uniq, seedBook, seedCatalog, bookOf } from './helpers.js';

const lists = (uid, col = 'lists') => db.collection(`users/${uid}/${col}`).get().then(g => g.docs.map(d => ({ id: d.id, ...d.data() })));

async function newList(page, name, { priv = false } = {}) {
  await tab(page, 'Listas');
  await page.getByRole('button', { name: '+ Nova lista' }).click();
  await sheet(page).locator('#lnm').fill(name);
  if (priv) await sheet(page).getByRole('button', { name: /Só eu/ }).click();
  await sheet(page).getByRole('button', { name: 'Criar lista' }).click();
  await expect(page.getByRole('heading', { name: new RegExp(name) })).toBeVisible();
}

test('criar lista e adicionar livros da biblioteca', async ({ page }) => {
  const u = await newUser('Beatriz Souto');
  const a = await seedBook(u.uid, { title: uniq('Primeiro'), author: 'X' });
  await seedBook(u.uid, { title: uniq('Segundo'), author: 'Y' });
  await signIn(page, u);
  const name = uniq('Clube do livro');
  await newList(page, name);
  await expect(page.getByText('Lista vazia.')).toBeVisible();
  await page.getByRole('button', { name: '+ Adicionar livros' }).click();
  await sheet(page).getByRole('searchbox').fill(a.title);
  const row = sheet(page).locator('#lpr [data-a=lpt]');
  await expect(row).toHaveCount(1);
  await row.click();
  await expect(row).toHaveAttribute('aria-pressed', 'true');
  await sheet(page).getByRole('button', { name: 'Pronto' }).click();
  await expect(page.getByText('1 livro')).toBeVisible();
  await expect(page.getByRole('button', { name: new RegExp(a.title) })).toBeVisible();
  await expect.poll(async () => (await lists(u.uid)).map(l => [l.name, l.books])).toEqual([[name, [a.id]]]);

  await page.getByRole('button', { name: '‹ Listas' }).click();
  await expect(page.getByRole('button', { name: new RegExp(`${name}.*1 livro`) })).toBeVisible();
});

test('lista privada fica em plists e mostra o cadeado', async ({ page }) => {
  const u = await newUser('Caio Dutra');
  await signIn(page, u);
  const name = uniq('Segredo');
  await newList(page, name, { priv: true });
  await expect(page.getByText('Só você vê')).toBeVisible();
  await expect.poll(async () => (await lists(u.uid, 'plists')).map(l => l.name)).toEqual([name]);
  expect(await lists(u.uid)).toEqual([]);
});

test('renomear, tornar privada e apagar sem apagar os livros', async ({ page }) => {
  const u = await newUser('Diana Farias');
  const b = await seedBook(u.uid, { title: uniq('Livro da lista'), author: 'Z' });
  await signIn(page, u);
  const name = uniq('Viagem');
  await newList(page, name);
  await page.getByRole('button', { name: '+ Adicionar livros' }).click();
  await sheet(page).locator('#lpr [data-a=lpt]').first().click();
  await sheet(page).getByRole('button', { name: 'Pronto' }).click();

  // Grade é o padrão; a escolha de ver em lista fica guardada
  const grid = page.getByRole('group', { name: 'Mostrar como' });
  await expect(grid.getByRole('button', { name: 'Grade' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#app .grid .bk', { hasText: b.title })).toBeVisible();
  await grid.getByRole('button', { name: 'Lista' }).click();
  await expect(page.locator('#app .row', { hasText: b.title })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('xiloLv'))).toBe('l');

  await page.getByRole('button', { name: 'Editar lista' }).click();
  const novo = uniq('Férias');
  await sheet(page).locator('#lnm').fill(novo);
  await sheet(page).getByRole('button', { name: /Só eu/ }).click();
  await sheet(page).getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByRole('heading', { name: new RegExp(novo) })).toBeVisible();
  await expect.poll(async () => (await lists(u.uid, 'plists')).map(l => [l.name, l.books])).toEqual([[novo, [b.id]]]);
  await expect.poll(async () => (await lists(u.uid)).length).toBe(0);

  // Apagar fica dentro de Editar lista
  await page.getByRole('button', { name: 'Editar lista' }).click();
  await sheet(page).getByRole('button', { name: 'Apagar lista' }).click();
  await sheet(page).getByRole('button', { name: 'Toque de novo para apagar a lista' }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Listas de leitura' })).toBeVisible();
  await expect.poll(async () => (await lists(u.uid, 'plists')).length).toBe(0);
  expect(await bookOf(u.uid, b.title)).toBeTruthy();
});

test('pela ficha do livro: pôr numa lista e criar lista nova já com ele', async ({ page }) => {
  const u = await newUser('Eduardo Lago');
  const b = await seedBook(u.uid, { title: uniq('Livro solto'), author: 'W' });
  await db.doc(`users/${u.uid}/lists/l1`).set({ name: 'Antiga', at: 1, books: [] });
  await signIn(page, u);
  await openBook(page, b.title);
  await sheet(page).locator('[data-a=lmem]', { hasText: 'Antiga' }).click();
  await expect.poll(async () => (await db.doc(`users/${u.uid}/lists/l1`).get()).data().books).toEqual([b.id]);

  await sheet(page).getByRole('button', { name: '+ Nova lista' }).click();
  const name = uniq('Nova da ficha');
  await sheet(page).locator('#lnm').fill(name);
  await sheet(page).getByRole('button', { name: 'Criar lista' }).click();
  await expect(sheet(page).getByRole('heading', { name: b.title })).toBeVisible();
  await expect(sheet(page).locator('[data-a=lmem]', { hasText: name })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await lists(u.uid)).find(l => l.name === name)?.books).toEqual([b.id]);
});

test('adicionar à lista um livro do catálogo que ainda não tenho', async ({ page }) => {
  const title = uniq('Do Catálogo');
  const cid = await seedCatalog({ title, author: 'Fernanda Rios', pages: 222 });
  const u = await newUser('Fábio Neri');
  await signIn(page, u);
  const name = uniq('Quero comprar');
  await newList(page, name);
  await page.getByRole('button', { name: '+ Adicionar livros' }).click();
  await sheet(page).getByRole('searchbox').fill(title);
  await sheet(page).locator('[data-a=lpcat]').click();
  await expect(sheet(page).getByRole('heading', { name: 'Adicionar livro' })).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Quero ler', exact: true }).click();
  await sheet(page).getByRole('button', { name: 'Adicionar à biblioteca' }).click();
  await expect(toast(page)).toContainText('Adicionado à lista e à sua biblioteca.');
  await expect.poll(async () => (await bookOf(u.uid, title))?.cid).toBe(cid);
  const { id } = await bookOf(u.uid, title);
  await expect.poll(async () => (await lists(u.uid)).find(l => l.name === name)?.books).toEqual([id]);
});

test('ao cadastrar um livro dá para escolher as listas', async ({ page }) => {
  const u = await newUser('Gustavo Pires');
  await db.doc(`users/${u.uid}/lists/l1`).set({ name: 'Para o clube', at: 1, books: [] });
  await signIn(page, u);
  await tab(page, 'Biblioteca');
  await page.getByRole('button', { name: 'Adicionar livro' }).click();
  const title = uniq('Com lista');
  await sheet(page).locator('[data-f=title]').fill(title);
  await sheet(page).locator('[data-f=pages]').fill('99');
  await sheet(page).locator('[data-a=dl]', { hasText: 'Para o clube' }).click();
  await sheet(page).getByRole('button', { name: 'Quero ler', exact: true }).click();
  await sheet(page).getByRole('button', { name: 'Adicionar à biblioteca' }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect.poll(async () => (await bookOf(u.uid, title))?.id).toBeTruthy();
  const { id } = await bookOf(u.uid, title);
  await expect.poll(async () => (await db.doc(`users/${u.uid}/lists/l1`).get()).data().books).toEqual([id]);
});
