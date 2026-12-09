// BrasilApiProvider: https://brasilapi.com.br/docs#tag/ISBN
// Só busca por ISBN. A BrasilAPI consulta várias bases (CBL, Mercado Editorial…) e diz qual respondeu em `provider`,
// que fica guardado em source.kind.
import { edition } from '../normalizer.js';

const P = 'brasilapi';

export function fromBrasilApi(b, isbn) {
  return edition({
    title: b.title, subtitle: b.subtitle, authors: b.authors || [], publisher: b.publisher, year: b.year,
    pages: +b.page_count > 0 ? +b.page_count : 0, cover: b.cover_url, description: b.synopsis,
    isbn13: b.isbn || isbn, source: { p: P, kind: String(b.provider || ''), id: String(b.isbn || isbn) }
  });
}

export const brasilApiProvider = {
  id: P,
  name: 'BrasilAPI (CBL)',
  async searchIsbn(isbn, { http }) {
    const b = await http.getJson('https://brasilapi.com.br/api/isbn/v1/' + isbn, { provider: P });
    return b && b.title ? [fromBrasilApi(b, isbn)] : [];
  },
  async searchText() { return []; }
};
