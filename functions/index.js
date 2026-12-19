// Cloud Functions do Xilo Lib: notificações push (Firebase Cloud Messaging) e capas para a imagem dos stories.
// Cada pessoa liga o push por aparelho em Configurações; o token fica em users/{uid}/devices/{id}.
// Os avisos continuam no sino do app; o push só chama a atenção para eles.
import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { getStorage } from 'firebase-admin/storage';
import { logger } from 'firebase-functions';
import { setGlobalOptions } from 'firebase-functions/v2';
import { onDocumentCreated, onDocumentWritten } from 'firebase-functions/v2/firestore';
import { HttpsError, onCall, onRequest } from 'firebase-functions/v2/https';
import { bigCover, coverPath, coverUrlOk, fetchCover, googleIsbnApi, googleIsbnCover, googleSmall, isbnCovers, storyUrl } from './cover.js';
import { thumbOf, widthOf } from './thumb.js';
import { isbn13to10 } from './shared/isbn.js';
import { acceptedPush, editPush, importPush, loanPush, requestPush } from './notify.js';
import { booksByUser, catalogGaps, peopleList, peopleStats, recItem } from './admin.js';
import { getAuth } from 'firebase-admin/auth';
import { copyPatch } from './shared/catalogSync.js';
import { mutualFriends } from './friends.js';
import { copyKey, linkPatch, recordFromCopy, validIsbn13 } from './catalogLink.js';

initializeApp();
// us-central1: junto do Firestore (nam5). maxInstances baixo limita o custo de um bug ou abuso.
setGlobalOptions({ region: 'us-central1', maxInstances: 5, memory: '256MiB' });

/** Manda para todos os aparelhos da pessoa. Tokens que não valem mais são apagados. */
async function send(n) {
  if (!n) return;
  const db = getFirestore();
  const devs = await db.collection(`users/${n.to}/devices`).get();
  const list = devs.docs.filter(d => typeof d.get('token') === 'string');
  if (!list.length) { logger.info('push sem aparelho', { kind: n.tag.split('_')[0] }); return; }
  const r = await getMessaging().sendEachForMulticast({
    tokens: list.map(d => d.get('token')),
    webpush: { headers: { Urgency: 'normal', TTL: String(3 * 86400) }, data: { title: n.title, body: n.body, link: n.link, tag: n.tag } },
  });
  const dead = [];
  r.responses.forEach((x, i) => {
    const code = x.error?.code;
    if (code === 'messaging/registration-token-not-registered' || code === 'messaging/invalid-registration-token') dead.push(list[i].ref.delete());
  });
  await Promise.all(dead);
  logger.info('push', { kind: n.tag.split('_')[0], sent: r.successCount, failed: r.failureCount, removed: dead.length });
}

// Pedido novo: se a outra pessoa já tinha pedido também (pedidos cruzados), aceita pelas duas; senão, avisa quem recebeu.
export const onRequestCreate = onDocumentCreated('requests/{rid}', async e => {
  const r = e.data?.data();
  if (!r?.from || !r.to) return;
  if (await acceptMutual(r)) return;
  await send(requestPush(r));
});

/**
 * Pedidos cruzados viram amizade: grava as duas amizades e apaga os dois pedidos, numa transação.
 * Devolve true se não há mais o que avisar: aceitou agora, ou o próprio pedido já sumiu (a outra execução aceitou,
 * ou a pessoa cancelou). Bloqueio de qualquer um dos lados impede.
 */
