// Ligar ao catálogo, pelo servidor, as cópias que ficaram fora dele (users/{uid}/books sem cid).
// Normalmente o app da própria pessoa liga os livros ao abrir; isto é para o admin não depender disso
// (ex.: biblioteca importada do Goodreads e app fechado antes de terminar).
// As regras de chave e de registro são as mesmas do app (um teste confere com public/js/books).

/** Mesmo que nz de public/js/books/text.js: minúsculas, sem acentos, só letras e números. */
export const nz = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const slug = s => nz(s).replace(/ /g, '-').slice(0, 60);
const tKey = (title, author) => 't' + slug(title) + '_' + slug(author);
const cleanIsbn = s => String(s ?? '').replace(/[\s-]/g, '').toUpperCase();
const check13 = d12 => { let t = 0; for (let i = 0; i < 12; i++) t += +d12[i] * (i % 2 ? 3 : 1); return String((10 - t % 10) % 10); };
const check10 = d9 => { let t = 0; for (let i = 0; i < 9; i++) t += +d9[i] * (10 - i); const c = (11 - t % 11) % 11; return c === 10 ? 'X' : String(c); };

/** Mesmo que validIsbn13 de duplicates.js: ISBN-13 válido a partir de ISBN-10 ou 13 ('' se inválido). */
export function validIsbn13(s) {
  const c = cleanIsbn(s);
  if (/^97[89]\d{10}$/.test(c)) return check13(c) === c[12] ? c : '';
  if (/^\d{9}[\dX]$/.test(c) && check10(c) === c[9]) { const b = '978' + c.slice(0, 9); return b + check13(b); }
  return '';
}
export const isbn13to10 = s => { const c = validIsbn13(s); if (!c || !c.startsWith('978')) return ''; const d9 = c.slice(3, 12); return d9 + check10(d9); };

/** Mesmo que editionKey de duplicates.js. */
export function editionKey({ title, author, isbn13, pub, year, ed }) {
  if (isbn13) return 'i' + isbn13;
  const base = tKey(title, author), extra = [slug(pub), +year > 0 ? String(+year) : '', slug(ed)];
  return extra.some(Boolean) ? base + '~' + extra.join('~') : base;
}

/** Mesmo que kwOf de catalog.js. */
export const kwOf = (title, author) => [...new Set(nz((title || '') + ' ' + (author || '')).split(' ').filter(w => w.length >= 2).map(w => w.slice(0, 40)))].slice(0, 40);

const safeU = u => (/^(https?:\/\/|data:image\/)[^"'<>\s]*$/.test(u || '') && String(u).length <= 300000 ? u : '');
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
