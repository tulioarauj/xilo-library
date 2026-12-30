// Amigos: pedido por nome, por e-mail e por link de convite; aceitar, recusar e cancelar; ver a biblioteca e as listas do
// amigo e pegar um livro dela; empréstimo entre amigos; desfazer amizade; denunciar, bloquear e desbloquear.
import { test, expect } from '@playwright/test';
import { db, newUser, signIn, openBook, tab, sheet, toast, uniq, seedBook, seedCatalog, seedProfile, befriend, secondPage, bookOf } from './helpers.js';

const friendSearch = page => page.getByPlaceholder('Nome ou e-mail');
const reqDoc = (a, b) => db.doc(`requests/${a.uid}_${b.uid}`).get();

test('pedido de amizade pelo nome, aceito pelo sino', async ({ page, browser }, testInfo) => {
  const ana = await newUser(uniq('Ana Beatriz')), bia = await newUser(uniq('Bianca Rocha'));
  await seedProfile(bia);
  await signIn(page, ana);
  await tab(page, 'Perfil');
  await friendSearch(page).fill(bia.name.split(' ').slice(0, 2).join(' '));
  const res = page.locator('#pres .row', { hasText: bia.name });
  await res.getByRole('button', { name: 'Adicionar' }).click();
  await expect(page.getByRole('heading', { name: 'Pedidos enviados' })).toBeVisible();
  await expect.poll(async () => (await reqDoc(ana, bia)).exists).toBe(true);

  const pb = await secondPage(browser, testInfo);
  await signIn(pb, bia);
  await expect(pb.getByRole('navigation', { name: 'Menu' }).getByRole('button', { name: /Perfil · 1 notificação/ })).toBeVisible();
  await tab(pb, 'Perfil');
  await pb.getByRole('button', { name: /^Notificações/ }).click();
  await expect(sheet(pb).getByText(ana.name)).toBeVisible();
  await sheet(pb).getByRole('button', { name: 'Aceitar' }).click();
  await expect(toast(pb)).toContainText('Amigo adicionado!');
  await expect.poll(async () => (await reqDoc(ana, bia)).exists).toBe(false);
  expect((await db.doc(`users/${bia.uid}/friends/${ana.uid}`).get()).exists).toBe(true);
  expect((await db.doc(`users/${ana.uid}/friends/${bia.uid}`).get()).data().acc).toBe(1);

  // Quem pediu é avisado da aceitação (escuta em tempo real) e vê a amiga
  await page.getByRole('button', { name: /^Notificações · 1 notificação/ }).click();
  await expect(sheet(page).getByText(/aceitou seu pedido de amizade/)).toBeVisible();
  await sheet(page).getByRole('button', { name: /aceitou seu pedido/ }).click();
  await expect(page.getByRole('heading', { name: bia.name })).toBeVisible();
  await pb.context().close();
});

// As duas pessoas se adicionam: quem já tem um pedido da outra não cria um segundo, aceita o que existe
const friendsBoth = async (a, b) => {
  await expect.poll(async () => (await db.doc(`users/${b.uid}/friends/${a.uid}`).get()).exists).toBe(true);
  expect((await db.doc(`users/${a.uid}/friends/${b.uid}`).get()).data().acc).toBe(1);
  expect((await reqDoc(a, b)).exists).toBe(false);
  expect((await reqDoc(b, a)).exists).toBe(false);
};

test('pedido mútuo: quem busca quem já pediu vê Aceitar e vira amigo', async ({ page, browser }, testInfo) => {
  const ana = await newUser(uniq('Paula Reis')), bia = await newUser(uniq('Quitéria Lopes'));
  await seedProfile(ana); await seedProfile(bia);
  await signIn(page, ana);
  await tab(page, 'Perfil');
  await friendSearch(page).fill(bia.email);
  await page.locator('#pres .row', { hasText: bia.name }).getByRole('button', { name: 'Adicionar' }).click();
  await expect.poll(async () => (await reqDoc(ana, bia)).exists).toBe(true);

  // A outra pessoa procura quem pediu: o botão já é Aceitar, não Adicionar
  const pb = await secondPage(browser, testInfo);
  await signIn(pb, bia);
  await tab(pb, 'Perfil');
  await friendSearch(pb).fill(ana.email);
  const row = pb.locator('#pres .row', { hasText: ana.name });
  await expect(row.getByRole('button', { name: 'Aceitar' })).toBeVisible();
  await expect(row.getByRole('button', { name: 'Adicionar' })).toHaveCount(0);
  await row.getByRole('button', { name: 'Aceitar' }).click();
  await expect(toast(pb)).toContainText('Amigo adicionado!');
  await friendsBoth(ana, bia);
  await pb.context().close();
});