async function acceptMutual(r) {
  const db = getFirestore(), mine = db.doc(`requests/${r.from}_${r.to}`), back = db.doc(`requests/${r.to}_${r.from}`);
  return db.runTransaction(async t => {
    const [m, b, x, y] = await t.getAll(mine, back, db.doc(`users/${r.to}/blocked/${r.from}`), db.doc(`users/${r.from}/blocked/${r.to}`));
    if (!m.exists) return true;
    if (!b.exists || x.exists || y.exists) return false;
    const docs = mutualFriends(m.data(), b.data());
    if (!docs) return false;
    for (const [path, data] of Object.entries(docs)) t.set(db.doc(path), data, { merge: true });
    t.delete(mine); t.delete(back);
    logger.info('pedidos cruzados aceitos');
    return true;
  });
}
export const onFriendCreate = onDocumentCreated('users/{uid}/friends/{fid}', e => send(acceptedPush(e.params.uid, e.params.fid, e.data?.data())));
export const onLoanCreate = onDocumentCreated('loans/{lid}', e => send(loanPush(e.data?.data())));
export const onEditWrite = onDocumentWritten('catEdits/{eid}', e => send(editPush(e.data?.before?.data(), e.data?.after?.data())));

// ---------- Capas para a imagem dos stories ----------
// Buscar a capa na hora é lento (a Open Library leva ~3 s) e as do Google Livros não têm CORS.
// Por isso o servidor guarda uma cópia em covers/{sha1 do link} no Storage, e o app lê de lá.
/** Cópia da capa no Storage (busca e guarda se ainda não tiver). Devolve { type, data (base64) } ou null se já existia e skipRead. */
async function cachedCover(url, { skipRead = false } = {}) {
  const file = getStorage().bucket().file(coverPath(url));
  const [has] = await file.exists();
  if (has) {
    if (skipRead) return null;
    const [[buf], [meta]] = await Promise.all([file.download(), file.getMetadata()]);
    return { type: meta.contentType || 'image/jpeg', data: buf.toString('base64') };
  }
  let c;
  try { c = await fetchCover(url); }
  catch (e) {
    // Google sem a capa grande: guarda a miniatura de verdade no lugar dela (o story usa a mesma chave)
    const small = String(e.message) === 'sem capa' && googleSmall(url);
    if (!small || small === url) throw e;
    c = await fetchCover(small);
  }
  await file.save(Buffer.from(c.data, 'base64'), { contentType: c.type, resumable: false, metadata: { cacheControl: 'public, max-age=31536000' } });
  return c;
}

// O app pede a capa quando ainda não há cópia (só quem está logado; só hosts de capa conhecidos)
export const storyCover = onCall(async req => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'login');
  const url = req.data?.url;
  if (typeof url !== 'string' || url.length > 2000 || !coverUrlOk(url)) throw new HttpsError('invalid-argument', 'url');
  try { return await cachedCover(url); }
  catch (e) { logger.info('capa recusada', { host: new URL(url).hostname, why: String(e.message || e) }); throw new HttpsError('unavailable', 'capa'); }
});

