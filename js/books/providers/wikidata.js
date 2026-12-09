// WikidataProvider: https://www.wikidata.org/wiki/Wikidata:Data_access
// Dados em CC0 (domínio público): podem ser guardados sem restrição.
// Só busca por ISBN: no Wikidata, edições têm ISBN (P212 = ISBN-13, P957 = ISBN-10), mas a busca por título devolve
// sobretudo obras (não edições), que não servem para cadastrar uma edição.
// Os ISBNs ficam gravados com hífens, que dependem do grupo (país/idioma) e da editora. O tamanho do grupo sai do começo
// do ISBN (isbnGroupLen); o da editora não, então a busca tenta as hifenizações possíveis numa consulta só (haswbstatement com |).
import { edition, yearOf } from '../normalizer.js';
import { isb13, isbn13to10 } from '../isbn.js';

const P = 'wikidata';
const API = 'https://www.wikidata.org/w/api.php';
// Idiomas mais comuns (P407) para ISO 639-1
const LANG_Q = { Q5146: 'pt', Q750553: 'pt', Q1860: 'en', Q7979: 'en', Q1321: 'es', Q150: 'fr', Q188: 'de', Q652: 'it', Q5287: 'ja', Q7737: 'ru', Q7850: 'zh', Q7411: 'nl', Q397: 'la' };

// Tamanho do grupo de registro do ISBN-13 (0 = desconhecido). Faixas da International ISBN Agency.
export function isbnGroupLen(i13) {
  const p = i13.slice(0, 3), r = i13.slice(3);
  if (p === '979') { if (/^(10|11|12)/.test(r)) return 2; if (r[0] === '8') return 1; return 0; }
  if (p !== '978') return 0;
  const n2 = +r.slice(0, 2), n3 = +r.slice(0, 3), n4 = +r.slice(0, 4), n5 = +r.slice(0, 5);
  if (/^[0-57]/.test(r)) return 1;
  if (n3 >= 600 && n3 <= 649) return 3;
  if (n2 === 65) return 2;
  if (n2 >= 80 && n2 <= 94) return 2;
  if (n3 >= 950 && n3 <= 989) return 3;
  if (n4 >= 9900 && n4 <= 9989) return 4;
  if (n5 >= 99900) return 5;
  return 0;
}

// Formas hifenizadas possíveis de um ISBN-13 (prefixo-grupo-editora-título-dígito)
export function isbnHyphenations(i13) {
  const g = isbnGroupLen(i13), body = i13.slice(3, 12), out = [];
  for (const gl of g ? [g] : [1, 2, 3, 4, 5]) for (let rl = 1; rl <= 8 - gl; rl++) {
    out.push([i13.slice(0, 3), body.slice(0, gl), body.slice(gl, gl + rl), body.slice(gl + rl), i13[12]].join('-'));
  }
  return out;
}
// Mesma ideia para o ISBN-10 (grupo-editora-título-dígito)
export function isbn10Hyphenations(i13, i10) {
  return isbnHyphenations(i13).map(h => { const [, g, r, t] = h.split('-'); return [g, r, t, i10[9]].join('-'); });
}

const claim = (e, p) => ((e.claims || {})[p] || []).map(c => c.mainsnak && c.mainsnak.datavalue && c.mainsnak.datavalue.value).filter(v => v != null);
const qids = (e, p) => claim(e, p).map(v => v.id).filter(Boolean);
const label = (e, langs) => { const l = e.labels || {}; for (const k of langs) if (l[k]) return l[k].value; const any = Object.values(l)[0]; return any ? any.value : ''; };

// Item do Wikidata vira Edition. labels: { Q123: 'nome' } dos autores, editora e idioma.
export function fromEntity(e, labels, i13, langs = ['pt', 'en', 'es']) {
  const titles = claim(e, 'P1476'), date = claim(e, 'P577')[0], pages = claim(e, 'P1104')[0];
  const langQ = qids(e, 'P407')[0];
  return edition({
    title: (titles[0] && titles[0].text) || label(e, langs), subtitle: (claim(e, 'P1680')[0] || {}).text || '',
    authors: [...qids(e, 'P50').map(q => labels[q]).filter(Boolean), ...claim(e, 'P2093')],
    publisher: labels[qids(e, 'P123')[0]] || '', year: date ? yearOf(date.time) : 0,
    pages: pages ? +String(pages.amount).replace('+', '') : 0, language: LANG_Q[langQ] || '',
    isbn13: i13, isbn10: (claim(e, 'P957')[0] || '').replace(/-/g, ''),
    source: { p: P, kind: 'edition', id: e.id }
  });
}

export function createWikidataProvider({ langs = ['pt', 'en', 'es'] } = {}) {
  const q = params => API + '?' + new URLSearchParams({ format: 'json', origin: '*', ...params });
  // A busca do Wikidata aceita até 300 caracteres: as alternativas vão em partes, se precisar
  async function find(http, prop, values) {
    const parts = [[]];
    for (const v of values) { const cur = parts[parts.length - 1], next = [...cur, prop + '=' + v]; if (cur.length && ('haswbstatement:' + next.join('|')).length > 290) parts.push([prop + '=' + v]); else parts[parts.length - 1] = next; }
    for (const p of parts) {
      const j = await http.getJson(q({ action: 'query', list: 'search', srlimit: '1', srsearch: 'haswbstatement:' + p.join('|') }), { provider: P });
      const hit = ((j && j.query && j.query.search) || [])[0];
      if (hit) return hit;
    }
    return null;
  }
  return {
    id: P,
    name: 'Wikidata',
    async searchIsbn(isbn, { http }) {
      const full = isb13(isbn);
      if (!full) return [];
      let hit = await find(http, 'P212', isbnHyphenations(full));
      const i10 = isbn13to10(full);
      if (!hit && i10) hit = await find(http, 'P957', isbn10Hyphenations(full, i10));
      if (!hit) return [];
      const ej = await http.getJson(q({ action: 'wbgetentities', ids: hit.title, props: 'labels|claims', languages: langs.join('|') }), { provider: P });
      const e = ej && ej.entities && ej.entities[hit.title];
      if (!e || e.missing !== undefined) return [];
      const refs = [...new Set([...qids(e, 'P50'), ...qids(e, 'P123')])].slice(0, 40);
      const labels = {};
      if (refs.length) {
        const lj = await http.getJson(q({ action: 'wbgetentities', ids: refs.join('|'), props: 'labels', languages: langs.join('|') }), { provider: P });
        for (const [id, x] of Object.entries((lj && lj.entities) || {})) labels[id] = label(x, langs);
      }
      const ed = fromEntity(e, labels, full, langs);
      return ed.title ? [ed] : [];
    },
    async searchText() { return []; }
  };
}
