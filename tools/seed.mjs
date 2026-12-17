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
//   node tools/seed.mjs buscar --fonte isbns:tools/out/manga-top100.csv
//       Uma lista de ISBNs (qualquer arquivo de texto ou CSV: pega todo ISBN-13 que aparecer, na ordem).
//       Os dados vêm da BrasilAPI (CBL, a agência do ISBN no Brasil); o Open Library completa o que faltar (capa, gêneros,
//       páginas) e, sem a BrasilAPI, entra sozinho. Sem capa nas duas, tenta a da Amazon pelo ISBN.
//       Passa pelos mesmos filtros e gera a mesma revisão.
//
//   node tools/seed.mjs romanizar --saida nome: troca autores em kanji/kana/hangul pela grafia latina e padroniza os nomes.
//   Com isbns:arquivo, --continuar retoma uma busca interrompida (mesma --saida); --refazer-faltas junto refaz os recusados por falta de dado.
//   Com isbns:arquivo, --google completa autor, ano e páginas que ainda faltem pelo Google Livros (GBOOKS_KEY no .env).
//   Com isbns:arquivo, --complemento dados.csv completa autor, ano e páginas que a CBL e o Open Library não têm.
//   Em qualquer comando, --saida nome usa arquivos separados (nome.json, nome-revisao.html...).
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
import { fromSearch, enrich, rejectReason, toCatalogDocs, classify, worksQuery, latinName, cjkName, authorName, PERIODS, SEARCH_FIELDS, SEED_NAME } from './seedlib.mjs';
import { edition } from '../public/js/books/normalizer.js';
import { validIsbn13 } from '../public/js/books/duplicates.js';
import { isbn13to10 } from '../public/js/books/isbn.js';
import { genresFromSubjects, genreName } from '../public/js/books/genres.js';
import { histEntry } from '../public/js/books/catalog.js';
import { chunks } from '../public/js/account.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'tools', 'out');
const UA = 'XiloLib-seed/1.0 (catalog seeding script)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
// --saida nome: arquivos separados (tools/out/nome.json, nome-rejeitados.json, nome-revisao.html, nome-revisao-novos.html),
// para uma busca não sobrescrever a outra. Sem ela: seed.json, rejeitados.json, revisao.html e revisao-novos.html.
const SAIDA = String(opt('saida', 'seed')), F = SAIDA === 'seed'
  ? { seed: 'seed.json', rej: 'rejeitados.json', rev: 'revisao.html', novos: 'revisao-novos.html' }
  : { seed: SAIDA + '.json', rej: SAIDA + '-rejeitados.json', rev: SAIDA + '-revisao.html', novos: SAIDA + '-revisao-novos.html' };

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
  const ok = [], rej = {}, seen = new Set(), feitos = new Set();
  const no = (r, x) => { (rej[r] ||= []).push(x); };
  backup();
  // --continuar (fonte isbns:): aproveita o que a busca anterior com a mesma --saida já gravou e pula os ISBNs já vistos
  if (opt('continuar', false) && existsSync(join(OUT, F.seed))) {
    for (const e of JSON.parse(readFileSync(join(OUT, F.seed), 'utf8'))) { ok.push(e); seen.add(e.isbn13); feitos.add(e.isbn13); }
    if (existsSync(join(OUT, F.rej))) for (const [r, l] of Object.entries(JSON.parse(readFileSync(join(OUT, F.rej), 'utf8')))) if (!(opt('refazer-faltas', false) && r.startsWith('falta'))) for (const x of l) { no(r, x); for (const m of String(x).match(/97[89]\d{10}/g) || []) feitos.add(m); }
    console.log(`continuando: ${ok.length} aceitos e ${feitos.size - ok.length} recusados da busca anterior`);
  }
  // Uma obra da busca (com a edição em português dentro) -> aceita ou recusada
  const consider = async (d, given = null) => {
    let ed = given || fromSearch(d);
    // A capa ainda pode vir do registro da edição ou da Amazon: a primeira conferência não exige
    let why = rejectReason(ed && { ...ed, cover: ed.cover || '-' }, { brazilOnly });
    if (why) { no(why, d ? `${d.title} (${d.key})` : `${(ed && ed.title) || '?'} (${(ed && ed.isbn13) || ''})`); return; }
    if (seen.has(ed.isbn13)) { no('repetido', ed.isbn13); return; }
    seen.add(ed.isbn13);
    ed = enrich(ed, await getJson(`https://openlibrary.org/isbn/${ed.isbn13}.json`));
    if (!ed.cover) ed.cover = await amazonCover(ed.isbn13);
    ed.authors = await latinAuthors(ed.authors);
    if (!ed.genres && given) ed.genres = [];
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
  } else if (fonte.startsWith('isbns:')) {
    const file = fonte.slice(6), isbns = [...new Set((readFileSync(file, 'utf8').match(/\b97[89]\d{10}\b/g) || []).map(validIsbn13).filter(Boolean))];
    console.log(`${isbns.length} ISBNs em ${file}`);
    const comp = loadComplemento(opt('complemento', ''));
    const useGoogle = !!opt('google', false);
    if (useGoogle && !GKEY) throw new Error('--google precisa de GBOOKS_KEY no .env da raiz');
    // Os já aceitos (de --continuar) também recebem o que faltava
    const fill = (ed, c) => { if (!c) return 0; let n = 0; if (!ed.authors.length && c.authors.length) { ed.authors = c.authors; n++; } if (!ed.year && c.year) { ed.year = c.year; n++; } if (!ed.pages && c.pages) { ed.pages = c.pages; n++; } return n; };
    const nFill = ok.filter(e => fill(e, comp.get(e.isbn13))).length;
    if (nFill) console.log(`complemento: ${nFill} edições já aceitas completadas`);
    for (const [i, isbn] of isbns.entries()) {
      if (feitos.has(isbn)) continue;
      const n0 = ok.length;
      // BrasilAPI (CBL, a agência do ISBN no Brasil) manda nos dados; o Open Library completa o que faltar (capa, gêneros, páginas)
      const b = await getJson('https://brasilapi.com.br/api/isbn/v1/' + isbn);
      const j = await getJson(`https://openlibrary.org/search.json?q=isbn:${isbn}&limit=1&fields=${SEARCH_FIELDS}`);
      const d = j && j.docs && j.docs[0], ol = d && fromSearch(d);
      if (b && b.title) {
        const ed = fromBrasilApi(b, isbn);
        if (ol) { for (const f of ['subtitle', 'pages', 'cover', 'publisher', 'year']) if (!ed[f] && ol[f]) ed[f] = ol[f]; if (!ed.authors.length) ed.authors = ol.authors; ed.genres = ol.genres; }
        // --complemento: o que a CBL e o Open Library não têm (autor, ano, páginas) vem do arquivo, só como último recurso
        const c = comp.get(isbn);
        fill(ed, c);
        // --google: autor, ano e páginas que ainda faltem vêm do Google Livros (com a chave GBOOKS_KEY do .env)
        if (useGoogle && (!ed.authors.length || !ed.year || !ed.pages)) fill(ed, await googleFacts(isbn));
        await consider(null, ed);
      } else if (d) await consider(d);
      else no('não encontrado', isbn);
      console.log(`${String(i + 1).padStart(3)}. ${isbn}: ${ok.length > n0 ? 'aceito' : 'recusado'}`);
      if (i % 10 === 9) save(ok, rej);
    }
  } else throw new Error(`Fonte desconhecida: ${fonte} (use mais-lidos, em-alta[:período] ou isbns:arquivo)`);
  save(ok, rej);
  console.log(`\n${ok.length} edições aceitas. Revise tools/out/revisao.html e depois rode: node tools/seed.mjs gravar`);
  for (const [r, l] of Object.entries(rej).sort((a, b) => b[1].length - a[1].length)) console.log(`  recusados (${r}): ${l.length}`);
}

