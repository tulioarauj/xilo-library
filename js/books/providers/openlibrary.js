// OpenLibraryProvider: https://openlibrary.org/developers/api
// - ISBN: registro da edição (/isbn/{isbn}.json) + primeiro resultado da busca "isbn:" (traz autor e capa da obra).
// - Texto: busca no idioma do app e busca geral, nessa ordem.
// Capas sempre pelo id da capa (covers.openlibrary.org/b/id/...), que não entra no limite por IP do serviço de capas.
import { edition, olCover, yearOf } from '../normalizer.js';
import { isb13 } from '../isbn.js';

const OL = 'https://openlibrary.org';
const P = 'openlibrary';
const LANG3 = { pt: 'por', en: 'eng', es: 'spa' };
// Se a primeira busca falhar, tenta de novo com menos campos (como o app já fazia).
// Atenção: não acrescente "key" aqui. Com "key" o Open Library passa a devolver a edição "mais relevante" de cada obra,
// que muitas vezes é uma tradução (ex.: "The hour of the star" no lugar de "A Hora da Estrela"); sem "key" vem o título da obra.
const FIELD_SETS = [
  'title,author_name,number_of_pages_median,cover_i,editions,editions.title,editions.number_of_pages_median,editions.cover_i',
  'title,author_name,number_of_pages_median,cover_i'
];
const tail = k => String(k || '').replace(/^.*\//, '');
const firstIsbn = l => { const a = (l || []).map(String); return a.find(x => /^97[89]\d{10}$/.test(x)) || isb13(a.find(x => /^\d{9}[\dX]$/i.test(x)) || ''); };

// Um documento da busca (obra, com a edição mais relevante dentro) vira Edition
export function fromSearchDoc(x) {
  const e = ((x.editions || {}).docs || [])[0] || {};
  return edition({
    title: e.title || x.title, authors: x.author_name || [], pages: e.number_of_pages_median || x.number_of_pages_median || 0,
    cover: olCover(e.cover_i || x.cover_i), publisher: (e.publisher || [])[0] || '', year: yearOf(e.publish_date && e.publish_date[0] || e.publish_date),
    language: (e.language || [])[0] || '', isbn13: firstIsbn(e.isbn),
    source: { p: P, kind: 'work', id: tail(e.key) || tail(x.key) }
  });
}

// Registro de edição (/isbn/{isbn}.json) vira Edition. Os autores aí são só referências, então ficam de fora.
export function fromEditionRecord(r, isbn) {
  return edition({
    title: r.title, subtitle: r.subtitle, pages: r.number_of_pages, cover: olCover((r.covers || []).find(c => c > 0)),
    publisher: (r.publishers || [])[0] || '', year: yearOf(r.publish_date), language: ((r.languages || [])[0] || {}).key || '',
    isbn13: firstIsbn(r.isbn_13) || isb13(isbn), isbn10: (r.isbn_10 || [])[0] || '', description: r.description || '',
    source: { p: P, kind: 'edition', id: tail(r.key) }
  });
}

async function search(http, q, extra) {
  for (const f of FIELD_SETS) {
    const j = await http.getJson(`${OL}/search.json?limit=6&fields=${f}${extra}&q=${encodeURIComponent(q)}`, { provider: P });
    if (j) return (j.docs || []).map(fromSearchDoc);
  }
  return [];
}

export const openLibraryProvider = {
  id: P,
  name: 'Open Library',
  async searchIsbn(isbn, { http }) {
    const [ed, w] = await Promise.all([http.getJson(`${OL}/isbn/${isbn}.json`, { provider: P }), search(http, 'isbn:' + isbn, '')]);
    const out = [];
    if (ed && ed.title) out.push(fromEditionRecord(ed, isbn));
    if (w[0]) out.push(w[0]);
    return out;
  },
  async searchText(q, { http, lang }) {
    const l = await Promise.all([search(http, q, '&lang=' + (LANG3[lang] || 'eng')), search(http, q, '')]);
    return l.flat();
  }
};
