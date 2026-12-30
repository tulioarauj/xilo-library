// Catálogo compartilhado: quem cadastrou corrige direto e as cópias dos outros recebem (Function onCatalogUpdate);
// os outros sugerem e quem cadastrou aprova ou recusa; ISBN novo; link de livro (?livro=); "Sobre o livro"; denunciar.
import { test, expect } from '@playwright/test';
import { db, newUser, signIn, openBook, tab, sheet, toast, uniq, seedBook, seedCatalog, secondPage, bookOf, waitDoc, newIsbn } from './helpers.js';

/** Um registro de `owner` e uma cópia ligada a ele na biblioteca de cada pessoa de `people`. */
async function shared(owner, people, b = {}) {
  const title = uniq('Livro compartilhado');
  const rec = { title, author: 'Clara Nunes', pages: 200, ...b };
  const cid = await seedCatalog(rec, { uid: owner.uid, name: owner.name });
  const copies = {};
  for (const p of people) copies[p.uid] = await seedBook(p.uid, { ...rec, cid, cv: 1 });
  return { cid, title, copies };
}

async function editBook(page, title, fields) {
  await openBook(page, title);
  await sheet(page).getByRole('button', { name: 'Editar livro' }).click();
  await expect(sheet(page).getByRole('heading', { name: 'Editar livro' })).toBeVisible();
  for (const [f, v] of Object.entries(fields)) await sheet(page).locator(`[data-f=${f}]`).fill(String(v));
}

test('quem cadastrou corrige direto e a cópia de outra pessoa recebe', async ({ page }) => {
  const dona = await newUser(uniq('Rosa Dona')), outra = await newUser(uniq('Lia Leitora'));
  const { cid, title, copies } = await shared(dona, [dona, outra]);
  await signIn(page, dona);
  await editBook(page, title, { pages: 248 });
  await expect(sheet(page).getByText('Sua alteração vale na hora para todos que têm este livro.')).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(toast(page)).toContainText('Catálogo atualizado para todos.');

  const c = await waitDoc(`catalog/${cid}`, d => d.data()?.v === 2);
  expect(c.pages).toBe(248);
  const h = await db.collection(`catalog/${cid}/history`).where('kind', '==', 'edit').get();
  expect(h.docs[0].data()).toMatchObject({ v: 2, by: dona.uid, changes: { pages: 248 }, old: { pages: 200 } });
  // A Function leva a correção à cópia da outra pessoa
  const b = await waitDoc(`users/${outra.uid}/books/${copies[outra.uid].id}`, d => d.data()?.cv === 2, 30_000);
  expect(b.pages).toBe(248);
});

test('outra pessoa sugere uma correção e quem cadastrou aprova', async ({ page, browser }, testInfo) => {
  const dona = await newUser(uniq('Sônia Dona')), outra = await newUser(uniq('Tânia Sugere'));
  const { cid, title, copies } = await shared(dona, [dona, outra]);
  await signIn(page, outra);
  await editBook(page, title, { title: title + ' (edição revista)' });
  await expect(sheet(page).getByText('depois de aprovada, para todos.')).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(toast(page)).toContainText('Correção enviada para aprovação.');
  const e = await waitDoc(`catEdits/${cid}_${outra.uid}`);
  expect(e).toMatchObject({ cid, owner: dona.uid, by: outra.uid, changes: { title: title + ' (edição revista)' } });
  expect((await db.doc(`catalog/${cid}`).get()).data().v).toBe(1);

  const pd = await secondPage(browser, testInfo);
  await signIn(pd, dona);
  await expect(toast(pd)).toContainText('1 correção do catálogo esperando sua aprovação no Perfil.');
  await tab(pd, 'Perfil');
  await expect(pd.getByRole('heading', { name: 'Correções no catálogo · 1' })).toBeVisible();
  await expect(pd.getByText(`sugerida por ${outra.name}`)).toBeVisible();
  await pd.getByRole('button', { name: 'Aprovar' }).click();
  await expect(toast(pd)).toContainText('Correção aprovada.');

  const c = await waitDoc(`catalog/${cid}`, d => d.data()?.v === 2);
  expect(c.title).toBe(title + ' (edição revista)');
  await expect.poll(async () => (await db.doc(`catEdits/${cid}_${outra.uid}`).get()).exists).toBe(false);
  const h = await db.collection(`catalog/${cid}/history`).where('kind', '==', 'approve').get();
  expect(h.docs[0].data()).toMatchObject({ by: dona.uid, from: outra.uid });
  await waitDoc(`users/${dona.uid}/books/${copies[dona.uid].id}`, d => d.data()?.title === c.title);
  await pd.context().close();
});

test('quem cadastrou pode recusar a sugestão', async ({ page }) => {
  const dona = await newUser(uniq('Úrsula Dona')), outra = await newUser(uniq('Vânia Sugere'));
  const { cid, title } = await shared(dona, [dona, outra]);
  await db.doc(`catEdits/${cid}_${outra.uid}`).set({ cid, owner: dona.uid, by: outra.uid, byName: outra.name, title, changes: { pages: 999 }, old: { pages: 200 }, at: Date.now() });
  await signIn(page, dona);
  await tab(page, 'Perfil');
  await page.getByRole('button', { name: 'Recusar' }).click();
  await expect.poll(async () => (await db.doc(`catEdits/${cid}_${outra.uid}`).get()).exists).toBe(false);
  expect((await db.doc(`catalog/${cid}`).get()).data()).toMatchObject({ pages: 200, v: 1 });
});

