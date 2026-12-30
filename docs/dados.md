# Dados: Firestore e Storage

As regras de segurança estão em `firestore.rules` e `storage.rules`, e os testes delas em `rules-tests/`. Os índices estão em `firestore.indexes.json`.

## Firestore

### Dados da pessoa: `users/{uid}`

Só a própria pessoa lê e grava tudo em `users/{uid}/**`. As exceções abaixo deixam amigos lerem.

| Caminho | Conteúdo | Quem mais lê |
|---|---|---|
| `users/{uid}` | `goal` (meta semanal de páginas), `yg` (meta de livros por ano: `{ano: n}`) | — |
| `users/{uid}/books/{id}` | Um livro da biblioteca (ver abaixo) | amigos |
| `users/{uid}/sessions/{id}` | Sessão de leitura: `{id, d: 'AAAA-MM-DD', p: páginas, b: id do livro}` | — |
| `users/{uid}/notes/{id}` | Notas pessoais de um livro (id = id do livro) | — |
| `users/{uid}/lists/{id}` | Lista visível para amigos | amigos |
| `users/{uid}/plists/{id}` | Lista privada | — |
| `users/{uid}/friends/{fid}` | Amizade (gravada nos dois lados ao aceitar) | — |
| `users/{uid}/blocked/{id}` | Pessoas bloqueadas | — |
| `users/{uid}/devices/{id}` | Token de push de um aparelho | — |
| `users/{uid}/prefs/notif` | Quando o sino foi aberto pela última vez | — |
| `users/{uid}/shared/links` | Redes do perfil (Instagram, TikTok…) | amigos |

**Livro (`users/{uid}/books/{id}`):**
- **Dados do livro, copiados do catálogo:** `title`, `author`, `pages`, `cover`, `isbn`, `sub` (subtítulo), `pub` (editora), `pyear` (ano), `lang`, `ed` (edição), `gen` (até 3 gêneros), `bigSrc`/`bigFp` (capa grande para os stories).
- **Ligação com o catálogo:** `cid` (id do registro) e `cv` (versão do registro que a cópia tem).
- **Dados da pessoa:** `status` (`want` quero ler, `reading` lendo, `read` lido, `dropped` abandonado), `page`, `rating` (0–5), `fav`, `fmts` (formatos), `reads` (histórico de leituras `[{s: início, f: fim, x: abandono}]`, mais `ap` = páginas que marcar como lido registrou e `z` = marcado como lido sem páginas registradas, usados para desfazer no mesmo dia), `prev` (leituras antes do app), `year`, `plan` (ano em que pretende ler), `lent`/`lentTo` (empréstimo).

O `id` de livros e sessões é `milissegundos × 1000 + aleatório`: único entre aparelhos e crescente.

### Público e social

| Coleção | Conteúdo | Regras |
|---|---|---|
| `profiles/{uid}` | Nome, foto (link https ou vazio), hash do e-mail (busca exata sem expor o e-mail), bio (até 120 no app, 200 nas regras) | Qualquer pessoa logada lê; `list` só com `limit <= 10`; só a dona grava |
| `requests/{de}_{para}` | Pedido de amizade | Só os dois leem; quem foi bloqueado não cria |
| `loans/{dono}_{livro}` | Empréstimo para um amigo | O dono grava; o dono e quem pegou leem |
| `reports/{quem}_{tipo}_{alvo}` | Denúncia de pessoa ou livro (uma por pessoa e alvo) | Só admins leem e resolvem; quem denunciou lê e apaga as próprias |
| `importLog/{id}` | Registro de uma importação do Goodreads | Quem importou cria; admins leem e apagam |
| `admins/{uid}` | Marca de admin (criada à mão no console) | Cada pessoa só lê a própria |

### Catálogo compartilhado

| Coleção | Conteúdo |
|---|---|
| `catalog/{cid}` | Um registro por edição. Ver [catalogo.md](catalogo.md) |
| `catalog/{cid}/history/{id}` | Histórico: `create`, `edit`, `complement`, `approve`. Só inclusão |
| `catalog/{cid}/imports/{id}` | O que veio das fontes externas no cadastro. Só inclusão |
| `catEdits/{cid}_{quem}` | Sugestão de correção, para a dona do registro ou um admin aprovar |

**Campos do registro:**
- **Obrigatórios:** `title`, `author`, `pages`, `cover`, `t` (título normalizado), `v` (versão).
- **Autoria:** `by` (dona do registro), `byName`, `at`.
- **Opcionais:** `isbn`, `isbn10`, `kw` (palavras de busca), `sub`, `pub`, `pyear`, `lang`, `ed`, `desc`, `src`, `gen`, `bigSrc`, `bigFp`.

**Regras do registro:**
- Qualquer pessoa logada lê.
- Qualquer pessoa cria, com `v == 1`, e vira dona do registro.
- Só a dona ou um admin altera, com a versão subindo de 1 em 1.
- Mudar só `kw` não sobe a versão, porque não é correção de dados.
- Só admin apaga.

### Exclusão de conta (LGPD)

A exclusão é feita pelo próprio app, sem servidor (em `app.js`, com as regras de anonimização em `js/account.js`). Ele apaga tudo de `users/{uid}`, o perfil, as amizades nos dois lados, pedidos, empréstimos, sugestões, denúncias, registros de importação, a foto e, por fim, o login. Se parar no meio, dá para tentar de novo: cada passo consulta o que ainda existe. Se a pessoa era admin, apague à mão o documento `admins/{uid}` no console. No catálogo, a pessoa sai como dona (`by` e `byName` ficam vazios), e as entradas dela em `history` e `imports` perdem o nome e o id. Para achar essas entradas, as regras permitem consultas em grupo; daí os índices de `history.by`, `history.from` e `imports.by`.

### Índices (`firestore.indexes.json`)

| Campo | Para quê |
|---|---|
| `history.by`, `history.from`, `imports.by` (coleção e grupo) | Exclusão de conta: achar as entradas da pessoa em todo o catálogo |
| `books.cid` (coleção e grupo) | `onCatalogUpdate` e `adminData`: achar todas as cópias de um registro |

## Storage

| Caminho | Conteúdo | Regras |
|---|---|---|
| `avatars/{uid}/foto.jpg` | Foto de perfil (JPEG quadrado de 512 px, até 2 MB) | Logado lê; só a dona grava e apaga |
| `covers/{sha1 do link}` | Cópia da capa para os stories | Logado lê; só o servidor grava |
