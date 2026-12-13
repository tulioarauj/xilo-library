# Xilo Lib

App web para acompanhar leituras, montar a sua biblioteca e trocar livros com amigos. Funciona como app instalável (PWA) no Android, no iPhone e no computador, inclusive sem internet. Os dados ficam no Firebase, na conta de cada pessoa.

No ar em **https://xilo-library.web.app**.

- **Sem build:** HTML, CSS e JavaScript puros (módulos ES), servidos como estão.
- **Backend:** Firebase Authentication (Google e e-mail/senha), Cloud Firestore e Firebase Hosting.
- **Idiomas:** português, inglês e espanhol, conforme o sistema.

## Sumário
- [Recursos](#recursos)
- [Estrutura do repositório](#estrutura-do-repositório)
- [Desenvolvimento](#desenvolvimento)
- [Configurar um projeto Firebase](#configurar-um-projeto-firebase)
- [Admin do catálogo](#admin-do-catálogo)
- [Povoar o catálogo (admin)](#povoar-o-catálogo-admin)
- [Observações técnicas](#observações-técnicas)
- [Licença](#licença)

## Recursos

- **+ > Buscar livro**: digite o título, o autor ou o ISBN, ou toque em 📷 para escanear o código de barras (a câmera exige o site em HTTPS, como no Firebase Hosting), escolha o resultado e título, autor, páginas e capa são preenchidos.
- No livro: estrelas (1–5), ♥ favorito, notas e o histórico de leituras com datas de início e fim. Para reler um livro lido, toque em **Reler**: a releitura entra no histórico sem apagar a anterior.
- Lendo um livro, o app estima quantos dias faltam pelo seu ritmo das últimas 3 semanas.
- A barra de baixo tem cinco abas: **Biblioteca**, **Listas**, **Início** (no centro, em destaque: meta semanal de páginas e o que você está lendo), **Progresso** e **Perfil**. O app abre no Início.
- **Progresso** mostra, por ano, a retrospectiva: livros lidos x meta do ano, páginas lidas, melhor semana, nota média, autor mais lido e melhor avaliado, o calendário de leitura e os livros do ano (lendo, quero ler, lidos e abandonados).
- **Listas**: **Favoritos** reúne os livros com ♥, e você cria as suas (TikTok, Clube do livro…). Um livro pode estar em várias listas; ponha e tire pelos chips **Listas** na ficha do livro ou no formulário de livro novo, ou por **Adicionar da biblioteca** dentro da lista. Cada lista pode ser vista pelos amigos (aparece no seu perfil) ou ser só sua (🔒). Na ficha, **Quero ler em** marca o ano em que você pretende ler.
- **Biblioteca** tem busca por título ou autor e filtro por formato (físico, ebook, audiolivro).
- **Perfil**: seu nome, QR code, amigos, empréstimos e, no fim, a sua conta. Adicione amigos por nome, e-mail (busca exata) ou QR code / link de convite. O pedido precisa ser aceito. Os amigos aparecem numa grade de fotos com o primeiro nome; toque para abrir o perfil. Em **Adicionar bio e redes** você escreve uma bio curta (até 120 caracteres, todo mundo no Xilo vê) e põe seus perfis no Instagram, TikTok, X, YouTube, Skoob, Goodreads e um link livre (só amigos veem, como ícones embaixo do nome). Para as redes com @ basta o usuário; o app monta o link e confere cada um antes de mostrar. Amigos veem sua biblioteca, o que você está lendo, o que leu, suas estrelas, seus Favoritos e as listas não privadas. No perfil de um amigo, toque num livro para adicioná-lo à sua biblioteca. Notas pessoais, sessões e metas continuam privadas.
- **Compartilhar nos stories**: o botão de compartilhar da ficha abre uma imagem 1080×1920 do livro, em quatro estilos (Clássico, Cartão, Revista e Card), com capa, título, autor, estrelas, status e o seu nome. A pessoa escolhe o estilo (o app lembra o último) e compartilha pelo menu do celular (Instagram e outros) ou baixa a imagem. Nada importante fica nas faixas que o Instagram cobre (250 px em cima e embaixo). A imagem é desenhada no aparelho (`js/story.js`); as capas vêm de uma cópia no Storage (`covers/{sha1 do link}`, só o servidor grava): `onCatalogCover` copia a capa de cada livro novo do catálogo, `cacheCovers` (HTTP privada, chame com `gcloud auth print-identity-token`) copia as que faltam, e `storyCover` busca e copia na hora quando ainda não há cópia (só hosts de capa conhecidos).
- **Fita na capa**: azul = quero ler, amarela = lendo, verde = lido (abandonado fica sem), na biblioteca e nos stories.
- **Compartilhar livro**: na janela dos stories, **Enviar link do livro** manda um link (`?livro=` + id do catálogo). Quem abre vê a mesma janela de adicionar um livro do catálogo, já preenchida (ou o próprio livro, se já tiver). A prévia do link usa a imagem do app: o site é estático e as prévias de link não rodam JavaScript, então mostrar a capa de cada livro exigiria uma Cloud Function que gere a página do link.
- **Notificações**: o sino no Perfil reúne pedidos de amizade (aceitar ou recusar ali mesmo), pedidos seus que foram aceitos, livros emprestados para você e correções do catálogo esperando aprovação. Um contador vermelho aparece na aba Perfil, no sino e no ícone do app instalado. Com o app fechado, o aviso chega por push, se a pessoa ligar as notificações no aparelho (veja *Notificações push* em [Observações técnicas](#observações-técnicas)).
- **Empréstimo**: na ficha do livro, escolha um amigo (ou "Outra pessoa…" e digite o nome). O amigo vê o livro em "Emprestados para mim". Toque em **Devolvido** quando voltar.
- **Catálogo compartilhado**: cada livro é cadastrado uma vez e fica disponível para todos. A busca procura primeiro no catálogo do Xilo (por ISBN, ou por qualquer palavra do título ou do autor). Se achar, mostra só o catálogo, com o botão **Não é este? Buscar em outras fontes**. Se não achar, busca na hora no Open Library, na BrasilAPI (CBL), no Wikidata (só por ISBN) e no Google Books, e cada resultado mostra de qual fonte veio. Ao escolher um resultado, o formulário é preenchido para você revisar e completar (editora, edição, ano, idioma, ISBN e descrição ficam em **Mais detalhes**) antes de adicionar. Quem cadastra um livro vira dono do registro. Cada pessoa guarda uma cópia dos dados no próprio livro, para abrir sem internet.
- Antes de cadastrar, o app confere se a edição já está no catálogo: o mesmo ISBN (10 ou 13) liga direto ao registro existente; títulos parecidos aparecem como sugestão, e você escolhe usar o existente ou cadastrar outra edição. Livros sem ISBN também podem ser cadastrados.
- A ficha do livro tem **Sobre o livro**: editora, edição, ano, idioma, ISBN, descrição, a fonte dos dados e quem cadastrou. O catálogo guarda também o que veio das fontes no cadastro e o histórico de alterações (subcoleções `imports` e `history` de cada registro, visíveis no console do Firebase).
- Para corrigir título, autor, páginas, capa ou os detalhes da edição, toque em ✎ na ficha do livro. A mudança vale na hora para você. Se você é dono do registro (ou admin), vale para todos; se não, vira uma sugestão que o dono ou um admin aprova em **Perfil > Correções no catálogo**. As correções aprovadas chegam aos outros aparelhos em até um dia.
- Esqueceu de registrar? Ao salvar a página, escolha **Ontem** em vez de **Hoje**.
- Funciona sem internet depois do primeiro acesso: as mudanças ficam no aparelho e são enviadas quando a conexão volta.
- O app segue o idioma do sistema (português, inglês ou espanhol) e abre no Início.
- Os dados ficam na conta Google e aparecem em qualquer aparelho depois de entrar.
- **Bloquear e denunciar**: no perfil de uma pessoa (amigo, ou quem mandou ou recebeu um pedido), **Bloquear** desfaz a amizade, apaga os pedidos entre os dois e impede novos pedidos (`users/{uid}/blocked`, conferido nas regras); **Perfil > Bloqueados** desfaz. **Denunciar** (pessoa, ou "Denunciar capa ou descrição" num livro do catálogo) grava em `reports/{quem}_{tipo}_{alvo}`, uma por pessoa e alvo, que só admins leem: revise no console do Firebase e aja desativando a conta (Authentication) ou corrigindo o livro. As regras de convivência estão em `termos.html`, aceitas na entrada.
- **Versão e novidades**: a versão fica em `js/version.js` (igual à do `package.json`; um teste confere) e aparece na entrada e em **Perfil > Conta**, com link para `novidades.html`. Ao lançar uma versão: suba o número nos dois arquivos, escreva a seção nova em `novidades.html` e crie a tag `release_X.Y.Z`.
- **Importar do Goodreads**: em **Perfil > Configurações > Importar dados** (ou pelo link na biblioteca vazia), uma página ensina a exportar a biblioteca no Goodreads (*My Books > Import and export > Export Library*, que gera o `goodreads_library_export.csv`; a API pública do Goodreads foi fechada) e recebe o arquivo. O CSV é lido no aparelho (`js/books/goodreads.js`) e mostra um resumo antes de importar. Vêm o status (as estantes padrão `read`, `currently-reading` e `to-read`; uma estante exclusiva como `dnf` ou `abandonados` vira Abandonado), as estrelas, as datas de leitura e de quando o livro entrou, as releituras (`Read Count`), o formato (`Binding`), a editora, o ano e o ISBN. A resenha e as notas privadas vão para as Notas do livro (só a pessoa vê). A estante `favorites` vira ♥ e as demais estantes podem virar listas (com o mesmo nome, juntando com listas que já existem). Livros que já estão na biblioteca (mesmo ISBN, mesmo registro ou mesmo título e autor) são pulados, então dá para importar de novo. Depois, em segundo plano e um por vez, o app busca capa, páginas e detalhes pelo ISBN nas fontes externas e liga cada livro ao catálogo; o que faltar continua ao abrir o app (30 por vez).
- **Seus dados (LGPD)**: em **Perfil > Conta**, **Baixar meus dados** gera um arquivo JSON com tudo o que o app guarda de você, e **Excluir minha conta** (digitando EXCLUIR e confirmando o login do Google) apaga biblioteca, leituras, notas, metas, listas, perfil, amizades, pedidos, empréstimos, sugestões e o login. Os livros cadastrados continuam no catálogo, sem nome nem id de quem cadastrou. A política está em `privacidade.html`.

## Estrutura do repositório
```
public/                 Site publicado no Firebase Hosting (só o que está aqui vai para o ar)
  index.html            Página do app (estrutura e metadados)
  css/app.css           Estilos
  js/app.js             Telas, estado e sincronização com o Firebase (configuração no início)
  js/i18n.js            Traduções para inglês e espanhol (a chave é o texto em português)
  privacidade.html      Política de privacidade
  termos.html           Termos de uso (regras de convivência)
  novidades.html        Novidades de cada versão
  .well-known/          assetlinks.json do app Android (TWA)
  sw.js                 Service worker (funcionamento offline)
  push-sw.js            Service worker só das notificações push (escopo /push/)
  manifest.webmanifest  Manifesto do PWA
  js/account.js         Exportação e exclusão de conta
  js/safety.js          Denúncias e bloqueios
  js/version.js         Versão do app (e o aviso de versão nova)
  js/photo.js           Foto de perfil (link aceito, cópia da foto do Google)
  js/cropper.js         Ajustar a foto no círculo (arrastar e zoom)
  js/story.js           Imagem do livro para os stories (quatro estilos, desenhada em canvas)
  js/books/             Busca de livros, catálogo, ISBN, gêneros, listas, importação do Goodreads e provedores externos
  *.png, *.svg, *.ico   Ícones e imagem de compartilhamento
assets/                 Arte-fonte que não é publicada (ex.: og-image.svg)
tests/                  Testes unitários (node --test)
rules-tests/            Testes das regras do Firestore e do Storage (emuladores)
functions/              Cloud Functions: notificações push (pedido de amizade, amizade aceita, empréstimo, correção no catálogo) e capas para os stories (storyCover)
tools/                  Script de povoamento do catálogo (tools/out/ fica fora do Git)
firestore.rules         Regras de segurança do Firestore
storage.rules           Regras de segurança do Storage (fotos de perfil)
firestore.indexes.json  Índices do Firestore
firebase.json           Configuração de Hosting (com os cabeçalhos de segurança), Firestore, Storage e emuladores
```

## Desenvolvimento
Requisitos: Node.js 20 ou mais recente. O Firebase CLI vem nas dependências de desenvolvimento (`npx firebase ...`). Os testes das regras precisam de Java 21 ou mais recente, para os emuladores.

| Comando | O que faz |
|---|---|
| `npm install` | Instala as dependências de desenvolvimento (Firebase CLI, SDKs e o `firebase-admin` do script do catálogo) |
| `npm test` | Roda os testes unitários |
| `npm run test:rules` | Roda os testes das regras do Firestore e do Storage nos emuladores |
| `npm run serve` | Serve `public/` em `http://localhost:5000` |
| `npm run deploy` | Publica o site (Hosting) |
| `npm run deploy:all` | Publica o site, as regras do Firestore e do Storage e os índices |
| `npm run seed -- <comando>` | Script do catálogo (veja [Povoar o catálogo](#povoar-o-catálogo-admin)) |

Os testes também rodam no GitHub Actions a cada push em `main` e `dev` e em cada pull request (`.github/workflows/test.yml`).

**Fluxo de trabalho:** desenvolva na branch `dev`, abra um pull request para `main` e publique depois do merge.

**Cache:** `index.html`, `public/css/` e `public/js/` vêm sempre da rede quando há conexão. Ao criar um arquivo novo nessas pastas, inclua-o na lista `SHELL` de `public/sw.js` para que funcione offline. Ícones e o manifesto ficam em cache: ao trocá-los, mude a versão `V` em `public/sw.js`.

## Configurar um projeto Firebase
Só é preciso para criar um ambiente próprio. As fotos de perfil usam o Storage, que exige o plano Blaze; o resto funciona no plano gratuito (Spark).

### 1. Criar o projeto
1. Acesse https://console.firebase.google.com e clique em **Adicionar projeto**. Pode desativar o Google Analytics.

### 2. Ativar o login com Google
1. **Build > Authentication > Vamos começar**.
2. Aba **Sign-in method > Google > Ativar**. Escolha seu e-mail como e-mail de suporte e salve.

- Para entrar com e-mail e senha: em **Authentication > Sign-in method**, ative **E-mail/senha** e deixe a opção de vincular contas com o mesmo e-mail ligada (padrão). Quem cria conta por e-mail só entra depois de confirmar o e-mail pelo link; as regras do Firestore exigem e-mail confirmado.

### 3. Criar o banco de dados
1. **Build > Firestore Database > Criar banco de dados**.
2. Escolha uma região (por exemplo `southamerica-east1`, São Paulo) e o **modo de produção**.
3. Aba **Regras**: apague o conteúdo, cole o de `firestore.rules` e clique em **Publicar**. Sem isso ninguém consegue salvar. Com isso, cada pessoa só enxerga os próprios dados.

### 3b. Ativar o Storage (fotos de perfil)
1. **Build > Storage > Começar**, no modo de produção. Use a mesma região do Firestore ou uma próxima. A região não muda depois.
2. As regras de `storage.rules` são publicadas pelo `firebase deploy`. O Storage exige o plano Blaze.

### 4. Colar a configuração no app
1. **Configurações do projeto (engrenagem) > Seus apps > ícone web `</>`**. Dê um nome e registre o app (sem Hosting por enquanto).
2. Copie os valores de `firebaseConfig` e substitua a linha `const firebaseConfig={...}` no início de `public/js/app.js` (`apiKey`, `authDomain`, `projectId`, `appId`). Essa chave pode ficar no código. A segurança vem das regras do passo 3.

### 5. Publicar (Firebase Hosting)
No computador, com Node.js instalado, na raiz do repositório:

```
npm install -g firebase-tools
firebase login
firebase use --add      # escolha o seu projeto
firebase deploy
```

O `firebase deploy` publica o site **e** as regras do `firestore.rules`. Sempre que as regras mudarem, publique de novo (ou cole o arquivo em **Firestore > Regras**). Sem as regras atualizadas, a parte de amigos dá erro de permissão.

O endereço será `https://SEU-PROJETO.web.app`. Esse domínio já vem autorizado para o login Google.
Se hospedar em outro lugar (Netlify, Vercel, domínio próprio), adicione o domínio em **Authentication > Settings > Domínios autorizados**.

## Admin do catálogo
Admins aprovam ou alteram qualquer registro do catálogo. Para virar admin:
1. No console do Firebase, abra **Authentication > Users** e copie o seu **User UID**.
2. Em **Firestore Database > Data**, crie a coleção `admins` com um documento cujo ID é esse UID (pode ficar sem campos).
3. Feche e abra o app.

O app não consegue criar nem apagar admins: só o console faz isso.

Registros antigos do catálogo não têm as palavras de busca (busca por autor ou por palavra do meio do título). Cada pessoa preenche as dos registros que criou ao abrir o app; para preencher todas de uma vez, um admin toca em **Perfil > Atualizar busca do catálogo**.

## Povoar o catálogo (admin)
O script `tools/seed.mjs` traz edições brasileiras populares do Open Library (dados em domínio público, CC0). Só entram edições com título, autor, editora, ano, ISBN brasileiro (978-85 ou 978-65) e capa.
1. `npm install` (instala o `firebase-admin`, usado só pelo script).
2. `node tools/seed.mjs buscar --alvo 1500`: gera `tools/out/seed.json` e `tools/out/revisao.html` para revisar. Para tirar um livro, ponha o ISBN em `tools/out/pular.txt`.
   - Outra fonte: `node tools/seed.mjs buscar --fonte em-alta:monthly --obras 1000` pega as obras em alta no Open Library no período (`daily`, `weekly`, `monthly`, `yearly` ou `forever`; o ranking é mundial) e fica com a edição brasileira de cada uma, quando existe.
   - Cada busca nova guarda o `seed.json` anterior como `tools/out/seed-AAAA-MM-DD-HHMM.json`.
3. `node tools/seed.mjs gravar`: mostra quantos são novos. `node tools/seed.mjs gravar --confirmar` grava (com `--lote 500`, no máximo 500 por vez; rode de novo para o próximo lote). Dá para gravar enquanto a busca ainda roda. Nada é sobrescrito: mesmo ISBN é pulado, e o mesmo livro cadastrado à mão sem ISBN é pulado e listado em `tools/out/conflitos.json`.

4. `node tools/seed.mjs generos --confirmar`: completa o gênero dos registros importados que ainda não têm (publique antes as regras, que aceitam o campo `gen`).

Os gêneros são uma lista fixa (`public/js/books/genres.js`), montada a partir dos assuntos dos 1.500 livros mais lidos em português no Open Library; cada livro tem até 3, e dá para corrigir pelo ✎ em **Mais detalhes**.

A gravação usa uma chave de conta de serviço (Configurações do projeto > Contas de serviço > Gerar nova chave), salva na raiz do repositório como `*-firebase-adminsdk-*.json` (ou indicada em `GOOGLE_APPLICATION_CREDENTIALS`). Essa chave dá acesso total ao banco: o `.gitignore` impede que ela vá para o GitHub, e ela fica fora de `public/`, então nunca é publicada. Prefira guardá-la fora de pastas sincronizadas na nuvem. Os registros importados ficam sem dono (cuidados pelos admins), com a fonte e o histórico como qualquer cadastro.

## Observações técnicas
- A busca externa usa o Open Library (sem chave), a BrasilAPI, o Wikidata (dados em domínio público) e o Google Books (chave `GBOOKS_KEY` em `public/js/app.js`, restrita ao site e à Books API). Nem todo livro tem páginas ou capa; dá para editar à mão. O código fica em `public/js/books/`.
- Google Books: pelos termos de uso, as respostas ficam em cache só na memória e por 1 hora, e capas do Google são guardadas só como link.
- Capas enviadas por foto são reduzidas e guardadas no próprio banco, e também vão para o catálogo compartilhado (ficam visíveis para todos). Capas do Open Library são só um link.
- A exclusão de conta usa consultas em grupo nas subcoleções `history` e `imports` do catálogo, que precisam dos índices de `firestore.indexes.json`: publique com `firebase deploy` (ou `--only firestore`), e não só o hosting. Se a pessoa era admin, apague à mão o documento `admins/{uid}` no console.
- **Fotos de perfil:** ficam no Storage, em `avatars/{uid}/foto.jpg`, um arquivo por pessoa. Quem entra pelo Google ganha uma cópia da foto do Google no primeiro acesso, feita pelo próprio navegador; depois disso a foto só muda em *Editar perfil*. O app recorta a foto quadrada, reduz para 512 px em JPEG (o que tira os dados de localização) e guarda o link com token no perfil. Excluir a conta apaga o arquivo.
- **Cabeçalhos de segurança** (`firebase.json`): CSP, X-Frame-Options, Referrer-Policy, Permissions-Policy (só a câmera, para o leitor de código de barras) e nosniff. Ao usar um serviço externo novo (API, CDN, fonte), inclua o domínio na CSP; senão o navegador bloqueia. Não use atributos `onclick`/`onerror` no HTML: a CSP bloqueia.
- **Notificações push:** cada pessoa liga por aparelho em *Configurações › Notificações neste aparelho*. O token fica em `users/{uid}/devices/{id}`. As funções de `functions/` (região us-central1, junto do Firestore) mandam o push quando chega um pedido de amizade, uma amizade é aceita, um amigo registra um empréstimo ou alguém sugere uma correção num livro que você cadastrou. O toque abre o sino (`?notif=1`). Tokens que não valem mais são apagados no envio. A chave pública do push na web (VAPID) fica em `VAPID`, no `app.js`; ela vem do console: *Configurações do projeto › Cloud Messaging › Certificados push da Web*. No iPhone, o push só funciona com o app instalado na tela de início (iOS 16.4 ou mais recente).
- **Aviso de versão nova:** o app confere `js/version.js` ao abrir e quando volta para a tela; se a versão publicada for mais nova, oferece atualizar. Por isso, toda versão nova precisa subir o número em `js/version.js`.
- Os dados são carregados ao entrar. Se editar em dois aparelhos ao mesmo tempo, recarregue a página para ver as mudanças.

## Licença
Todos os direitos reservados. O código está visível para consulta, mas não pode ser copiado, modificado nem reutilizado sem autorização. Veja [LICENSE](LICENSE).