// Capa do registro que ainda é link de outro site (Google Livros, Open Library, Amazon...): o servidor baixa a capa grande,
// guarda a cópia no Storage (stories) e troca a capa do registro pela cópia pequena no banco, com o link original em bigSrc.
// Assim o app não depende do link continuar no ar. A versão sobe e as cópias dos livros recebem (onCatalogUpdate).
// Devolve 'thumb' (trocou), 'copy' (só copiou a grande) ou '' (nada a fazer).
async function ownCover(ref, data) {
  const cover = String(data?.cover || '');
  if (/^https?:/.test(cover)) {
    const url = bigCover(cover);
    if (!coverUrlOk(url)) return '';
    const c = await cachedCover(url);
    const thumb = await thumbOf(Buffer.from(c.data, 'base64'));
    const db = getFirestore();
    return db.runTransaction(async t => {
      const g = await t.get(ref);
      if (!g.exists || g.get('cover') !== cover) return '';
      const v = (g.get('v') || 1) + 1, ch = { cover: thumb, bigSrc: cover, bigFp: thumb.slice(-32) };
      t.update(ref, { ...ch, v });
      t.set(ref.collection('history').doc(), { kind: 'complement', changes: lite(ch), old: { cover, bigSrc: g.get('bigSrc') ?? '', bigFp: g.get('bigFp') ?? '' }, v, by: 'xilo', byName: 'Xilo', from: '', at: Date.now() });
      return 'thumb';
    });
  }
  const url = storyUrl(data);
  // Conserto (1.13.2/1.13.3): capas do Google convertidas a partir do aviso "image not available" (PNG) em vez da capa
  if (cover.startsWith('data:') && url !== bigCover(cover) && googleSmall(url)) {
    const file = getStorage().bucket().file(coverPath(url));
    const [has] = await file.exists();
    const type = has ? (await file.getMetadata())[0].contentType : '';
    if (type === 'image/png') {
      await file.delete({ ignoreNotFound: true });
      let thumb = '';
      try { thumb = await thumbOf(Buffer.from((await cachedCover(url)).data, 'base64')); } catch { /* o Google não tem capa nenhuma */ }
      return getFirestore().runTransaction(async t => {
        const g = await t.get(ref);
        if (!g.exists || g.get('cover') !== cover) return '';
        const v = (g.get('v') || 1) + 1, ch = thumb ? { cover: thumb, bigFp: thumb.slice(-32) } : { cover: '', bigSrc: FieldValue.delete(), bigFp: FieldValue.delete() };
        t.update(ref, { ...ch, v });
        t.set(ref.collection('history').doc(), { kind: 'complement', changes: { cover: thumb ? '(foto)' : '' }, old: { cover: '(foto)' }, v, by: 'xilo', byName: 'Xilo', from: '', at: Date.now() });
        return thumb ? 'repaired' : 'cleared';
      });
    }
  }
  if (coverUrlOk(url)) { await cachedCover(url, { skipRead: true }); return 'copy'; }
  // Só a cópia pequena, sem o link original (livros antigos): procura a capa grande pelo ISBN e guarda a nossa cópia
  if (!cover.startsWith('data:')) return '';
  for (const u of isbnCovers(data.isbn, isbn13to10(data.isbn || ''))) {
    let c;
    try { c = await fetchCover(u); } catch { continue; }
    const buf = Buffer.from(c.data, 'base64');
    if (await widthOf(buf) <= 240) continue;
    await getStorage().bucket().file(coverPath(u)).save(buf, { contentType: c.type, resumable: false, metadata: { cacheControl: 'public, max-age=31536000' } });
    return getFirestore().runTransaction(async t => {
      const g = await t.get(ref);
      if (!g.exists || g.get('cover') !== cover) return '';
      const v = (g.get('v') || 1) + 1, ch = { bigSrc: u, bigFp: cover.slice(-32) };
      t.update(ref, { ...ch, v });
      t.set(ref.collection('history').doc(), { kind: 'complement', changes: ch, old: { bigSrc: g.get('bigSrc') ?? '', bigFp: g.get('bigFp') ?? '' }, v, by: 'xilo', byName: 'Xilo', from: '', at: Date.now() });
      return 'big';
    });
  }
  return '';
}

// Livro novo, capa trocada ou link da capa grande (bigSrc) novo no catálogo: cópia nossa da capa (ownCover)
export const onCatalogCover = onDocumentWritten('catalog/{id}', async e => {
  const after = e.data?.after?.data();
  if (!after) return;
  const before = e.data?.before?.data();
  if (before && before.cover === after.cover && storyUrl(before) === storyUrl(after)) return;
  try { await ownCover(e.data.after.ref, after); } catch (err) { logger.info('capa não copiada', { id: e.params.id, why: String(err.message || err) }); }
});