// Autor em kanji/kana/hangul -> grafia latina: rótulo em inglês do Wikidata; se não achar, o nome
// latino mais repetido entre os nomes alternativos do autor no Open Library. Guardado em tools/out/autores-latinos.json.
const LAT_F = join(OUT, 'autores-latinos.json'), latCache = existsSync(LAT_F) ? JSON.parse(readFileSync(LAT_F, 'utf8')) : {};
async function latinAuthor(n) {
  if (!cjkName(n)) return n;
  if (latCache[n] !== undefined) return latCache[n] || n;
  const q = encodeURIComponent(n.replace(/\s+/g, '')), latin = x => x && !cjkName(x) && /[A-Za-z]/.test(x);
  let r = '';
  const w = await getJson(`https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${q}&language=ja&uselang=en&type=item&limit=1&format=json`);
  const h = w && w.search && w.search[0];
  if (h && latin(h.label)) r = h.label;
  if (!r) {
    const a = await getJson(`https://openlibrary.org/search/authors.json?q=${q}&limit=1`), d = a && a.docs && a.docs[0];
    const alts = ((d && d.alternate_names) || []).filter(x => latin(x) && /^[A-Za-z .'-]+$/.test(x)), cnt = {};
    for (const x of alts) cnt[x.toLowerCase()] = (cnt[x.toLowerCase()] || 0) + 1;
    r = alts.sort((a, b) => cnt[b.toLowerCase()] - cnt[a.toLowerCase()])[0] || '';
  }
  latCache[n] = r; mkdirSync(OUT, { recursive: true }); writeFileSync(LAT_F, JSON.stringify(latCache, null, 1));
  console.log(`  autor ${n} -> ${r || '(sem grafia latina)'}`);
  return r || n;
}
// "Fulano Silva e Beltrano Souza" (ou com &) são dois autores: separa quando os dois lados têm nome e sobrenome
const splitAuthors = n => { const p = String(n || '').split(/\s+(?:e|E|&)\s+/); return p.length > 1 && p.every(x => x.trim().split(/\s+/).length >= 2) ? p : [n]; };
// Erros de grafia conferidos à mão (nome errado -> certo), em tools/autores-correcoes.json
const FIX_F = join(dirname(fileURLToPath(import.meta.url)), 'autores-correcoes.json'), authorFix = existsSync(FIX_F) ? JSON.parse(readFileSync(FIX_F, 'utf8')) : {};
async function latinAuthors(list) { const o = []; for (const n of (list || []).flatMap(splitAuthors)) { let x = authorName(await latinAuthor(latinName(n))); x = authorFix[x] || x; if (!o.includes(x)) o.push(x); } return o; }

// romanizar: troca os autores em escrita japonesa/chinesa/coreana pela grafia latina e padroniza os nomes (sem vírgula, iniciais maiúsculas) de um arquivo já buscado e refaz a página de revisão
async function romanizar() {
  const f = join(OUT, F.seed), ok = JSON.parse(readFileSync(f, 'utf8'));
  let n = 0;
  for (const e of ok) { const a = await latinAuthors(e.authors); if (a.join('|') !== e.authors.join('|')) { e.authors = a; n++; } }
  writeFileSync(f, JSON.stringify(ok, null, 1));
  console.log(`${n} edições com o nome do autor corrigido.`);
  revisao(ok);
}

// --complemento arquivo.csv (colunas ISBN_13, autor, ano, paginas): autor, ano e páginas por ISBN, para completar
// o que a CBL e o Open Library não têm. Só esses dados factuais: título e editora continuam vindo da CBL.
// No autor, a vírgula separa apelido ("Nelson Mandela, Madiba"): fica o que vem antes dela.
function parseCsv(t) {
  const rows = []; let r = [], f = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === ',') { r.push(f); f = ''; } else if (c === '\n') { r.push(f.replace(/\r$/, '')); rows.push(r); r = []; f = ''; } else f += c;
  }
  if (f || r.length) { r.push(f); rows.push(r); }
  return rows;
}
function loadComplemento(file) {
  const m = new Map(); if (!file || file === true) return m;
  const [h, ...rows] = parseCsv(readFileSync(String(file), 'utf8')), ix = k => h.indexOf(k), now = new Date().getFullYear();
  for (const r of rows) {
    const isbn = validIsbn13(r[ix('ISBN_13')] || ''); if (!isbn) continue;
    const a = String(r[ix('autor')] || '').split(',')[0].trim(), y = +r[ix('ano')] || 0, p = +r[ix('paginas')] || 0;
    m.set(isbn, { authors: a ? [a] : [], year: y >= 1500 && y <= now ? y : 0, pages: p > 0 && p < 10000 ? p : 0 });
  }
  console.log(`complemento: ${m.size} ISBNs em ${file}`);
  return m;
}

