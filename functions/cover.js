import { createHash } from 'node:crypto';

// Capa para a imagem dos stories. O app desenha a imagem num canvas, e capas sem CORS (Google Livros)
// "sujam" o canvas: o app não consegue exportar. Esta função busca a capa e devolve os bytes.
// Só hosts de capa conhecidos (não vira um proxy aberto), só imagem e só até 3 MB.
const HOSTS = [
  /^books\.google\.com$/, /^books\.googleusercontent\.com$/, /^[a-z0-9-]+\.googleusercontent\.com$/,
  /^covers\.openlibrary\.org$/, /^archive\.org$/, /^[a-z0-9-]+\.us\.archive\.org$/,
  /^upload\.wikimedia\.org$/, /^firebasestorage\.googleapis\.com$/, /^m\.media-amazon\.com$/,
  /^static\.skeelo\.com$/, /^encrypted-tbn[0-9]\.gstatic\.com$/,
];
export const MAX_BYTES = 3 * 1024 * 1024;

/** Mesmo que bigCover de public/js/story.js (um teste confere): capa grande (Open Library -L, Google Livros 800 px). */
export const bigCover = u => {
  const s = String(u || '');
  if (/^https?:\/\/books\.google\.com\/books\/content\?/.test(s)) {
    const x = new URL(s.replace(/^http:/, 'https:'));
    x.searchParams.delete('zoom'); x.searchParams.delete('edge'); x.searchParams.set('fife', 'w800');
    return x.href;
  }
  return s.replace(/^(https:\/\/covers\.openlibrary\.org\/b\/(?:id|isbn|olid)\/[^/?#]+)-[SM]\.jpg$/, '$1-L.jpg');
};
/** Link da capa grande de um registro: o original (bigSrc) quando a capa guardada é a cópia pequena dele; senão a própria capa. */
export const storyUrl = d => {
  const c = String(d?.cover || ''), big = d?.bigSrc && d?.bigFp && c.slice(-32) === d.bigFp ? d.bigSrc : c;
  return bigCover(big);
};
/** Links de capa grande pelo ISBN-13, para registros que só têm a cópia pequena: Open Library (404 quando não há) e Amazon (ISBN-10). */
export function isbnCovers(isbn, isbn10) {
  const i = String(isbn || '');
  if (!/^97[89]\d{10}$/.test(i)) return [];
  const out = [`https://covers.openlibrary.org/b/isbn/${i}-L.jpg?default=false`];
  if (isbn10) out.push(`https://m.media-amazon.com/images/P/${isbn10}.01.LZZZZZZZ.jpg`);
  return out;
}
/** Busca do Google Livros pelo ISBN (volumes?q=isbn:...), para o botão do admin. */
export const googleIsbnApi = isbn => `https://www.googleapis.com/books/v1/volumes?q=isbn:${encodeURIComponent(String(isbn || ''))}&maxResults=1`;
/** Link da capa grande (800 px) na resposta da busca do Google Livros pelo ISBN; '' se o livro não tem capa lá. */
export function googleIsbnCover(json) {
  const l = (json?.items || []).map(x => x?.volumeInfo?.imageLinks).find(Boolean) || {};
  const u = String(l.thumbnail || l.smallThumbnail || '');
  return /^https?:\/\/books\.google\.com\/books\/content\?/.test(u) ? bigCover(u) : '';
}
/** Resposta do Google Livros que é o aviso "image not available" (PNG), não uma capa. */
export const isGooglePlaceholder = (url, type) => {
  let h = '';
  try { h = new URL(url).hostname; } catch { return false; }
  return /^books\.google\./.test(h) && type === 'image/png';
};
/** Link do Google Livros na miniatura (zoom=1), que existe para mais livros que a versão grande (fife). '' se não for do Google. */
export const googleSmall = u => {
  const s = String(u || '');
  if (!/^https?:\/\/books\.google\.com\/books\/content\?/.test(s)) return '';
  const x = new URL(s.replace(/^http:/, 'https:'));
  x.searchParams.delete('fife'); x.searchParams.delete('edge'); x.searchParams.set('zoom', '1');
  return x.href;
};
/** Caminho da cópia no Storage: covers/{sha1 do link}. O app calcula o mesmo (coverKey em story.js). */
export const coverPath = u => 'covers/' + createHash('sha1').update(String(u)).digest('hex');
const TYPES = /^image\/(jpeg|png|webp|gif)$/;

/** A URL pode ser buscada? (https, host da lista, sem usuário/senha nem porta) */
export function coverUrlOk(u) {
  let x;
  try { x = new URL(String(u || '')); } catch { return false; }
  // Capas do Google Livros ainda vêm em http na API; a busca sobe para https
  if (x.protocol === 'http:' && x.hostname === 'books.google.com') x.protocol = 'https:';
  return x.protocol === 'https:' && !x.username && !x.password && !x.port && HOSTS.some(h => h.test(x.hostname));
}
export const httpsOf = u => String(u).replace(/^http:\/\/books\.google\.com\//, 'https://books.google.com/');

/** Busca a capa seguindo até 3 redirecionamentos, todos para hosts da lista. Devolve { type, data (base64) }. */
export async function fetchCover(u, fetchFn = fetch) {
  let url = httpsOf(u);
  for (let hop = 0; hop < 4; hop++) {
    if (!coverUrlOk(url)) throw new Error('host');
    const r = await fetchFn(url, { redirect: 'manual', signal: AbortSignal.timeout(10000) });
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { url = new URL(r.headers.get('location'), url).href; continue; }
    if (!r.ok) throw new Error('status ' + r.status);
    const type = (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!TYPES.test(type)) throw new Error('tipo');
    // O Google Livros devolve um PNG "image not available" quando não tem a capa no tamanho pedido (capa de verdade é JPEG)
    if (isGooglePlaceholder(url, type)) throw new Error('sem capa');
    if (+r.headers.get('content-length') > MAX_BYTES) throw new Error('grande');
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > MAX_BYTES) throw new Error('grande');
    return { type, data: buf.toString('base64') };
  }
  throw new Error('redirecionamentos');
}
