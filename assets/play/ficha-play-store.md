# Xilo Lib na Google Play

Textos da ficha da loja e respostas dos formulários do Play Console, conferidos com o que o app faz (versão 1.7.0). Ao mudar o que o app coleta ou envia, atualize o Data safety aqui e no Play Console.

- Pacote: `app.web.xilo_library` (app Android TWA, gerado no PWABuilder)
- Imagens: ícone `public/icon-maskable-512.png` (quadrado, sem cantos: a Play arredonda) e feature graphic `assets/play/feature-graphic.png` (fonte: `feature-graphic.html`)

## Ficha principal da loja (pt-BR)

**Nome do app** (até 30 caracteres)
```
Xilo Lib: leituras e livros
```

**Descrição curta** (até 80 caracteres)
```
Acompanhe suas leituras, organize sua biblioteca e troque livros com amigos.
```

**Descrição completa** (até 4000 caracteres)
```
O Xilo Lib é o seu diário de leitura: acompanhe o que está lendo, monte a sua biblioteca e veja o que os seus amigos andam lendo.

📚 SUA BIBLIOTECA
• Adicione livros buscando por título, autor ou ISBN, ou escaneie o código de barras com a câmera.
• Marque como Quero ler, Lendo, Lido ou Abandonado, e diga se o livro é físico, ebook ou audiolivro.
• Dê estrelas, marque favoritos, escreva notas e guarde o histórico de cada leitura, inclusive releituras.
• Busque e filtre a biblioteca por status, formato, título ou autor.

📈 METAS E PROGRESSO
• Defina uma meta semanal de páginas e uma meta de livros no ano.
• Registre a página em que parou e veja quantos dias faltam para terminar no seu ritmo.
• Acompanhe sequências de dias lendo, o calendário de leitura e a retrospectiva do ano: livros lidos, páginas, melhor semana, autor mais lido e muito mais.

📝 LISTAS
• Crie listas como "Clube do livro" ou "Indicações do TikTok", visíveis para os amigos ou só para você.

👥 AMIGOS
• Adicione amigos por nome, e-mail, QR code ou link de convite.
• Veja a biblioteca e as listas dos amigos e adicione os livros deles à sua.
• Registre empréstimos e saiba quem está com cada livro.
• Compartilhe um livro com um link ou nos stories do Instagram, com quatro estilos de imagem.
• Receba notificações de pedidos de amizade, amizades aceitas e empréstimos.
• Monte seu perfil com bio e links para Instagram, TikTok, X, YouTube, Skoob e Goodreads.

🌎 CATÁLOGO COMPARTILHADO
Cada livro é cadastrado uma vez e fica disponível para todos, com dados de fontes abertas como Open Library e Google Books. Viu algo errado? Sugira uma correção.

🔒 SEUS DADOS
• Sem anúncios e sem venda de dados.
• Funciona sem internet: suas mudanças são enviadas quando a conexão volta.
• Baixe todos os seus dados ou exclua a conta quando quiser, direto no app.
• Bloqueie e denuncie pessoas ou conteúdos impróprios.

Disponível em português, inglês e espanhol.
```

**Categoria:** Livros e referências
**Tags sugeridas:** Leitura, Livros, Rede social (escolha as que o Play Console oferecer)
**E-mail de contato:** `tulioaraujo.dev@gmail.com` (público na loja)
**Site:** `https://xilo-library.web.app`
**Política de privacidade:** `https://xilo-library.web.app/privacidade.html`

**Screenshots** (pelo menos 2; recomendado 4 a 8, em pé, do celular): Início (meta da semana), Biblioteca, ficha de um livro, Progresso, Perfil com amigos, a imagem dos stories. Use uma conta com livros e capas; evite mostrar e-mails de outras pessoas.

## Conteúdo do app (Política do app)

### Acesso ao app
"Todas ou algumas funcionalidades estão restritas" → é preciso entrar. Dê ao revisor uma **conta de teste com e-mail e senha** (o login com Google não serve para o revisor), já com o e-mail confirmado e alguns livros:
- Instruções: "Na tela inicial, toque em Entrar com e-mail e use a conta abaixo."

### Anúncios
Não, o app não contém anúncios.

### Classificação de conteúdo (questionário IARC)
- Categoria: **Todos os outros tipos de apps** (não é jogo).
- Violência, sexo, linguagem imprópria, drogas, jogos de azar, conteúdo de terror: **Não**.
- Os usuários podem interagir ou trocar conteúdo: **Sim** (perfis, amizades, bio, catálogo compartilhado).
- Compartilha a localização do usuário com outros usuários: **Não**.
- Compras digitais: **Não**.
- Resultado esperado: classificação livre ou baixa, com o aviso "Usuários interagem".