// Google Livros por ISBN: só autor, ano e páginas (fatos), para --google
const ENV_F = join(dirname(fileURLToPath(import.meta.url)), '..', '.env');
const GKEY = (process.env.GBOOKS_KEY || (existsSync(ENV_F) ? (readFileSync(ENV_F, 'utf8').match(/^GBOOKS_KEY=(.+)$/m) || [])[1] || '' : '')).trim();
async function googleFacts(isbn) {
  const j = await getJson(`https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}&maxResults=1&fields=items(volumeInfo(authors,publishedDate,pageCount))&key=${GKEY}`);
  const v = j && j.items && j.items[0] && j.items[0].volumeInfo; if (!v) return null;
  const y = parseInt(String(v.publishedDate || ''), 10);
  return { authors: v.authors || [], year: y >= 1500 && y <= new Date().getFullYear() ? y : 0, pages: +v.pageCount || 0 };
}

// Capa pela Amazon a partir do ISBN-10 (só ISBN 978). Sem capa, a Amazon devolve um gif de 43 bytes.
async function amazonCover(isbn13) {
  const i10 = isbn13to10(isbn13 || ''); if (!i10) return '';
  const u = `https://m.media-amazon.com/images/P/${i10}.01.LZZZZZZZ.jpg`;
  try { const r = await fetch(u, { signal: AbortSignal.timeout(15000) }); const b = await r.arrayBuffer(); return r.ok && b.byteLength > 1000 ? u : ''; } catch { return ''; }
}

