// Leitura: status, páginas e sessões, meta da semana, terminar, reler, abandonar, avaliação, favoritos, notas,
// formatos, empréstimo para quem não está no app, histórico de leituras e a aba Progresso.
import { test, expect } from '@playwright/test';
import { db, newUser, signIn, openBook, tab, sheet, toast, uniq, seedBook, bookOf, addManual } from './helpers.js';

const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const CY = new Date().getFullYear();

async function withBook(page, name, b) {
  const u = await newUser(name);
  const book = await seedBook(u.uid, { title: uniq('Livro'), author: 'Ana Autora', pages: 300, ...b });
  await signIn(page, u);
  return { u, book };
}
const sessions = uid => db.collection(`users/${uid}/sessions`).get().then(g => g.docs.map(d => d.data()));

test('começar a ler, registrar páginas e ver no Início', async ({ page }) => {
  const { u, book } = await withBook(page, 'Rafa Costa', {});
  await openBook(page, book.title);
  await sheet(page).getByRole('button', { name: 'Lendo', exact: true }).click();
  await sheet(page).locator('#pg').fill('45');
  await sheet(page).getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect.poll(async () => (await bookOf(u.uid, book.title)).page).toBe(45);
  await expect.poll(async () => (await sessions(u.uid)).map(s => [s.d, s.p])).toEqual([[today(), 45]]);

  await page.keyboard.press('Escape');
  await tab(page, 'Início');
  await expect(page.locator('#rgn')).toHaveText('45');
  // Bolinhas da semana: dias passados sem leitura mostram 0; os que ainda não chegaram ficam vazios
  // Dia da semana no fuso do navegador (America/Sao_Paulo), não no do CI (UTC): à noite no Brasil já é outro dia em UTC
  const td = await page.evaluate(() => (new Date().getDay() + 6) % 7);
  await expect(page.locator('.wk-days i')).toHaveText([0, 1, 2, 3, 4, 5, 6].map(i => i < td ? '0' : i === td ? '45' : ''));
  const row = page.locator('.rr').filter({ hasText: book.title });
  await expect(row).toContainText('Página 45 de 300');
  await expect(row).toContainText('15%');
  await expect(row).not.toContainText('no seu ritmo');

  // Voltar a página desconta das sessões
  await row.locator('.rr-o').click();
  await sheet(page).locator('#pg').fill('30');
  await sheet(page).getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect.poll(async () => (await sessions(u.uid)).map(s => s.p)).toEqual([30]);
});

test('registrar leitura de ontem', async ({ page }) => {
  const { u, book } = await withBook(page, 'Sílvia Ramos', { status: 'reading', reads: [{ s: today(), f: '' }] });
  await openBook(page, book.title);
  await sheet(page).getByRole('button', { name: 'Ontem' }).click();
  await sheet(page).locator('#pg').fill('20');
  await sheet(page).getByRole('button', { name: 'Salvar', exact: true }).click();
  const y = new Date(Date.now() - 864e5).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  await expect.poll(async () => (await sessions(u.uid)).map(s => s.d)).toEqual([y]);
});

test('chegar à última página termina o livro e comemora', async ({ page }) => {
  const { u, book } = await withBook(page, 'Tiago Mendes', { status: 'reading', page: 250, reads: [{ s: today(), f: '' }] });
  await openBook(page, book.title);
  await sheet(page).locator('#pg').fill('300');
  await sheet(page).getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(toast(page)).toContainText('Livro terminado!');
  await expect(sheet(page).getByRole('button', { name: 'Reler' })).toBeVisible();
  await expect.poll(async () => (await bookOf(u.uid, book.title)).status).toBe('read');
  const b = await bookOf(u.uid, book.title);
  expect(b.reads.at(-1).f).toBe(today());
  expect(b.year).toBe(CY);
});