test('pedido mútuo: o pedido chega com a busca aberta e Adicionar aceita o que já existe', async ({ page, browser }, testInfo) => {
  const ana = await newUser(uniq('Rita Nunes')), bia = await newUser(uniq('Sara Teles'));
  await seedProfile(ana); await seedProfile(bia);
  // Uma pessoa deixa a busca aberta com o botão Adicionar na tela
  await signIn(page, bia);
  await tab(page, 'Perfil');
  await friendSearch(page).fill(ana.email);
  const add = page.locator('#pres .row', { hasText: ana.name }).getByRole('button', { name: 'Adicionar' });
  await expect(add).toBeVisible();

  // Nesse meio-tempo a outra manda o pedido
  const pa = await secondPage(browser, testInfo);
  await signIn(pa, ana);
  await tab(pa, 'Perfil');
  await friendSearch(pa).fill(bia.email);
  await pa.locator('#pres .row', { hasText: bia.name }).getByRole('button', { name: 'Adicionar' }).click();
  await expect.poll(async () => (await reqDoc(ana, bia)).exists).toBe(true);

  // O pedido chega em tempo real (sino com 1) e o toque em Adicionar aceita, sem criar um pedido de volta
  await expect(page.getByRole('button', { name: /^Notificações · 1 notificação/ })).toBeVisible();
  await add.click();
  await expect(toast(page)).toContainText('Amigo adicionado!');
  await friendsBoth(ana, bia);

  // Quem pediu é avisado da aceitação
  await expect(pa.getByRole('button', { name: /^Notificações · 1 notificação/ })).toBeVisible();
  await pa.context().close();
});

test('pedido mútuo ao mesmo tempo: os dois tocam em Adicionar e viram amigos', async ({ page, browser }, testInfo) => {
  const ana = await newUser(uniq('Tânia Brito')), bia = await newUser(uniq('Úrsula Dias'));
  await seedProfile(ana); await seedProfile(bia);
  const pb = await secondPage(browser, testInfo);
  await Promise.all([signIn(page, ana), signIn(pb, bia)]);
  await Promise.all([tab(page, 'Perfil'), tab(pb, 'Perfil')]);
  await friendSearch(page).fill(bia.email);
  await friendSearch(pb).fill(ana.email);
  const addA = page.locator('#pres .row', { hasText: bia.name }).getByRole('button', { name: 'Adicionar' });
  const addB = pb.locator('#pres .row', { hasText: ana.name }).getByRole('button', { name: 'Adicionar' });
  await expect(addA).toBeVisible(); await expect(addB).toBeVisible();
  await Promise.all([addA.click(), addB.click()]);
  // Seja o app (que viu o pedido da outra) ou o servidor (pedidos cruzados) quem aceitou, o fim é o mesmo
  await expect.poll(async () => (await db.doc(`users/${ana.uid}/friends/${bia.uid}`).get()).exists).toBe(true);
  await expect.poll(async () => (await db.doc(`users/${bia.uid}/friends/${ana.uid}`).get()).exists).toBe(true);
  await expect.poll(async () => (await reqDoc(ana, bia)).exists || (await reqDoc(bia, ana)).exists).toBe(false);
  await pb.context().close();
});

test('pedidos cruzados gravados juntos: o servidor aceita pelos dois', async ({ page }) => {
  const ana = await newUser(uniq('Vera Lins')), bia = await newUser(uniq('Wanda Reis'));
  const req = (a, b) => ({ from: a.uid, to: b.uid, fromName: a.name, fromPhoto: '', toName: b.name, toPhoto: '', at: Date.now() });
  await Promise.all([db.doc(`requests/${ana.uid}_${bia.uid}`).set(req(ana, bia)), db.doc(`requests/${bia.uid}_${ana.uid}`).set(req(bia, ana))]);
  await expect.poll(async () => (await reqDoc(ana, bia)).exists || (await reqDoc(bia, ana)).exists, { timeout: 30_000 }).toBe(false);
  expect((await db.doc(`users/${ana.uid}/friends/${bia.uid}`).get()).data()).toMatchObject({ name: bia.name, acc: 1 });
  expect((await db.doc(`users/${bia.uid}/friends/${ana.uid}`).get()).data()).toMatchObject({ name: ana.name, acc: 1 });
  // No app, cada uma vê a outra como amiga e o aviso de pedido aceito
  await signIn(page, ana);
  await tab(page, 'Perfil');
  await expect(page.getByRole('button', { name: bia.name })).toBeVisible();
  await page.getByRole('button', { name: /^Notificações/ }).click();
  await expect(sheet(page).getByText(/aceitou seu pedido de amizade/)).toBeVisible();
});

