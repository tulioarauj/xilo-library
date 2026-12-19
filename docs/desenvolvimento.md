# Desenvolvimento, CI e publicação

## Requisitos e comandos

Node.js 20 ou mais recente. O Firebase CLI vem nas dependências (`npx firebase ...`). Os testes das regras e os de ponta a ponta precisam de Java 25+ para os emuladores (ver [testes.md](testes.md)).

| Comando | O que faz |
|---|---|
| `npm install` | Instala as dependências de desenvolvimento |
| `npm test` | Testes de unidade (`tests/`, `node --test`) |
| `npm run test:rules` | Testes das regras do Firestore e do Storage nos emuladores (`rules-tests/`) |
| `npm run test:e2e` | Testes de ponta a ponta com Playwright nos emuladores (`tests/e2e/`) |
| `npm run serve` | Serve `public/` em `http://localhost:5000` |
| `npm run sync:shared` | Copia para `functions/shared/` os módulos de `public/js/books` que as Functions usam (ver [functions.md](functions.md)) |
| `npm run seed -- <comando>` | Script do catálogo (ver [ferramentas.md](ferramentas.md)) |
| `npm run sandbox` | O app inteiro nos emuladores, com um banco de exemplo guardado entre rodadas (ver [testes.md](testes.md#sandbox)) |
| `npm run sandbox:ensaio -- <função>` | Roda Functions HTTP num banco de exemplo e mostra o que mudou (ver [testes.md](testes.md#sandbox)) |

## Fluxo de trabalho

1. Crie uma branch `dev_<assunto>` a partir da `main`.
2. Abra um pull request para a `main`. Cada PR roda o workflow **Preview do PR**:
   - primeiro os testes (`test / test` e `test / e2e`);
   - depois, se passarem, publica o site do PR num canal de preview próprio e comenta o link no PR.
3. Depois do merge, publique pelo workflow **Deploy do site**.

> 🧪 O preview publica no **projeto de staging** (`xilo-library-staging`), com banco, Storage, login e Functions separados da produção. Além do site, entram as regras e os índices do PR e, se o PR mexer nelas, as Functions. O staging é um só: regras e Functions ficam como o último PR publicado os deixou (o workflow **Staging** volta tudo ao estado da `main`). As contas da produção não existem no staging. Para ensaiar uma operação no banco com um antes e depois, use o [sandbox](testes.md#sandbox) (no computador ou pelo workflow **Ensaio no sandbox**).

## Versões

Versão nova de funcionalidade sobe o número do meio (1.10.0); correção sobe o último (1.10.3). Ao lançar uma versão:

1. `package.json`: `"version"`.
2. `public/js/version.js`: `VERSION`. Um teste confere que é igual ao `package.json`.
3. `public/sw.js`: a versão do cache, `V` (`xilo-vNN`).
4. `public/novidades.html`: seção nova no topo, com a tag **Atual** (tirada da versão anterior).

O deploy cria a tag `release_X.Y.Z` no commit publicado. Não publique pelo terminal (`firebase deploy`): só o workflow cria a tag e roda os testes antes.

## Workflows (`.github/workflows/`)

| Workflow | Quando roda | O que faz |
|---|---|---|
| `test.yml` (**Testes**) | Push na `main` ou na `dev`; chamado pelo preview | Job `test`: `npm test` e `npm run test:rules`. Job `e2e`: `npm run test:e2e` (relatório como artefato se falhar) |
| `preview.yml` (**Preview do PR**) | PR aberto, atualizado ou fechado | Roda os testes e, se passarem, publica no staging o canal `pr-<n>` (vence em 12 horas), as regras, os índices e as Functions (se o PR mexer nelas), autoriza o domínio no login e comenta o link. Ao fechar o PR, apaga o canal. PRs de fork e do Dependabot só rodam os testes |
| `staging.yml` (**Staging**) | À mão, só na `main` | Publica a `main` inteira no staging: site em `xilo-library-staging.web.app`, regras, índices e todas as Functions |
| `copiar-staging.yml` (**Copiar produção para o staging**) | À mão, só na `main` | Copia o catálogo da produção (registros com histórico e importações, e as capas do Storage) para o staging, sem dados de usuário e sem quem cadastrou ou editou (`tools/copiar-staging.mjs`). Sem marcar `confirmar`, só conta o que copiaria. As capas do Storage só vão marcando `capas` (a `github-deploy` precisa de leitura no bucket da produção). A produção só é lida |
| `sandbox.yml` (**Ensaio no sandbox**) | À mão, na branch escolhida | Sobe os emuladores com o banco de exemplo, roda as Functions HTTP pedidas (`chamadas = cacheCovers syncAllCopies?force=1`) e mostra no resumo o que mudou no Firestore e no Storage. Não toca a produção |
| `deploy.yml` (**Deploy do site**) | À mão (Actions › Run workflow, também pelo app do GitHub) | Roda os testes, publica o site, as regras do Firestore e do Storage (`rules = true`), os índices (`indexes = true`) e as Functions listadas (`functions = nome1,nome2`), e cria a tag da versão |

**Dependabot** (`.github/dependabot.yml`): toda segunda abre um PR com as atualizações de pacotes npm (raiz e `functions/`, versões menores e correções juntas; as grandes vêm em PRs separados) e outro com as GitHub Actions. Correções de segurança chegam fora da agenda. Os testes rodam no PR; se passarem, é só dar merge. Atualização só de dependências não muda a versão do app. Se o PR mexer em `functions/`, faça o deploy das Functions depois do merge. O Firebase do site vem da CDN e não entra aqui.

Pelo terminal:

```sh
gh workflow run deploy.yml --ref main                                        # só o site
gh workflow run deploy.yml --ref main -f rules=true                          # site + regras (Firestore e Storage)
gh workflow run deploy.yml --ref main -f indexes=true                        # site + índices do Firestore
gh workflow run deploy.yml --ref main -f functions=onCatalogUpdate,syncAllCopies
gh workflow run sandbox.yml --ref dev_minha_branch -f chamadas="cacheCovers syncAllCopies?force=1"
```

### Login do GitHub no Google Cloud

Os workflows entram no Google Cloud sem chave guardada, por Workload Identity Federation: o GitHub prova de qual repositório e evento vem, e o Google deixa agir como a conta de serviço `github-deploy`.

| Provedor (pool `github`) | Aceita |
|---|---|
| `xilo-library` | `tulioarauj/xilo-library`, só na `main` (deploy e staging) |
| `xilo-library-pr` | `tulioarauj/xilo-library`, só eventos `pull_request` (preview) |

O pool fica no projeto de produção. No staging, a `github-deploy` tem os papéis **Administrador do Firebase** (`roles/firebase.admin`) e **Usuário da conta de serviço** (`roles/iam.serviceAccountUser`, para publicar Functions).

### Staging

| | Produção | Staging |
|---|---|---|
| Projeto | `xilo-library` | `xilo-library-staging` (alias `staging` no `.firebaserc`) |
| Site | `xilo-library.web.app` | `xilo-library-staging.web.app` e os previews `xilo-library-staging--pr-<n>-….web.app` |
| Quem publica | **Deploy do site** | **Preview do PR** e **Staging** |

O banco do staging começa vazio. Para testar com o catálogo de verdade, rode **Copiar produção para o staging** (primeiro sem `confirmar`, para ver as contagens). Contas, bibliotecas, amizades, empréstimos e sugestões de correção não são copiados.

O app escolhe o projeto pelo endereço (`STAGING` e `stagingConfig` em `public/js/app.js`) e mostra o selo **STAGING** no canto da tela. Push não funciona no staging (a chave `VAPID` é da produção).

## Cuidados

- **Cache offline:** arquivo novo em `public/css/` ou `public/js/` entra na lista `SHELL` de `public/sw.js`.
- **CSP:** serviço externo novo (API, CDN, fonte) entra na CSP de `firebase.json`. Não use `onclick` nem `onerror` no HTML.
- **Traduções:** texto novo na tela passa por `tr()` e ganha a versão em inglês e em espanhol em `public/js/i18n.js`.
- **Regras:** mudou `firestore.rules`? Inclua teste em `rules-tests/` e publique com `rules = true`.
- **Functions:** mudou uma Function? Publique listando o nome dela.
- **Testes:** funcionalidade nova ou alterada ganha teste de ponta a ponta (ver [testes.md](testes.md)).

## Configurar um projeto Firebase do zero

Só é preciso para um ambiente próprio. O Storage (fotos de perfil e capas dos stories) e as Functions exigem o plano Blaze.

1. **Projeto:** no [console do Firebase](https://console.firebase.google.com), **Adicionar projeto**.
2. **Login:** em **Authentication › Sign-in method**, ative **Google** e **E-mail/senha** (com a vinculação de contas de mesmo e-mail, que é o padrão).
3. **Firestore:** crie o banco no modo de produção.
4. **Storage:** ative no modo de produção, na mesma região do Firestore ou numa próxima.
5. **App web:** em **Configurações do projeto › Seus apps**, registre um app web e copie os valores para `firebaseConfig`, no início de `public/js/app.js`.
6. **Push:** em **Cloud Messaging › Certificados push da Web**, gere a chave e cole em `VAPID`, no `app.js`.
7. **Publicar:** `npx firebase deploy` publica site, regras, índices e Functions.

O domínio `SEU-PROJETO.web.app` já vem autorizado para o login. Outro domínio precisa ser incluído em **Authentication › Settings › Domínios autorizados**.
