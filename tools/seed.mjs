// Povoa o catálogo do Xilo com edições brasileiras populares do Open Library (CC0).
//
//   node tools/seed.mjs buscar [--alvo 1500] [--paginas 80] [--com-portugal]
//       Busca as obras com edição em português mais lidas (reading log) e filtra;
//       grava tools/out/seed.json (aceitos), tools/out/rejeitados.json e tools/out/revisao.html.
//       Um seed.json anterior é guardado antes como tools/out/seed-AAAA-MM-DD-HHMM.json.
//
//   node tools/seed.mjs buscar --assunto manga [--alvo 500]
//       Só as mais lidas de um assunto do Open Library (subject:manga, por exemplo).
//
//   node tools/seed.mjs buscar --fonte em-alta[:monthly] [--obras 1000] [--com-portugal]
//       Em vez das mais lidas, as obras em alta no Open Library (no mundo todo) no período:
//       daily, weekly, monthly (padrão), yearly ou forever. Fica a edição brasileira de cada uma, quando existe.
//       Para tirar um livro, apague-o do seed.json (ou ponha o ISBN em tools/out/pular.txt, um por linha).
//
//   node tools/seed.mjs revisao
//       Refaz tools/out/revisao.html (com os gêneros e filtro por gênero) a partir do seed.json.
//
//   node tools/seed.mjs generos [--confirmar]
//       Completa o gênero dos registros importados do Open Library que ainda não têm (só esse campo; sobe a versão
//       para as cópias dos leitores receberem, e registra no histórico como complemento).
//
//   node tools/seed.mjs gravar [--confirmar] [--lote N] [--incluir-conflitos]
//       Compara com o catálogo e grava tools/out/revisao-novos.html só com as edições que ainda não estão lá.
//       --lote N grava no máximo N livros novos por vez (na ordem do arquivo); rode de novo para o próximo lote.
//       Dá para gravar enquanto a busca ainda roda: o que já foi gravado é pulado na vez seguinte.
//       Sem --confirmar só mostra o que seria gravado. Nada que já está no catálogo é sobrescrito:
//       mesmo ISBN = pula; título e autor parecidos com um registro sem ISBN = pula e lista em tools/out/conflitos.json
//       (com --incluir-conflitos, grava mesmo assim). Outras edições da mesma obra entram como registros independentes.
//       Usa a chave de conta de serviço (*-firebase-adminsdk-*.json na pasta do projeto,
//       ou o caminho em GOOGLE_APPLICATION_CREDENTIALS). A chave nunca vai para o Git nem para o site.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, copyFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fromSearch, enrich, rejectReason, toCatalogDocs, classify, worksQuery, PERIODS, SEARCH_FIELDS, SEED_NAME } from './seedlib.mjs';
import { genresFromSubjects, genreName } from '../public/js/books/genres.js';
import { histEntry } from '../public/js/books/catalog.js';
import { chunks } from '../public/js/account.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'tools', 'out');
const UA = 'XiloLib-seed/1.0 (catalog seeding script)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };

// Open Library: no máximo ~1 pedido por segundo; tenta de novo em erro passageiro
let last = 0;
async function getJson(url, tries = 4) {
  for (let t = 1; t <= tries; t++) {
    const wait = last + 1100 - Date.now(); if (wait > 0) await sleep(wait); last = Date.now();
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(30000) });
      if (r.status === 404) return null;
      if (r.ok) return await r.json();
      console.warn(`  HTTP ${r.status} (tentativa ${t})`);
      await sleep(r.status === 429 ? 30000 : 3000 * t);
    } catch (e) { console.warn(`  ${e.name} (tentativa ${t})`); await sleep(3000 * t); }
  }
  return null;
}