test('marcar como lido um livro sem páginas registradas não conta páginas no dia', async ({ page }) => {
  const { u, book } = await withBook(page, 'Yara Pinto', { status: 'reading', page: 0, reads: [{ s: today(), f: '' }] });
  // Sessão de uma leitura anterior do mesmo livro: não pode ser descontada ao desfazer
  await db.doc(`users/${u.uid}/sessions/s1`).set({ id: 's1', d: `${CY - 1}-03-10`, p: 40, b: book.id });
  await page.reload();
  await openBook(page, book.title);
  await sheet(page).getByRole('button', { name: 'Lido', exact: true }).click();
  await expect.poll(async () => { const b = await bookOf(u.uid, book.title); return [b.status, b.page]; }).toEqual(['read', 300]);
  // O livro e as sessões vão no mesmo lote: com o livro gravado, a sessão já estaria aqui
  expect((await sessions(u.uid)).map(s => s.p)).toEqual([40]);

  // Desfazer no mesmo dia volta para a página 0 e mantém a sessão antiga
  await sheet(page).getByRole('button', { name: 'Reler' }).click();
  await expect.poll(async () => { const b = await bookOf(u.uid, book.title); return [b.status, b.page]; }).toEqual(['reading', 0]);
  expect((await sessions(u.uid)).map(s => s.p)).toEqual([40]);

  await page.keyboard.press('Escape');
  await tab(page, 'Início');
  await expect(page.locator('#rgn')).toHaveText('0');
});

test('marcar como lido com páginas já registradas conta só o que faltava', async ({ page }) => {
  const { u, book } = await withBook(page, 'Zeca Luz', { status: 'reading', page: 250, reads: [{ s: today(), f: '' }] });
  await openBook(page, book.title);
  await sheet(page).getByRole('button', { name: 'Lido', exact: true }).click();
  await expect.poll(async () => (await sessions(u.uid)).map(s => [s.d, s.p])).toEqual([[today(), 50]]);
  await sheet(page).getByRole('button', { name: 'Reler' }).click();
  await expect.poll(async () => (await bookOf(u.uid, book.title)).page).toBe(250);
  await expect.poll(async () => (await sessions(u.uid)).length).toBe(0);
});

test('adicionar um livro já lido não cria sessão de leitura', async ({ page }) => {
  const u = await newUser('Xênia Prado');
  await signIn(page, u);
  const title = uniq('Livro antigo');
  await addManual(page, { title, author: 'Ana Autora', pages: 300, status: 'Lido' });
  await expect.poll(async () => (await bookOf(u.uid, title))?.status).toBe('read');
  expect(await sessions(u.uid)).toEqual([]);
});

test('livro adicionado como Quero ler e marcado como lido, direto ou passando por Lendo, não conta páginas', async ({ page }) => {
  const u = await newUser('Otto Lima');
  await signIn(page, u);
  for (const path of [['Lido'], ['Lendo', 'Lido']]) {
    const title = uniq('Livro já lido');
    await addManual(page, { title, author: 'Ana Autora', pages: 300 });
    await expect.poll(async () => (await bookOf(u.uid, title))?.status).toBe('want');
    await openBook(page, title);
    for (const name of path) await sheet(page).getByRole('button', { name, exact: true }).click();
    await expect.poll(async () => (await bookOf(u.uid, title)).status).toBe('read');
    expect(await sessions(u.uid)).toEqual([]);
    await page.keyboard.press('Escape');
  }
  await tab(page, 'Início');
  await expect(page.locator('#rgn')).toHaveText('0');
});

test('reler e abandonar guardam o histórico de leituras', async ({ page }) => {
  const { u, book } = await withBook(page, 'Úrsula Brito', { status: 'read', page: 300, year: CY - 1, reads: [{ s: '', f: `${CY - 1}-05-01` }] });
  await openBook(page, book.title);
  await sheet(page).getByRole('button', { name: 'Reler' }).click();
  await expect.poll(async () => (await bookOf(u.uid, book.title)).status).toBe('reading');
  expect((await bookOf(u.uid, book.title)).reads).toHaveLength(2);
  await sheet(page).locator('#pg').fill('120');
  await sheet(page).getByRole('button', { name: 'Salvar', exact: true }).click();
  await sheet(page).getByRole('button', { name: 'Abandonado' }).click();
  await expect(sheet(page).getByText('Parou na página 120 de 300')).toBeVisible();
  await expect.poll(async () => (await bookOf(u.uid, book.title)).status).toBe('dropped');
  const b = await bookOf(u.uid, book.title);
  expect(b.reads[1].x).toBe(today());

  await sheet(page).getByRole('button', { name: /Histórico de leitura/ }).click();
  await expect(sheet(page).getByText(/Abandonado em/)).toBeVisible();
  await expect(sheet(page).getByText('Lido 1 vez')).toBeVisible();
  await sheet(page).getByRole('button', { name: '+', exact: true }).click();
  await expect(sheet(page).getByText('Lido 2 vezes')).toBeVisible();
  await expect.poll(async () => (await bookOf(u.uid, book.title)).prev).toBe(1);
});

