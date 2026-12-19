// Banco de exemplo do sandbox (tools/sandbox.mjs). Só grava nos emuladores do projeto demo-xilo.
// Cobre os casos que as migrações costumam encontrar: capas por link (Open Library, Google Livros, outro site),
// capa pequena guardada no banco com a grande em bigSrc, registro sem capa, cópias atrasadas em relação ao catálogo
// e livro fora do catálogo.
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { bigCover, coverPath } from '../functions/cover.js';
import { createHash } from 'node:crypto';
import { catRecord, histEntry } from '../public/js/books/catalog.js';
import { editionKey } from '../public/js/books/duplicates.js';
import { nz } from '../public/js/books/text.js';

export const PROJECT = 'demo-xilo';
export const PASSWORD = 'sandbox123';

/** Admin SDK preso aos emuladores. Se as variáveis apontarem para outro lugar, para antes de gravar. */
export function sandboxApp() {
  process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8080';
  process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9099';
  process.env.FIREBASE_STORAGE_EMULATOR_HOST ||= '127.0.0.1:9199';
  const local = v => /^(127\.0\.0\.1|localhost):\d+$/.test(v || '');
  if (![process.env.FIRESTORE_EMULATOR_HOST, process.env.FIREBASE_AUTH_EMULATOR_HOST].every(local)) throw new Error('O sandbox só grava nos emuladores locais');
  const app = getApps().find(a => a.name === 'sandbox') || initializeApp({ projectId: PROJECT, storageBucket: PROJECT + '.appspot.com' }, 'sandbox');
  return { db: getFirestore(app), auth: getAuth(app) };
}

const OL = isbn => `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg`;
// Capa pequena já guardada no banco (como o app grava a cópia de 200 px): um JPEG cinza mínimo
const SMALL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAIAAAA2iEnWAAAAEklEQVR4nGNoaGhgYGBgYGAAAA4ABQEAAXA2tgAAAABJRU5ErkJggg==';

// Registros do catálogo. "caso" diz o que cada um exercita.
export const CATALOG = [
  { caso: 'capa Open Library', isbn: '9788535914849', title: '1984', author: 'George Orwell', pages: 416, pub: 'Companhia das Letras', pyear: 2009, cover: OL('9788535914849'), gen: ['ficcao-cientifica'] },
  { caso: 'capa Open Library', isbn: '9788532530783', title: 'Harry Potter e a Pedra Filosofal', author: 'J.K. Rowling', pages: 264, pub: 'Rocco', pyear: 2000, cover: OL('9788532530783'), gen: ['fantasia'] },
  { caso: 'capa Open Library', isbn: '9788525432186', title: 'Livro de exemplo A', author: 'Autora Exemplo', pages: 200, cover: OL('9788525432186') },
  { caso: 'capa Open Library', isbn: '9788580573619', title: 'Livro de exemplo B', author: 'Autor Exemplo', pages: 320, cover: OL('9788580573619') },
  { caso: 'capa Open Library', isbn: '9788594318602', title: 'Livro de exemplo C', author: 'Autora Exemplo', pages: 180, cover: OL('9788594318602') },
  { caso: 'capa Open Library', isbn: '9788535930078', title: 'Livro de exemplo D', author: 'Autor Exemplo', pages: 512, cover: OL('9788535930078') },
  { caso: 'capa Google Livros (http, zoom=1)', title: 'Livro de exemplo Google', author: 'Autora Google', pages: 240, cover: 'http://books.google.com/books/content?id=sandbox0001&printsec=frontcover&img=1&zoom=1&source=gbs_api' },
  { caso: 'capa pequena no banco + bigSrc', title: 'Livro de exemplo com capa pequena', author: 'Autor Exemplo', pages: 150, cover: SMALL, bigSrc: 'https://covers.openlibrary.org/b/isbn/9788535914849-L.jpg', bigFp: 'sandbox' },
  { caso: 'capa pequena sem link original (livro antigo, com ISBN)', isbn: '9788532530783', title: 'Livro de exemplo antigo', author: 'Autora Exemplo', pages: 260, cover: SMALL },
  // Estado deixado pela 1.13.2: capa do Google convertida a partir do aviso "image not available" (PNG no Storage)
  { caso: 'capa do Google convertida do aviso "image not available"', title: 'Livro de exemplo Google quebrado', author: 'Autor Google', pages: 300, cover: SMALL,
    bigSrc: 'https://books.google.com/books/content?id=zyTCAlFPjgYC&printsec=frontcover&img=1&zoom=1&source=gbs_api', bigFp: SMALL.slice(-32), pngCopy: true },
  { caso: 'capa de site fora da lista', title: 'Livro de exemplo outro site', author: 'Autora Exemplo', pages: 90, cover: 'https://example.com/capa-sandbox.jpg' },
  { caso: 'sem capa', title: 'Livro de exemplo sem capa', author: 'Autor Exemplo', pages: 120, cover: '' },
];

