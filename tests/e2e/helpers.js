// Apoio dos testes de ponta a ponta: contas e dados direto nos emuladores (Admin SDK, sem regras),
// login pela tela e respostas falsas das fontes externas de livros (Open Library, BrasilAPI, Google, Amazon).
import { expect } from '@playwright/test';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { catRecord, histEntry } from '../../public/js/books/catalog.js';
import { editionKey } from '../../public/js/books/duplicates.js';
import { nz } from '../../public/js/books/text.js';
import { createHash } from 'node:crypto';

export const PROJECT = 'demo-xilo';
// O "firebase emulators:exec" já define estas variáveis; os padrões servem para rodar o Playwright com os emuladores abertos à parte
process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9099';
process.env.FIREBASE_STORAGE_EMULATOR_HOST ||= '127.0.0.1:9199';

const app = getApps()[0] || initializeApp({ projectId: PROJECT, storageBucket: 'demo-xilo.appspot.com' });
export const db = getFirestore(app);
export const auth = getAuth(app);
export const bucket = getStorage(app).bucket();

let seq = 0;
/** Texto único por execução: os testes dividem o mesmo catálogo, então títulos e nomes não podem se repetir. */
export const uniq = p => `${p} ${Date.now().toString(36)}${(seq++).toString(36)}`;

/** Conta de e-mail já confirmada (ou não, com verified: false). */
export async function newUser(name, { verified = true } = {}) {
  const email = `${name.toLowerCase().normalize('NFD').replace(/[^a-z]+/g, '')}.${Date.now().toString(36)}${(seq++).toString(36)}@teste.xilo`;
  const password = 'senha-forte-123';
  const u = await auth.createUser({ email, password, displayName: name, emailVerified: verified });
  return { uid: u.uid, email, password, name };
}

/** Torna a pessoa admin (admins/{uid}), como no console do Firebase. */
export const makeAdmin = uid => db.doc(`admins/${uid}`).set({ at: Date.now() });

/** Registro no catálogo criado por outra pessoa (como o app grava em linkCat). */
export async function seedCatalog(b, { uid = 'semdono', name = 'Outra pessoa', isbn = '' } = {}) {
  const id = isbn ? 'i' + isbn : editionKey({ title: b.title, author: b.author, pub: b.pub, year: b.pyear, ed: b.ed });
  const ref = db.doc(`catalog/${id}`);
  await ref.set(catRecord({ cover: '', ...b }, { isbn, uid, name, desc: b.desc }));
  await ref.collection('history').add(histEntry({ kind: 'create', v: 1, by: uid, byName: name }));
  return id;
}

/** Livro na biblioteca de alguém, ligado ao catálogo quando cid vem junto. */
export async function seedBook(uid, b) {
  const id = b.id || Date.now() * 1000 + (seq++ % 1000);
  const book = { id, title: '', author: '', pages: 100, cover: '', fmts: ['p'], status: 'want', page: 0, lent: false, year: 0, reads: [], rating: 0, fav: false, prev: 0, ...b };
  await db.doc(`users/${uid}/books/${id}`).set(book);
  return book;
}

/** Espera um documento chegar ao estado esperado (as gravações do app e das Functions não são instantâneas). */
export async function waitDoc(path, ok = d => d.exists, ms = 20_000) {
  let last;
  await expect.poll(async () => { last = await db.doc(path).get(); return ok(last); }, { timeout: ms, message: path }).toBe(true);
  return last.data();
}

/** Espera uma consulta devolver o número de documentos esperado. */
export async function waitQuery(q, n = 1, ms = 20_000) {
  let last;
  await expect.poll(async () => { last = await q.get(); return last.size; }, { timeout: ms }).toBe(n);
  return last.docs;
}

// ---------- Fontes externas ----------
// Nenhum teste depende da internet para livros: as fontes respondem vazio, a não ser que o teste passe resultados.
// olDocs: documentos da busca do Open Library (search.json); isbn: { [isbn13]: registro de /isbn/{isbn}.json }.
export async function stubBooks(page, { olDocs = [], isbn = {} } = {}) {
  await page.route(/openlibrary\.org\/search\.json/, r => r.fulfill({ json: { docs: olDocs } }));
  await page.route(/openlibrary\.org\/isbn\//, r => {
    const k = r.request().url().match(/isbn\/(\w+)\.json/)?.[1];
    return isbn[k] ? r.fulfill({ json: isbn[k] }) : r.fulfill({ status: 404, json: {} });
  });
  await page.route(/brasilapi\.com\.br/, r => r.fulfill({ status: 404, json: {} }));
  await page.route(/googleapis\.com\/books/, r => r.fulfill({ json: { totalItems: 0, items: [] } }));
  await page.route(/wikidata\.org/, r => r.fulfill({ json: { search: [], entities: {} } }));
  await page.route(/(covers\.openlibrary\.org|m\.media-amazon\.com)/, r => r.fulfill({ status: 404, body: '' }));
}

/** Abre o app apontado para os emuladores, sem o convite de instalação (que cobre a tela no celular). */
export async function openApp(page, path = '/', opts) {
  await page.addInitScript(() => { localStorage.setItem('xiloEmu', '1'); if (!localStorage.getItem('xiloInst')) localStorage.setItem('xiloInst', String(Date.now())); });
  await stubBooks(page, opts);
  await page.goto(path);
}

