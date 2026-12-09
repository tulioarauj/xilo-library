// BookMetadataNormalizer: modelo único de edição, igual para todas as fontes.
// Cada provedor converte a resposta da própria API para este formato; o resto do app só conhece o formato.
import { cleanIsbn, isb13, isbn13to10, isValidIsbn10 } from './isbn.js';
import { nz } from './text.js';

/**
 * Edition: uma edição encontrada numa fonte.
 * @typedef {Object} Edition
 * @property {string} title
 * @property {string} subtitle
 * @property {string[]} authors
 * @property {string} publisher
 * @property {number} year        ano de publicação (0 = desconhecido)
 * @property {string} isbn13
 * @property {string} isbn10
 * @property {string} language    código ISO 639-1 ('pt', 'en'…) ou ''
 * @property {number} pages       0 = desconhecido
 * @property {string} cover       URL https da capa ou ''
 * @property {string} description
 * @property {{p:string, kind:string, id:string}} source  provedor, tipo de registro e id externo
 */

const str = v => (typeof v === 'string' ? v : v == null ? '' : String(v)).replace(/\s+/g, ' ').trim();
const posInt = v => { const n = Math.round(+v); return Number.isFinite(n) && n > 0 ? n : 0; };

// Primeiro ano de 4 dígitos em datas como "2003", "March 2003", "2003-05-01"
export const yearOf = v => { const m = String(v ?? '').match(/\b(1[4-9]\d\d|20\d\d)\b/); return m ? +m[1] : 0; };

