# Testes

Três camadas, todas no CI antes do preview de cada PR (workflow **Testes**, `test.yml`):

| Camada | Pasta | Comando | O que cobre |
|---|---|---|---|
| Unidade | `tests/` | `npm test` | Funções puras do app e das Functions: ISBN, busca, catálogo, Goodreads, listas, conta, notificações, painel admin |
| Regras | `rules-tests/` | `npm run test:rules` | O que cada pessoa pode ler e gravar no Firestore e no Storage |
| Ponta a ponta | `tests/e2e/` | `npm run test:e2e` | O app inteiro num celular (Chromium, Pixel 7), contra Auth, Firestore, Functions e Storage emulados |

As regras e os testes de ponta a ponta precisam de **Java 25+** (emuladores do Firebase). Os de ponta a ponta precisam também das dependências das Functions (`npm ci --prefix functions`) e do Chromium do Playwright (`npx playwright install chromium`, uma vez).

## Ponta a ponta (Playwright)

`npm run test:e2e` sobe os emuladores (projeto `demo-xilo`), serve `public/` em `http://127.0.0.1:5055` (`tests/e2e/server.mjs`) e roda o Playwright (`playwright.config.js`). Uma rodada leva uns 6 minutos.

Para ir mais rápido enquanto escreve testes, deixe os emuladores abertos num terminal e rode só o Playwright no outro:

```sh
npx firebase emulators:start --only auth,firestore,functions,storage --project demo-xilo
npx playwright test tests/e2e/leitura.spec.js        # um arquivo
npx playwright test -g "empréstimo"                  # pelo nome do teste
npx playwright show-trace test-results/<teste>/trace.zip   # o que aconteceu num teste que falhou
```

No CI, um teste que falha gera o artefato `playwright-report` (relatório, prints e traces).

### Modo de teste do app

No próprio computador (`localhost` ou `127.0.0.1`) e com `localStorage.xiloEmu = '1'`, o `app.js` usa o projeto `demo-xilo` e liga o Auth, o Firestore, as Functions e o Storage aos emuladores. Fora disso nada muda: no site publicado as duas condições nunca valem juntas. O servidor dos testes não aplica os cabeçalhos do `firebase.json`, porque a CSP de produção bloquearia os emuladores.

### Como os testes são montados

- **Contas e dados** são criados direto nos emuladores pelo Admin SDK (`tests/e2e/helpers.js`): `newUser` (conta com e-mail já confirmado), `seedCatalog`, `seedBook`, `seedProfile`, `befriend`, `makeAdmin`. O login é sempre pela tela (`signIn`).
- **Fontes externas** (Open Library, BrasilAPI, Google Livros, Wikidata, capas da Amazon e do Open Library) respondem vazio. Um teste que precisa de resultado passa os dados a `signIn(page, u, { olDocs })`. Nenhum teste depende da internet para livros; o Firebase SDK e as bibliotecas de QR code vêm da CDN.
- **Catálogo compartilhado:** todos os testes usam os mesmos emuladores, então títulos e nomes levam um sufixo único (`uniq`). Os testes rodam um por vez.
- **Duas pessoas no mesmo teste** (amizade, empréstimo, aprovação de correção): `secondPage` abre outro navegador.
- **Esperas:** o que o app grava (e o que as Functions gravam depois) chega com atraso; use `waitDoc`, `waitQuery` ou `expect.poll`, nunca `waitForTimeout`.

### O que cada arquivo cobre

