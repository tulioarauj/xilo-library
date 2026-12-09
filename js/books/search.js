// Busca em fontes externas, independente de qual API responde.
// Cada provedor implementa { id, name, searchIsbn(isbn, ctx), searchText(q, ctx) } e devolve Edition[] (normalizer.js).
// Opcional: maxResults (quantos resultados de texto essa fonte pode pôr na lista; padrão 10).
// Os provedores rodam em paralelo; um que falhe ou demore não impede os outros (Promise.allSettled).
import { isb13 } from './isbn.js';
import { mergeEditions, dedupeKey, toResult } from './normalizer.js';
import { openLibraryProvider } from './providers/openlibrary.js';
import { brasilApiProvider } from './providers/brasilapi.js';

export const DEFAULT_PROVIDERS = [openLibraryProvider, brasilApiProvider];
// Parece ISBN: 10 dígitos (o último pode ser X) ou 13 dígitos, ignorando espaços e hífens
export const looksLikeIsbn = q => /^(\d{9}[\dX]|\d{13})$/.test(String(q || '').replace(/[\s-]/g, '').toUpperCase());

export function createBookSearch({ http, providers = DEFAULT_PROVIDERS, lang = 'pt', onError = (p, e) => console.warn('[livros]', p, e) }) {
  const ctx = { http, lang };
  // Resultado de cada provedor, na ordem da lista de provedores
  async function gather(method, arg) {
    const ps = providers.filter(p => typeof p[method] === 'function');
    const rs = await Promise.allSettled(ps.map(p => p[method](arg, ctx)));
    return rs.map((r, i) => { if (r.status === 'fulfilled') return [ps[i], Array.isArray(r.value) ? r.value : []]; onError(ps[i].id, r.reason); return [ps[i], []]; });
  }

  // Uma edição, juntando o que cada fonte sabe sobre o ISBN; null se ninguém achou título
  async function byIsbn(isbn) {
    const m = mergeEditions((await gather('searchIsbn', isbn)).flatMap(x => x[1]));
    return m && m.title ? m : null;
  }

  // Edições por título ou autor, sem repetidos (título + primeiro autor).
  // Fontes na ordem da lista; cada uma põe até maxResults resultados novos, mantendo a ordem em que a fonte devolveu.
  async function byText(q) {
    const seen = new Set(), out = [];
    for (const [p, list] of await gather('searchText', q)) {
      let n = 0; const max = p.maxResults || 10;
      for (const e of list) { if (n >= max) break; const k = dedupeKey(e); if (!e.title || seen.has(k)) continue; seen.add(k); out.push(e); n++; }
    }
    return out;
  }

  // Lista da tela de cadastro (substitui o antigo lookupExt do index.html)
  async function external(q) {
    const isb = String(q || '').replace(/[\s-]/g, '').toUpperCase();
    if (looksLikeIsbn(isb)) { const e = await byIsbn(isb); return e ? [toResult(e, { isbn: isb13(isb) })] : []; }
    return (await byText(q)).map(e => toResult(e));
  }

  return { byIsbn, byText, external };
}
