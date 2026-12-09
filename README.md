# Xilo Lib (Firebase + Google)

Arquivos: `index.html` (o app), `firestore.rules` (segurança do banco) e `firebase.json` (hospedagem). Mantenha os três na mesma pasta. O plano gratuito (Spark) do Firebase é suficiente.

## 1. Criar o projeto
1. Acesse https://console.firebase.google.com e clique em **Adicionar projeto**. Pode desativar o Google Analytics.

## 2. Ativar o login com Google
1. **Build > Authentication > Vamos começar**.
2. Aba **Sign-in method > Google > Ativar**. Escolha seu e-mail como e-mail de suporte e salve.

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
- **Listas** mostra, por ano, a retrospectiva: livros lidos x meta do ano, páginas lidas, melhor semana, nota média, autor mais lido e melhor avaliado.
- **Biblioteca** tem busca por título ou autor e filtro por formato (físico, ebook, audiolivro).
- **Amigos**: adicione por nome, e-mail (busca exata) ou QR code / link de convite. O pedido precisa ser aceito. Amigos veem sua biblioteca, o que você está lendo, o que leu e suas estrelas. Notas pessoais, sessões e metas continuam privadas.
- **Empréstimo**: na ficha do livro, escolha um amigo (ou "Outra pessoa…" e digite o nome). O amigo vê o livro em "Emprestados para mim". Toque em **Devolvido** quando voltar.
- Para corrigir título, autor, páginas ou capa, toque em ✎ na ficha do livro.
- Esqueceu de registrar? Ao salvar a página, escolha **Ontem** em vez de **Hoje**.
- Funciona sem internet depois do primeiro acesso: as mudanças ficam no aparelho e são enviadas quando a conexão volta.
- O app segue o idioma do sistema (português, inglês ou espanhol) e abre na Biblioteca.
- Os dados ficam na conta Google e aparecem em qualquer aparelho depois de entrar.

## Observações
- A busca usa o Open Library (sem chave), priorizando edições no idioma do sistema, mas nem todo livro em português tem páginas ou capa. Dá para editar à mão.
- Capas enviadas por foto são reduzidas e guardadas no próprio banco. Capas do Open Library são só um link.
- Os dados são carregados ao entrar. Se editar em dois aparelhos ao mesmo tempo, recarregue a página para ver as mudanças.