test('busca por e-mail exato; recusar e cancelar pedidos', async ({ page, browser }, testInfo) => {
  const caio = await newUser(uniq('Caio Prado')), dani = await newUser(uniq('Daniela Melo'));
  await seedProfile(dani);
  await signIn(page, caio);
  await tab(page, 'Perfil');
  await friendSearch(page).fill(dani.email.toUpperCase());
  await page.locator('#pres .row', { hasText: dani.name }).getByRole('button', { name: 'Adicionar' }).click();
  await expect.poll(async () => (await reqDoc(caio, dani)).exists).toBe(true);

  // Cancelar o pedido enviado
  await page.getByRole('button', { name: 'Cancelar pedido' }).click();
  await expect.poll(async () => (await reqDoc(caio, dani)).exists).toBe(false);

  // Pedido de novo, que a outra pessoa recusa
  await friendSearch(page).fill(dani.email);
  await page.locator('#pres .row', { hasText: dani.name }).getByRole('button', { name: 'Adicionar' }).click();
  await expect.poll(async () => (await reqDoc(caio, dani)).exists).toBe(true);
  const pd = await secondPage(browser, testInfo);
  await signIn(pd, dani);
  await tab(pd, 'Perfil');
  await pd.getByRole('button', { name: /^Notificações/ }).click();
  await sheet(pd).getByRole('button', { name: 'Recusar' }).click();
  await expect.poll(async () => (await reqDoc(caio, dani)).exists).toBe(false);
  expect((await db.doc(`users/${dani.uid}/friends/${caio.uid}`).get()).exists).toBe(false);
  await pd.context().close();
});