// Capas do catálogo para o que é nosso (ownCover): link vira cópia pequena no banco e a grande vai para o Storage.
// Privada (só quem tem acesso ao projeto chama, com token do gcloud). Pode ser chamada de novo: pula o que já está copiado.
export const cacheCovers = onRequest({ invoker: 'private', timeoutSeconds: 540, memory: '1GiB' }, async (req, res) => {
  const snap = await getFirestore().collection('catalog').select('cover', 'bigSrc', 'bigFp', 'isbn').get();
  const docs = snap.docs.filter(d => /^https?:/.test(d.get('cover') || '') || coverUrlOk(storyUrl(d.data())) || (String(d.get('cover') || '').startsWith('data:') && isbnCovers(d.get('isbn')).length));
  let thumbs = 0, copies = 0, bigs = 0, repaired = 0, cleared = 0, failed = 0, i = 0;
  const started = Date.now();
  async function worker() {
    while (i < docs.length && Date.now() - started < 500000) {
      const d = docs[i++];
      try { const r = await ownCover(d.ref, d.data()); if (r === 'thumb') thumbs++; else if (r === 'copy') copies++; else if (r === 'big') bigs++; else if (r === 'repaired') repaired++; else if (r === 'cleared') cleared++; else failed++; }
      catch { failed++; }
    }
  }
  await Promise.all(Array.from({ length: 8 }, worker));
  const done = thumbs + copies + bigs + repaired + cleared + failed;
  const out = { total: docs.length, thumbs, copies, bigs, repaired, cleared, failed, left: docs.length - done };
  logger.info('capas copiadas', out);
  res.json(out);
});

// ---------- Cópias dos livros seguem o catálogo ----------
// Registro do catálogo corrigido (a versão sobe): as cópias ligadas a ele, em todas as bibliotecas, recebem os dados
// na hora (título, autor, capa, páginas, detalhes, gêneros). O que é da pessoa não muda. Ver shared/catalogSync.js.
/** Aplica `cat` às cópias de `books` que estão atrás. Devolve quantas mudaram. */
async function applyToCopies(docs, cat, oldCat, opt) {
  const db = getFirestore();
  let w = db.batch(), k = 0, n = 0;
  for (const d of docs) {
    const up = copyPatch(d.data(), cat, oldCat, opt);
    if (!up) continue;
    w.update(d.ref, up); n++;
    if (++k === 400) { await w.commit(); w = db.batch(); k = 0; }
  }
  if (k) await w.commit();
  return n;
}

export const onCatalogUpdate = onDocumentWritten('catalog/{id}', async e => {
  const before = e.data?.before?.data(), after = e.data?.after?.data();
  // Só correções (a versão sobe); mudar só as palavras de busca não sobe a versão
  if (!before || !after || !(after.v > (before.v || 0))) return;
  const snap = await getFirestore().collectionGroup('books').where('cid', '==', e.params.id).get();
  const n = await applyToCopies(snap.docs, after, before);
  logger.info('cópias atualizadas', { id: e.params.id, v: after.v, copies: snap.size, changed: n });
});

// Acerto geral: todas as cópias ligadas ao catálogo que estão atrás da versão do registro. Privada (token do gcloud).
// Para depois de instalar a atualização automática, ou se ela falhar. Pode ser chamada de novo.
// ?force=1 confere também as cópias já na versão do registro (ex.: quando um campo passa a ser sincronizado, como o ISBN).
export const syncAllCopies = onRequest({ invoker: 'private', timeoutSeconds: 540, memory: '512MiB' }, async (req, res) => {
  const db = getFirestore(), force = req.query.force === '1';
  const books = (await db.collectionGroup('books').get()).docs.filter(d => typeof d.get('cid') === 'string' && d.get('cid'));
  const byCid = new Map();
  for (const d of books) { const c = d.get('cid'); if (!byCid.has(c)) byCid.set(c, []); byCid.get(c).push(d); }
  const cids = [...byCid.keys()];
  let changed = 0, missing = 0;
  for (let i = 0; i < cids.length; i += 100) {
    const snaps = await db.getAll(...cids.slice(i, i + 100).map(c => db.doc('catalog/' + c)));
    for (const s of snaps) {
      if (!s.exists) { missing++; continue; }
      changed += await applyToCopies(byCid.get(s.id), s.data(), null, { force });
    }
  }
  const out = { copies: books.length, records: cids.length, missing, changed };
  logger.info('acerto das cópias', out);
  res.json(out);
});