async function buscar() {
  const fonte = String(opt('fonte', 'mais-lidos')), brazilOnly = !opt('com-portugal', false);
  const ok = [], rej = {}, seen = new Set();
  const no = (r, x) => { (rej[r] ||= []).push(x); };
  backup();
  // Uma obra da busca (com a edição em português dentro) -> aceita ou recusada
  const consider = async d => {
    let ed = fromSearch(d);
    let why = rejectReason(ed, { brazilOnly });
    if (why) { no(why, `${d.title} (${d.key})`); return; }
    if (seen.has(ed.isbn13)) { no('repetido', ed.isbn13); return; }
    seen.add(ed.isbn13);
    ed = enrich(ed, await getJson(`https://openlibrary.org/isbn/${ed.isbn13}.json`));
    why = rejectReason(ed, { brazilOnly });
    if (why) { no(why, `${ed.title} (${ed.isbn13})`); return; }
    ok.push(ed);
  };
  if (fonte.startsWith('em-alta')) {
    const period = fonte.split(':')[1] || 'monthly', obras = +opt('obras', 1000);
    if (!PERIODS.includes(period)) throw new Error(`Período inválido: ${period} (use ${PERIODS.join(', ')})`);
    const t = await getJson(`https://openlibrary.org/trending/${period}.json?limit=${obras}`);
    const keys = ((t && t.works) || []).map(w => w.key).slice(0, obras);
    console.log(`${keys.length} obras em alta (${period})`);
    const B = 40;
    for (let i = 0; i < keys.length; i += B) {
      const part = keys.slice(i, i + B), n0 = ok.length;
      const j = await getJson(`https://openlibrary.org/search.json?q=${encodeURIComponent(worksQuery(part, { brazilOnly }))}&limit=${B}&fields=${SEARCH_FIELDS}`);
      const byKey = new Map(((j && j.docs) || []).map(d => [d.key, d]));
      for (const k of part) { const d = byKey.get(k); if (d) await consider(d); else no(brazilOnly ? 'sem edição brasileira' : 'sem edição em português', k); }
      console.log(`obras ${i + 1}–${i + part.length}: +${ok.length - n0} aceitos (total ${ok.length})`);
      save(ok, rej);
    }
  } else if (fonte === 'mais-lidos') {
    const alvo = +opt('alvo', 1500), paginas = +opt('paginas', 80);
    const assunto = opt('assunto', ''), q = 'language:por' + (assunto ? ` subject:"${String(assunto).replace(/"/g, '')}"` : '');
    for (let p = 1; p <= paginas && ok.length < alvo; p++) {
      const j = await getJson(`https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&sort=readinglog&limit=100&page=${p}&fields=${SEARCH_FIELDS}`);
      if (!j || !(j.docs || []).length) { console.log(`página ${p}: vazia, parando`); break; }
      const n0 = ok.length;
      for (const d of j.docs) { if (ok.length >= alvo) break; await consider(d); }
      console.log(`página ${p}: +${ok.length - n0} aceitos (total ${ok.length})`);
      save(ok, rej);
    }
  } else throw new Error(`Fonte desconhecida: ${fonte} (use mais-lidos ou em-alta[:período])`);
  save(ok, rej);
  console.log(`\n${ok.length} edições aceitas. Revise tools/out/revisao.html e depois rode: node tools/seed.mjs gravar`);
  for (const [r, l] of Object.entries(rej).sort((a, b) => b[1].length - a[1].length)) console.log(`  recusados (${r}): ${l.length}`);
}

// Guarda o seed.json anterior antes de uma busca nova sobrescrevê-lo
function backup() {
  const f = join(OUT, 'seed.json');
  if (!existsSync(f)) return;
  const d = new Date(), z = n => String(n).padStart(2, '0');
  const to = join(OUT, `seed-${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}.json`);
  copyFileSync(f, to);
  console.log(`seed.json anterior guardado em ${to}`);
}

function save(ok, rej) {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, 'seed.json'), JSON.stringify(ok, null, 1));
  writeFileSync(join(OUT, 'rejeitados.json'), JSON.stringify(rej, null, 1));
  revisao(ok);
}

