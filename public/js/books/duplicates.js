// BookDuplicateChecker: decide se uma edição que vai ser cadastrada já existe no catálogo.
// - Mesmo ISBN (ISBN-10 e ISBN-13 equivalentes contam como o mesmo): é a mesma edição.
// - Sem ISBN: mesma edição só se título, autor, editora, ano e edição forem iguais (normalizados).
// - Títulos parecidos viram sugestões ("é este?"), nunca bloqueio. Edições diferentes continuam independentes.
import { nz, slug, tKey } from './text.js';
import { parseIsbn } from './isbn.js';

// ISBN-13 válido a partir do que foi digitado ('' se vazio ou inválido)
export const validIsbn13 = s => { const p = parseIsbn(s); return p && p.valid ? p.isbn13 : ''; };

// Id da edição no catálogo.
// Com ISBN: "i" + ISBN-13. Sem ISBN: a chave antiga (título + autor) e, se houver editora, ano ou edição, esses dados também,
// para que edições diferentes sem ISBN não caiam no mesmo registro. Sem esses dados a chave é igual à antiga (compatível).
export function editionKey({ title, author, isbn13, pub, year, ed }) {
  if (isbn13) return 'i' + isbn13;
  const base = tKey(title, author), extra = [slug(pub), +year > 0 ? String(+year) : '', slug(ed)];
  return extra.some(Boolean) ? base + '~' + extra.join('~') : base;
}

// Semelhança de textos (coeficiente de Dice sobre pares de letras): 0 a 1
export function similarity(a, b) {
  a = nz(a).replace(/ /g, ''); b = nz(b).replace(/ /g, '');
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const bg = s => { const m = new Map(); for (let i = 0; i < s.length - 1; i++) { const k = s.slice(i, i + 2); m.set(k, (m.get(k) || 0) + 1); } return m; };
  const A = bg(a), B = bg(b); let n = 0;
  for (const [k, c] of A) n += Math.min(c, B.get(k) || 0);
  return 2 * n / (a.length - 1 + b.length - 1);
}

const sameText = (a, b) => nz(a) === nz(b);
const titleLike = (a, b) => {
  const x = nz(a), y = nz(b); if (!x || !y) return false;
  if (x === y) return true;
  const [s, l] = x.length < y.length ? [x, y] : [y, x];
  return (s.length >= 4 && (l.startsWith(s + ' ') || l.includes(' ' + s))) || similarity(x, y) >= 0.75;
};
// Autores compatíveis: algum vazio, ou com um sobrenome/nome (3+ letras) em comum, ou parecidos
const authorLike = (a, b) => {
  const x = nz(a), y = nz(b); if (!x || !y) return true;
  const wx = new Set(x.split(' ').filter(w => w.length >= 3));
  return y.split(' ').some(w => w.length >= 3 && wx.has(w)) || similarity(x, y) >= 0.6;
};

/**
 * cand: { title, author, isbn, pub, year, ed } (isbn pode ser ISBN-10 ou ISBN-13)
 * existing: registros do catálogo { cid, title, author, isbn, pub, year, ed, ... }
 * Devolve { exact, similar }: exact = a mesma edição (ou null); similar = sugestões, com otherEdition = true
 * quando os dois têm ISBN e são diferentes (outra edição da mesma obra).
 */
export function checkDuplicates(cand, existing) {
  const ci = validIsbn13(cand.isbn), ck = editionKey({ ...cand, isbn13: ci });
  let exact = null; const similar = [], seen = new Set();
  for (const r of existing || []) {
    if (!r || seen.has(r.cid)) continue; seen.add(r.cid);
    const ri = validIsbn13(r.isbn) || (String(r.cid || '').startsWith('i') ? validIsbn13(String(r.cid).slice(1)) : '');
    if (ci && ri) { if (ci === ri) { exact = exact || r; continue; } }
    else if (!ci && !ri && (r.cid === ck || (sameText(r.title, cand.title) && sameText(r.author, cand.author) && sameText(r.pub, cand.pub) && (+r.year || 0) === (+cand.year || 0) && sameText(r.ed, cand.ed)))) { exact = exact || r; continue; }
    if (titleLike(r.title, cand.title) && authorLike(r.author, cand.author)) similar.push({ ...r, otherEdition: !!(ci && ri) });
  }
  return { exact, similar: similar.slice(0, 5) };
}

// O livro b (por exemplo, da biblioteca de um amigo) já está entre os meus?
// Conta como o mesmo: o mesmo registro do catálogo, o mesmo ISBN ou o mesmo título e autor (normalizados).
export function findOwned(mine, b) {
  const isb = validIsbn13(b.isbn), k = tKey(b.title, b.author);
  return mine.find(x => (b.cid && x.cid === b.cid) || (isb && validIsbn13(x.isbn) === isb) || tKey(x.title, x.author) === k) || null;
}

// Capa pelo título e autor, para livro sem ISBN (ou cujo ISBN nenhuma fonte conhece), como os importados do Goodreads.
// editions: resultado de books.byText; book: { title, author }. Só aceita a mesma obra: título igual (normalizado),
// com ou sem subtítulo, e um nome do autor em comum. Devolve a URL da primeira capa que passa, ou ''.
export function coverByText(editions, book) {
  const t = nz(book && book.title), t0 = nz(String((book && book.title) || '').split(':')[0]), a = nz(book && book.author);
  if (!t || !a) return '';
  const wa = new Set(a.split(' ').filter(w => w.length >= 3));
  for (const e of editions || []) {
    if (!e || !e.cover) continue;
    const et = nz(e.title), ets = nz((e.title || '') + ' ' + (e.subtitle || ''));
    if (!et || !(t === et || t === ets || t0 === et)) continue;
    const ea = nz((e.authors || []).join(' '));
    if (ea.split(' ').some(w => w.length >= 3 && wa.has(w))) return e.cover;
  }
  return '';
}
