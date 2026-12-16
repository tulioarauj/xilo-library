# Xilo Lib

App web para acompanhar leituras, montar a sua biblioteca e trocar livros com amigos. Funciona como app instalável (PWA) no Android, no iPhone e no computador, inclusive sem internet. Os dados ficam no Firebase, na conta de cada pessoa.

No ar em **https://xilo-library.web.app**.

- **Sem build:** HTML, CSS e JavaScript puros (módulos ES), servidos como estão.
- **Backend:** Firebase Authentication (Google e e-mail/senha), Cloud Firestore, Storage, Cloud Functions e Cloud Messaging.
- **Catálogo compartilhado:** cada edição de livro é cadastrada uma vez e usada por todos.
- **Idiomas:** português, inglês e espanhol, conforme o sistema.

## Documentação

A documentação completa está em [docs/](docs/README.md):

- [Funcionalidades](docs/funcionalidades.md): o que o app faz, tela por tela
- [Arquitetura](docs/arquitetura.md): módulos, estado, funcionamento sem internet e segurança
- [Dados](docs/dados.md): Firestore, regras, índices e Storage
- [Catálogo](docs/catalogo.md): registros, cópias, ISBN, correções, capas e fontes externas
- [Cloud Functions](docs/functions.md)
- [Desenvolvimento](docs/desenvolvimento.md): comandos, fluxo de PR, versões, CI e deploy
- [Testes](docs/testes.md): unidade, regras e ponta a ponta (Playwright)
- [Ferramentas de admin](docs/ferramentas.md): seed e manutenção do catálogo

## Começar

```sh
npm install
npm test             # testes de unidade
npm run test:rules   # regras do Firestore e do Storage (precisa de Java 21+)
npm run test:e2e     # ponta a ponta com Playwright nos emuladores (Java 21+)
npm run serve        # http://localhost:5000
```

Trabalhe numa branch `dev_<assunto>` e abra um PR para a `main`. O PR roda os testes e publica um preview. O deploy de produção é feito pelo workflow **Deploy do site** (ver [desenvolvimento](docs/desenvolvimento.md)).

## Estrutura do repositório

```
public/                 Site publicado no Firebase Hosting (só o que está aqui vai para o ar)
  index.html            Página do app
  js/app.js             Telas, estado e sincronização com o Firebase
  js/books/             Busca de livros, catálogo, ISBN, gêneros, listas, Goodreads e provedores externos
  js/*.js               Módulos: admin, conta, segurança, stories, foto, links, versão, traduções
  css/app.css           Estilos
  sw.js, push-sw.js     Service workers (offline e notificações push)
  novidades.html        Novidades de cada versão
  privacidade.html      Política de privacidade
  termos.html           Termos de uso
functions/              Cloud Functions
tests/                  Testes de unidade (node --test)
tests/e2e/              Testes de ponta a ponta (Playwright)
rules-tests/            Testes das regras (emuladores)
tools/                  Seed do catálogo (tools/out/ fica fora do Git)
docs/                   Documentação
assets/                 Arte-fonte e ficha da Play Store (não publicados)
firestore.rules         Regras do Firestore
storage.rules           Regras do Storage
firestore.indexes.json  Índices do Firestore
firebase.json           Hosting (cabeçalhos de segurança), Firestore, Storage, Functions e emuladores
playwright.config.js    Configuração dos testes de ponta a ponta
```

## Licença

Todos os direitos reservados. O código está visível para consulta, mas não pode ser copiado, modificado nem reutilizado sem autorização. Veja [LICENSE](LICENSE).
