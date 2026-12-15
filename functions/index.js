// Cloud Functions do Xilo Lib: notificações push (Firebase Cloud Messaging) e capas para a imagem dos stories.
// Cada pessoa liga o push por aparelho em Configurações; o token fica em users/{uid}/devices/{id}.
// Os avisos continuam no sino do app; o push só chama a atenção para eles.
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { getStorage } from 'firebase-admin/storage';
import { logger } from 'firebase-functions';
import { setGlobalOptions } from 'firebase-functions/v2';
import { onDocumentCreated, onDocumentWritten } from 'firebase-functions/v2/firestore';
import { HttpsError, onCall, onRequest } from 'firebase-functions/v2/https';
import { bigCover, coverPath, coverUrlOk, fetchCover } from './cover.js';
import { acceptedPush, editPush, loanPush, requestPush } from './notify.js';
import { copyPatch } from './catalogSync.js';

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

export const onRequestCreate = onDocumentCreated('requests/{rid}', e => send(requestPush(e.data?.data())));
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
  const c = await fetchCover(url);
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

// Livro novo ou capa trocada no catálogo: já deixa a cópia pronta
export const onCatalogCover = onDocumentWritten('catalog/{id}', async e => {
  const before = e.data?.before?.get('cover'), after = e.data?.after?.get('cover');
  if (!after || after === before) return;
  const url = bigCover(after);
  if (!coverUrlOk(url)) return;
  try { await cachedCover(url, { skipRead: true }); } catch (err) { logger.info('capa não copiada', { id: e.params.id, why: String(err.message || err) }); }
});

// Copia as capas do catálogo que ainda não têm cópia. Privada (só quem tem acesso ao projeto chama, com token do gcloud).
// Pode ser chamada de novo: pula o que já está copiado.
export const cacheCovers = onRequest({ invoker: 'private', timeoutSeconds: 540, memory: '512MiB' }, async (req, res) => {
  const snap = await getFirestore().collection('catalog').select('cover').get();
  const urls = [...new Set(snap.docs.map(d => bigCover(d.get('cover'))).filter(coverUrlOk))];
  let done = 0, failed = 0, i = 0;
  const started = Date.now();
  async function worker() {
    while (i < urls.length && Date.now() - started < 500000) {
      const u = urls[i++];
      try { await cachedCover(u, { skipRead: true }); done++; } catch { failed++; }
    }
  }
  await Promise.all(Array.from({ length: 8 }, worker));
  const out = { total: urls.length, done, failed, left: urls.length - done - failed };
  logger.info('capas copiadas', out);
  res.json(out);
});

// ---------- Cópias dos livros seguem o catálogo ----------
// Registro do catálogo corrigido (a versão sobe): as cópias ligadas a ele, em todas as bibliotecas, recebem os dados
// na hora (título, autor, capa, páginas, detalhes, gêneros). O que é da pessoa não muda. Ver catalogSync.js.
/** Aplica `cat` às cópias de `books` que estão atrás. Devolve quantas mudaram. */
async function applyToCopies(docs, cat, oldCat) {
  const db = getFirestore();
  let w = db.batch(), k = 0, n = 0;
  for (const d of docs) {
    const up = copyPatch(d.data(), cat, oldCat);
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
export const syncAllCopies = onRequest({ invoker: 'private', timeoutSeconds: 540, memory: '512MiB' }, async (req, res) => {
  const db = getFirestore();
  const books = (await db.collectionGroup('books').get()).docs.filter(d => typeof d.get('cid') === 'string' && d.get('cid'));
  const byCid = new Map();
  for (const d of books) { const c = d.get('cid'); if (!byCid.has(c)) byCid.set(c, []); byCid.get(c).push(d); }
  const cids = [...byCid.keys()];
  let changed = 0, missing = 0;
  for (let i = 0; i < cids.length; i += 100) {
    const snaps = await db.getAll(...cids.slice(i, i + 100).map(c => db.doc('catalog/' + c)));
    for (const s of snaps) {
      if (!s.exists) { missing++; continue; }
      changed += await applyToCopies(byCid.get(s.id), s.data(), null);
    }
  }
  const out = { copies: books.length, records: cids.length, missing, changed };
  logger.info('acerto das cópias', out);
  res.json(out);
});