// Edição da BrasilAPI (/api/isbn/v1) -> Edition
function fromBrasilApi(b, isbn) {
  return edition({
    title: b.title, subtitle: b.subtitle || '', authors: (b.authors || []).slice(0, 3).map(latinName), publisher: b.publisher || '',
    year: +b.year || 0, isbn13: isbn, pages: +b.page_count || 0, cover: b.cover_url || '', language: 'pt', description: b.synopsis || '',
    source: { p: 'brasilapi', kind: 'isbn', id: isbn },
  });
}

// Guarda o seed.json anterior antes de uma busca nova sobrescrevê-lo
function backup() {
  const f = join(OUT, F.seed);
  if (!existsSync(f)) return;
  const d = new Date(), z = n => String(n).padStart(2, '0');
  const to = join(OUT, `${SAIDA}-${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}.json`);
  copyFileSync(f, to);
  console.log(`seed.json anterior guardado em ${to}`);
}

function save(ok, rej) {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, F.seed), JSON.stringify(ok, null, 1));
  writeFileSync(join(OUT, F.rej), JSON.stringify(rej, null, 1));
  revisao(ok);
}

// Página de revisão: capa, dados e gêneros de cada edição, com filtro por gênero. Os já marcados em pular.txt aparecem riscados.
function revisao(ok = JSON.parse(readFileSync(join(OUT, F.seed), 'utf8')), file = F.rev, titulo = 'edições para o catálogo') {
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
.c{position:relative}.p{position:absolute;top:12px;right:12px;border:0;border-radius:99px;padding:4px 10px;font:600 12px system-ui;background:#fff;color:#c0392b;box-shadow:0 1px 4px #0003;cursor:pointer}
.x{opacity:.35}.x:hover{opacity:.7}.x .t{text-decoration:line-through}.x .p{background:#1e6a4b;color:#fff}
.bar{position:sticky;top:0;z-index:2;display:flex;flex-wrap:wrap;align-items:center;gap:8px;background:#eef3f0;padding:8px 0;border-bottom:1px solid #cfd5d1}
.bar button{border:1px solid #1e6a4b;background:#1e6a4b;color:#fff;border-radius:99px;padding:5px 12px;font:600 12px system-ui;cursor:pointer}.bar button.o{background:#fff;color:#1e6a4b}.bar label{margin-left:auto}</style>
<h1>${ok.length} ${titulo}</h1><p>Toque em <b>Pular</b> nas edições que não devem entrar. As marcas ficam guardadas neste navegador (valem também nas outras páginas de revisão e sobrevivem ao recarregar). No fim, baixe o pular.txt e salve em tools/out/pular.txt, substituindo o antigo: ele já inclui o que estava lá.</p>
<div class="bar"><b id="n"></b><button id="dl">Baixar pular.txt</button><button id="cp" class="o">Copiar ISBNs</button><label><input type="checkbox" id="hx"> esconder as puladas</label></div><p>Filtrar por gênero:</p>
<div class="f"><button data-g="" class="on">Todos <b>${ok.length}</b></button>${Object.entries(cnt).sort((a, b) => b[1] - a[1]).map(([k, n]) => chip(k, n)).join('')}${sem ? chip('_', sem) : ''}</div><div class="g">
${ok.map(e => `<div class="c" data-i="${e.isbn13}" data-gs="${(e.genres || []).join(' ') || '_'}"><button class="p">Pular</button><img loading="lazy" src="${esc(e.cover)}" alt=""><div class="t">${esc(e.title)}${e.subtitle ? ': ' + esc(e.subtitle) : ''}</div><div>${esc(e.authors.join(', '))}</div><div class="m">${esc(e.publisher)} · ${e.year}${e.pages ? ' · ' + e.pages + ' p.' : ''}</div><div class="m">${e.isbn13}</div><div class="gen">${(e.genres || []).length ? e.genres.map(k => `<span>${esc(genreName(k))}</span>`).join('') : '<span class="no">sem gênero</span>'}</div></div>`).join('\n')}
</div>
<script>
const base=${JSON.stringify([...pular])},K='xiloSeedPular',$=q=>document.querySelector(q),cards=[...document.querySelectorAll('.c')];
let st;try{st=JSON.parse(localStorage[K]||'{}')}catch{st={}}st.add=st.add||[];st.del=st.del||[];
const cur=()=>new Set([...base,...st.add].filter(i=>!st.del.includes(i)));
let g='';
function draw(){const s=cur(),hx=$('#hx').checked;let n=0;for(const c of cards){const x=s.has(c.dataset.i);if(x)n++;c.classList.toggle('x',x);c.querySelector('.p').textContent=x?'Voltar':'Pular';c.hidden=(!!g&&!c.dataset.gs.split(' ').includes(g))||(hx&&x)}
$('#n').textContent=n+' puladas nesta página · '+s.size+' no pular.txt'}
document.querySelector('.g').onclick=e=>{const b=e.target.closest('.p');if(!b)return;const i=b.closest('.c').dataset.i,x=cur().has(i);
st.add=st.add.filter(v=>v!==i);st.del=st.del.filter(v=>v!==i);if(x){if(base.includes(i))st.del.push(i)}else if(!base.includes(i))st.add.push(i);
localStorage[K]=JSON.stringify(st);draw()};
$('.f').onclick=e=>{const b=e.target.closest('button');if(!b)return;document.querySelectorAll('.f button').forEach(x=>x.classList.toggle('on',x===b));g=b.dataset.g;draw()};
$('#hx').onchange=draw;
const txt=()=>[...cur()].join('\\n')+'\\n';
$('#dl').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([txt()],{type:'text/plain'}));a.download='pular.txt';a.click()};
$('#cp').onclick=()=>navigator.clipboard.writeText(txt()).then(()=>{$('#cp').textContent='Copiado';setTimeout(()=>$('#cp').textContent='Copiar ISBNs',1500)});
addEventListener('storage',e=>{if(e.key===K){st=JSON.parse(e.newValue||'{}');st.add=st.add||[];st.del=st.del||[];draw()}});
draw();
</script>`);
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
  const all = JSON.parse(readFileSync(join(OUT, F.seed), 'utf8'));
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
  revisao(novasEd, F.novos, 'edições novas (ainda não estão no catálogo)');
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
else if (cmd === 'romanizar') await romanizar();
else console.log('Uso: node tools/seed.mjs buscar [--fonte mais-lidos | em-alta:monthly] | revisao | gravar [--confirmar] | generos [--confirmar]');
