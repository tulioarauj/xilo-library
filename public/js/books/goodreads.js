// Importar a biblioteca do Goodreads (arquivo CSV de "My Books > Import and export > Export Library").
// O Goodreads fechou a API pública em 2020; o CSV é o único jeito de levar os dados.
// Sem dependências do navegador: roda também no Node (testes).
//
// Colunas usadas: Title, Author, ISBN, ISBN13, My Rating, Publisher, Binding, Number of Pages,
// Year Published, Original Publication Year, Date Read, Date Added, Bookshelves, Exclusive Shelf,
// My Review, Private Notes, Read Count, Owned Copies.
import { validIsbn13, findOwned } from './duplicates.js';
import { cleanName } from './lists.js';
import { nz } from './text.js';

// CSV (RFC 4180): campos entre aspas podem ter vírgulas, quebras de linha e aspas dobradas ("").
// Aceita BOM no começo e linhas terminadas em \r\n. Linhas vazias são ignoradas.
export function parseCsv(text) {
  const s = String(text ?? '').replace(/^﻿/, ''), rows = [];
  let row = [], f = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; }
      else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(f); f = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else f += c;
  }
  row.push(f);
  if (row.length > 1 || row[0] !== '') rows.push(row);
  return rows;
}

// O Goodreads escreve os ISBNs como fórmula de planilha: ="9788535914849" (e ="" quando não há)
export const grIsbn = v => String(v ?? '').replace(/^=?"?|"?$/g, '').replace(/[\s-]/g, '').toUpperCase();

// Datas vêm como 2023/05/14 (às vezes 2023-05-14). Devolve 'AAAA-MM-DD' ou ''.
export function grDate(v) {
  const m = String(v ?? '').trim().match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (!m) return '';
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  if (y < 1900 || mo < 1 || mo > 12 || d < 1 || d > 31) return '';
  return y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
}