// ---------- Admin: ligar ao catálogo as cópias que ficaram fora dele ----------
// O app liga os livros de cada pessoa no aparelho dela. Quando isso não aconteceu (importação do Goodreads com o app
// fechado cedo, por exemplo), o admin liga daqui: usa o registro que já existe (mesmo ISBN ou mesma edição) ou cria um
// em nome da dona da cópia. Depois os livros sem capa aparecem em "Catálogo sem capa", e a capa salva lá chega a todos.
const lite = o => Object.fromEntries(Object.entries(o).map(([k, x]) => [k, typeof x === 'string' && x.startsWith('data:') ? '(foto)' : x]));
async function isAdminUid(uid) { return !!uid && (await getFirestore().doc(`admins/${uid}`).get()).exists; }

export const linkCopies = onCall({ timeoutSeconds: 300, memory: '512MiB' }, async req => {
  if (!req.auth || !(await isAdminUid(req.auth.uid))) throw new HttpsError('permission-denied', 'admin');
  const db = getFirestore();
  const all = (await db.collectionGroup('books').get()).docs.filter(d => !d.get('cid') && d.ref.parent.parent);
  const names = new Map(), recs = new Map();
  const nameOf = async uid => { if (!names.has(uid)) { const p = await db.doc(`profiles/${uid}`).get(); names.set(uid, (p.exists && p.get('name')) || ''); } return names.get(uid); };
  // Registro de uma chave: o de id igual à chave ou, com ISBN, um registro antigo que ganhou esse ISBN depois
  const recOf = async (key, isbn) => {
    if (recs.has(key)) return recs.get(key);
    let s = await db.doc(`catalog/${key}`).get();
    if (!s.exists && isbn) { const q = await db.collection('catalog').where('isbn', '==', isbn).limit(1).get(); s = q.docs[0] || s; }
    const r = s.exists ? { id: s.id, data: s.data() } : null; recs.set(key, r); return r;
  };
  let linked = 0, created = 0, completed = 0, skipped = 0;
  for (const d of all) {
    const b = d.data(), uid = d.ref.parent.parent.id, key = copyKey(b);
    if (!key) { skipped++; continue; }
    try {
      const rec = await recOf(key, validIsbn13(b.isbn));
      if (!rec) {
        const name = await nameOf(uid), r = recordFromCopy(b, { uid, name }), ref = db.doc(`catalog/${key}`), w = db.batch();
        w.create(ref, r);
        w.set(ref.collection('history').doc(), { kind: 'create', changes: {}, old: {}, v: 1, by: uid, byName: r.byName, from: '', at: Date.now() });
        w.update(d.ref, { cid: key, cv: 1 });
        await w.commit(); recs.set(key, { id: key, data: r }); created++; linked++; continue;
      }
      const { copy, cat } = linkPatch(b, rec.id, rec.data);
      if (Object.keys(cat).length) {
        // Completa o registro com o que a cópia tem e ele não (a versão sobe e as outras cópias recebem)
        const v = (rec.data.v || 1) + 1, ref = db.doc(`catalog/${rec.id}`), w = db.batch();
        w.update(ref, { ...cat, v });
        w.set(ref.collection('history').doc(), { kind: 'complement', changes: lite(cat), old: Object.fromEntries(Object.keys(cat).map(k => [k, rec.data[k] ?? ''])), v, by: req.auth.uid, byName: '', from: uid, at: Date.now() });
        await w.commit(); rec.data = { ...rec.data, ...cat, v }; copy.cv = v; completed++;
      }
      await d.ref.update(copy); linked++;
    } catch (e) { logger.warn('cópia não ligada', { uid, id: d.id, key, why: String(e.message || e) }); skipped++; }
  }
  const out = { found: all.length, linked, created, completed, skipped };
  logger.info('cópias ligadas pelo admin', out);
  return out;
});

