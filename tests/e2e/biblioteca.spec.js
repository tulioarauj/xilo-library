// Biblioteca: cadastrar à mão, pela busca nas fontes externas e pelo catálogo Xilo; duplicatas; busca e filtros; remover.
import { test, expect } from '@playwright/test';
import { db, newUser, signIn, signUpAndIn, addManual, openBook, tab, sheet, toast, uniq, seedCatalog, seedBook, bookOf, waitDoc, newIsbn, olDoc } from './helpers.js';

test('cadastrar à mão cria o livro e o registro no catálogo', async ({ page }) => {
  const u = await signUpAndIn(page, 'Helena Dias');
  const title = uniq('Memórias do Sótão');
  await addManual(page, { title, author: 'Rita Campos', pages: 321 });

  await expect.poll(async () => (await bookOf(u.uid, title))?.cid).toBeTruthy();
  const b = await bookOf(u.uid, title);
  expect(b).toMatchObject({ author: 'Rita Campos', pages: 321, status: 'want', cv: 1 });
  const c = await waitDoc(`catalog/${b.cid}`);
  expect(c).toMatchObject({ title, author: 'Rita Campos', pages: 321, by: u.uid, byName: u.name, v: 1, src: { p: 'manual' } });
  const h = await db.collection(`catalog/${b.cid}/history`).get();
  expect(h.docs.map(d => d.data().kind)).toEqual(['create']);
});