// Página de revisão: capa, dados e gêneros de cada edição, com filtro por gênero. Os já marcados em pular.txt aparecem riscados.
function revisao(ok = JSON.parse(readFileSync(join(OUT, 'seed.json'), 'utf8')), file = 'revisao.html', titulo = 'edições para o catálogo') {
  const subj = loadSubjects(), pf = join(OUT, 'pular.txt'), pular = new Set(existsSync(pf) ? readFileSync(pf, 'utf8').split(/\s+/).filter(Boolean) : []);
  for (const e of ok) if (!e.genres && subj[e.isbn13]) e.genres = genresFromSubjects(subj[e.isbn13].s);
  const cnt = {}; let sem = 0;
  for (const e of ok) { if (!(e.genres || []).length) sem++; for (const k of e.genres || []) cnt[k] = (cnt[k] || 0) + 1; }
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const chip = (k, n) => `<button data-g="${k}">${esc(k === '_' ? 'Sem gênero' : genreName(k))} <b>${n}</b></button>`;
  writeFileSync(join(OUT, file), `<!doctype html><meta charset="utf-8"><title>Revisão (${ok.length})</title>
<style>body{font:13px system-ui;margin:16px;background:#eef3f0}h1{font-size:18px}.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.c{background:#fff;border-radius:10px;padding:8px}.c img{width:100%;aspect-ratio:2/3;object-fit:cover;border-radius:6px;background:#ddd}.t{font-weight:700;margin:4px 0 2px}.m{color:#68736d}
.gen{margin-top:4px;display:flex;flex-wrap:wrap;gap:3px}.gen span{background:#e3efe8;color:#1e6a4b;border-radius:99px;padding:1px 7px;font-size:11px;font-weight:600}.gen .no{background:#f6e1df;color:#c0392b}
.f{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 14px}.f button{border:1px solid #cfd5d1;background:#fff;border-radius:99px;padding:4px 10px;font:inherit;cursor:pointer}.f button.on{background:#1e6a4b;color:#fff;border-color:#1e6a4b}
.x{opacity:.35}.x .t{text-decoration:line-through}</style>
<h1>${ok.length} ${titulo}</h1><p>Para tirar uma, ponha o ISBN em tools/out/pular.txt (um por linha). Riscadas: já estão em pular.txt. Filtrar por gênero:</p>
<div class="f"><button data-g="" class="on">Todos <b>${ok.length}</b></button>${Object.entries(cnt).sort((a, b) => b[1] - a[1]).map(([k, n]) => chip(k, n)).join('')}${sem ? chip('_', sem) : ''}</div><div class="g">
${ok.map(e => `<div class="c${pular.has(e.isbn13) ? ' x' : ''}" data-gs="${(e.genres || []).join(' ') || '_'}"><img loading="lazy" src="${esc(e.cover)}" alt=""><div class="t">${esc(e.title)}${e.subtitle ? ': ' + esc(e.subtitle) : ''}</div><div>${esc(e.authors.join(', '))}</div><div class="m">${esc(e.publisher)} · ${e.year}${e.pages ? ' · ' + e.pages + ' p.' : ''}</div><div class="m">${e.isbn13}</div><div class="gen">${(e.genres || []).length ? e.genres.map(k => `<span>${esc(genreName(k))}</span>`).join('') : '<span class="no">sem gênero</span>'}</div></div>`).join('\n')}
</div>
<script>document.querySelector('.f').onclick=e=>{const b=e.target.closest('button');if(!b)return;document.querySelectorAll('.f button').forEach(x=>x.classList.toggle('on',x===b));const g=b.dataset.g;document.querySelectorAll('.c').forEach(c=>c.hidden=!!g&&!c.dataset.gs.split(' ').includes(g))}</script>`);
  console.log(`tools/out/${file}: ${ok.length} edições, ${ok.length - sem} com gênero.`);
}

async function adminDb() {
  const keyFile = process.env.GOOGLE_APPLICATION_CREDENTIALS || readdirSync(ROOT).filter(f => /-firebase-adminsdk-.*\.json$/.test(f)).map(f => join(ROOT, f))[0];
  if (!keyFile) throw new Error('Chave de conta de serviço não encontrada (*-firebase-adminsdk-*.json na pasta do projeto).');
  const { initializeApp, cert } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  initializeApp({ credential: cert(JSON.parse(readFileSync(keyFile, 'utf8'))) });
  return getFirestore();
}
const loadSubjects = () => { const f = join(OUT, 'subjects.json'); return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {}; };

async function generos() {
  const db = await adminDb(), subj = loadSubjects(), confirmar = !!opt('confirmar', false);
  const snap = await db.collection('catalog').where('src.p', '==', 'openlibrary').get();
  const todo = snap.docs.filter(d => !(d.data().gen || []).length);
  console.log(`${snap.size} registros do Open Library, ${todo.length} sem gênero.`);
  const ups = []; let sem = 0;
  for (const d of todo) {
    const isbn = d.id.startsWith('i') ? d.id.slice(1) : d.data().isbn;
    let s = subj[isbn] && subj[isbn].s;
    if (!s && isbn) { const j = await getJson(`https://openlibrary.org/search.json?q=isbn:${isbn}&fields=subject&limit=1`); s = j && j.docs && j.docs[0] && j.docs[0].subject; }
    const gen = genresFromSubjects(s || []);
    if (gen.length) ups.push({ ref: d.ref, gen, v: (d.data().v || 1) + 1 }); else sem++;
  }
  console.log(`${ups.length} vão receber gênero; ${sem} continuam sem (os assuntos do Open Library não dizem).`);
  if (!confirmar) { console.log('Nada foi gravado. Para gravar: node tools/seed.mjs generos --confirmar'); return; }
  const now = Date.now(); let n = 0;
  for (const c of chunks(ups, 200)) {
    const w = db.batch();
    for (const u of c) { w.update(u.ref, { gen: u.gen, v: u.v }); w.set(u.ref.collection('history').doc(), histEntry({ kind: 'complement', changes: { gen: u.gen }, v: u.v, by: '', byName: SEED_NAME, now })); }
    await w.commit(); n += c.length; console.log(`  ${n}/${ups.length}`);
  }
  console.log(`Pronto: ${n} registros com gênero.`);
}