const PEOPLE = [
  { key: 'ana', name: 'Ana Sandbox', admin: true },
  { key: 'bruno', name: 'Bruno Sandbox' },
  { key: 'carla', name: 'Carla Sandbox' },
];

export async function seedSandbox() {
  const { db, auth } = sandboxApp();
  const now = Date.now(), day = 86_400_000;
  const iso = t => new Date(t).toISOString().slice(0, 10);
  let seq = 0;
  const bookId = () => now * 1000 + (seq++ % 1000);

  // Pessoas, perfis e admin
  const u = {};
  for (const p of PEOPLE) {
    const email = `${p.key}@sandbox.xilo`;
    const rec = await auth.createUser({ uid: 'sb-' + p.key, email, password: PASSWORD, displayName: p.name, emailVerified: true });
    u[p.key] = { uid: rec.uid, name: p.name, email };
    const eh = createHash('sha256').update(email).digest('hex');
    await db.doc(`profiles/${rec.uid}`).set({ uid: rec.uid, name: p.name, nameLower: nz(p.name), nw: nz(p.name).split(' ').filter(Boolean), eh, photo: '', bio: 'Conta de exemplo do sandbox' });
    await db.doc(`users/${rec.uid}`).set({ goal: 300 });
    if (p.admin) await db.doc(`admins/${rec.uid}`).set({ at: now });
  }

  // Catálogo, criado pela Ana (dona) com histórico
  const cids = [];
  for (const c of CATALOG) {
    const { caso, isbn = '', pngCopy, ...b } = c;
    if (pngCopy) await getStorage(getApps().find(a => a.name === 'sandbox')).bucket().file(coverPath(bigCover(b.bigSrc)))
      .save(Buffer.from(SMALL.split(',')[1], 'base64'), { contentType: 'image/png', resumable: false });
    const id = isbn ? 'i' + isbn : editionKey({ title: b.title, author: b.author, pub: b.pub, year: b.pyear, ed: b.ed });
    const ref = db.doc(`catalog/${id}`);
    await ref.set(catRecord(b, { isbn, uid: u.ana.uid, name: u.ana.name, now }));
    await ref.collection('history').add(histEntry({ kind: 'create', v: 1, by: u.ana.uid, byName: u.ana.name, now }));
    cids.push({ id, ...b, isbn });
  }
  // Um registro já corrigido (v2) cujas cópias ainda estão na v1: trabalho para o syncAllCopies
  const fixed = cids[2];
  await db.doc(`catalog/${fixed.id}`).update({ title: fixed.title + ' (corrigido)', t: nz(fixed.title + ' (corrigido)'), v: 2 });
  await db.doc(`catalog/${fixed.id}`).collection('history').add(histEntry({ kind: 'edit', v: 2, by: u.ana.uid, byName: u.ana.name, changes: { title: fixed.title + ' (corrigido)' }, old: { title: fixed.title }, now }));

  // Bibliotecas: cada pessoa com parte do catálogo, em status variados
  const copy = (c, extra) => ({ id: bookId(), title: c.title, author: c.author, pages: c.pages, cover: c.cover || '', isbn: c.isbn || '',
    ...(c.pub ? { pub: c.pub } : {}), ...(c.pyear ? { pyear: c.pyear } : {}), ...(c.gen ? { gen: c.gen } : {}),
    ...(c.bigSrc ? { bigSrc: c.bigSrc, bigFp: c.bigFp } : {}),
    cid: c.id, cv: 1, fmts: ['p'], status: 'want', page: 0, lent: false, year: 0, reads: [], rating: 0, fav: false, prev: 0, ...extra });
  const libs = {
    ana: [copy(cids[0], { status: 'read', page: 416, rating: 5, fav: true, reads: [{ s: iso(now - 30 * day), f: iso(now - 10 * day) }] }),
      copy(cids[1], { status: 'reading', page: 120 }), copy(cids[2]), copy(cids[6]), copy(cids[7], { status: 'reading', page: 40 }), copy(cids[9])],
    bruno: [copy(cids[0], { status: 'want' }), copy(cids[2], { status: 'read', page: 200, rating: 4 }), copy(cids[3]), copy(cids[8]),
      // Fora do catálogo: trabalho para o linkCopies
      { id: bookId(), title: 'Livro fora do catálogo', author: 'Autor Solto', pages: 100, cover: '', fmts: ['e'], status: 'want', page: 0, lent: false, year: 0, reads: [], rating: 0, fav: false, prev: 0 }],
    carla: [copy(cids[1], { status: 'read', page: 264, rating: 3 }), copy(cids[4], { status: 'reading', page: 60 }),
      // Cópia que se afastou do registro sem a versão mudar: só o syncAllCopies?force=1 acerta
      copy(cids[5], { title: cids[5].title + ' (título antigo)', pages: 500 })],
  };
  let books = 0;
  for (const [k, list] of Object.entries(libs)) {
    for (const b of list) { await db.doc(`users/${u[k].uid}/books/${b.id}`).set(b); books++; }
  }

  // Sessões de leitura da Ana na última semana
  const reading = libs.ana[1];
  for (let i = 1; i <= 5; i++) {
    const id = bookId();
    await db.doc(`users/${u.ana.uid}/sessions/${id}`).set({ id, d: iso(now - i * day), p: 20 + i * 3, b: reading.id });
  }

  // Lista para amigos
  await db.doc(`users/${u.ana.uid}/lists/favoritos`).set({ id: 'favoritos', name: 'Favoritos', books: [libs.ana[0].id, libs.ana[1].id], at: now });

  // Amizades (Ana–Bruno, Bruno–Carla) e um pedido pendente (Carla → Ana)
  const befriend = async (a, b) => {
    await db.doc(`users/${a.uid}/friends/${b.uid}`).set({ name: b.name, photo: '', at: now });
    await db.doc(`users/${b.uid}/friends/${a.uid}`).set({ name: a.name, photo: '', at: now });
  };
  await befriend(u.ana, u.bruno);
  await befriend(u.bruno, u.carla);
  await db.doc(`requests/${u.carla.uid}_${u.ana.uid}`).set({ from: u.carla.uid, to: u.ana.uid, fromName: u.carla.name, toName: u.ana.name, at: now });

  // Empréstimo: Ana emprestou "1984" para o Bruno
  const lent = libs.ana[0];
  await db.doc(`users/${u.ana.uid}/books/${lent.id}`).update({ lent: true, lentTo: { uid: u.bruno.uid, name: u.bruno.name }, lentAt: iso(now - 3 * day) });
  await db.doc(`loans/${u.ana.uid}_${lent.id}`).set({ owner: u.ana.uid, ownerName: u.ana.name, borrower: u.bruno.uid, borrowerName: u.bruno.name,
    bookId: lent.id, title: lent.title, author: lent.author, cover: lent.cover, at: iso(now - 3 * day), ts: now });

  return { users: PEOPLE.length, catalog: CATALOG.length, books };
}
