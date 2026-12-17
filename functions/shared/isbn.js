// Gerado por tools/sync-shared.mjs a partir de public/js/books/ — não edite aqui, edite lá e rode npm run sync:shared.
// ISBN: limpeza, validação e conversão entre ISBN-10 e ISBN-13.
// Sem dependências do navegador: roda também no Node (testes).

// Tira espaços e hífens; X maiúsculo
export const cleanIsbn = s => String(s ?? '').replace(/[\s-]/g, '').toUpperCase();

// Dígito verificador do ISBN-13 a partir dos 12 primeiros dígitos
const check13 = d12 => { let t = 0; for (let i = 0; i < 12; i++) t += +d12[i] * (i % 2 ? 3 : 1); return String((10 - t % 10) % 10); };
// Dígito verificador do ISBN-10 a partir dos 9 primeiros dígitos
const check10 = d9 => { let t = 0; for (let i = 0; i < 9; i++) t += +d9[i] * (10 - i); const c = (11 - t % 11) % 11; return c === 10 ? 'X' : String(c); };

export const isValidIsbn13 = s => { s = cleanIsbn(s); return /^97[89]\d{10}$/.test(s) && check13(s) === s[12]; };
export const isValidIsbn10 = s => { s = cleanIsbn(s); return /^\d{9}[\dX]$/.test(s) && check10(s) === s[9]; };

// Comportamento atual do app (mantido): ISBN-13 começando com 978/979 volta como está;
// ISBN-10 vira ISBN-13 com prefixo 978. Não confere o dígito verificador da entrada.
// Qualquer outra coisa devolve ''.
export const isb13 = s => {
  s = cleanIsbn(s);
  if (/^97[89]\d{10}$/.test(s)) return s;
  if (!/^\d{9}[\dX]$/.test(s)) return '';
  const b = '978' + s.slice(0, 9);
  return b + check13(b);
};

// ISBN-13 (978) para ISBN-10; '' se não houver equivalente (979) ou se for inválido
export const isbn13to10 = s => {
  s = cleanIsbn(s);
  if (!isValidIsbn13(s) || !s.startsWith('978')) return '';
  const d9 = s.slice(3, 12);
  return d9 + check10(d9);
};

// Lê o que a pessoa digitou ou escaneou. valid diz se o dígito verificador confere.
// Devolve { isbn13, isbn10, valid }, ou null se nem parece ISBN.
export const parseIsbn = s => {
  const c = cleanIsbn(s);
  if (/^97[89]\d{10}$/.test(c)) { const valid = isValidIsbn13(c); return { isbn13: c, isbn10: valid ? isbn13to10(c) : '', valid }; }
  if (/^\d{9}[\dX]$/.test(c)) { const valid = isValidIsbn10(c); return { isbn13: isb13(c), isbn10: c, valid }; }
  return null;
};

// ISBN-13 válido a partir de ISBN-10 ou 13, conferindo o dígito verificador ('' se vazio ou inválido).
// É o ISBN que vai para o catálogo e para as cópias (no app e nas Cloud Functions).
export const validIsbn13 = s => { const p = parseIsbn(s); return p && p.valid ? p.isbn13 : ''; };