// Tira a série que o Goodreads põe no fim do título: "Duna (Crônicas de Duna, #1)" -> "Duna"
export const grTitle = t => String(t ?? '').replace(/\s+/g, ' ').trim().replace(/\s*\([^()]*#\s*\d[^()]*\)$/, '').trim();

// Formato a partir do campo Binding: p = físico, e = ebook, a = audiolivro ('' = não dá para saber)
export function grFormat(binding) {
  const b = nz(binding);
  if (!b) return '';
  if (/audio|audible|mp3/.test(b)) return 'a';
  if (/kindle|ebook|nook|kobo|digital|epub|electronic/.test(b)) return 'e';
  return 'p';
}

// Resenha e notas do Goodreads podem ter <br/> e outras marcas de HTML: vira texto simples
export const grText = v => String(v ?? '')
  .replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>\s*<p>/gi, '\n\n').replace(/<[^>]*>/g, '')
  .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
  .replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

// Estantes padrão do Goodreads (viram status, não listas)
const DEFAULT_SHELVES = new Set(['read', 'currently-reading', 'to-read']);
// Estante exclusiva de quem abandonou ("dnf", "did-not-finish", "abandonados"…)
const DROPPED_RE = /(^|-)(dnf|did-not-finish|didnt-finish|not-finished|abandon\w*|desist\w*|dropped|gave-up)($|-)/;
// Estante de favoritos vira o ♥ do Xilo
const FAV_RE = /^(favou?rites?|favoritos?|favs?|my-favou?rites)$/;
// Nome da lista a partir da estante: "ficcao-cientifica" -> "Ficcao cientifica"
const shelfName = s => { const n = cleanName(String(s ?? '').trim().replace(/[-_]+/g, ' ')); return n && n[0].toUpperCase() + n.slice(1); };
const shelfKey = s => String(s ?? '').trim().toLowerCase().replace(/\s+/g, '-');

const NEED = ['Title', 'Author', 'Exclusive Shelf'];
export const NOTE_MAX = 10000;

/**
 * Lê o CSV exportado pelo Goodreads.
 * Devolve { items, shelves } ou { error: 'empty' | 'format' }.
 * item: { title, author, isbn, pages, pub, pyear, status, rating, fav, fmt, owned, dateRead, dateAdded, readCount, shelves, note }
 * shelves: estantes próprias (sem as padrão e sem a de favoritos), na ordem em que aparecem.
 */
export function parseGoodreads(text) {
  const rows = parseCsv(text);
  if (rows.length < 2) return { error: 'empty' };
  const h = rows[0].map(x => x.trim()), col = n => h.indexOf(n);
  if (NEED.some(n => col(n) < 0)) return { error: 'format' };
  const get = (r, n) => { const i = col(n); return i < 0 ? '' : String(r[i] ?? '').trim(); };
  const items = [], shelves = [], seenShelf = new Set();
  for (const r of rows.slice(1)) {
    const title = grTitle(get(r, 'Title'));
    if (!title) continue;
    const excl = shelfKey(get(r, 'Exclusive Shelf')) || 'to-read';
    const status = excl === 'read' ? 'read' : excl === 'currently-reading' ? 'reading' : DROPPED_RE.test(excl) ? 'dropped' : 'want';
    const own = [];
    let fav = false;
    for (const raw of get(r, 'Bookshelves').split(',')) {
      const k = shelfKey(raw);
      if (!k || DEFAULT_SHELVES.has(k) || k === excl && status !== 'want') continue;
      if (FAV_RE.test(k)) { fav = true; continue; }
      const name = shelfName(raw);
      if (!name || own.includes(name)) continue;
      own.push(name);
      if (!seenShelf.has(nz(name))) { seenShelf.add(nz(name)); shelves.push(name); }
    }
    // Estante exclusiva própria que não é de abandono (ex.: "wishlist"): fica "Quero ler" e vira lista
    if (status === 'want' && !DEFAULT_SHELVES.has(excl)) {
      const name = shelfName(excl);
      if (name && !own.includes(name)) { own.push(name); if (!seenShelf.has(nz(name))) { seenShelf.add(nz(name)); shelves.push(name); } }
    }
    const rating = Math.round(+get(r, 'My Rating'));
    const review = grText(get(r, 'My Review')), priv = grText(get(r, 'Private Notes'));
    items.push({
      title,
      author: get(r, 'Author').replace(/\s+/g, ' '),
      isbn: validIsbn13(grIsbn(get(r, 'ISBN13'))) || validIsbn13(grIsbn(get(r, 'ISBN'))),
      pages: Math.max(0, Math.round(+get(r, 'Number of Pages')) || 0),
      pub: get(r, 'Publisher'),
      pyear: Math.round(+get(r, 'Year Published')) || Math.round(+get(r, 'Original Publication Year')) || 0,
      status,
      rating: rating >= 1 && rating <= 5 ? rating : 0,
      fav,
      fmt: grFormat(get(r, 'Binding')),
      owned: Math.round(+get(r, 'Owned Copies')) > 0,
      dateRead: grDate(get(r, 'Date Read')),
      dateAdded: grDate(get(r, 'Date Added')),
      readCount: Math.max(0, Math.round(+get(r, 'Read Count')) || 0),
      shelves: own,
      note: [review, priv].filter(Boolean).join('\n\n').slice(0, NOTE_MAX),
    });
  }
  return { items, shelves };
}

/**
 * Separa o que entra do que já está na biblioteca (mesmo ISBN, mesmo registro ou mesmo título e autor)
 * e tira repetidos dentro do próprio arquivo.
 */
export function planImport(items, mine) {
  const add = [], skip = [], seen = [];
  for (const it of items || []) {
    if (findOwned(mine || [], it) || findOwned(seen, it)) { skip.push(it); continue; }
    seen.push(it); add.push(it);
  }
  return { add, skip };
}

// Quantos de cada status (para o resumo antes de importar)
export function countStatus(items) {
  const n = { want: 0, reading: 0, read: 0, dropped: 0 };
  for (const it of items || []) n[it.status]++;
  return n;
}

/**
 * Livro no formato do Xilo (o mesmo de commitAdd em app.js).
 * id: id do livro; today: 'AAAA-MM-DD'; unknown: autor quando o CSV não traz.
 * Leituras: reads = [{ s: início, f: fim, x: data em que abandonou }]; prev = leituras anteriores sem data.
 */
export function toBook(it, { id, today, unknown = '' }) {
  const fy = d => (d ? +d.slice(0, 4) : 0);
  const fmts = it.fmt && (it.status !== 'want' || it.owned) ? [it.fmt] : [];
  const b = {
    id, title: it.title, author: it.author || unknown, pages: it.pages || 0, cover: '', fmts, status: it.status,
    page: 0, lent: false, year: 0, reads: [], rating: it.rating || 0, fav: !!it.fav, prev: 0,
    sub: '', pub: String(it.pub || '').slice(0, 200), pyear: it.pyear > 0 && it.pyear <= 2100 ? it.pyear : 0, lang: '', ed: '', isbn: it.isbn || '',
  };
  const times = Math.max(1, it.readCount || 0);
  if (it.status === 'read') {
    b.page = b.pages;
    if (it.dateRead) { b.reads = [{ s: '', f: it.dateRead }]; b.year = fy(it.dateRead); b.prev = times - 1; }
    else b.prev = times;
  } else if (it.status === 'reading') {
    b.reads = [{ s: it.dateAdded || today, f: '' }];
    // Releitura: o Goodreads conta a leitura em andamento como uma a mais
    if (it.readCount > 1) b.prev = it.readCount - 1;
  } else if (it.status === 'dropped') {
    const x = it.dateRead || it.dateAdded || today;
    b.reads = [{ s: '', f: '', x }];
    b.year = fy(x);
  }
  return b;
}

// Id do livro importado: data em que entrou no Goodreads (mantém a ordem de "Recentes"), sem repetir ids
export function importIds(items, taken, now = Date.now(), rnd = Math.random) {
  const used = new Set(taken), out = [];
  for (const it of items) {
    const t = it.dateAdded ? Date.parse(it.dateAdded + 'T12:00:00Z') : NaN;
    const base = (Number.isFinite(t) && t < now ? t : now) * 1000;
    let id = base + Math.floor(rnd() * 1000);
    while (used.has(id)) id++;
    used.add(id); out.push(id);
  }
  return out;
}
