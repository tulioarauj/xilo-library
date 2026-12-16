// Cópias dos livros nas bibliotecas (users/{uid}/books) seguem o registro do catálogo (catalog/{cid}).
// O Firestore não junta coleções: cada biblioteca guarda os dados do livro para abrir rápido e sem internet.
// Quando o registro muda (a versão v sobe), o servidor atualiza as cópias ligadas a ele; o que é da pessoa
// (status, nota, leituras, formatos, empréstimo) nunca muda.

/** Campos do livro que vêm do catálogo (os mesmos de CF em public/js/app.js). O ISBN é da edição (do registro), não da cópia. */
export const CAT_FIELDS = ['title', 'author', 'pages', 'cover', 'isbn', 'sub', 'pub', 'pyear', 'lang', 'ed', 'gen', 'bigSrc', 'bigFp'];

/** ISBN-13 sem traços; um ISBN-10 vira o ISBN-13 equivalente. Inválido: ''. */
export function isbn13(s) {
  s = String(s || '').replace(/[^0-9Xx]/g, '').toUpperCase();
  if (/^\d{9}[\dX]$/.test(s)) {
    let t = 0; for (let i = 0; i < 9; i++) t += (10 - i) * +s[i]; t += s[9] === 'X' ? 10 : +s[9];
    if (t % 11) return '';
    s = '978' + s.slice(0, 9); let u = 0; for (let i = 0; i < 12; i++) u += +s[i] * (i % 2 ? 3 : 1);
    return s + ((10 - u % 10) % 10);
  }
  if (!/^97[89]\d{10}$/.test(s)) return '';
  let u = 0; for (let i = 0; i < 12; i++) u += +s[i] * (i % 2 ? 3 : 1);
  return (10 - u % 10) % 10 === +s[12] ? s : '';
}

const safeU = u => (/^(https?:\/\/|data:image\/)[^"'<>\s]*$/.test(u || '') ? u : '');
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const has = x => (Array.isArray(x) ? x.length > 0 : x !== undefined && x !== null && x !== '' && x !== 0);

/**
 * O que mudar numa cópia para ela ficar igual ao registro `cat` (versão `cat.v`). `oldCat`: o registro antes da
 * mudança (opcional), para saber se a capa foi removida. Devolve null se a cópia já está nessa versão ou não muda nada.
 * `force`: confere mesmo a cópia que já está na versão (acerto geral, para campos que passaram a ser sincronizados).
 * - Campo vazio no catálogo não apaga o da cópia (ela pode ter, por exemplo, a foto que a pessoa tirou),
 *   exceto a capa que o catálogo removeu e que a cópia ainda tinha igual.
 * - Páginas: quem já leu fica com a página final; progresso nunca passa do total.
 */
export function copyPatch(book, cat, oldCat = null, { force = false } = {}) {
  if (!book || !cat || !(cat.v > 0) || (!force && (book.cv || 0) >= cat.v)) return null;
  const up = {};
  for (const f of CAT_FIELDS) {
    const x = f === 'cover' ? safeU(cat.cover) : f === 'isbn' ? isbn13(cat.isbn) : cat[f];
    if (has(x)) { if (!same(book[f], x)) up[f] = x; }
    else if (f === 'cover' && oldCat && has(oldCat.cover) && book.cover === oldCat.cover) up.cover = '';
  }
  const pages = up.pages ?? book.pages;
  if (book.status === 'read' && book.page !== pages) up.page = pages;
  else if (book.page > pages) up.page = pages;
  if (force && !Object.keys(up).length && (book.cv || 0) >= cat.v) return null;
  up.cv = Math.max(cat.v, book.cv || 0);
  return up;
}
