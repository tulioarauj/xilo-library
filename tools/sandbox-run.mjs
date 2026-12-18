// Ensaio no sandbox: roda Functions HTTP nos emuladores e mostra o que mudou no Firestore e no Storage.
//
//   npm run sandbox:ensaio -- cacheCovers "syncAllCopies?force=1"
//       sobe emuladores novos com o banco de exemplo, roda as funções na ordem e imprime o relatório
//   node tools/sandbox-run.mjs cacheCovers
//       o mesmo, contra o sandbox que já está aberto (npm run sandbox)
//   node tools/sandbox-run.mjs --ver catalog
//       só lista uma coleção ou documento (sem rodar nada)
//
// Relatório em Markdown na saída, em .sandbox/relatorio.md e, no GitHub Actions, no resumo da execução.
// O banco inteiro antes e depois fica em .sandbox/antes.json e .sandbox/depois.json.
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { getStorage } from 'firebase-admin/storage';
import { getApps } from 'firebase-admin/app';
import { sandboxApp, seedSandbox, PROJECT } from './sandbox-seed.mjs';
import { bigCover as bigUrl } from '../functions/cover.js';

const { db } = sandboxApp();
const FN_HOST = process.env.FUNCTIONS_EMULATOR_HOST || '127.0.0.1:5001';

// data: URLs viram um resumo curto (tamanho e hash), para o relatório ficar legível
const lite = v => {
  if (typeof v === 'string' && v.startsWith('data:')) return `(data: ${v.length} bytes, ${createHash('sha1').update(v).digest('hex').slice(0, 8)})`;
  if (Array.isArray(v)) return v.map(lite);
  if (v && typeof v === 'object') {
    if (typeof v.toDate === 'function') return v.toDate().toISOString();
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, lite(x)]));
  }
  return v;
};

/** Todos os documentos do banco, por caminho (inclui subcoleções). */
async function dumpDb() {
  const out = {};
  async function walk(cols) {
    for (const col of cols) {
      for (const ref of await col.listDocuments()) {
        const s = await ref.get();
        if (s.exists) out[ref.path] = lite(s.data());
        await walk(await ref.listCollections());
      }
    }
  }
  await walk(await db.listCollections());
  return out;
}

async function dumpStorage() {
  const bucket = getStorage(getApps().find(a => a.name === 'sandbox')).bucket();
  try {
    const [files] = await bucket.getFiles();
    return Object.fromEntries(files.map(f => [f.name, `${f.metadata.contentType || '?'}, ${f.metadata.size} bytes`]));
  } catch { return {}; }
}

const snapshot = async () => ({ db: await dumpDb(), storage: await dumpStorage() });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Espera os gatilhos (onCatalogUpdate, onCatalogCover...) pararem de gravar: dois retratos iguais seguidos. */
async function settle(ms = 90_000) {
  const t = Date.now();
  let last = await snapshot();
  while (Date.now() - t < ms) {
    await new Promise(r => setTimeout(r, 4000));
    const now = await snapshot();
    if (same(now, last)) return now;
    last = now;
  }
  return last;
}

function diff(before, after) {
  const rows = [];
  for (const p of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const a = before[p], b = after[p];
    if (a === undefined) rows.push({ p, kind: 'novo', fields: Object.keys(b), a: {}, b });
    else if (b === undefined) rows.push({ p, kind: 'apagado', fields: Object.keys(a), a, b: {} });
    else if (!same(a, b)) {
      const fields = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => !same(a[k], b[k]));
      rows.push({ p, kind: 'alterado', fields, a, b });
    }
  }
  return rows.sort((x, y) => x.p.localeCompare(y.p));
}