test('link de convite abre a pessoa para adicionar depois do login', async ({ page }) => {
  const eva = await newUser(uniq('Eva Martins')), fred = await newUser(uniq('Fred Souza'));
  await seedProfile(eva);
  await signIn(page, fred, { path: `/?add=${eva.uid}` });
  await expect(page.locator('#pres .row', { hasText: eva.name }).getByRole('button', { name: 'Adicionar' })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});

test('ver a biblioteca e as listas do amigo e pegar um livro dele', async ({ page }) => {
  const gil = await newUser(uniq('Gil Barros')), hana = await newUser(uniq('Hana Kato'));
  await befriend(gil, hana);
  const title = uniq('Livro da Hana');
  const cid = await seedCatalog({ title, author: 'Iris Vale', pages: 180 }, { uid: hana.uid, name: hana.name });
  const hb = await seedBook(hana.uid, { title, author: 'Iris Vale', pages: 180, cid, cv: 1, status: 'reading', page: 90, reads: [{ s: '2026-01-01', f: '' }], rating: 5 });
  await db.doc(`users/${hana.uid}/lists/l1`).set({ name: 'Preferidos da Hana', at: 1, books: [hb.id] });
  await db.doc(`users/${hana.uid}/plists/p1`).set({ name: 'Lista secreta', at: 2, books: [hb.id] });
  await db.doc(`users/${hana.uid}/notes/${hb.id}`).set({ t: 'nota privada' });
  await signIn(page, gil);
  await tab(page, 'Perfil');
  await page.getByRole('button', { name: hana.name }).click();
  await expect(page.getByRole('heading', { name: hana.name })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Lendo agora' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Preferidos da Hana/ })).toBeVisible();
  await expect(page.getByText('Lista secreta')).toHaveCount(0);
  await expect(page.getByText('nota privada')).toHaveCount(0);

  await page.getByRole('button', { name: /Preferidos da Hana/ }).click();
  await page.locator('[data-a=fbook]').first().click();
  await expect(sheet(page).getByRole('heading', { name: 'Adicionar livro' })).toBeVisible();
  await expect(sheet(page).getByText(`Dados de: biblioteca de ${hana.name}`)).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Quero ler', exact: true }).click();
  await sheet(page).getByRole('button', { name: 'Adicionar à biblioteca' }).click();
  await expect(toast(page)).toContainText('Adicionado à sua biblioteca.');
  await expect.poll(async () => (await bookOf(gil.uid, title))?.cid).toBe(cid);
  // Só os dados da edição vêm junto, nada da leitura dela
  const mine = await bookOf(gil.uid, title);
  expect(mine).toMatchObject({ status: 'want', page: 0, rating: 0 });
  await expect(page.getByText('✓ Na sua biblioteca').first()).toBeVisible();
});

test('empréstimo para um amigo aparece para ele', async ({ page, browser }, testInfo) => {
  const ivo = await newUser(uniq('Ivo Lemos')), jade = await newUser(uniq('Jade Costa'));
  await befriend(ivo, jade);
  const b = await seedBook(ivo.uid, { title: uniq('Livro emprestado'), author: 'Ka' });
  await signIn(page, ivo);
  await openBook(page, b.title);
  await sheet(page).getByRole('button', { name: /^Empréstimo/ }).click();
  await sheet(page).locator('[data-a=lendto]').selectOption(jade.uid);
  await expect(sheet(page).getByText(`Emprestado para ${jade.name}`).first()).toBeVisible();
  await expect.poll(async () => (await db.doc(`loans/${ivo.uid}_${b.id}`).get()).data()?.borrower).toBe(jade.uid);

  const pj = await secondPage(browser, testInfo);
  await signIn(pj, jade);
  await tab(pj, 'Perfil');
  await expect(pj.getByRole('heading', { name: 'Emprestados para mim' })).toBeVisible();
  await expect(pj.getByText(b.title).first()).toBeVisible();
  await pj.getByRole('button', { name: /^Notificações/ }).click();
  await expect(sheet(pj).getByText(new RegExp(`emprestou “${b.title}” para você`))).toBeVisible();

  // Devolvido: o empréstimo some para os dois
  await sheet(page).getByRole('button', { name: 'Devolvido' }).click();
  await expect.poll(async () => (await db.doc(`loans/${ivo.uid}_${b.id}`).get()).exists).toBe(false);
  await pj.context().close();
});

test('desfazer amizade pede confirmação e vale para os dois', async ({ page }) => {
  const leo = await newUser(uniq('Leo Matos')), mia = await newUser(uniq('Mia Duarte'));
  await befriend(leo, mia);
  await signIn(page, leo);
  await tab(page, 'Perfil');
  await page.getByRole('button', { name: mia.name }).click();
  await page.getByRole('button', { name: 'Desfazer amizade' }).click();
  await page.getByRole('button', { name: 'Toque de novo para desfazer' }).click();
  await expect(page.getByText('Você ainda não tem amigos.')).toBeVisible();
  await expect.poll(async () => (await db.doc(`users/${mia.uid}/friends/${leo.uid}`).get()).exists).toBe(false);
  expect((await db.doc(`users/${leo.uid}/friends/${mia.uid}`).get()).exists).toBe(false);
});

test('denunciar e bloquear quem mandou pedido; o bloqueado não consegue pedir de novo', async ({ page, browser }, testInfo) => {
  const nei = await newUser(uniq('Nei Fontes')), olga = await newUser(uniq('Olga Pena'));
  await seedProfile(olga);
  await db.doc(`requests/${nei.uid}_${olga.uid}`).set({ from: nei.uid, to: olga.uid, fromName: nei.name, fromPhoto: '', toName: olga.name, toPhoto: '', at: Date.now() });
  await signIn(page, olga);
  await tab(page, 'Perfil');
  await page.getByRole('button', { name: /^Notificações/ }).click();
  await sheet(page).getByRole('button', { name: new RegExp(nei.name) }).click();
  await expect(page.getByRole('heading', { name: nei.name })).toBeVisible();

  await page.getByRole('button', { name: 'Denunciar' }).click();
  const send = sheet(page).getByRole('button', { name: 'Enviar denúncia' });
  await expect(send).toBeDisabled();
  await sheet(page).getByRole('button', { name: 'Assédio ou spam' }).click();
  await sheet(page).locator('#rtext').fill('Mensagens repetidas.');
  await send.click();
  await expect(toast(page)).toContainText('Denúncia enviada');
  const rep = await db.doc(`reports/${olga.uid}_user_${nei.uid}`).get();
  expect(rep.data()).toMatchObject({ by: olga.uid, kind: 'user', target: nei.uid, reason: 'harass', text: 'Mensagens repetidas.' });

  await page.getByRole('button', { name: 'Bloquear' }).click();
  await page.getByRole('button', { name: 'Toque de novo para bloquear' }).click();
  await expect(toast(page)).toContainText('foi bloqueado');
  await expect.poll(async () => (await db.doc(`users/${olga.uid}/blocked/${nei.uid}`).get()).exists).toBe(true);
  expect((await reqDoc(nei, olga)).exists).toBe(false);

  // O bloqueado tenta pedir de novo: as regras recusam
  const pn = await secondPage(browser, testInfo);
  await seedProfile(nei);
  await signIn(pn, nei);
  await tab(pn, 'Perfil');
  await friendSearch(pn).fill(olga.email);
  await pn.locator('#pres .row', { hasText: olga.name }).getByRole('button', { name: 'Adicionar' }).click();
  await expect(toast(pn)).toContainText('Não foi possível concluir');
  expect((await reqDoc(nei, olga)).exists).toBe(false);
  await pn.context().close();

  // Desbloquear em Configurações › Pessoas bloqueadas
  await tab(page, 'Perfil');
  await page.getByRole('button', { name: 'Configurações' }).click();
  await sheet(page).getByRole('button', { name: /Pessoas bloqueadas/ }).click();
  await sheet(page).locator('.row', { hasText: nei.name }).getByRole('button', { name: 'Desbloquear' }).click();
  await expect(toast(page)).toContainText('Desbloqueado.');
  await expect.poll(async () => (await db.doc(`users/${olga.uid}/blocked/${nei.uid}`).get()).exists).toBe(false);
});
