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
| Preencher palavras de busca de registros antigos | Painel admin › Ferramentas › Atualizar busca do catálogo |
| Livros sem capa | Painel admin › Ferramentas › Catálogo sem capa |