test('o botão de adicionar só liga com título, páginas e status', async ({ page }) => {
  await signUpAndIn(page, 'Igor Reis');
  await tab(page, 'Biblioteca');
  await page.getByRole('button', { name: 'Adicionar livro' }).click();
  const add = sheet(page).getByRole('button', { name: 'Adicionar à biblioteca' });
  await expect(add).toBeDisabled();
  await sheet(page).locator('[data-f=title]').fill('Só o título');
  await expect(add).toBeDisabled();
  await sheet(page).locator('[data-f=pages]').fill('10');
  await expect(add).toBeDisabled();
  const status = sheet(page).getByRole('group', { name: 'Status' });
  await expect(status.locator('[aria-pressed=true]')).toHaveCount(0);
  await expect(sheet(page).getByText('Escolha o status para adicionar.')).toBeVisible();
  await status.getByRole('button', { name: 'Lido', exact: true }).click();
  await expect(status.getByRole('button', { name: 'Lido', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(sheet(page).getByText('Escolha o status para adicionar.')).toHaveCount(0);
  await expect(add).toBeEnabled();
  await sheet(page).getByRole('button', { name: 'Cancelar' }).click();
  await expect(sheet(page)).toHaveCount(0);
});

test('busca nas fontes externas preenche o formulário e guarda a fonte no catálogo', async ({ page }) => {
  const u = await newUser('Júlia Castro');
  const title = uniq('Rio de Vento'), isbn = newIsbn();
  await signIn(page, u, { olDocs: [olDoc({ title, author: 'Marta Lins', pages: 280, isbn, publisher: 'Editora Sul', year: 2019 })] });
  await tab(page, 'Biblioteca');
  await page.getByRole('button', { name: 'Adicionar livro' }).click();
  await sheet(page).locator('[data-a=q]').fill(title);
  await sheet(page).locator('#res').getByRole('button', { name: new RegExp(title) }).click();
  await expect(sheet(page).locator('[data-f=title]')).toHaveValue(title);
  await expect(sheet(page).locator('[data-f=author]')).toHaveValue('Marta Lins');
  await expect(sheet(page).locator('[data-f=pages]')).toHaveValue('280');
  await expect(sheet(page).getByText('Dados de: Open Library')).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Lido', exact: true }).click();
  await sheet(page).getByRole('button', { name: 'Adicionar à biblioteca' }).click();
  await expect(sheet(page)).toHaveCount(0);

  const c = await waitDoc(`catalog/i${isbn}`);
  expect(c).toMatchObject({ title, author: 'Marta Lins', pages: 280, isbn, pub: 'Editora Sul', pyear: 2019, src: { p: 'openlibrary' } });
  await expect.poll(async () => (await bookOf(u.uid, title))?.cid).toBe('i' + isbn);
  const b = await bookOf(u.uid, title);
  expect(b).toMatchObject({ isbn, status: 'read', page: 280 });
  expect(b.reads).toHaveLength(1);
  expect((await db.collection(`catalog/i${isbn}/imports`).get()).size).toBe(1);
});

test('livro que já está no catálogo entra ligado ao mesmo registro', async ({ page }) => {
  const title = uniq('Casa das Marés');
  const cid = await seedCatalog({ title, author: 'Otávio Brandão', pages: 410, pub: 'Litoral' }, { isbn: newIsbn() });
  const u = await signUpAndIn(page, 'Lara Pinto');
  await tab(page, 'Biblioteca');
  await page.getByRole('button', { name: 'Adicionar livro' }).click();
  await sheet(page).locator('[data-a=q]').fill(title);
  const row = sheet(page).locator('#res').getByRole('button', { name: new RegExp(title) });
  await expect(row).toContainText('no catálogo Xilo');
  await row.click();
  await expect(sheet(page).getByRole('heading', { name: 'Adicionar livro' })).toBeVisible();
  await expect(sheet(page).getByText('✓ no catálogo Xilo')).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Quero ler', exact: true }).click();
  await sheet(page).getByRole('button', { name: 'Adicionar à biblioteca' }).click();
  await expect.poll(async () => (await bookOf(u.uid, title))?.cid).toBe(cid);
  expect((await db.collection('catalog').where('title', '==', title).get()).size).toBe(1);

  // Escolher de novo o mesmo resultado abre o livro que já tenho
  await page.getByRole('button', { name: 'Adicionar livro' }).click();
  await sheet(page).locator('[data-a=q]').fill(title);
  await sheet(page).locator('#res').getByRole('button', { name: new RegExp(title) }).click();
  await expect(toast(page)).toContainText('já está na sua biblioteca');
  await expect(sheet(page).getByRole('heading', { name: title })).toBeVisible();
});

test('corrigir dados de um livro do catálogo e salvar sem adicionar à biblioteca', async ({ page }) => {
  const title = uniq('Rio Seco');
  const cid = await seedCatalog({ title, author: 'Inês Faria', pages: 200 }, { isbn: newIsbn() });
  const u = await signUpAndIn(page, 'Davi Rocha');
  await tab(page, 'Biblioteca');
  await page.getByRole('button', { name: 'Adicionar livro' }).click();
  await sheet(page).locator('[data-a=q]').fill(title);
  await sheet(page).locator('#res').getByRole('button', { name: new RegExp(title) }).click();
  await sheet(page).getByRole('button', { name: 'Corrigir dados' }).click();
  const fix = sheet(page).getByRole('button', { name: 'Salvar correção sem adicionar' });
  await expect(fix).toBeVisible();

  // Sem mudança nenhuma não manda nada
  await fix.click();
  await expect(toast(page)).toContainText('Nada mudou');

  await sheet(page).locator('[data-f=pages]').fill('214');
  await fix.click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(toast(page)).toContainText('Correção enviada para aprovação');
  await expect.poll(async () => (await db.doc(`catEdits/${cid}_${u.uid}`).get()).data()?.changes).toEqual({ pages: 214 });
  expect(await bookOf(u.uid, title)).toBeUndefined();
});

test('mesma edição digitada à mão é ligada ao registro que já existe', async ({ page }) => {
  const title = uniq('Ventania');
  const cid = await seedCatalog({ title, author: 'Sara Moura', pages: 150 });
  const u = await signUpAndIn(page, 'Mateus Faria');
  await tab(page, 'Biblioteca');
  await page.getByRole('button', { name: 'Adicionar livro' }).click();
  await sheet(page).locator('[data-f=title]').fill(title);
  await sheet(page).locator('[data-f=author]').fill('Sara Moura');
  await sheet(page).locator('[data-f=pages]').fill('150');
  await sheet(page).getByRole('button', { name: 'Quero ler', exact: true }).click();
  await sheet(page).getByRole('button', { name: 'Adicionar à biblioteca' }).click();
  await expect(toast(page)).toContainText('já estava no catálogo');
  await expect.poll(async () => (await bookOf(u.uid, title))?.cid).toBe(cid);
});

test('livro parecido no catálogo vira sugestão: usar o registro ou cadastrar outra edição', async ({ page }) => {
  const title = uniq('Noite Clara');
  const cid = await seedCatalog({ title, author: 'Paulo Vidal', pages: 230, pub: 'Aurora' }, { isbn: newIsbn() });
  const u = await signUpAndIn(page, 'Nina Freitas');
  const fill = async () => {
    await tab(page, 'Biblioteca');
    await page.getByRole('button', { name: 'Adicionar livro' }).click();
    await sheet(page).locator('[data-f=title]').fill(title);
    await sheet(page).locator('[data-f=author]').fill('Paulo Vidal');
    await sheet(page).locator('[data-f=pages]').fill('199');
    await sheet(page).getByRole('button', { name: 'Quero ler', exact: true }).click();
    await sheet(page).getByRole('button', { name: 'Adicionar à biblioteca' }).click();
    await expect(sheet(page).getByText('Este livro pode já estar no catálogo')).toBeVisible();
  };
  await fill();
  await sheet(page).locator('[data-a=dupuse]').first().click();
  await expect.poll(async () => (await bookOf(u.uid, title))?.cid).toBe(cid);

  await fill();
  await sheet(page).getByRole('button', { name: 'Não, cadastrar como outra edição' }).click();
  await expect.poll(async () => (await db.collection('catalog').where('title', '==', title).get()).size).toBe(2);
});

test('a busca da Biblioteca filtra os meus livros e mostra os do catálogo que não tenho', async ({ page }) => {
  const tag = uniq('Saga');
  await seedCatalog({ title: `${tag} Três`, author: 'Vera Leão', pages: 300 });
  const u = await newUser('Olga Prates');
  await seedBook(u.uid, { title: `${tag} Um`, author: 'Vera Leão', status: 'reading', pages: 100, page: 10, reads: [{ s: '2026-01-01', f: '' }], fmts: ['p'] });
  await seedBook(u.uid, { title: `${tag} Dois`, author: 'Vera Leão', status: 'want', fmts: ['e'] });
  await seedBook(u.uid, { title: uniq('Outro livro'), author: 'Alguém', status: 'read', page: 100, reads: [{ s: '', f: '2025' }], fmts: [] });
  await signIn(page, u);
  await tab(page, 'Biblioteca');
  const grid = page.locator('#lg .grid');
  await expect(grid.locator('.bk')).toHaveCount(3);

  await page.getByRole('searchbox', { name: 'Buscar na biblioteca' }).fill(tag);
  await expect(grid.locator('.bk')).toHaveCount(2);
  await expect(page.getByText('No catálogo Xilo')).toBeVisible();
  const cat = page.locator('#lg [data-a=lcat]');
  await expect(cat).toHaveCount(1);
  await expect(cat).toContainText(`${tag} Três`);
  await cat.click();
  await expect(sheet(page).getByRole('heading', { name: 'Adicionar livro' })).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Cancelar' }).click();

  await page.getByRole('searchbox', { name: 'Buscar na biblioteca' }).fill('');
  // Status em pílulas, com a contagem de cada um
  const status = page.getByRole('group', { name: 'Status' });
  await expect(status.getByRole('button', { name: 'Lendo 1' })).toBeVisible();
  await status.getByRole('button', { name: /^Lendo/ }).click();
  await expect(grid.locator('.bk')).toHaveCount(1);
  await expect(grid).toContainText(`${tag} Um`);
  await status.getByRole('button', { name: /^Todos/ }).click();
  await expect(grid.locator('.bk')).toHaveCount(3);

  // Janela de filtros: formato, autor e ordem; o filtro ligado vira etiqueta que dá para tirar
  const openFilters = () => page.getByRole('button', { name: /^Filtros e ordem/ }).click();
  await openFilters();
  await sheet(page).getByRole('group', { name: 'Formato' }).getByRole('button', { name: 'Ebook' }).click();
  await sheet(page).getByRole('button', { name: 'Ver 1 livro' }).click();
  await expect(grid.locator('.bk')).toHaveCount(1);
  await expect(grid).toContainText(`${tag} Dois`);
  await expect(page.getByRole('button', { name: /^Filtros e ordem · 1 ligados/ })).toBeVisible();
  await page.getByRole('button', { name: 'Tirar filtro Ebook' }).click();
  await expect(grid.locator('.bk')).toHaveCount(3);

  await openFilters();
  await sheet(page).getByPlaceholder('Buscar autor').fill('vera');
  await sheet(page).getByRole('checkbox', { name: /Vera Leão/ }).check();
  await sheet(page).getByRole('button', { name: 'Título' }).click();
  await sheet(page).getByRole('button', { name: 'Ver 2 livros' }).click();
  await expect(grid.locator('.bk')).toHaveCount(2);
  await expect(grid.locator('.bk').first()).toContainText(`${tag} Dois`);
  expect(await page.evaluate(() => localStorage.getItem('xiloSort'))).toBe('title');
  await openFilters();
  await sheet(page).getByRole('button', { name: 'Limpar' }).click();
  await sheet(page).getByRole('group', { name: 'Formato' }).getByRole('button', { name: 'Audiolivro' }).click();
  await sheet(page).getByRole('button', { name: 'Ver 0 livros' }).click();
  await expect(page.getByText('Nenhum livro encontrado.')).toBeVisible();
});

test('remover pede confirmação e o livro continua no catálogo', async ({ page }) => {
  const u = await signUpAndIn(page, 'Pedro Alves');
  const title = uniq('Para Remover');
  await addManual(page, { title, author: 'Autor X', pages: 50 });
  await expect.poll(async () => (await bookOf(u.uid, title))?.cid).toBeTruthy();
  const { cid } = await bookOf(u.uid, title);
  await openBook(page, title);
  await sheet(page).getByRole('button', { name: /Remover da minha biblioteca/ }).click();
  await sheet(page).getByRole('button', { name: /Toque de novo para remover/ }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page.locator('#lg')).not.toContainText(title);
  await expect.poll(async () => await bookOf(u.uid, title)).toBeUndefined();
  expect((await db.doc(`catalog/${cid}`).get()).exists).toBe(true);
});

test('biblioteca vazia oferece importar do Goodreads', async ({ page }) => {
  await signUpAndIn(page, 'Quésia Lopes');
  await tab(page, 'Biblioteca');
  await expect(page.getByText('Nenhum livro aqui ainda.')).toBeVisible();
  await page.getByRole('button', { name: 'Vem do Goodreads? Importe sua biblioteca' }).click();
  await expect(sheet(page).getByRole('heading', { name: 'Importar dados' })).toBeVisible();
});
