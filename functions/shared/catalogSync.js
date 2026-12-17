// Gerado por tools/sync-shared.mjs a partir de public/js/books/ — não edite aqui, edite lá e rode npm run sync:shared.
// Cópias dos livros nas bibliotecas (users/{uid}/books) seguem o registro do catálogo (catalog/{cid}).
// O Firestore não junta coleções: cada biblioteca guarda os dados do livro para abrir rápido e sem internet.
// Quando o registro muda (a versão v sobe), as cópias ligadas a ele recebem os dados novos; o que é da pessoa
// (status, nota, leituras, formatos, empréstimo) nunca muda.
// A mesma regra vale no servidor (functions/index.js, onCatalogUpdate) e no app (correção feita no aparelho e
// acerto diário ao abrir): as Functions usam uma cópia deste arquivo em functions/shared/ (tools/sync-shared.mjs).
import { validIsbn13 } from './isbn.js';

/** Campos do livro que vêm do catálogo. O ISBN é da edição (do registro), não da cópia. */
export const CAT_FIELDS = ['title', 'author', 'pages', 'cover', 'isbn', 'sub', 'pub', 'pyear', 'lang', 'ed', 'gen', 'bigSrc', 'bigFp'];

/** Link de capa aceito: http(s) ou imagem embutida, sem aspas ou sinais que quebrem o HTML. Senão ''. */
export const safeU = u => (/^(https?:\/\/|data:image\/)[^"'<>\s]*$/.test(u || '') ? u : '');

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const has = x => (Array.isArray(x) ? x.length > 0 : x !== undefined && x !== null && x !== '' && x !== 0);

/**
 * O que mudar numa cópia para ela ficar igual ao registro `cat` (versão `cat.v`). `oldCat`: o registro antes da
 * mudança (opcional), para saber se a capa foi removida. Devolve null se a cópia já está nessa versão ou não muda nada.
 * `force`: confere mesmo a cópia que já está na versão (acerto geral, para campos que passaram a ser sincronizados).
 * - Campo vazio no catálogo não apaga o da cópia (ela pode ter, por exemplo, a foto que a pessoa tirou),
 *   exceto a capa que o catálogo removeu e que a cópia ainda tinha igual.
 * - ISBN: só um ISBN válido (dígito verificador conferido) vai para a cópia.
 * - Páginas: quem já leu fica com a página final; progresso nunca passa do total.
 */
export function copyPatch(book, cat, oldCat = null, { force = false } = {}) {
  if (!book || !cat || !(cat.v > 0) || (!force && (book.cv || 0) >= cat.v)) return null;
  const up = {};
  for (const f of CAT_FIELDS) {
    const x = f === 'cover' ? safeU(cat.cover) : f === 'isbn' ? validIsbn13(cat.isbn) : cat[f];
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

/** Aplica copyPatch direto no objeto da cópia (no app). Devolve true se algo mudou. */
export function applyCopyPatch(book, cat, oldCat = null, opt) {
  const up = copyPatch(book, cat, oldCat, opt);
  if (!up) return false;
  Object.assign(book, up);
  return true;
}