/** Entra com e-mail e senha pela tela de login e espera a tela inicial. opts: { path, olDocs, isbn } (veja stubBooks). */
export async function signIn(page, u, { path = '/', ...books } = {}) {
  await openApp(page, path, books);
  await page.getByRole('button', { name: 'Entrar com e-mail' }).click();
  // Pelos rótulos: confere também que os campos têm nome para leitores de tela
  await page.getByLabel('E-mail', { exact: true }).fill(u.email);
  await page.getByLabel('Senha', { exact: true }).fill(u.password);
  await page.locator('#lgbtn').click();
  // Dentro do app e com os dados carregados (o menu aparece e a tela de carregamento some); links como ?add= abrem outra aba
  await expect(page.getByRole('navigation', { name: 'Menu' })).toBeVisible();
  await expect(page.locator('#app .boot')).toHaveCount(0);
  if (path === '/') await expect(page.getByRole('heading', { name: 'Esta semana' })).toBeVisible();
}

/** Conta nova já dentro do app. */
export async function signUpAndIn(page, name) {
  const u = await newUser(name);
  await signIn(page, u);
  return u;
}

/** Abas do menu de baixo: Biblioteca, Listas, Início, Progresso, Perfil. */
export const tab = (page, name) => page.getByRole('navigation', { name: 'Menu' }).getByRole('button', { name: new RegExp('^' + name) }).click();

/** Janela (folha) aberta por cima da tela. */
export const sheet = page => page.locator('#sheet .sh');

/** Mensagem rápida (faixa #msg). */
export const toast = page => page.locator('#msg');

/** Cadastra um livro à mão pelo + da Biblioteca. status: 'Quero ler' | 'Lendo' | 'Lido' (o formulário não traz nenhum marcado). */
export async function addManual(page, { title, author = '', pages = 200, status = 'Quero ler' } = {}) {
  await tab(page, 'Biblioteca');
  await page.getByRole('button', { name: 'Adicionar livro' }).click();
  const s = sheet(page);
  await s.getByLabel('Título', { exact: true }).fill(title);
  if (author) await s.getByLabel('Autor', { exact: true }).fill(author);
  await s.getByLabel('Páginas', { exact: true }).fill(String(pages));
  await s.getByRole('group', { name: 'Status' }).getByRole('button', { name: status, exact: true }).click();
  await s.getByRole('button', { name: 'Adicionar à biblioteca' }).click();
  // Livro parecido no catálogo: cadastra como outra edição
  const other = s.getByRole('button', { name: 'Não, cadastrar como outra edição' });
  await expect.poll(async () => (await other.isVisible()) || (await sheet(page).count()) === 0).toBe(true);
  if (await other.isVisible()) await other.click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page.locator('#lg').getByRole('button', { name: new RegExp(escRe(title)) })).toBeVisible();
}

/** Abre a ficha de um livro da Biblioteca. */
export async function openBook(page, title) {
  await tab(page, 'Biblioteca');
  await page.locator('#lg').getByRole('button', { name: new RegExp(escRe(title)) }).first().click();
  await expect(sheet(page).getByRole('heading', { name: title })).toBeVisible();
}

/** Livros da pessoa no Firestore (pelo título). */
export async function bookOf(uid, title) {
  const g = await db.collection(`users/${uid}/books`).where('title', '==', title).get();
  return g.docs[0]?.data();
}

/** ISBN-13 válido e único (978 + 9 dígitos + dígito verificador). */
export function newIsbn() {
  const d = '978' + String(Date.now() % 1e9).padStart(9, '0').slice(0, 8) + String(seq++ % 10);
  const s = [...d].reduce((t, c, i) => t + +c * (i % 2 ? 3 : 1), 0);
  return d + ((10 - (s % 10)) % 10);
}

/** Documento da busca do Open Library (search.json) com uma edição dentro. */
export const olDoc = ({ title, author, pages = 0, isbn = '', publisher = '', year = '' }) => ({
  title, author_name: [author], number_of_pages_median: pages,
  editions: { docs: [{ title, isbn: isbn ? [isbn] : [], publisher: publisher ? [publisher] : [], publish_date: year ? [String(year)] : [], key: '/books/OL1M' }] },
});

export const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Perfil público (profiles/{uid}) como o app grava no primeiro acesso, para a pessoa aparecer na busca sem ter entrado. */
export async function seedProfile(u, extra = {}) {
  const eh = createHash('sha256').update(u.email.trim().toLowerCase()).digest('hex');
  await db.doc(`profiles/${u.uid}`).set({ uid: u.uid, name: u.name, nameLower: nz(u.name), nw: nz(u.name).split(' ').filter(Boolean), eh, photo: '', ...extra });
}

/** Amizade já aceita entre duas pessoas. */
export async function befriend(a, b) {
  const at = Date.now();
  await db.doc(`users/${a.uid}/friends/${b.uid}`).set({ name: b.name, photo: '', at });
  await db.doc(`users/${b.uid}/friends/${a.uid}`).set({ name: a.name, photo: '', at });
}

/** Segunda pessoa no mesmo teste: outro navegador (contexto), com as mesmas opções do projeto. */
export async function secondPage(browser, testInfo) {
  const { baseURL, locale, timezoneId, viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, serviceWorkers, reducedMotion } = testInfo.project.use;
  const ctx = await browser.newContext({ baseURL, locale, timezoneId, viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, serviceWorkers, reducedMotion });
  return ctx.newPage();
}
