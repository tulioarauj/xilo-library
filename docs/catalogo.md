# Catálogo compartilhado

Cada edição de um livro tem **um registro** em `catalog/{cid}`, usado por todas as pessoas. Cada biblioteca guarda uma **cópia** dos dados no próprio livro (`users/{uid}/books/{id}`), para abrir rápido, sem internet, e para os amigos lerem direto. O Firestore não junta coleções; por isso a cópia existe.

## Identificador do registro (`cid`)

- **Com ISBN:** `"i" + ISBN-13`, por exemplo `i9788532508096`.
- **Sem ISBN:** `"t" + título e autor normalizados` e, quando houver, editora, ano e edição (`editionKey` em `js/books/catalog.js`).

Um registro criado sem ISBN que ganha um depois mantém o id antigo. Por isso, para achar o registro de um ISBN, o app procura os dois: o documento `i{ISBN}` e uma consulta `isbn == ISBN` (`catByIsbn`).

## Regras de negócio

1. **Um registro por edição.** Mesmo ISBN, mesmo registro. Outra edição (outro ISBN) é outro registro, mesmo com o mesmo título e autor.
2. **O ISBN é do registro, não da cópia.** Todas as cópias mostram o ISBN do registro, sempre com 13 dígitos (um ISBN-10 vira o equivalente).
3. **A cópia segue o registro.** `cid` liga a cópia ao registro, e `cv` diz qual versão ela tem. Quando o registro muda (a versão sobe), as cópias recebem os campos do catálogo (`CF` no app, `CAT_FIELDS` no servidor).
4. **Campo vazio no catálogo não apaga o da cópia.** A exceção é a capa removida do catálogo que a cópia ainda tinha igual.
5. **O que é da pessoa nunca muda:** status, nota, leituras, formatos, empréstimo e notas pessoais.
6. **Quem pode alterar:** a dona do registro (`by`) e os admins gravam direto. Os outros mandam uma sugestão (`catEdits`), que a dona ou um admin aprova em Perfil › Correções no catálogo.
7. **Tudo fica no histórico** (`history`): criação, edição, complemento e aprovação, com valores antes e depois. Fotos aparecem no histórico como `(foto)`.

## Fluxos

### Cadastrar um livro
1. A busca procura primeiro no catálogo do Xilo: ISBN exato, ou palavras do título e do autor (`kw`).
2. Se não achar, ou se a pessoa pedir, busca nas fontes externas.
3. Antes de criar o registro, `checkDuplicates` (`js/books/duplicates.js`) confere:
   - a mesma edição liga direto ao registro existente;
   - títulos parecidos viram sugestão, e a pessoa escolhe usar o existente ou cadastrar outra edição.
4. Registro novo grava juntos o registro, o histórico (`create`) e o retrato do que veio das fontes (`imports`).

### Ligar livros ao catálogo (`linkCat`, `linkFill`, `syncCat`)
- Livro sem `cid` (por exemplo, importado do Goodreads) procura o registro pelo ISBN ou pela chave da edição.
- Se achar, a cópia só completa campos vazios. O que o registro não tem e a cópia tem vira complemento do registro.
- Se não achar, cria o registro com os dados da cópia.
- Sem catálogo e sem capa, `linkFill` busca a edição nas fontes externas antes de ligar.
- Ao abrir o app, `syncCat` liga os livros que faltam. Uma vez por dia, traz as correções que o servidor ainda não aplicou.

### Pôr ISBN num livro (`addIsbn`)
- Se outro registro já tem esse ISBN, a cópia passa para ele.
- Se o registro do livro já tem **outro** ISBN, é outra edição: a cópia vai para o registro dessa edição (cria um, se precisar).
- Senão, o próprio registro ganha o ISBN, com `isbn10` e a capa que faltar.

### Correções
- **Dona ou admin:** `proposeCat` grava direto. A versão sobe e a mudança entra no histórico.
- **Outras pessoas:** grava `catEdits/{cid}_{uid}`. A dona do registro recebe push (`onEditWrite`). Ao aprovar (`approveEdit`), a mudança vai para o registro e o histórico registra `approve`.
- O formulário de edição avisa se a mudança vale na hora para todos ou depende de aprovação (`catDirect`).

### Sincronização das cópias
A regra é uma só, `copyPatch` (`public/js/books/catalogSync.js`), usada no app e, por uma cópia em `functions/shared/`, no servidor. Campo vazio no catálogo não apaga o da cópia (a foto que a pessoa pôs fica), exceto a capa que o catálogo removeu; só ISBN válido vai para a cópia.
- **`onCatalogUpdate`:** quando a versão de um registro sobe, atualiza na hora todas as cópias ligadas a ele.
- **No app:** quem corrige ou aprova atualiza as próprias cópias na hora; ao abrir, uma vez por dia, `syncCat` traz o que o servidor não alcançou.
- **`syncAllCopies`:** acerto geral, chamado à mão. Com `?force=1`, confere também as cópias que já estão na versão do registro. Serve para quando um campo passa a ser sincronizado.

## Capas

| De onde | Como fica guardada |
|---|---|
| Foto tirada ou enviada | Imagem pequena embutida (`data:image/...`, até ~300 KB) |
| Open Library, Amazon, CBL | Link |
| Google Books | Só link (termos de uso do Google) |
| Link externo convertido (`thumbFill`) | Imagem pequena de 200 px, com o link original em `bigSrc` e o final da imagem em `bigFp`, para os stories usarem a capa grande |

- **Capa pela Amazon:** `https://m.media-amazon.com/images/P/{ISBN-10}.01.LZZZZZZZ.jpg`. Sem capa, a Amazon devolve um GIF de 1 pixel, então só vale imagem com largura de verdade. Ao abrir, `amzFill` tenta 30 livros sem capa por vez.
- **Catálogo sem capa (admin):** a tela busca de novo nas fontes, ou aceita um link colado.
- **Stories:** o servidor guarda uma cópia de cada capa em `covers/{sha1}` (`onCatalogCover`, `cacheCovers`, `storyCover`), porque buscar na hora é lento e as capas do Google não têm CORS.

## Fontes externas

| Fonte | Usada para | Observações |
|---|---|---|
| Open Library | Busca por título, autor e ISBN; capas | Dados CC0 |
| BrasilAPI (CBL) | Busca por ISBN brasileiro | A agência do ISBN no Brasil; costuma não ter páginas nem ano |
| Wikidata | Só por ISBN | Domínio público |
| Google Books | Busca geral | Chave `GBOOKS_KEY` restrita ao site; cache só na memória por 1 h; capa só como link; atribuição "Google Books" |
| Amazon | Só a capa, pelo ISBN-10 | Fica como link |

**Skoob:** os termos de uso do Skoob proíbem extração automática e reaproveitamento do conteúdo. Não use capas nem dados do Skoob ou do Skeelo.
