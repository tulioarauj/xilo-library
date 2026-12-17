# Ferramentas de admin

## Povoar o catálogo (`tools/seed.mjs`)

Traz edições brasileiras populares do Open Library (dados CC0). Só entram edições com título, autor, editora, ano, ISBN brasileiro (978-85 ou 978-65) e capa. A saída fica em `tools/out/`, fora do Git.

1. `npm install`, que instala o `firebase-admin`, usado só pelo script.
2. `node tools/seed.mjs buscar --alvo 1500`: gera `tools/out/seed.json` e a página `tools/out/revisao.html`.
   - Para tirar um livro, ponha o ISBN em `tools/out/pular.txt`.
   - `--fonte em-alta:monthly --obras 1000` usa as obras em alta no Open Library (`daily`, `weekly`, `monthly`, `yearly` ou `forever`).
   - Cada busca guarda a anterior como `seed-AAAA-MM-DD-HHMM.json`.
3. `node tools/seed.mjs gravar`: mostra quantos registros são novos e gera `revisao-novos.html`. Com `--confirmar`, grava, com `--lote 500` por vez.
   - Mesmo ISBN é pulado.
   - O mesmo livro já cadastrado à mão sem ISBN é pulado e listado em `tools/out/conflitos.json`.
4. `node tools/seed.mjs generos --confirmar`: completa o gênero dos registros importados que ainda não têm.

Em qualquer comando, `--saida nome` usa arquivos separados (`nome.json`, `nome-rejeitados.json`, `nome-revisao.html`...), para uma busca não sobrescrever a outra.

### Lista de ISBNs (`--fonte isbns:arquivo`)

`node tools/seed.mjs buscar --fonte isbns:arquivo --saida nome` pega todo ISBN-13 que aparecer no arquivo (texto ou CSV), na ordem, e passa pelos mesmos filtros e pela mesma revisão.

- **Dados:** vêm da BrasilAPI (CBL, a agência do ISBN no Brasil). O Open Library completa o que faltar (capa, gêneros, páginas). Sem capa nas duas, tenta a da Amazon pelo ISBN.
- `--continuar` retoma uma busca interrompida (mesma `--saida`); com `--refazer-faltas`, refaz os recusados por falta de dado.
- `--complemento dados.csv` (colunas `ISBN_13`, `autor`, `ano`, `paginas`) completa só autor, ano e páginas que a CBL e o Open Library não têm. Título e editora continuam vindo da CBL. Usado com o conjunto do Skoob no Kaggle: dele entram só esses fatos e a lista de ISBNs (popularidade), nunca descrição, nota ou gênero.
- `--google` completa autor, ano e páginas que ainda faltem pelo Google Livros (chave `GBOOKS_KEY` no `.env` da raiz, fora do Git). Nada mais vem do Google, nem capa.

### Autores

- `node tools/seed.mjs romanizar --saida nome` troca autores em escrita japonesa, chinesa ou coreana pela grafia latina (rótulo do Wikidata ou o nome latino mais repetido no Open Library, guardado em `tools/out/autores-latinos.json`) e refaz a revisão.
- Os nomes ficam padronizados como "Nome Sobrenome": sem vírgula ("ASSIS, MACHADO DE" vira "Machado de Assis") e com iniciais maiúsculas (`authorName` em `tools/seedlib.mjs`).
- Erros de grafia conferidos à mão ficam em `tools/autores-correcoes.json` (nome errado → certo).

### Mangás

- `node tools/manga-top100.mjs [--todas]`: para os 100 mangás mais vistos no Brasil (lista de títulos do ranking do Rascasse), procura a obra no Open Library, pega as edições com ISBN brasileiro e confere na BrasilAPI. Grava `tools/out/manga-top100.csv`.
- `node tools/manga-gbooks.mjs [--paginas 2]`: procura os mesmos títulos no Google Livros só para achar ISBNs brasileiros. Grava `tools/out/manga-gbooks.csv`. Os dados dos livros vêm depois pela BrasilAPI e pelo Open Library.
- Os dois arquivos entram no seed com `--fonte isbns:tools/out/manga-top100.csv` (ou `manga-gbooks.csv`).

**Nunca grave sem revisar a página de revisão.** Os registros importados ficam sem dona (cuidados pelos admins), com a fonte e o histórico como qualquer cadastro.

**Chave de conta de serviço:** a gravação usa uma chave do projeto (**Configurações › Contas de serviço › Gerar nova chave**), salva na raiz como `*-firebase-adminsdk-*.json` ou indicada em `GOOGLE_APPLICATION_CREDENTIALS`. Ela dá acesso total ao banco: o `.gitignore` a mantém fora do Git, e ela nunca vai para `public/`. Prefira guardá-la fora de pastas sincronizadas na nuvem.

### Gêneros

Os gêneros são uma lista fixa (`public/js/books/genres.js`), montada a partir dos assuntos dos 1.500 livros mais lidos em português no Open Library. Cada livro tem até 3.

## Manutenção do catálogo

| Tarefa | Como |
|---|---|
| Acertar as cópias com o catálogo | `syncAllCopies` (ver [functions.md](functions.md)); `?force=1` para conferir todas |
| Copiar as capas para os stories | `cacheCovers` |
| Ligar ao catálogo livros que ficaram fora | Painel admin › Ferramentas › Ligar livros fora do catálogo (`linkCopies`) |
| Refazer as palavras de busca do catálogo (se a regra de `kwOf` mudar) | Painel admin › Ferramentas › Atualizar busca do catálogo |
| Livros sem capa | Painel admin › Ferramentas › Catálogo sem capa |

