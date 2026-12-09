// Listas do usuário ("TikTok", "Clube do livro"…). Um livro pode estar em várias listas.
// Cada lista é um documento: users/{uid}/lists/{id} (amigos leem) ou users/{uid}/plists/{id} (privada, só o dono).
// O documento guarda { name, books: [ids dos livros], at }; ser privada é estar na outra coleção.
// "Favoritos" não é documento: é montada a partir do coração (b.fav) de cada livro.

export const FAV = 'fav';
export const NAME_MAX = 40;

export const cleanName = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);

export const newListId = (now = Date.now(), rnd = Math.random) =>
  'l' + now.toString(36) + Math.floor(rnd() * 1296).toString(36).padStart(2, '0');

// Lista lida do Firestore -> objeto em memória
export const fromDoc = (id, d, priv) => ({
  id, priv: !!priv, name: cleanName(d && d.name) || '…', at: +(d && d.at) || 0,
  books: Array.isArray(d && d.books) ? [...new Set(d.books.filter(x => typeof x === 'number'))] : [],
});

export const sortLists = ls => [...ls].sort((a, b) => a.at - b.at || a.name.localeCompare(b.name));

export const hasBook = (l, id) => l.books.includes(id);

// Põe ou tira o livro da lista; o mais recente fica no topo
export function toggleBook(l, id) {
  l.books = hasBook(l, id) ? l.books.filter(x => x !== id) : [id, ...l.books];
  return hasBook(l, id);
}

// Tira de todas as listas um livro apagado
export function dropBook(ls, id) {
  for (const l of ls) if (hasBook(l, id)) l.books = l.books.filter(x => x !== id);
}

// Livros da lista, na ordem dela, ignorando ids de livros que não existem mais
export function booksOf(l, books) {
  if (l === FAV || (l && l.id === FAV)) return books.filter(b => b.fav);
  const by = new Map(books.map(b => [b.id, b]));
  return l.books.map(id => by.get(id)).filter(Boolean);
}

// Documentos a gravar: caminho relativo a users/{uid} -> dados
export function listDocs(ls) {
  const out = {};
  for (const l of ls) out[(l.priv ? 'plists/' : 'lists/') + l.id] = { name: l.name, books: l.books, at: l.at };
  return out;
}
