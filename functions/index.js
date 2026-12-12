// Cloud Functions do Xilo Lib: notificações push (Firebase Cloud Messaging) e capas para a imagem dos stories.
// Cada pessoa liga o push por aparelho em Configurações; o token fica em users/{uid}/devices/{id}.
// Os avisos continuam no sino do app; o push só chama a atenção para eles.
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { logger } from 'firebase-functions';
import { setGlobalOptions } from 'firebase-functions/v2';
import { onDocumentCreated, onDocumentWritten } from 'firebase-functions/v2/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { coverUrlOk, fetchCover } from './cover.js';
import { acceptedPush, editPush, loanPush, requestPush } from './notify.js';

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

// Capa de livro para a imagem dos stories (só quem está logado; só hosts de capa conhecidos)
export const storyCover = onCall(async req => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'login');
  const url = req.data?.url;
  if (typeof url !== 'string' || url.length > 2000 || !coverUrlOk(url)) throw new HttpsError('invalid-argument', 'url');
  try { return await fetchCover(url); }
  catch (e) { logger.info('capa recusada', { host: new URL(url).hostname, why: String(e.message || e) }); throw new HttpsError('unavailable', 'capa'); }
});
