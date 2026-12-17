// Gerado por tools/sync-shared.mjs a partir de public/js/books/ — não edite aqui, edite lá e rode npm run sync:shared.
// Normalização de texto usada nas chaves e buscas do catálogo.
// Sem dependências do navegador: roda também no Node (testes).

// Minúsculas, sem acentos, só letras e números separados por um espaço
export const nz = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Pedaço de chave: palavras normalizadas ligadas por hífen, até 60 caracteres
export const slug = s => nz(s).replace(/ /g, '-').slice(0, 60);

// Chave do catálogo para livro sem ISBN: "t" + título_autor
export const tKey = (title, author) => 't' + slug(title) + '_' + slug(author);

// Palavras de busca de um registro (campo kw no catálogo): título + autor normalizados, sem repetidas,
// com 2 letras ou mais, até 40 palavras de até 40 letras. Permite achar por autor ou por qualquer palavra do título.
export const kwOf = (title, author) => [...new Set(nz((title || '') + ' ' + (author || '')).split(' ').filter(w => w.length >= 2).map(w => w.slice(0, 40)))].slice(0, 40);
