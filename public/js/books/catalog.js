// Busca "catálogo primeiro": o banco do Xilo é consultado antes das fontes externas.
// - ISBN encontrado no catálogo: mostra só ele (é a mesma edição) e não consulta fora.
// - Título/autor com resultados no catálogo: mostra só o catálogo e oferece "Buscar em outras fontes" (more).
// - Nada no catálogo: consulta as fontes externas na hora.
// Funções puras e sem Firestore: o index.html entrega a consulta ao catálogo (catalog) e às fontes externas (external).
import { cleanGenres } from './genres.js';
import { nz } from './text.js';
import { isb13 } from './isbn.js';
import { looksLikeIsbn } from './search.js';
import { langOf } from './normalizer.js';

// Palavras de busca de um registro (campo kw no catálogo): título + autor normalizados, sem repetidas,
// com 2 letras ou mais, até 40 palavras de até 40 letras. Permite achar por autor ou por qualquer palavra do título.
export const kwOf = (title, author) => [...new Set(nz((title || '') + ' ' + (author || '')).split(' ').filter(w => w.length >= 2).map(w => w.slice(0, 40)))].slice(0, 40);

export const queryTokens = q => nz(q).split(' ').filter(Boolean);

// Palavra usada na consulta array-contains: a mais longa entre as já completas (a última pode estar pela metade);
// com uma palavra só, ela mesma. Precisa de 3 letras ou mais.
export function kwQueryToken(tokens) {
  const done = tokens.length > 1 ? tokens.slice(0, -1) : tokens;
  const best = done.reduce((a, w) => (w.length > a.length ? w : a), '');
  return best.length >= 3 ? best.slice(0, 40) : '';
}

// Cada palavra digitada é começo de alguma palavra do título ou do autor
export function matchesTokens(rec, tokens) {
  const words = nz((rec.title || '') + ' ' + (rec.author || '')).split(' ');
  return tokens.every(t => words.some(w => w.startsWith(t)));
}

// Mesma chave usada para tirar repetidos entre catálogo e fontes externas
const key = r => nz(r.title) + '|' + nz(r.author);

export function createCatalogFirstSearch({ catalog, external, max = 10, maxAll = 16, onError = e => console.warn('[catálogo]', e) }) {
  const safe = async (f, ...a) => { try { return (await f(...a)) || []; } catch (e) { onError(e); return []; } };

  // Primeira busca. Devolve { res, more }: more = vale oferecer "Buscar em outras fontes"
  async function first(q) {
    const isb = looksLikeIsbn(q) ? isb13(String(q).replace(/[\s-]/g, '').toUpperCase()) : '';
    const cat = await safe(catalog, q, isb);
    if (cat.length) return { res: cat.slice(0, max), more: !isb };
    return { res: (await safe(external, q)).slice(0, maxAll), more: false };
  }

  // "Buscar em outras fontes": junta os resultados externos depois dos atuais, sem repetidos
  async function more(q, current = []) {
    const seen = new Set(current.map(key)), out = [...current];
    for (const r of await safe(external, q)) { const k = key(r); if (!seen.has(k)) { seen.add(k); out.push(r); } }
    return out.slice(0, maxAll);
  }

  return { first, more };
}

// ----- Registro de edição no catálogo -----
// Campos de detalhe da edição (copiados para o livro de cada pessoa e corrigíveis como título e autor).
// pyear = ano de publicação (o livro de cada pessoa já usa "year" para outra coisa).
export const DETAIL_FIELDS = ['sub', 'pub', 'pyear', 'lang', 'ed'];
const str = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

// Nomes de idioma digitados à mão (pt, en, es) para o código ISO 639-1
const LANG_NAMES = { portugues: 'pt', portuguese: 'pt', ingles: 'en', english: 'en', espanhol: 'es', spanish: 'es', espanol: 'es', castellano: 'es',
  frances: 'fr', french: 'fr', alemao: 'de', german: 'de', aleman: 'de', italiano: 'it', italian: 'it', japones: 'ja', japanese: 'ja' };

// Limpa o que a pessoa digitou ou o que veio das fontes
export function cleanDetails(d = {}) {
  const y = Math.round(+d.pyear);
  const l = str(d.lang, 30).toLowerCase(), n = nz(l);
  return { sub: str(d.sub, 300), pub: str(d.pub, 200), pyear: y > 0 && y <= 2100 ? y : 0, lang: (langOf(l) || LANG_NAMES[n] || n.replace(/[^a-z]/g, '')).slice(0, 10), ed: str(d.ed, 100) };
}
export const cleanDesc = s => String(s ?? '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, 5000);

/**
 * Documento novo do catálogo (catalog/{cid}). b: { title, author, pages, cover, sub, pub, pyear, lang, ed } (cover já conferida).
 * Campos de detalhe vazios ficam de fora. src: { p, k, id } da fonte principal; sem fonte = cadastro manual.
 */
export function catRecord(b, { isbn = '', isbn10 = '', desc = '', src = null, uid, name = '', now = Date.now() }) {
  const r = { title: str(b.title, 300), author: str(b.author, 200), pages: Math.max(0, Math.round(+b.pages) || 0), cover: b.cover || '', isbn: isbn || '',
    t: nz(b.title), kw: kwOf(b.title, b.author), by: uid, byName: name, at: now, v: 1 };
  const d = cleanDetails(b);
  for (const k of DETAIL_FIELDS) if (d[k]) r[k] = d[k];
  if (isbn10) r.isbn10 = isbn10;
  if (b.bigSrc && b.bigFp && /^https?:\/\/[^"'<>\s]{1,1990}$/.test(b.bigSrc)) { r.bigSrc = b.bigSrc; r.bigFp = String(b.bigFp).slice(0, 40); }
  const g = cleanGenres(b.gen); if (g.length) r.gen = g;
  const ds = cleanDesc(desc); if (ds) r.desc = ds;
  r.src = src && src.p ? { p: str(src.p, 40), k: str(src.k, 40), id: str(src.id, 200) } : { p: 'manual', k: '', id: '' };
  return r;
}

// Campos do catálogo que estão vazios e que a cópia tem: complemento (não substitui nada que já existe)
export function missingInCatalog(c, b, fields) {
  const ch = {};
  for (const f of fields) { const has = v => v !== undefined && v !== null && v !== '' && v !== 0 && !(Array.isArray(v) && !v.length); if (!has(c[f]) && has(b[f])) ch[f] = b[f]; }
  return ch;
}

// Mudanças de verdade (ignora '' x ausente e 0 x ausente)
const nv = v => (v === 0 || v == null ? '' : String(v));
export function realChanges(c, ch) { const d = {}; for (const f in ch) if (nv(ch[f]) !== nv(c[f])) d[f] = ch[f]; return d; }

// Entrada do histórico de alterações (catalog/{cid}/history). Fotos de capa ficam como "(foto)" para não copiar a imagem.
export function histEntry({ kind, changes = {}, old = {}, v, by, byName = '', from = '', now = Date.now() }) {
  const lite = o => Object.fromEntries(Object.entries(o).map(([k, x]) => [k, typeof x === 'string' && x.startsWith('data:') ? '(foto)' : x]));
  return { kind, changes: lite(changes), old: lite(old), v, by, byName, from, at: now };
}
