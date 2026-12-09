// GoogleBooksProvider: https://developers.google.com/books/docs/v1/using
// Termos (https://developers.google.com/books/terms.html e Google APIs Terms of Service):
// - os resultados devem mostrar a atribuição "Google Books";
// - não guardar cópias permanentes do conteúdo: o cache fica só na memória e por pouco tempo (ver index.html),
//   e capas do Google ficam como link (não são copiadas para o banco).
// A chave é opcional; sem ela a cota é baixa e o Google responde 429 com frequência (a camada http pausa o provedor).
import { edition, httpsUrl } from '../normalizer.js';

const P = 'googlebooks';
const API = 'https://www.googleapis.com/books/v1/volumes';
// Só os campos usados (resposta menor)
const FIELDS = 'items(id,volumeInfo(title,subtitle,authors,publisher,publishedDate,description,industryIdentifiers,pageCount,language,imageLinks/thumbnail,imageLinks/smallThumbnail))';

// Capa sem o efeito de "página dobrada" e sempre em https
export const gbCover = u => httpsUrl(String(u || '').replace(/&edge=curl/g, ''));

export function fromVolume(v) {
  const i = v.volumeInfo || {}, ids = i.industryIdentifiers || [];
  const id = t => (ids.find(x => x.type === t) || {}).identifier || '';
  const img = i.imageLinks || {};
  return edition({
    title: i.title, subtitle: i.subtitle, authors: i.authors || [], publisher: i.publisher, year: i.publishedDate,
    isbn13: id('ISBN_13'), isbn10: id('ISBN_10'), language: i.language, pages: i.pageCount,
    cover: gbCover(img.thumbnail || img.smallThumbnail), description: i.description,
    source: { p: P, kind: '', id: String(v.id || '') }
  });
}

export function createGoogleBooksProvider({ key = '', maxResults = 6 } = {}) {
  const url = q => `${API}?q=${encodeURIComponent(q)}&maxResults=${maxResults}&printType=books&fields=${encodeURIComponent(FIELDS)}${key ? '&key=' + encodeURIComponent(key) : ''}`;
  const run = async (http, q) => { const j = await http.getJson(url(q), { provider: P }); return ((j && j.items) || []).map(fromVolume).filter(e => e.title); };
  return {
    id: P,
    name: 'Google Books',
    maxResults,
    async searchIsbn(isbn, { http }) { return (await run(http, 'isbn:' + isbn)).slice(0, 1); },
    async searchText(q, { http }) { return run(http, q); }
  };
}