### Público-alvo
- Faixas etárias: **13 a 15, 16 a 17 e 18 ou mais** (não incluir menores de 13: o app tem interação entre usuários e não segue a política de Famílias).
- O app não é destinado a crianças e não atrai crianças sem querer.

### Exclusão de conta
- O app permite criar conta: **Sim**.
- Link para pedir a exclusão: `https://xilo-library.web.app/privacidade.html#excluir-conta`
- Exclusão de dados sem excluir a conta: não é oferecida à parte (excluir a conta apaga os dados).

### Outros
App de notícias: Não. App governamental: Não. Recursos financeiros: Não. Saúde: Não. COVID-19: Não.

## Segurança dos dados (Data safety)

### Visão geral
- O app coleta ou compartilha algum dos tipos de dados exigidos: **Sim**.
- Todos os dados coletados são criptografados em trânsito: **Sim** (HTTPS / Firebase).
- Forma de pedir a exclusão: **Sim**, no app (Perfil › Configurações › Excluir minha conta) e pelo link acima.
- O app não usa SDK de anúncios, analytics nem relatório de falhas.

### Tipos de dados coletados
Todos: coletados (não compartilhados com terceiros), não processados só temporariamente, usados para **Funcionalidade do app** e, quando indicado, **Gerenciamento da conta**. Nenhum é usado para publicidade, marketing, analytics ou prevenção de fraude.

| Categoria do Play | Tipo | Obrigatório? | Finalidade | Onde no app |
|---|---|---|---|---|
| Informações pessoais | Nome | Obrigatório | Funcionalidade, Gerenciamento da conta | Perfil, busca de amigos |
| Informações pessoais | Endereço de e-mail | Obrigatório | Gerenciamento da conta | Login; no perfil público fica só um hash, para a busca exata |
| Informações pessoais | IDs do usuário | Obrigatório | Funcionalidade, Gerenciamento da conta | ID da conta (Firebase) |
| Fotos e vídeos | Fotos | Opcional | Funcionalidade | Foto de perfil (guardada no Firebase Storage) e foto de capa enviada ao cadastrar ou editar um livro |
| Dispositivo ou outros IDs | Dispositivo ou outros IDs | Opcional | Funcionalidade | Token de push do aparelho (Firebase Cloud Messaging), só quando a pessoa liga as notificações, com o nome do sistema (Android, iPhone…) |
| Atividade no app | Interações com o app | Obrigatório | Funcionalidade | Status, páginas, sessões de leitura, metas, empréstimos |
| Atividade no app | Outro conteúdo gerado pelo usuário | Opcional | Funcionalidade | Notas, estrelas, listas, bio, redes, livros do catálogo, denúncias |

Não coletados: localização, contatos, mensagens, dados financeiros, saúde, áudio, arquivos, calendário, histórico de navegação.

Observações:
- A câmera (código de barras e QR code) é lida no próprio aparelho; as imagens não são enviadas.
- A foto do perfil fica no Firebase Storage (`avatars/{uid}/foto.jpg`): quem entra pelo Google ganha uma cópia da foto do Google no primeiro acesso, e a pessoa pode trocar ou remover a foto no perfil.
- **Notificações push:** o token do aparelho fica em `users/{uid}/devices` e as Cloud Functions mandam o aviso pelo Firebase Cloud Messaging (Google, como provedor do serviço, o que a Play não conta como compartilhamento). Ao desligar as notificações ou excluir a conta, o token é apagado.
- **Stories:** a imagem é desenhada no próprio aparelho. A function `storyCover` recebe só o link da capa do livro, sem dados da pessoa. A imagem só sai do aparelho quando a pessoa escolhe compartilhar pelo menu do sistema ou baixar, o que é ação do usuário e não conta como compartilhamento.
- **Buscas de livros:** o texto buscado ou o ISBN vai direto do aparelho para Open Library, BrasilAPI, Wikidata e Google Books, sem nome, e-mail nem ID. Pela definição da Play, dados enviados por ação do usuário que ele espera que sejam enviados (uma busca) não contam como compartilhamento; por isso não estão declarados como compartilhados. Se preferir ser mais conservador, declare "Atividade no app › Histórico de pesquisa no app" como compartilhado, para Funcionalidade do app.