test('ISBN novo num livro sem ISBN vai para o registro; ISBN inválido é recusado', async ({ page }) => {
  const dona = await newUser(uniq('Wilma Isbn'));
  const { cid, title, copies } = await shared(dona, [dona]);
  await signIn(page, dona);
  await editBook(page, title, {});
  await sheet(page).getByRole('button', { name: /Mais detalhes/ }).click();
  await sheet(page).locator('[data-f=isbn]').fill('9781234567890');
  await sheet(page).getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(toast(page)).toContainText('Confira o ISBN');

  const isbn = newIsbn();
  await sheet(page).locator('[data-f=isbn]').fill(isbn);
  await sheet(page).getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(sheet(page).getByRole('heading', { name: title })).toBeVisible();
  const c = await waitDoc(`catalog/${cid}`, d => d.data()?.isbn === isbn);
  expect(c.v).toBe(2);
  await waitDoc(`users/${dona.uid}/books/${copies[dona.uid].id}`, d => d.data()?.isbn === isbn);
});

test('ISBN que já é de outro registro leva a cópia para ele', async ({ page }) => {
  const dona = await newUser(uniq('Xênia Isbn'));
  const { title, copies } = await shared(dona, [dona]);
  const isbn = newIsbn();
  const other = await seedCatalog({ title: title + ' (outra)', author: 'Clara Nunes', pages: 200 }, { isbn });
  await signIn(page, dona);
  await editBook(page, title, {});
  await sheet(page).getByRole('button', { name: /Mais detalhes/ }).click();
  await sheet(page).locator('[data-f=isbn]').fill(isbn);
  await sheet(page).getByRole('button', { name: 'Salvar alterações' }).click();
  await waitDoc(`users/${dona.uid}/books/${copies[dona.uid].id}`, d => d.data()?.cid === other);
});

test('"Sobre o livro" mostra os detalhes, a fonte e quem cadastrou', async ({ page }) => {
  const dona = await newUser(uniq('Yasmin Dona'));
  const { title } = await shared(dona, [dona], { pub: 'Editora Mar', pyear: 2021, desc: 'Uma história de família.' });
  await signIn(page, dona);
  await openBook(page, title);
  await sheet(page).getByRole('button', { name: /Sobre o livro/ }).click();
  await expect(sheet(page).getByText('Editora Mar')).toBeVisible();
  await expect(sheet(page).getByText('Uma história de família.')).toBeVisible();
  await expect(sheet(page).getByText(new RegExp(`Fonte: cadastro manual · Cadastrado por ${dona.name}`))).toBeVisible();
});

test('link de livro (?livro=) abre o cadastro para quem não tem e o próprio livro para quem tem', async ({ page }) => {
  const dona = await newUser(uniq('Zilda Link')), quem = await newUser(uniq('Abel Recebe'));
  const { cid, title } = await shared(dona, [dona]);
  await signIn(page, quem, { path: `/?livro=${cid}` });
  await expect(sheet(page).getByRole('heading', { name: 'Adicionar livro' })).toBeVisible();
  await expect(sheet(page).getByText(title)).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Quero ler', exact: true }).click();
  await sheet(page).getByRole('button', { name: 'Adicionar à biblioteca' }).click();
  await expect.poll(async () => (await bookOf(quem.uid, title))?.cid).toBe(cid);

  await page.goto(`/?livro=${cid}`);
  await expect(toast(page)).toContainText('Este livro já está na sua biblioteca.');
  await expect(sheet(page).getByRole('heading', { name: title })).toBeVisible();
});

test('denunciar a capa ou a descrição de um livro', async ({ page }) => {
  const dona = await newUser(uniq('Bruna Dona')), quem = await newUser(uniq('Ciro Denuncia'));
  const { cid, title } = await shared(dona, [dona, quem]);
  await signIn(page, quem);
  await openBook(page, title);
  await sheet(page).getByRole('button', { name: 'Denunciar capa ou descrição' }).click();
  await sheet(page).getByRole('button', { name: 'Capa ou descrição imprópria' }).click();
  await sheet(page).getByRole('button', { name: 'Enviar denúncia' }).click();
  await expect(toast(page)).toContainText('Denúncia enviada');
  const r = await waitDoc(`reports/${quem.uid}_book_${cid}`);
  expect(r).toMatchObject({ kind: 'book', target: cid, reason: 'offensive' });
  // Denunciar de novo o mesmo livro só avisa
  await sheet(page).getByRole('button', { name: 'Denunciar capa ou descrição' }).click();
  await sheet(page).getByRole('button', { name: 'Capa ou descrição imprópria' }).click();
  await sheet(page).getByRole('button', { name: 'Enviar denúncia' }).click();
  await expect(toast(page)).toContainText('Você já denunciou isso.');
});
