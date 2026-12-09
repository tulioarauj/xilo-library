// Normalização de texto usada nas chaves e buscas do catálogo.
// Sem dependências do navegador: roda também no Node (testes).

// Minúsculas, sem acentos, só letras e números separados por um espaço
export const nz = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Pedaço de chave: palavras normalizadas ligadas por hífen, até 60 caracteres
export const slug = s => nz(s).replace(/ /g, '-').slice(0, 60);

// Chave do catálogo para livro sem ISBN: "t" + título_autor
export const tKey = (title, author) => 't' + slug(title) + '_' + slug(author);