// Idiomas: ISO 639-1, ISO 639-2 ("por") e caminhos do Open Library ("/languages/por") viram ISO 639-1
const L3 = { por: 'pt', eng: 'en', spa: 'es', fre: 'fr', fra: 'fr', ger: 'de', deu: 'de', ita: 'it', jpn: 'ja', rus: 'ru', chi: 'zh', zho: 'zh', dut: 'nl', nld: 'nl', lat: 'la', ara: 'ar', kor: 'ko', pol: 'pl', swe: 'sv', cat: 'ca', gre: 'el', ell: 'el', heb: 'he', tur: 'tr' };
export const langOf = v => {
  const s = String(v ?? '').toLowerCase().replace(/^.*\//, '').trim();
  if (/^[a-z]{2}([-_][a-z]{2,4})?$/.test(s)) return s.slice(0, 2);
  return L3[s] || '';
};

// Endereço de imagem aceito: http(s) sem aspas, espaços ou sinais que quebrem o HTML
const coverUrl = u => { const s = str(u); return /^https?:\/\/[^"'<>\s]+$/i.test(s) ? s : ''; };
// Troca http por https (para fontes que devolvem http mas servem https, como o Google Books)
export const httpsUrl = u => { const s = coverUrl(u); return /^http:\/\//i.test(s) ? 'https://' + s.slice(7) : s; };

export const olCover = id => (+id > 0 ? `https://covers.openlibrary.org/b/id/${+id}-M.jpg` : '');

// Monta uma Edition com valores padrão e campos limpos
export function edition(d = {}) {
  const raw = cleanIsbn(d.isbn13 || d.isbn || '');
  const i13 = isb13(raw) || '', i10 = cleanIsbn(d.isbn10 || '');
  return {
    title: str(d.title), subtitle: str(d.subtitle),
    authors: (Array.isArray(d.authors) ? d.authors : d.authors ? [d.authors] : []).map(str).filter(Boolean),
    publisher: str(Array.isArray(d.publisher) ? d.publisher[0] : d.publisher),
    year: d.year ? posInt(d.year) || yearOf(d.year) : 0,
    isbn13: i13, isbn10: isValidIsbn10(i10) ? i10 : (i13 && isbn13to10(i13)) || '',
    language: langOf(d.language), pages: posInt(d.pages), cover: coverUrl(d.cover),
    description: str(typeof d.description === 'object' && d.description ? d.description.value : d.description),
    source: { p: str(d.source && d.source.p), kind: str(d.source && d.source.kind), id: str(d.source && d.source.id) }
  };
}

const FIELDS = ['title', 'subtitle', 'authors', 'publisher', 'year', 'isbn13', 'isbn10', 'language', 'pages', 'cover', 'description'];
const empty = v => (Array.isArray(v) ? !v.length : !v);
const srcKey = e => e.source.p + (e.source.kind ? ':' + e.source.kind : '');

// Ordem de preferência por campo, para juntar registros da mesma edição vindos de fontes diferentes.
// Cada item é "provedor:tipo" ou só "provedor". Fontes fora da lista entram depois, na ordem em que chegaram.
// Título e subtítulo vêm sempre da mesma fonte.
// Wikidata (CC0) vem antes do Google Books; o Google fica por último em todos os campos: só preenche o que as outras fontes não têm.
export const ISBN_PRIORITY = {
  title: ['openlibrary:edition', 'brasilapi', 'openlibrary:work', 'wikidata', 'googlebooks'],
  authors: ['openlibrary:work', 'brasilapi', 'openlibrary:edition', 'wikidata', 'googlebooks'],
  pages: ['openlibrary:edition', 'brasilapi', 'openlibrary:work', 'wikidata', 'googlebooks'],
  cover: ['openlibrary:edition', 'brasilapi', 'openlibrary:work', 'wikidata', 'googlebooks'],
  default: ['openlibrary:edition', 'brasilapi', 'openlibrary:work', 'wikidata', 'googlebooks']
};

const rank = (order, e) => { const k = srcKey(e); let i = order.indexOf(k); if (i < 0) i = order.indexOf(e.source.p); return i < 0 ? order.length : i; };

// Junta registros da mesma edição campo a campo. sources lista todas as fontes usadas.
export function mergeEditions(list, priority = ISBN_PRIORITY) {
  const L = list.filter(Boolean);
  if (!L.length) return null;
  const sorted = f => { const o = priority[f] || priority.default || []; return L.map((e, i) => [e, i]).sort((a, b) => rank(o, a[0]) - rank(o, b[0]) || a[1] - b[1]).map(x => x[0]); };
  const out = edition({}); out.from = {}; // from: de qual fonte veio cada campo
  for (const f of FIELDS) {
    if (f === 'subtitle') continue;
    const pick = sorted(f).find(e => !empty(e[f]));
    if (pick) { out[f] = Array.isArray(pick[f]) ? [...pick[f]] : pick[f]; out.from[f] = pick.source; if (f === 'title') { out.subtitle = pick.subtitle; out.from.subtitle = pick.source; } }
  }
  if (!out.isbn10 && out.isbn13) out.isbn10 = isbn13to10(out.isbn13);
  const seen = new Set();
  out.sources = L.map(e => e.source).filter(s => { const k = s.p + '|' + s.kind + '|' + s.id; if (!s.p || seen.has(k)) return false; seen.add(k); return true; });
  out.source = out.sources[0] || out.source;
  return out;
}

// Título como o app mostrava: subtítulo junto ao título quando o título ainda não tem ":"
export const fullTitle = e => (e.subtitle && !/:/.test(e.title) && !nz(e.title).includes(nz(e.subtitle)) ? e.title + ': ' + e.subtitle : e.title);

// Chave para tirar repetidos numa lista de resultados (título + primeiro autor)
export const dedupeKey = e => nz(e.title) + '|' + nz((e.authors || [])[0] || e.author || '');

// Formato usado hoje pela tela de cadastro: { title, author, pages, cover } (+ isbn na busca por ISBN)
export function toLegacy(e, { isbn } = {}) {
  const r = { title: fullTitle(e), author: (e.authors || [])[0] || '', pages: e.pages || 0, cover: e.cover || '' };
  return isbn ? { isbn, ...r } : r;
}

// Nome da fonte para mostrar ao lado do resultado (atribuição)
const LABELS = { openlibrary: 'Open Library', googlebooks: 'Google Books', brasilapi: 'BrasilAPI', wikidata: 'Wikidata' };
const BR_KIND = { cbl: 'CBL', 'mercado-editorial': 'Mercado Editorial', 'open-library': 'Open Library', 'google-books': 'Google Books' };
export const sourceLabel = s => (s.p === 'brasilapi' && BR_KIND[s.kind] ? BR_KIND[s.kind] + ' (BrasilAPI)' : LABELS[s.p] || s.p);
// O dado veio (também) do Google Books, direto ou pela BrasilAPI
export const usesGoogle = sources => (sources || []).some(s => s && (s.p === 'googlebooks' || (s.p === 'brasilapi' && s.kind === 'google-books')));

// Resultado para a lista do cadastro: formato antigo + editora, ano, idioma e fontes
export function toResult(e, opts) {
  const ss = (e.sources || [e.source]).filter(s => s && s.p);
  return { ...toLegacy(e, opts), publisher: e.publisher || '', year: e.year || 0, lang: e.language || '', src: [...new Set(ss.map(sourceLabel))].join(' · '), google: usesGoogle(ss), edition: e };
}

// Retrato do que foi importado, para guardar junto do registro (rastreabilidade).
// Campos que vieram do Google Books ficam de fora (os termos não permitem guardar cópias); as fontes e ids ficam todos.
export function importSnapshot(e) {
  const data = {};
  for (const f of FIELDS) {
    const s = (e.from && e.from[f]) || e.source;
    if (!empty(e[f]) && !usesGoogle([s])) data[f] = Array.isArray(e[f]) ? [...e[f]] : e[f];
  }
  const sources = (e.sources || [e.source]).filter(s => s && s.p).map(s => ({ p: s.p, k: s.kind || '', id: s.id || '' }));
  return { sources, data };
}
