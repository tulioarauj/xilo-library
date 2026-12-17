// Povoamento do catálogo a partir do Open Library (dados em domínio público, CC0).
// Só entram edições com o mínimo de informação: título, autor, editora, ano, ISBN e capa.
import { edition, olCover, yearOf, importSnapshot } from '../public/js/books/normalizer.js';
import { fromEditionRecord } from '../public/js/books/providers/openlibrary.js';
import { validIsbn13, editionKey, checkDuplicates } from '../public/js/books/duplicates.js';
import { catRecord, histEntry } from '../public/js/books/catalog.js';
import { genresFromSubjects } from '../public/js/books/genres.js';

export const REQUIRED = ['title', 'authors', 'publisher', 'year', 'isbn13', 'cover'];
export const SEARCH_FIELDS = 'key,title,author_name,subject,editions,editions.key,editions.title,editions.subtitle,editions.publisher,editions.publish_date,editions.isbn,editions.cover_i,editions.language';
export const SEED_NAME = 'Importação do Open Library';

const tail = k => String(k || '').replace(/^.*\//, '');
// Edição brasileira: ISBN com prefixo 978-85 ou 978-65
export const isBrazilian = isbn13 => /^978(85|65)/.test(isbn13 || '');

// ISBN-13 válido da lista, preferindo um brasileiro
export function pickIsbn(list) {
  const ok = (list || []).map(validIsbn13).filter(Boolean);
  return ok.find(isBrazilian) || ok[0] || '';
}

// Nome em outro alfabeto com a forma latina entre parênteses ("孙武 (Sun Tzu)") fica só com a forma latina
export const latinName = n => { const m = String(n || '').match(/^[^A-Za-zÀ-ÿ]*[(\[]([^)\]]*[A-Za-z][^)\]]*)[)\]]\s*$/); return m ? m[1].trim() : String(n || '').trim(); };
// Autor no formato do catálogo: "SOBRENOME, NOME" vira "Nome Sobrenome"; nome todo em maiúsculas ou minúsculas
// ganha só as iniciais maiúsculas (de, da, do, das, dos, e ficam minúsculas). Nome já misto (McCarthy, L. Frank Baum) fica como está.
const PART = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'di', 'du', 'van', 'von', 'der', 'den', 'la', 'le']);
export function authorName(n) {
  let s = String(n || '').replace(/\s+/g, ' ').trim().replace(/[,;]+$/, '');
  const c = s.split(',').map(x => x.trim()).filter(Boolean);
  if (c.length === 2 && !/^(jr|júnior|junior|filho|neto|sobrinho)\.?$/i.test(c[1])) s = c[1] + ' ' + c[0];
  if (s === s.toUpperCase() || s === s.toLowerCase())
    s = s.toLowerCase().split(' ').map((w, i) => i && PART.has(w) ? w : w.replace(/(^|[-'’.])(\p{L})/gu, (m, a, b) => a + b.toUpperCase())).join(' ');
  return s;
}
// Nome em escrita japonesa, chinesa ou coreana (precisa da grafia latina)
export const cjkName = n => /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(String(n || ''));

// Busca das edições em português de uma lista de obras (ex.: as em alta). Com brazilOnly, só edições com ISBN brasileiro,
// para a busca já devolver a edição brasileira dentro de cada obra (sem isso costuma vir a de Portugal).
export const PERIODS = ['daily', 'weekly', 'monthly', 'yearly', 'forever'];
export function worksQuery(keys, { brazilOnly = true } = {}) {
  const ks = keys.map(k => '/works/' + tail(k)).join(' OR ');
  return `language:por${brazilOnly ? ' AND (isbn:97885* OR isbn:97865*)' : ''} AND key:(${ks})`;
}

// Documento da busca (obra com a edição em português dentro) -> Edition
export function fromSearch(x) {
  const e = ((x.editions || {}).docs || [])[0];
  if (!e) return null;
  const ed = edition({
    title: e.title, subtitle: e.subtitle, authors: (x.author_name || []).slice(0, 3).map(latinName),
    publisher: (e.publisher || [])[0] || '', year: yearOf((e.publish_date || [])[0]),
    isbn13: pickIsbn(e.isbn), cover: olCover(e.cover_i), language: 'pt',
    source: { p: 'openlibrary', kind: 'edition', id: tail(e.key) },
  });
  ed.genres = genresFromSubjects(x.subject);   // os assuntos são da obra (valem para todas as edições)
  return ed;
}

// Completa com o registro da edição (/isbn/{isbn}.json): páginas, subtítulo, ISBN-10 e descrição; não troca o que já tem
export function enrich(ed, rec) {
  if (!rec || !rec.title) return ed;
  const r = fromEditionRecord(rec, ed.isbn13), out = { ...ed };
  for (const f of ['subtitle', 'pages', 'isbn10', 'description', 'publisher', 'year', 'cover']) if (!out[f] && r[f]) out[f] = r[f];
  return out;
}

// Campos obrigatórios que faltam (vazio = pode entrar)
export function missing(ed) {
  if (!ed) return ['edition'];
  const m = REQUIRED.filter(f => (Array.isArray(ed[f]) ? !ed[f].length : !ed[f]));
  if (ed.year && (ed.year < 1800 || ed.year > new Date().getFullYear() + 1)) m.push('year');
  return m;
}

// Motivo para recusar a edição ('' = aceita)
export function rejectReason(ed, { brazilOnly = true } = {}) {
  const m = missing(ed);
  if (m.length) return 'falta ' + m.join(', ');
  if (brazilOnly && !isBrazilian(ed.isbn13)) return 'edição de fora do Brasil';
  return '';
}

// Edition aceita -> documentos do catálogo (registro, importação e histórico). Registros sem dono (by ''), cuidados pelos admins.
export function toCatalogDocs(ed, now = Date.now()) {
  const id = editionKey({ isbn13: ed.isbn13 });
  const b = { title: ed.title, author: ed.authors.join(', '), pages: ed.pages || 0, cover: ed.cover, sub: ed.subtitle, pub: ed.publisher, pyear: ed.year, lang: ed.language, gen: ed.genres || [] };
  const rec = catRecord(b, { isbn: ed.isbn13, isbn10: ed.isbn10, desc: ed.description, src: { p: ed.source.p, k: ed.source.kind, id: ed.source.id }, uid: '', name: '', now });
  const imp = { by: '', byName: SEED_NAME, at: now, ...importSnapshot(ed) };
  const hist = histEntry({ kind: 'create', v: 1, by: '', byName: SEED_NAME, now });
  return { id, rec, imp, hist };
}

// Compara com o que já está no catálogo, com a mesma conferência do app:
// - 'existe': mesmo ISBN (pula, nunca sobrescreve);
// - 'conflito': título e autor parecidos com um registro SEM ISBN (provavelmente o mesmo livro, cadastrado à mão): pula e lista para revisão;
// - 'novo': não está, ou só há outras edições (com outro ISBN), que são registros independentes.
// records: [{ cid, title, author, isbn, pub, pyear, ed }]
export function classify(ed, records) {
  const { exact, similar } = checkDuplicates({ title: ed.title, author: ed.authors.join(', '), isbn: ed.isbn13, pub: ed.publisher, year: ed.year },
    records.map(r => ({ ...r, year: r.pyear || 0 })));
  if (exact) return { status: 'existe', match: exact };
  const same = similar.find(r => !r.otherEdition);
  if (same) return { status: 'conflito', match: same };
  return { status: 'novo', others: similar };
}
