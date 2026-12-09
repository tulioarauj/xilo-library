# Xilo Lib (Firebase + Google)

Arquivos: `index.html` (o app), `firestore.rules` (segurança do banco) e `firebase.json` (hospedagem). Mantenha os três na mesma pasta. O plano gratuito (Spark) do Firebase é suficiente.

## 1. Criar o projeto
1. Acesse https://console.firebase.google.com e clique em **Adicionar projeto**. Pode desativar o Google Analytics.

## 2. Ativar o login com Google
1. **Build > Authentication > Vamos começar**.
2. Aba **Sign-in method > Google > Ativar**. Escolha seu e-mail como e-mail de suporte e salve.

- Para entrar com e-mail e senha: em **Authentication > Sign-in method**, ative **E-mail/senha** e deixe a opção de vincular contas com o mesmo e-mail ligada (padrão). Quem cria conta por e-mail só entra depois de confirmar o e-mail pelo link; as regras do Firestore exigem e-mail confirmado.

## 3. Criar o banco de dados
1. **Build > Firestore Database > Criar banco de dados**.
2. Escolha uma região (por exemplo `southamerica-east1`, São Paulo) e o **modo de produção**.
3. Aba **Regras**: apague o conteúdo, cole o de `firestore.rules` e clique em **Publicar**. Sem isso ninguém consegue salvar. Com isso, cada pessoa só enxerga os próprios dados.

## 3b. Colar a configuração no app
1. **Configurações do projeto (engrenagem) > Seus apps > ícone web `</>`**. Dê um nome e registre o app (sem Hosting por enquanto).
2. Copie os valores de `firebaseConfig` e substitua a linha `const firebaseConfig={...}` no início do script do `index.html` (`apiKey`, `authDomain`, `projectId`, `appId`). Essa chave pode ficar no código. A segurança vem das regras do passo 3.

## 4. Publicar (Firebase Hosting)
No computador, com Node.js instalado, dentro da pasta dos arquivos:

```
npm install -g firebase-tools
firebase login
firebase use --add      # escolha o seu projeto
firebase deploy
```

O `firebase deploy` publica o site **e** as regras do `firestore.rules`. Sempre que as regras mudarem, publique de novo (ou cole o arquivo em **Firestore > Regras**). Sem as regras atualizadas, a parte de amigos dá erro de permissão.

O endereço será `https://SEU-PROJETO.web.app`. Esse domínio já vem autorizado para o login Google.
Se hospedar em outro lugar (Netlify, Vercel, domínio próprio), adicione o domínio em **Authentication > Settings > Domínios autorizados**.

