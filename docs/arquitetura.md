# Arquitetura

O Xilo Lib é um PWA sem etapa de build: HTML, CSS e módulos ES servidos como estão pelo Firebase Hosting. O backend é o Firebase (Authentication, Firestore, Storage, Cloud Functions e Cloud Messaging).

```
navegador (PWA)                         Firebase
┌──────────────────────────┐            ┌──────────────────────────────────────┐
│ index.html + js/app.js   │──Auth──────│ Authentication (Google, e-mail/senha)│
│  estado S em memória     │──SDK──────▶│ Firestore (dados, regras, índices)   │
│  cache offline do SDK    │◀─escutas───│ Storage (avatars/, covers/)          │
│ sw.js (cache do site)    │──callable─▶│ Cloud Functions (us-central1)        │
│ push-sw.js (notificações)│◀──push─────│ Cloud Messaging                      │
└──────────────────────────┘            └──────────────────────────────────────┘
        │ busca de livros (direto do navegador)
        ▼
 Open Library · BrasilAPI (CBL) · Wikidata · Google Books · Amazon (capas)
```

## O app no navegador

- **`public/index.html`** carrega `js/app.js` como módulo. Os SDKs do Firebase vêm do `gstatic.com` (permitido na CSP de `firebase.json`).
- **`public/js/app.js`** concentra telas, estado e sincronização (cerca de 200 KB). O resto do código fica em módulos pequenos, cada um com testes em `tests/`.

| Módulo | Papel |
|---|---|
| `js/books/` | Busca de livros, catálogo, ISBN, duplicatas, gêneros, listas, texto e importação do Goodreads |
| `js/books/providers/` | Provedores externos: Open Library, BrasilAPI, Wikidata e Google Books |
| `js/books/http.js` | Camada HTTP dos provedores: tempo limite, cache, limite de requisições e log (`xiloLog()` no console) |
| `js/admin.js` | Painel admin: telas e regras puras (o app chama, a Function `adminData` fornece os dados) |
| `js/account.js` | Exportação e exclusão de conta (LGPD) |
| `js/safety.js` | Denúncias e bloqueios |
| `js/story.js` | Imagem do livro para os stories (canvas, quatro estilos) |
| `js/photo.js`, `js/cropper.js` | Foto de perfil: link aceito, recorte e redução |
| `js/links.js` | Redes do perfil: validação e montagem dos links |
| `js/sheetdrag.js` | Arrastar a janela para baixo para fechar |
| `js/i18n.js` | Traduções para inglês e espanhol; a chave é o texto em português |
| `js/version.js` | Versão do app e aviso de versão nova |

### Estado e desenho das telas

- O estado da pessoa fica num objeto `S` (`books`, `sessions`, `goal`, `yg`, `notes`, `friends`, `lists`). Outras variáveis guardam a tela aberta: `tab`, `sheet`, `draft`, `fview` e assim por diante.
- **`render()`** redesenha a aba atual a partir do estado, com HTML montado em template strings. **`renderSheet()`** redesenha só a janela aberta (a "ficha").
- As ações vêm de um ouvinte de clique único, que lê `data-a` (a ação) e `data-v` (o valor) do elemento tocado. A CSP proíbe `onclick` no HTML.
- **`save()`** compara cada livro, sessão, nota e lista com o último valor gravado (`synced`) e grava só o que mudou, em lote. As gravações ficam numa fila (`chain`), uma de cada vez.

### Sem internet

- O SDK do Firestore usa cache persistente. As mudanças ficam no aparelho e são enviadas quando a conexão volta.
- O `sw.js` guarda o site em cache. `index.html`, `css/` e `js/` vêm da rede quando há conexão. Ícones e o manifesto ficam em cache: ao trocá-los, mude a versão `V` em `sw.js`.
- Arquivo novo em `css/` ou `js/` precisa entrar na lista `SHELL` de `sw.js` para funcionar sem internet.

### Ao entrar

Depois do login, o app:
1. lê a biblioteca, as sessões, as notas, as listas e o documento `users/{uid}`;
2. garante o perfil público (`ensureProfile`);
3. descobre se a pessoa é admin (`admins/{uid}`);
4. dispara as tarefas de fundo: `syncCat` (liga livros ao catálogo e traz correções), `amzFill` (capas pela Amazon), `thumbFill` (capas externas viram imagem pequena), `loadEdits` (correções para aprovar) e `kwOwn` (palavras de busca);
5. abre as escutas em tempo real de pedidos, amizades e empréstimos (`startSocial`).

As escutas que falham por erro passageiro tentam de novo, cada vez mais espaçadas.

A biblioteca, as sessões e as listas são lidas ao entrar, e não por escuta. Quem edita em dois aparelhos ao mesmo tempo precisa recarregar a página para ver as mudanças do outro.

### Foto de perfil

Quem entra pelo Google ganha, no primeiro acesso, uma cópia da foto do Google, feita pelo próprio navegador. Depois disso, a foto só muda em *Editar perfil*. O app recorta a foto quadrada, reduz para 512 px em JPEG (o que tira os dados de localização) e grava em `avatars/{uid}/foto.jpg`, com o link no perfil. Se a foto falhar (link expirado), aparece a inicial do nome.

## Segurança

- **Regras** (`firestore.rules`, `storage.rules`): cada pessoa lê e grava só os próprios dados. Amigos leem a biblioteca, as listas não privadas e as redes. Ver [dados.md](dados.md).
- **E-mail confirmado:** as regras exigem `email_verified`. Contas Google já vêm confirmadas; contas por e-mail confirmam pelo link.
- **Admins:** quem tem documento em `admins/{uid}`, criado à mão no console. O app não consegue criar nem apagar admins.
- **Cabeçalhos** (`firebase.json`): CSP, X-Frame-Options, Referrer-Policy, Permissions-Policy (só a câmera) e nosniff. Serviço externo novo precisa entrar na CSP; senão o navegador bloqueia.
- **Texto de outras pessoas** passa por `esc()` antes de virar HTML. Capas só são aceitas como `http(s)://` ou `data:image/` (`safeU`).
- **Chaves no código:** a configuração do Firebase e a chave do Google Books (`GBOOKS_KEY`) ficam em `app.js`. A do Google é restrita ao site e à Books API. A segurança vem das regras, não de esconder essas chaves.

## Idiomas

O app segue o idioma do sistema: português, inglês ou espanhol. `tr('texto em português')` busca a tradução em `js/i18n.js` e, sem tradução, mostra o português.