const cell = v => v === undefined ? '—' : '`' + JSON.stringify(v).replace(/\|/g, '\\|').slice(0, 160) + '`';
function report(ops, results, before, after) {
  const d = diff(before.db, after.db), s = diff(before.storage, after.storage);
  const L = ['## Ensaio no sandbox', '', `Projeto \`${PROJECT}\` (emuladores). Nada aqui tocou a produção.`, ''];
  L.push('### Funções', '', '| Chamada | Status | Resposta |', '|---|---|---|');
  for (const r of results) L.push(`| \`${r.op}\` | ${r.status} | ${cell(r.body)} |`);
  L.push('', `### Firestore: ${d.length} documento(s) mudaram`, '');
  if (d.length) {
    L.push('| Documento | Mudança | Campo | Antes | Depois |', '|---|---|---|---|---|');
    for (const r of d) {
      const fields = r.kind === 'alterado' ? r.fields : [r.fields.join(', ')];
      fields.forEach((f, i) => L.push(`| ${i ? '' : '`' + r.p + '`'} | ${i ? '' : r.kind} | ${f} | ${r.kind === 'alterado' ? cell(r.a[f]) : ''} | ${r.kind === 'alterado' ? cell(r.b[f]) : ''} |`));
    }
  }
  L.push('', `### Storage: ${s.length} arquivo(s) mudaram`, '');
  if (s.length) { L.push('| Arquivo | Mudança | Depois |', '|---|---|---|'); for (const r of s) L.push(`| \`${r.p}\` | ${r.kind} | ${after.storage[r.p] || '—'} |`); }
  // Estado final das capas do catálogo (os gatilhos do banco de exemplo já rodam antes do "antes", então o diff não mostra tudo)
  const cats = Object.entries(after.db).filter(([p]) => /^catalog\/[^/]+$/.test(p));
  if (cats.length) {
    const kind = c => !c ? 'sem capa' : c.startsWith('(data:') ? 'cópia no banco ' + c.slice(7, -1) : 'link ' + c.slice(0, 70);
    L.push('', '### Capas do catálogo (depois)', '', '| Registro | Capa | bigSrc | Cópia grande no Storage |', '|---|---|---|---|');
    for (const [p, c] of cats) {
      const src = c.bigSrc || (String(c.cover || '').startsWith('http') ? c.cover : '');
      const key = src ? 'covers/' + createHash('sha1').update(bigUrl(src)).digest('hex') : '';
      L.push(`| ${String(c.title || p).replace(/\|/g, '/')} | ${kind(c.cover || '')} | ${c.bigSrc ? cell(c.bigSrc) : '—'} | ${key && after.storage[key] ? 'sim' : 'não'} |`);
    }
  }
  L.push('', `Total depois: ${Object.keys(after.db).length} documentos, ${Object.keys(after.storage).length} arquivos.`, '');
  return L.join('\n');
}

async function callHttp(op) {
  const [name, qs = ''] = op.split('?');
  if (!/^[A-Za-z0-9]+$/.test(name)) throw new Error('Nome de função inválido: ' + name);
  const url = `http://${FN_HOST}/${PROJECT}/us-central1/${name}${qs ? '?' + qs : ''}`;
  const r = await fetch(url, { signal: AbortSignal.timeout(600_000) });
  const text = await r.text();
  let body; try { body = JSON.parse(text); } catch { body = text.slice(0, 300); }
  return { op, status: r.status, body };
}

const args = process.argv.slice(2);
if (args[0] === '--ver') {
  const path = args[1] || '';
  const all = await dumpDb();
  const pick = Object.entries(all).filter(([p]) => p === path || p.startsWith(path + '/'));
  console.log(JSON.stringify(Object.fromEntries(pick), null, 2));
  process.exit(0);
}

if ((await db.collection('catalog').limit(1).get()).empty) {
  const n = await seedSandbox();
  console.error(`Banco vazio: gravado o banco de exemplo (${n.catalog} registros, ${n.books} livros).`);
}
console.error('Esperando os gatilhos do banco de exemplo terminarem...');
const before = await settle();
const results = [];
for (const op of args) {
  console.error('Rodando ' + op + '...');
  try { results.push(await callHttp(op)); } catch (e) { results.push({ op, status: 'erro', body: e.message }); }
}
console.error('Esperando os gatilhos disparados pelas funções...');
const after = await settle();
const md = report(args, results, before, after);
console.log(md);
mkdirSync('.sandbox', { recursive: true });
writeFileSync('.sandbox/relatorio.md', md);
writeFileSync('.sandbox/antes.json', JSON.stringify(before, null, 1));
writeFileSync('.sandbox/depois.json', JSON.stringify(after, null, 1));
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
process.exit(results.some(r => r.status === 'erro' || r.status >= 500) ? 1 : 0);