## Como usar
- **+ > Buscar livro**: digite o título, o autor ou o ISBN, ou toque em 📷 para escanear o código de barras (a câmera exige o site em HTTPS, como no Firebase Hosting), escolha o resultado e título, autor, páginas e capa são preenchidos.
- No livro: estrelas (1–5), ♥ favorito, notas e o histórico de leituras com datas de início e fim. Para reler um livro lido, toque em **Reler**: a releitura entra no histórico sem apagar a anterior.
- Lendo um livro, o app estima quantos dias faltam pelo seu ritmo das últimas 3 semanas.
- A barra de baixo tem cinco abas: **Biblioteca**, **Listas**, **Início** (no centro, em destaque: meta semanal de páginas e o que você está lendo), **Progresso** e **Perfil**. O app abre no Início.
- **Progresso** mostra, por ano, a retrospectiva: livros lidos x meta do ano, páginas lidas, melhor semana, nota média, autor mais lido e melhor avaliado, o calendário de leitura e os livros do ano (lendo, quero ler, lidos e abandonados).
- **Listas**: **Favoritos** reúne os livros com ♥, e você cria as suas (TikTok, Clube do livro…). Um livro pode estar em várias listas; ponha e tire pelos chips **Listas** na ficha do livro ou no formulário de livro novo, ou por **Adicionar da biblioteca** dentro da lista. Cada lista pode ser vista pelos amigos (aparece no seu perfil) ou ser só sua (🔒). Na ficha, **Quero ler em** marca o ano em que você pretende ler.
- **Biblioteca** tem busca por título ou autor e filtro por formato (físico, ebook, audiolivro).
- **Perfil**: seu nome, QR code, amigos, empréstimos e, no fim, a sua conta. Adicione amigos por nome, e-mail (busca exata) ou QR code / link de convite. O pedido precisa ser aceito. Amigos veem sua biblioteca, o que você está lendo, o que leu, suas estrelas, seus Favoritos e as listas não privadas. No perfil de um amigo, toque num livro para adicioná-lo à sua biblioteca. Notas pessoais, sessões e metas continuam privadas.
- **Empréstimo**: na ficha do livro, escolha um amigo (ou "Outra pessoa…" e digite o nome). O amigo vê o livro em "Emprestados para mim". Toque em **Devolvido** quando voltar.
- **Catálogo compartilhado**: cada livro é cadastrado uma vez e fica disponível para todos. A busca procura primeiro no catálogo do Xilo (por ISBN, ou por qualquer palavra do título ou do autor). Se achar, mostra só o catálogo, com o botão **Não é este? Buscar em outras fontes**. Se não achar, busca na hora no Open Library, na BrasilAPI (CBL), no Wikidata (só por ISBN) e no Google Books, e cada resultado mostra de qual fonte veio. Ao escolher um resultado, o formulário é preenchido para você revisar e completar (editora, edição, ano, idioma, ISBN e descrição ficam em **Mais detalhes**) antes de adicionar. Quem cadastra um livro vira dono do registro. Cada pessoa guarda uma cópia dos dados no próprio livro, para abrir sem internet.
- Antes de cadastrar, o app confere se a edição já está no catálogo: o mesmo ISBN (10 ou 13) liga direto ao registro existente; títulos parecidos aparecem como sugestão, e você escolhe usar o existente ou cadastrar outra edição. Livros sem ISBN também podem ser cadastrados.
- A ficha do livro tem **Sobre o livro**: editora, edição, ano, idioma, ISBN, descrição, a fonte dos dados e quem cadastrou. O catálogo guarda também o que veio das fontes no cadastro e o histórico de alterações (subcoleções `imports` e `history` de cada registro, visíveis no console do Firebase).
- Para corrigir título, autor, páginas, capa ou os detalhes da edição, toque em ✎ na ficha do livro. A mudança vale na hora para você. Se você é dono do registro (ou admin), vale para todos; se não, vira uma sugestão que o dono ou um admin aprova em **Perfil > Correções no catálogo**. As correções aprovadas chegam aos outros aparelhos em até um dia.
- Esqueceu de registrar? Ao salvar a página, escolha **Ontem** em vez de **Hoje**.
- Funciona sem internet depois do primeiro acesso: as mudanças ficam no aparelho e são enviadas quando a conexão volta.
- O app segue o idioma do sistema (português, inglês ou espanhol) e abre no Início.
- Os dados ficam na conta Google e aparecem em qualquer aparelho depois de entrar.
- **Seus dados (LGPD)**: em **Perfil > Conta**, **Baixar meus dados** gera um arquivo JSON com tudo o que o app guarda de você, e **Excluir minha conta** (digitando EXCLUIR e confirmando o login do Google) apaga biblioteca, leituras, notas, metas, listas, perfil, amizades, pedidos, empréstimos, sugestões e o login. Os livros cadastrados continuam no catálogo, sem nome nem id de quem cadastrou. A política está em `privacidade.html`.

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
3. `node tools/seed.mjs gravar`: mostra quantos são novos. `node tools/seed.mjs gravar --confirmar` grava (com `--lote 500`, no máximo 500 por vez; rode de novo para o próximo lote). Dá para gravar enquanto a busca ainda roda. Nada é sobrescrito: mesmo ISBN é pulado, e o mesmo livro cadastrado à mão sem ISBN é pulado e listado em `tools/out/conflitos.json`.

4. `node tools/seed.mjs generos --confirmar`: completa o gênero dos registros importados que ainda não têm (publique antes as regras, que aceitam o campo `gen`).

Os gêneros são uma lista fixa (`js/books/genres.js`), montada a partir dos assuntos dos 1.500 livros mais lidos em português no Open Library; cada livro tem até 3, e dá para corrigir pelo ✎ em **Mais detalhes**.

A gravação usa uma chave de conta de serviço (Configurações do projeto > Contas de serviço > Gerar nova chave), salva na pasta do projeto como `*-firebase-adminsdk-*.json`. Essa chave dá acesso total ao banco: o `.gitignore` e o `firebase.json` impedem que ela vá para o GitHub ou para o site. Os registros importados ficam sem dono (cuidados pelos admins), com a fonte e o histórico como qualquer cadastro.

## Observações
- A busca externa usa o Open Library (sem chave), a BrasilAPI, o Wikidata (dados em domínio público) e o Google Books (chave `GBOOKS_KEY` no `index.html`, restrita ao site e à Books API). Nem todo livro tem páginas ou capa; dá para editar à mão. O código fica em `js/books/` e os testes rodam com `npm test` (Node 18+, sem dependências).
- Google Books: pelos termos de uso, as respostas ficam em cache só na memória e por 1 hora, e capas do Google são guardadas só como link.
- Capas enviadas por foto são reduzidas e guardadas no próprio banco, e também vão para o catálogo compartilhado (ficam visíveis para todos). Capas do Open Library são só um link.
- A exclusão de conta usa consultas em grupo nas subcoleções `history` e `imports` do catálogo, que precisam dos índices de `firestore.indexes.json`: publique com `firebase deploy` (ou `--only firestore`), e não só o hosting. Se a pessoa era admin, apague à mão o documento `admins/{uid}` no console.
- Os dados são carregados ao entrar. Se editar em dois aparelhos ao mesmo tempo, recarregue a página para ver as mudanças.