| Arquivo | Funcionalidades |
|---|---|
| `conta.spec.js` | Criar conta e confirmar o e-mail, erros de login, esqueci a senha, sair, baixar meus dados, excluir a conta |
| `biblioteca.spec.js` | Cadastrar à mão, pelas fontes externas e pelo catálogo; duplicatas; busca e filtros; remover |
| `leitura.spec.js` | Status, páginas e sessões, terminar, reler, abandonar, ano do "quero ler", avaliação, favorito, notas, formatos, empréstimo fora do app, metas, sessões, botão voltar |
| `listas.spec.js` | Criar (para amigos ou privada), adicionar pela lista, pela ficha, pelo catálogo e no cadastro; renomear; apagar |
| `amigos.spec.js` | Pedido por nome, e-mail e link; pedido mútuo (quem adiciona quem já pediu aceita o pedido que existe, sem criar outro; os dois ao mesmo tempo, aceito pelo servidor); aceitar, recusar, cancelar; biblioteca e listas do amigo; pegar livro dele; empréstimo entre amigos; desfazer amizade; denunciar, bloquear e desbloquear |
| `catalogo.spec.js` | Correção direta (e a Function levando às outras cópias), sugestão e aprovação, recusa, ISBN novo, ISBN de outro registro, "Sobre o livro", link `?livro=`, denunciar livro |
| `admin.spec.js` | Painel só para admins, números (Function `adminData`), buscar e corrigir registro, apagar só sem cópias, denúncias, correções pendentes, ligar livros fora do catálogo (Function `linkCopies`) |
| `importar.spec.js` | Goodreads: arquivo errado, prévia, importar (status, notas, estantes viram listas, `importLog`), sem listas, importar de novo sem duplicar |
| `perfil.spec.js` | Nome, bio e redes (e o amigo vendo), foto no Storage, remover foto, arquivo que não é imagem, QR code, sino vazio |
| `geral.spec.js` | Inglês e espanhol, aviso de versão nova, sem internet, compartilhar livro, convite para instalar, páginas estáticas |
| `acessibilidade.spec.js` | Campos com rótulo ligado (cadastro, formulário do livro), grupos de botões e busca de amigos com nome, seções da ficha fechadas ao trocar de livro. Os helpers `signIn` e `addManual` também preenchem pelos rótulos |

### Limites conhecidos

- **Login com Google e push** não rodam nos emuladores; ficam para o teste manual no preview.
- **Link da foto de perfil:** o emulador do Storage devolve link `http`, e as regras só aceitam `https`. O teste confere que a foto chega ao Storage; o link gravado no perfil fica coberto pelos testes de regras.
- **Câmera** (código de barras e QR code) não é testada.

## Sandbox

Para ensaiar uma migração ou correção em massa (`cacheCovers`, `syncAllCopies`...) antes de rodar em produção. Usa os mesmos emuladores (projeto `demo-xilo`): projetos `demo-` só existem nos emuladores, então nada alcança a produção, mesmo com uma chave de conta de serviço no computador. Precisa de Java 25+ e de `npm ci --prefix functions`.

**No computador, para navegar no app:**

```sh
npm run sandbox          # emuladores + site em http://127.0.0.1:5055, já ligado a eles
npm run sandbox:reset    # apaga o banco guardado; a próxima rodada volta ao exemplo
```

Na primeira rodada grava o banco de exemplo (`tools/sandbox-seed.mjs`). Ao sair com Ctrl+C, o banco é guardado em `.sandbox/dados` (fora do Git) e volta na rodada seguinte. Contas: `ana@sandbox.xilo` (admin), `bruno@sandbox.xilo` e `carla@sandbox.xilo`, senha `sandbox123`. As Functions HTTP respondem em `http://127.0.0.1:5001/demo-xilo/us-central1/<nome>`, sem login.

**Ensaio (antes e depois):**

```sh
npm run sandbox:ensaio -- cacheCovers "syncAllCopies?force=1"   # emuladores novos, banco de exemplo
node tools/sandbox-run.mjs cacheCovers                           # contra o sandbox já aberto
node tools/sandbox-run.mjs --ver catalog                         # só lista uma coleção
```

Espera os gatilhos do banco pararem, chama as funções na ordem, espera de novo e imprime a resposta de cada uma e cada documento e arquivo do Storage que mudou (campo, antes e depois). Grava também `.sandbox/relatorio.md`, `antes.json` e `depois.json`. O mesmo roda no GitHub pelo workflow **Ensaio no sandbox** (Actions › Run workflow, escolhendo a branch), com o relatório no resumo da execução e os arquivos como artefato.

**Banco de exemplo:** 3 pessoas (amizades, um pedido pendente, um empréstimo, sessões, uma lista) e 10 registros no catálogo, um para cada situação que as migrações encontram: capa do Open Library, do Google Livros (`http`, `zoom=1`), de um site fora da lista, capa pequena no banco com a grande em `bigSrc`, sem capa, registro corrigido (v2) e uma cópia que se afastou do registro sem mudar a versão. Há também um livro fora do catálogo. Caso novo que uma migração precise cobrir entra ali.

**Limites:** os dados não são os reais (para isso, o projeto de staging); login com Google e push não funcionam nos emuladores.

## Ao mudar o app

Funcionalidade nova ou alterada ganha teste no arquivo da área (ou num novo `tests/e2e/<área>.spec.js`), e a tabela acima é atualizada. Correção de bug ganha um teste que falhava antes dela.
