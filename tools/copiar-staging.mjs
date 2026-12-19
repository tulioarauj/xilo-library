// Copia o catálogo da produção (xilo-library) para o staging (xilo-library-staging), para testar com dados reais.
//
//   node tools/copiar-staging.mjs              ensaio: só lê a produção e conta o que seria copiado
//   node tools/copiar-staging.mjs --confirmar  grava no staging
//   --sem-capas                                não lê nem copia as capas do Storage (o app usa o link da capa)
//
// O que vai: catalog/{cid} com as subcoleções history e imports, e as capas guardadas no Storage (covers/*).
// O que não vai: nada de usuário (users, profiles, loans, requests, reports, importLog, admins, avatars) nem as
// sugestões de correção (catEdits, que só fazem sentido com as contas de quem sugeriu).
// Quem cadastrou e quem editou sai dos registros como na exclusão de conta (by, byName e from vazios): o registro
// fica sem dono, cuidado pelos admins do staging.
// A produção só é lida. Registros com o mesmo id no staging são substituídos; o resto do staging fica como está.
// Credenciais: as padrão do Google (no workflow "Copiar produção para o staging", a conta github-deploy).
import { fileURLToPath } from 'node:url';

export const SOURCE = 'xilo-library';
export const TARGET = 'xilo-library-staging';
const bucketOf = p => p + '.firebasestorage.app';

/** Tira de um documento do catálogo (ou do histórico, ou das importações) quem cadastrou, editou ou sugeriu. */
export function anonCopy(d) {
  const r = { ...d };
  for (const k of ['by', 'byName', 'from']) if (k in r) r[k] = '';
  return r;
}

/** Só as subcoleções de catalog/{cid} entram (history e imports de outros lugares, não). */
export const isCatalogSub = path => /^catalog\/[^/]+\/(history|imports)\/[^/]+$/.test(path);

async function main() {
  const write = process.argv.includes('--confirmar'), covers = !process.argv.includes('--sem-capas');
  if (TARGET === SOURCE) throw new Error('Destino igual à produção');
  const { initializeApp } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  const { getStorage } = await import('firebase-admin/storage');
  const src = initializeApp({ projectId: SOURCE, storageBucket: bucketOf(SOURCE) }, 'producao');
  const dst = initializeApp({ projectId: TARGET, storageBucket: bucketOf(TARGET) }, 'staging');
  const from = getFirestore(src), to = getFirestore(dst);

  const cat = await from.collection('catalog').get();
  const subs = [];
  for (const g of ['history', 'imports']) for (const d of (await from.collectionGroup(g).get()).docs) if (isCatalogSub(d.ref.path)) subs.push(d);
  const [files] = covers ? await getStorage(src).bucket().getFiles({ prefix: 'covers/' }) : [[]];
  console.log(`Produção: ${cat.size} registros no catálogo, ${subs.length} entradas de histórico e importação, ${covers ? files.length + ' capas no Storage' : 'capas do Storage puladas'}.`);
  if (!write) { console.log('Ensaio: nada foi gravado. Rode com --confirmar para copiar.'); return; }

  const bw = to.bulkWriter();
  let fails = 0;
  bw.onWriteError(e => { if (e.failedAttempts < 5) return true; fails++; console.error('Falhou:', e.documentRef.path, e.message); return false; });
  for (const d of [...cat.docs, ...subs]) bw.set(to.doc(d.ref.path), anonCopy(d.data()));
  await bw.close();
  console.log(`Firestore: ${cat.size + subs.length - fails} documentos gravados no staging${fails ? `, ${fails} falharam` : ''}.`);

  if (!covers) { if (fails) process.exitCode = 1; return; }
  const out = getStorage(dst).bucket();
  const [have] = await out.getFiles({ prefix: 'covers/' });
  const same = new Map(have.map(f => [f.name, f.metadata.md5Hash]));
  let copied = 0, skipped = 0, bad = 0;
  const todo = files.filter(f => same.get(f.name) !== f.metadata.md5Hash || (skipped++, false));
  for (let i = 0; i < todo.length; i += 20) {
    await Promise.all(todo.slice(i, i + 20).map(f => f.copy(out.file(f.name)).then(() => copied++, e => { bad++; console.error('Capa falhou:', f.name, e.message); })));
  }
  console.log(`Storage: ${copied} capas copiadas, ${skipped} já estavam iguais${bad ? `, ${bad} falharam` : ''}.`);
  if (fails || bad) process.exitCode = 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e); process.exit(1); });