// ---------- Admin: atualizar a capa de um registro pelo ISBN ----------
// Botão "Atualizar capa pelo ISBN" no registro do catálogo (painel admin). Procura a capa grande pelo ISBN, na ordem:
// Open Library, Amazon (isbnCovers, a mesma busca da cacheCovers) e Google Livros. Só vale imagem com mais de 240 px.
// Guarda a grande no Storage (stories) e troca a capa do registro pela cópia pequena dela, com o link em bigSrc.
// A versão sobe, fica no histórico em nome do admin e as cópias dos livros recebem (onCatalogUpdate).
async function isbnCoverFind(isbn) {
  const urls = isbnCovers(isbn, isbn13to10(isbn));
  urls.push(async () => {
    const r = await fetch(googleIsbnApi(isbn), { signal: AbortSignal.timeout(10000) });
    return r.ok ? googleIsbnCover(await r.json()) : '';
  });
  for (const x of urls) {
    try {
      const u = typeof x === 'function' ? await x() : x;
      if (!u) continue;
      const c = await fetchCover(u), buf = Buffer.from(c.data, 'base64');
      if (await widthOf(buf) > 240) return { url: u, type: c.type, buf };
    } catch { /* próxima fonte */ }
  }
  return null;
}

export const refreshCover = onCall({ timeoutSeconds: 120, memory: '512MiB' }, async req => {
  if (!req.auth || !(await isAdminUid(req.auth.uid))) throw new HttpsError('permission-denied', 'admin');
  const cid = req.data?.cid;
  if (typeof cid !== 'string' || !cid || cid.length > 200 || cid.includes('/')) throw new HttpsError('invalid-argument', 'cid');
  const db = getFirestore(), ref = db.doc(`catalog/${cid}`), s = await ref.get();
  if (!s.exists) throw new HttpsError('not-found', 'registro');
  const isbn = validIsbn13(s.get('isbn') || '');
  if (!isbn) throw new HttpsError('failed-precondition', 'isbn');
  const f = await isbnCoverFind(isbn);
  if (!f) { logger.info('capa pelo ISBN não achada', { cid }); return { found: false }; }
  const thumb = await thumbOf(f.buf), src = new URL(f.url).hostname;
  await getStorage().bucket().file(coverPath(f.url)).save(f.buf, { contentType: f.type, resumable: false, metadata: { cacheControl: 'public, max-age=31536000' } });
  const p = await db.doc(`profiles/${req.auth.uid}`).get(), byName = String((p.exists && p.get('name')) || '').slice(0, 80);
  const r = await db.runTransaction(async t => {
    const g = await t.get(ref);
    if (!g.exists) return 'gone';
    if (g.get('cover') === thumb) return 'same';
    const v = (g.get('v') || 1) + 1, ch = { cover: thumb, bigSrc: f.url, bigFp: thumb.slice(-32) };
    t.update(ref, { ...ch, v });
    t.set(ref.collection('history').doc(), { kind: 'edit', changes: lite(ch), old: lite({ cover: g.get('cover') ?? '', bigSrc: g.get('bigSrc') ?? '', bigFp: g.get('bigFp') ?? '' }), v, by: req.auth.uid, byName, from: '', at: Date.now() });
    return 'ok';
  });
  if (r === 'gone') throw new HttpsError('not-found', 'registro');
  logger.info('capa atualizada pelo ISBN', { cid, src, same: r === 'same' });
  return { found: true, same: r === 'same', src, cover: thumb, bigSrc: f.url };
});