test('quero ler em um ano: aparece no Progresso daquele ano', async ({ page }) => {
  const { u, book } = await withBook(page, 'Vítor Assis', {});
  await openBook(page, book.title);
  await sheet(page).getByRole('button', { name: String(CY + 1) }).click();
  await expect.poll(async () => (await bookOf(u.uid, book.title)).plan).toBe(CY + 1);
  await page.keyboard.press('Escape');
  await tab(page, 'Progresso');
  await page.locator(`[data-a=syear][data-v="${CY + 1}"]`).click();
  await expect(page.getByRole('heading', { name: 'Quero ler' })).toBeVisible();
  await expect(page.getByRole('button', { name: new RegExp(book.title) })).toBeVisible();
});

test('avaliação, favorito, notas e formatos ficam salvos', async ({ page }) => {
  const { u, book } = await withBook(page, 'Wanda Reis', { status: 'read', page: 300, reads: [{ s: '', f: today() }], year: CY });
  await openBook(page, book.title);
  await sheet(page).getByRole('button', { name: '4/5' }).click();
  await sheet(page).getByRole('button', { name: 'Favorito', exact: true }).click();
  await sheet(page).getByRole('button', { name: /^Notas/ }).click();
  await sheet(page).locator('[data-a=note]').fill('Final surpreendente.');
  await sheet(page).locator('[data-a=note]').blur();
  await sheet(page).getByRole('button', { name: /^Formatos/ }).click();
  await sheet(page).locator('[data-a=bf][data-v=e]').click();
  await expect.poll(async () => { const b = await bookOf(u.uid, book.title); return [b.rating, b.fav, b.fmts]; }).toEqual([4, true, ['p', 'e']]);
  await expect.poll(async () => (await db.doc(`users/${u.uid}/notes/${book.id}`).get()).data()?.t).toBe('Final surpreendente.');
  // A nota fica fora do documento do livro (que os amigos leem)
  expect((await bookOf(u.uid, book.title)).note).toBeUndefined();

  await page.reload();
  await openBook(page, book.title);
  await expect(sheet(page).getByRole('button', { name: 'Favorito', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await sheet(page).getByRole('button', { name: /^Notas/ }).click();
  await expect(sheet(page).locator('[data-a=note]')).toHaveValue('Final surpreendente.');
  await page.keyboard.press('Escape');

  await tab(page, 'Listas');
  await page.getByRole('button', { name: /Favoritos/ }).click();
  await expect(page.getByRole('button', { name: new RegExp(book.title) })).toBeVisible();
});

test('emprestar para quem não está no app e marcar devolvido', async ({ page }) => {
  const { u, book } = await withBook(page, 'Xavier Paes', {});
  await openBook(page, book.title);
  await sheet(page).getByRole('button', { name: /^Empréstimo/ }).click();
  await sheet(page).locator('[data-a=lendto]').selectOption('_o');
  await sheet(page).locator('#lname').fill('Tia Rosa');
  await sheet(page).getByRole('button', { name: 'Emprestar' }).click();
  await expect(sheet(page).getByText('Emprestado para Tia Rosa').first()).toBeVisible();
  await expect.poll(async () => (await bookOf(u.uid, book.title)).lentTo?.name).toBe('Tia Rosa');
  await page.keyboard.press('Escape');
  await expect(page.locator('#lg')).toContainText('Emprestado');
  await tab(page, 'Perfil');
  await expect(page.getByRole('heading', { name: 'Emprestei' })).toBeVisible();
  await page.getByRole('button', { name: new RegExp(`${book.title}.*Tia Rosa`) }).click();
  // Mesmo livro: a seção Empréstimo continua aberta
  await sheet(page).getByRole('button', { name: 'Devolvido' }).click();
  await expect.poll(async () => (await bookOf(u.uid, book.title)).lent).toBe(false);
});

test('meta da semana e meta de livros do ano', async ({ page }) => {
  const { u } = await withBook(page, 'Yara Gomes', { status: 'reading', reads: [{ s: today(), f: '' }] });
  await tab(page, 'Início');
  await page.getByRole('button', { name: 'Mudar a meta da semana: 350 páginas' }).click();
  const goal = sheet(page).getByRole('spinbutton', { name: 'Meta semanal de páginas' });
  await goal.fill('120');
  await goal.blur();
  await expect.poll(async () => (await db.doc(`users/${u.uid}`).get()).data()?.goal).toBe(120);
  await sheet(page).getByRole('button', { name: '500' }).click();
  await expect.poll(async () => (await db.doc(`users/${u.uid}`).get()).data()?.goal).toBe(500);
  await sheet(page).getByRole('button', { name: 'Pronto' }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page.getByText('de 500 páginas')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mudar a meta da semana: 500 páginas' })).toBeVisible();

  await tab(page, 'Progresso');
  await expect(page.getByText(`Retrospectiva ${CY}`)).toBeVisible();
  const yg = page.getByRole('spinbutton', { name: `Meta de livros ${CY}` });
  await yg.fill('12');
  await yg.blur();
  await expect(page.getByText('de 12 livros')).toBeVisible();
  await expect.poll(async () => (await db.doc(`users/${u.uid}`).get()).data()?.yg?.[CY]).toBe(12);
  await page.getByRole('button', { name: 'Tudo' }).click();
  await expect(page.getByRole('heading', { name: 'Todos os tempos' })).toBeVisible();
});

test('um livro lido: plural no singular no Progresso e na lista', async ({ page }) => {
  const u = await newUser('Lia Mota');
  const book = await seedBook(u.uid, { title: uniq('Único lido'), author: 'A', status: 'read', page: 100, year: CY, reads: [{ s: today(), f: today() }] });
  await db.doc(`users/${u.uid}/lists/l1`).set({ name: 'Clube', at: 1, books: [book.id] });
  await signIn(page, u);
  await tab(page, 'Progresso');
  await expect(page.getByRole('heading', { name: `1 lido em ${CY}` })).toBeVisible();
  await expect(page.getByText('livro lido', { exact: true })).toBeVisible();
  await tab(page, 'Listas');
  await expect(page.getByRole('button', { name: /Clube.*1 livro · 1 lido/ })).toBeVisible();
});

test('sessões de leitura: editar páginas e apagar', async ({ page }) => {
  const u = await newUser('Zeca Lima');
  const book = await seedBook(u.uid, { title: uniq('Livro com sessões'), author: 'A', pages: 300, status: 'reading', page: 60, reads: [{ s: today(), f: '' }] });
  await db.doc(`users/${u.uid}/sessions/s1`).set({ id: 's1', d: today(), p: 40, b: book.id });
  await db.doc(`users/${u.uid}/sessions/s2`).set({ id: 's2', d: today(), p: 20, b: book.id });
  await signIn(page, u);
  await expect(page.locator('#rgn')).toHaveText('60');
  await tab(page, 'Progresso');
  await page.getByRole('button', { name: 'Ver sessões de leitura' }).click();
  await expect(sheet(page).locator('.ss')).toHaveCount(2);
  await sheet(page).locator('[data-a=sp][data-id=s1]').fill('50');
  await sheet(page).locator('[data-a=sp][data-id=s1]').blur();
  await expect.poll(async () => (await db.doc(`users/${u.uid}/sessions/s1`).get()).data()?.p).toBe(50);
  const del = sheet(page).locator('[data-a=sdel][data-id=s2]');
  await expect(del).toHaveAccessibleName('Excluir');
  await del.click();
  await expect(del).toHaveText('Toque de novo');
  await expect(del).toHaveAccessibleName('Toque de novo para excluir');
  await del.click();
  await expect.poll(async () => (await db.doc(`users/${u.uid}/sessions/s2`).get()).exists).toBe(false);
  await page.keyboard.press('Escape');
  await tab(page, 'Início');
  await expect(page.locator('#rgn')).toHaveText('50');
});

test('voltar do navegador fecha a ficha antes de sair da tela', async ({ page }) => {
  const { book } = await withBook(page, 'Alice Neves', {});
  await openBook(page, book.title);
  await page.goBack();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Biblioteca' })).toBeVisible();
});

test('Início: + pág. registra a leitura sem abrir a ficha, de ontem, e Terminei o livro', async ({ page }) => {
  const { u, book } = await withBook(page, 'Bia Prado', { status: 'reading', page: 40, reads: [{ s: today(), f: '' }] });
  const yest = new Date(Date.now() - 864e5).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  await page.getByRole('button', { name: `Registrar leitura de ${book.title}` }).click();
  await expect(sheet(page)).toContainText('Você parou na página 40 de 300');
  await sheet(page).getByRole('button', { name: '+20', exact: true }).click();
  await sheet(page).getByRole('button', { name: '+5', exact: true }).click();
  await sheet(page).getByRole('button', { name: 'Uma página a mais' }).click();
  await expect(sheet(page).locator('#pg')).toHaveValue('66');
  await expect(sheet(page).locator('#qd')).toHaveText('+26 páginas hoje · faltam 234');
  await sheet(page).locator('#pg').fill('65');
  await expect(sheet(page).locator('#qd')).toHaveText('+25 páginas hoje · faltam 235');
  await sheet(page).getByRole('button', { name: 'Ontem' }).click();
  await expect(sheet(page).locator('#qd')).toHaveText('+25 páginas ontem · faltam 235');
  await sheet(page).getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect.poll(async () => (await bookOf(u.uid, book.title)).page).toBe(65);
  await expect.poll(async () => (await sessions(u.uid)).map(s => [s.d, s.p])).toEqual([[yest, 25]]);
  await expect(page.locator('.rr').filter({ hasText: book.title })).toContainText('Página 65 de 300');

  await page.getByRole('button', { name: `Registrar leitura de ${book.title}` }).click();
  // 25 páginas em 3 dias (o mínimo da conta) = 8,3 por dia; faltam 235
  await expect(sheet(page)).toContainText('Você parou na página 65 de 300 · ≈ 29 dias no seu ritmo');
  await sheet(page).getByRole('button', { name: 'Terminei o livro' }).click();
  await expect.poll(async () => (await bookOf(u.uid, book.title)).status).toBe('read');
  await expect.poll(async () => (await sessions(u.uid)).map(s => s.p).sort((a, b) => a - b)).toEqual([25, 235]);
  await expect(page.getByText('Nenhum livro em leitura agora.')).toBeVisible();
});

test('Terminei o livro sem páginas registradas conta o livro inteiro hoje', async ({ page }) => {
  const { u, book } = await withBook(page, 'Davi Rosa', { status: 'reading', page: 0, reads: [{ s: today(), f: '' }] });
  await page.getByRole('button', { name: `Registrar leitura de ${book.title}` }).click();
  await sheet(page).getByRole('button', { name: 'Terminei o livro' }).click();
  await expect.poll(async () => (await sessions(u.uid)).map(s => [s.d, s.p])).toEqual([[today(), 300]]);
});

test('Início sem livro em leitura leva ao Quero ler', async ({ page }) => {
  const { book } = await withBook(page, 'Caio Reis', { status: 'want' });
  await expect(page.getByText('Registre a leitura de hoje e acompanhe a semana aqui.')).toBeVisible();
  await page.getByRole('button', { name: 'Escolher do Quero ler' }).click();
  await expect(page.getByRole('button', { name: /^Quero ler/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: new RegExp(book.title) })).toBeVisible();
});
