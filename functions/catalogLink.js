// Ligar ao catálogo, pelo servidor, as cópias que ficaram fora dele (users/{uid}/books sem cid).
// Normalmente o app da própria pessoa liga os livros ao abrir; isto é para o admin não depender disso
// (ex.: biblioteca importada do Goodreads e app fechado antes de terminar).
// Chave, ISBN e palavras de busca vêm de functions/shared/ (cópia de public/js/books, tools/sync-shared.mjs).

import { nz, kwOf } from './shared/text.js';
import { validIsbn13, isbn13to10 } from './shared/isbn.js';
import { editionKey } from './shared/duplicates.js';
import { safeU as safeLink } from './shared/catalogSync.js';

export { nz, validIsbn13, isbn13to10, editionKey, kwOf };

const safeU = u => (String(u ?? '').length <= 300000 ? safeLink(u) : '');
const str = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const FIELDS = ['title', 'author', 'pages', 'cover', 'sub', 'pub', 'pyear', 'lang', 'ed', 'gen', 'bigSrc', 'bigFp'];
const has = v => v !== undefined && v !== null && v !== '' && v !== 0 && !(Array.isArray(v) && !v.length);

/** Chave do registro da cópia (sem consultar o banco): "i"+ISBN ou título/autor/edição. '' se não tem título. */
export function copyKey(b) {
  if (!nz(b && b.title)) return '';
  const isbn = validIsbn13(b.isbn);
  return editionKey({ title: b.title, author: b.author, isbn13: isbn, pub: b.pub, year: b.pyear, ed: b.ed });
}

/** Registro novo do catálogo com os dados da cópia (igual ao catRecord do app), em nome da dona da cópia. */
export function recordFromCopy(b, { uid, name = '', now = Date.now() }) {
  const isbn = validIsbn13(b.isbn);
  const r = {
    title: str(b.title, 300), author: str(b.author, 200), pages: Math.min(20000, Math.max(0, Math.round(+b.pages) || 0)), cover: safeU(b.cover),
    isbn, t: nz(b.title), kw: kwOf(b.title, b.author), by: uid, byName: str(name, 100), at: now, v: 1, src: { p: 'manual', k: '', id: '' },
  };
  const y = Math.round(+b.pyear);
  if (str(b.sub, 300)) r.sub = str(b.sub, 300);
  if (str(b.pub, 200)) r.pub = str(b.pub, 200);
  if (y > 0 && y <= 2100) r.pyear = y;
  if (/^[a-z]{1,10}$/.test(String(b.lang || ''))) r.lang = b.lang;
  if (str(b.ed, 100)) r.ed = str(b.ed, 100);
  if (isbn && isbn13to10(isbn)) r.isbn10 = isbn13to10(isbn);
  if (b.bigSrc && b.bigFp && /^https?:\/\/[^"'<>\s]{1,1990}$/.test(b.bigSrc)) { r.bigSrc = b.bigSrc; r.bigFp = String(b.bigFp).slice(0, 40); }
  if (Array.isArray(b.gen) && b.gen.length) r.gen = b.gen.filter(g => typeof g === 'string').slice(0, 3);
  return r;
}

/**
 * Ligação de uma cópia a um registro que já existe: o que gravar na cópia ({ cid, cv } e os campos vazios dela que o
 * registro tem) e o que completar no registro (campos vazios dele que a cópia tem; a capa, principalmente).
 * Nunca troca o que a pessoa já tem. Devolve { copy, cat } (cat vazio = nada a completar).
 */
export function linkPatch(b, cid, c) {
  const copy = { cid, cv: c.v || 1 }, cat = {};
  for (const f of FIELDS) {
    const cv = f === 'cover' ? safeU(c.cover) : c[f], bv = f === 'cover' ? safeU(b.cover) : b[f];
    if (!has(bv) && has(cv)) copy[f] = cv;
    else if (has(bv) && !has(cv)) cat[f] = bv;
  }
  if (b.status === 'read' && has(copy.pages)) copy.page = copy.pages;
  return { copy, cat };
}