// ---------- Painel admin ----------
// Tudo que o painel precisa ler dos outros (pessoas, livros de todas as bibliotecas, catálogo inteiro) passa por aqui,
// e só quem tem admins/{uid} recebe. As regras do Firestore continuam sem deixar ninguém ler os dados dos outros.
// op 'overview': números, pessoas e registros do catálogo sem capa ou sem ISBN. op 'copies': quantas cópias usam um registro.
export const adminData = onCall({ timeoutSeconds: 120, memory: '512MiB' }, async req => {
  if (!req.auth || !(await isAdminUid(req.auth.uid))) throw new HttpsError('permission-denied', 'admin');
  // Erro inesperado vai com o motivo para o painel (só admins chegam aqui), em vez de um "internal" sem explicação
  try { return await adminWork(req); }
  catch (err) {
    if (err instanceof HttpsError) throw err;
    logger.error('painel admin', { err: String(err?.stack || err) });
    throw new HttpsError('internal', String(err?.code || err?.message || err).slice(0, 300));
  }
});
async function adminWork(req) {
  const db = getFirestore(), op = req.data?.op;
  if (op === 'copies') {
    const cid = req.data?.cid;
    if (typeof cid !== 'string' || !cid || cid.length > 200 || cid.includes('/')) throw new HttpsError('invalid-argument', 'cid');
    return { copies: (await db.collectionGroup('books').where('cid', '==', cid).count().get()).data().count };
  }
  if (op !== 'overview') throw new HttpsError('invalid-argument', 'op');
  // Cada parte é lida à parte: se uma falhar (ex.: a conta de serviço sem permissão no Authentication),
  // o painel mostra o resto e diz o que faltou (warn), em vez de não abrir.
  const warn = [];
  const part = async (name, fn, empty) => {
    try { return await fn(); }
    catch (err) { logger.error('painel admin', { part: name, err: String(err?.message || err) }); warn.push({ part: name, msg: String(err?.code || err?.message || err).slice(0, 200) }); return empty; }
  };
  const users = await part('auth', async () => {
    const out = []; let page;
    do { const r = await getAuth().listUsers(1000, page); out.push(...r.users.map(u => u.toJSON())); page = r.pageToken; } while (page && out.length < 20000);
    return out;
  }, null);
  const count = q => q.count().get().then(r => r.data().count);
  const [profiles, copies, cat, noCov, reports, edits, imports] = await Promise.all([
    part('profiles', () => db.collection('profiles').select('name').get().then(s => s.docs), []),
    part('books', () => db.collectionGroup('books').select('cid').get().then(s => s.docs), []),
    part('catalog', () => db.collection('catalog').select('title', 'author', 'isbn', 'at', 'byName').get().then(s => s.docs), []),
    part('nocover', () => db.collection('catalog').where('cover', '==', '').select().get().then(s => s.docs), []),
    part('reports', () => count(db.collection('reports')), null),
    part('edits', () => count(db.collection('catEdits')), null),
    part('imports', () => count(db.collection('importLog').where('at', '>=', Date.now() - 30 * 86400000)), null),
  ]);
  const names = new Map(profiles.map(d => [d.id, d.get('name') || '']));
  const books = booksByUser(copies.filter(d => d.ref.parent.parent).map(d => ({ uid: d.ref.parent.parent.id, cid: d.get('cid') })));
  // Sem o Authentication: as pessoas saem dos perfis (sem e-mail nem datas)
  const people = peopleList(users || profiles.map(d => ({ uid: d.id, emailVerified: true })), names, books), noCover = new Set(noCov.map(d => d.id));
  const gaps = catalogGaps(cat.map(d => ({ item: recItem(d.id, d.data()), hasCover: !noCover.has(d.id) })));
  return {
    at: Date.now(), warn, noAuth: !users,
    stats: { ...peopleStats(people), books: copies.length, out: copies.filter(d => !d.get('cid')).length,
      catalog: gaps.total, noCover: gaps.noCover, noIsbn: gaps.noIsbn, reports, edits, imports30: imports },
    people, noCover: gaps.noCoverList, noIsbn: gaps.noIsbnList,
  };
}

// Importação do Goodreads: o app grava importLog/{id} ao terminar; cada admin recebe um push
export const onImportLog = onDocumentCreated('importLog/{id}', async e => {
  const log = e.data?.data();
  const admins = await getFirestore().collection('admins').get();
  await Promise.all(admins.docs.map(a => send(importPush(log, a.id))));
});
