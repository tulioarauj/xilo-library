// Mangás do top 100 (títulos de tools/out/manga-top100.csv) -> Google Livros -> ISBNs brasileiros (978-85 / 978-65).
//
//   node tools/manga-gbooks.mjs [--paginas 2]
//   (usa GBOOKS_KEY do .env da raiz, se houver)
//
// Para cada título, busca no Google Livros livros em português cujo título contenha o nome da obra e guarda os ISBN-13
// brasileiros. Grava tools/out/manga-gbooks.csv; os ISBNs vão para o seed com:
//   node tools/seed.mjs buscar --fonte isbns:tools/out/manga-gbooks.csv
// (lá a BrasilAPI confirma os dados e o Open Library completa).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), 'out');
const args = process.argv.slice(2), PAGINAS = +(args[args.indexOf('--paginas') + 1] || 0) || 2;
// Chave do Google Livros só para os scripts (GBOOKS_KEY no .env da raiz, fora do git). Sem ela, a cota é a compartilhada e acaba rápido.
const ENV = join(dirname(fileURLToPath(import.meta.url)), '..', '.env');
const KEY = process.env.GBOOKS_KEY || (existsSync(ENV) ? (readFileSync(ENV, 'utf8').match(/^GBOOKS_KEY=(.+)$/m) || [])[1] || '' : '').trim();
if (!KEY) console.log('Sem GBOOKS_KEY no .env: usando a cota compartilhada do Google (pode dar 429).');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const nz = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const csv = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
const brIsbn = s => /^978(85|65)\d{8}$/.test(s);

let last = 0;
async function getJson(url, tries = 3) {
  for (let t = 1; t <= tries; t++) {
    const wait = last + 1100 - Date.now(); if (wait > 0) await sleep(wait); last = Date.now();
    try {
      const r = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(30000) });
      if (r.ok) return await r.json();
      await sleep(r.status === 429 ? 30000 : 3000 * t);
    } catch { await sleep(3000 * t); }
  }
  return null;
}

// Títulos na ordem do ranking (uma linha por título no CSV do top 100)
const seen = new Set(), TITULOS = [];
for (const line of readFileSync(join(OUT, 'manga-top100.csv'), 'utf8').split('\n').slice(1)) {
  const m = line.match(/^"(\d+)","((?:[^"]|"")*)"/); if (m && !seen.has(m[1])) { seen.add(m[1]); TITULOS.push(m[2].replace(/""/g, '"')); }
}

const rows = [], all = new Set();
let comIsbn = 0;
for (const [i, titulo] of TITULOS.entries()) {
  const want = nz(titulo.replace(/[:!&].*$/, '')), found = new Map();
  for (let p = 0; p < PAGINAS; p++) {
    const q = `intitle:${titulo.replace(/[:!&"]/g, ' ').trim()}`;
    const j = await getJson(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&langRestrict=pt&printType=books&maxResults=40&startIndex=${p * 40}&country=BR${KEY ? '&key=' + KEY : ''}`);
    const items = (j && j.items) || [];
    for (const it of items) {
      const v = it.volumeInfo || {}, isbn = ((v.industryIdentifiers || []).find(x => x.type === 'ISBN_13') || {}).identifier || '';
      if (!brIsbn(isbn) || !nz(v.title).includes(want) || found.has(isbn) || all.has(isbn)) continue;
      found.set(isbn, [i + 1, titulo, isbn, v.title + (v.subtitle ? ': ' + v.subtitle : ''), v.publisher || '', (v.publishedDate || '').slice(0, 4)]);
    }
    if (items.length < 40) break;
  }
  for (const [k, r] of found) { all.add(k); rows.push(r); }
  if (found.size) comIsbn++;
  console.log(`${String(i + 1).padStart(3)}. ${titulo}: ${found.size} ISBN(s) brasileiro(s) no Google Livros`);
}
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'manga-gbooks.csv'), [['posicao', 'titulo', 'isbn', 'titulo_google', 'editora', 'ano'], ...rows].map(r => r.map(csv).join(',')).join('\n') + '\n');
console.log(`\n${TITULOS.length} títulos. ${comIsbn} com edição brasileira no Google Livros, ${rows.length} ISBNs.`);
console.log('Detalhes em tools/out/manga-gbooks.csv');