async function gravar() {
  const all = JSON.parse(readFileSync(join(OUT, 'seed.json'), 'utf8'));
  const pf = join(OUT, 'pular.txt'), pular = new Set(existsSync(pf) ? readFileSync(pf, 'utf8').split(/\s+/).filter(Boolean) : []);
  const lote = +opt('lote', 0), confirmar = !!opt('confirmar', false);
  let list = all.filter(e => !rejectReason(e, { brazilOnly: false }) && !pular.has(e.isbn13));

  const db = await adminDb();
  // Gênero dos livros buscados antes de a busca trazer os assuntos (tools/out/subjects.json, por ISBN)
  const subj = loadSubjects();
  for (const e of list) if (!e.genres && subj[e.isbn13]) e.genres = genresFromSubjects(subj[e.isbn13].s);

  // O catálogo inteiro (só os campos para comparar), para achar o mesmo livro com ou sem ISBN
  const snap = await db.collection('catalog').select('title', 'author', 'isbn', 'pub', 'pyear', 'ed').get();
  const records = snap.docs.map(d => ({ cid: d.id, ...d.data() }));
  const now = Date.now(), novos = [], novasEd = [], conflitos = [], outrasEdicoes = [];
  let existentes = 0;
  list.forEach((e, i) => {
    const c = classify(e, records);
    if (c.status === 'existe') { existentes++; return; }
    if (c.status === 'conflito') { conflitos.push({ seed: `${e.title} · ${e.authors.join(', ')} · ${e.publisher} · ${e.isbn13}`, catalogo: `${c.match.title} · ${c.match.author} (${c.match.cid})` }); if (!opt('incluir-conflitos', false)) return; }
    if (c.others && c.others.length) outrasEdicoes.push(`${e.title} (${e.isbn13})`);
    novos.push(toCatalogDocs(e, now + i)); novasEd.push(e);
  });
  // Revisão só do que entraria agora (sem o que já está no catálogo)
  revisao(novasEd, 'revisao-novos.html', 'edições novas (ainda não estão no catálogo)');
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, 'conflitos.json'), JSON.stringify(conflitos, null, 1));
  const total = novos.length;
  if (lote && novos.length > lote) novos.length = lote;
  console.log(`Catálogo atual: ${records.length} registros.`);
  console.log(`${list.length} edições no arquivo (${pular.size} puladas à mão): ${existentes} já estão (mesmo ISBN), ${conflitos.length} parecem o mesmo livro sem ISBN (veja tools/out/conflitos.json), ${total} novas${outrasEdicoes.length ? ` (${outrasEdicoes.length} são outra edição de um livro que já está)` : ''}.`);
  if (lote && total > lote) console.log(`Este lote: ${novos.length} (sobram ${total - novos.length} para a próxima vez).`);
  if (!confirmar) { console.log(`Nada foi gravado. Para gravar: node tools/seed.mjs gravar --confirmar${lote ? ' --lote ' + lote : ''}`); return; }

  let n = 0;
  for (const c of chunks(novos, 150)) {   // 3 gravações por livro, lote de até 500
    const w = db.batch();
    for (const d of c) {
      const ref = db.collection('catalog').doc(d.id);
      w.create(ref, d.rec);
      w.set(ref.collection('imports').doc(), d.imp);
      w.set(ref.collection('history').doc(), d.hist);
    }
    await w.commit(); n += c.length;
    console.log(`  gravados ${n}/${novos.length}`);
  }
  console.log(`Pronto: ${n} livros novos no catálogo.`);
}

const cmd = args[0];
if (cmd === 'buscar') await buscar();
else if (cmd === 'gravar') await gravar();
else if (cmd === 'generos') await generos();
else if (cmd === 'revisao') revisao();
else console.log('Uso: node tools/seed.mjs buscar [--fonte mais-lidos | em-alta:monthly] | revisao | gravar [--confirmar] | generos [--confirmar]');
