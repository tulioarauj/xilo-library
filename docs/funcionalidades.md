# Funcionalidades

O que o Xilo Lib faz, do ponto de vista de quem usa. Para o funcionamento por dentro, veja [catalogo.md](catalogo.md), [dados.md](dados.md) e [functions.md](functions.md).

## Navegação

A barra de baixo tem cinco abas: **Biblioteca**, **Listas**, **Início** (no centro, em destaque), **Progresso** e **Perfil**. O app abre no Início. Cada janela aberta (ficha, edição, amigo, câmera) ganha uma entrada no histórico do navegador: "voltar" fecha a de cima. Arrastar a janela para baixo ou tocar fora dela também fecha, e no computador o Esc fecha.

## Entrar

- Login com Google ou com e-mail e senha. Conta por e-mail só entra depois de confirmar o e-mail pelo link.
- Na entrada, a pessoa aceita os Termos de uso (`termos.html`), exigência da Play Store para apps com conteúdo de usuários.

## Biblioteca e livros

- **Adicionar livro:** pelo + da Biblioteca, digitando título, autor ou ISBN, ou escaneando o código de barras com a câmera (exige HTTPS).
  - A busca procura primeiro no catálogo do Xilo. Se achar, mostra o botão **Não é este? Buscar em outras fontes**.
  - Se não achar, busca no Open Library, na BrasilAPI (CBL), no Wikidata (só ISBN) e no Google Books. Cada resultado diz de qual fonte veio.
  - O formulário vem preenchido para revisar. Editora, edição, ano, idioma, ISBN e descrição ficam em **Mais detalhes**.
  - O status (quero ler, lendo ou lido) não vem marcado: o botão de adicionar só liga depois da escolha.
- **Antes de cadastrar,** o app confere se a edição já está no catálogo: o mesmo ISBN liga direto, e títulos parecidos aparecem como sugestão.
- **Na ficha do livro:**
  - estrelas (1–5), ♥ favorito, notas pessoais e formatos (físico, ebook, audiolivro);
  - histórico de leituras com datas de início e fim. **Reler** registra uma nova leitura sem apagar a anterior;
  - **Sobre o livro:** editora, edição, ano, idioma, ISBN, descrição, fonte dos dados e quem cadastrou.
- **Status:** quero ler, lendo, lido ou abandonado. Na biblioteca e nos stories, uma fita na capa mostra o status: azul = quero ler, amarela = lendo, verde = lido. Abandonado fica sem fita.
- **Marcar como lido:** com alguma página já registrada, as que faltavam contam como lidas hoje. Sem nenhuma página registrada (ou ao adicionar um livro já lido), nada entra nas páginas do dia, porque a leitura pode ser antiga.
- **Registrar páginas:** **Ontem** registra uma leitura esquecida. Lendo um livro, o app estima quantos dias faltam pelo ritmo das últimas 3 semanas.
- **Corrigir dados (✎):** a mudança vale na hora para a pessoa.
  - Se ela é dona do registro ou admin, vale na hora para todos que têm o livro.
  - Se não, vira sugestão para a dona ou um admin aprovar.
  - Pôr o ISBN de outra edição leva o livro para o registro dessa edição.
- **Busca da Biblioteca:** por título ou autor. Também mostra livros do catálogo que a pessoa ainda não tem, para adicionar com um toque.
- **Status e filtros da Biblioteca:** abaixo da busca, atalhos por status com a contagem (Todos, Lendo, Quero ler, Lidos, Abandonados). O botão ao lado da busca abre "Filtros e ordem": ordenar por recentes, título, autor ou nota; marcar autores (os mais frequentes, com busca); formato; só os emprestados. Os filtros ligados aparecem como etiquetas acima da grade (× tira o filtro) e como número no botão. A ordem escolhida fica salva no aparelho.
- **Capas:** livros sem capa tentam a capa pela Amazon (pelo ISBN) e pela busca por título e autor, 30 por vez ao abrir o app.

## Início e Progresso

- **Início:**
  - saudação com o primeiro nome e a foto, que leva ao Perfil;
  - cartão da semana: anel animado com as páginas contra a meta, o que falta até domingo (ou quanto passou da meta), a meta de hoje, a sequência de dias e uma bolinha por dia com as páginas lidas. O botão "Meta ✎" abre a janela da meta (número ou atalhos de 100 a 700);
  - lendo agora: até 3 livros, com página e porcentagem (a previsão no seu ritmo aparece na janela do + pág. e na ficha, que abre ao tocar no livro); "Ver todos" leva à Biblioteca. Sem livro em leitura, um botão leva ao Quero ler;
  - **+ pág.:** registra a leitura sem abrir a ficha. A pessoa diz em que página está (com −, +, atalhos +5 a +50 ou digitando), escolhe hoje ou ontem e salva; voltar a página desconta das sessões. "Terminei o livro" marca como lido e conta as páginas que faltavam;
  - semanas anteriores: as últimas 6 semanas, com a data de cada uma.
- **Progresso**, por ano:
  - livros lidos contra a meta do ano, páginas lidas, melhor semana e nota média;
  - autor mais lido e autor mais bem avaliado;
  - calendário de leitura, no estilo do GitHub;
  - ritmo da meta e livros do ano (lendo, quero ler, lidos e abandonados).
- **Quero ler em:** na ficha, marca o ano em que a pessoa pretende ler.

## Listas

- **Favoritos** reúne os livros com ♥. A pessoa cria as próprias listas (TikTok, Clube do livro…).
- Um livro pode estar em várias listas. Ele entra e sai pelos chips **Listas** na ficha, no formulário de livro novo ou por **Adicionar livros** dentro da lista.
- Cada lista é visível para amigos ou só da pessoa (🔒).
- Dentro da lista, os livros aparecem em grade (capas) ou em lista (com a nota); a escolha fica no aparelho. O ✎ ao lado do nome abre **Editar lista** (nome, quem vê e **Apagar lista**, que não apaga os livros).

## Amigos

- **Adicionar amigos:** por nome, por e-mail (busca exata, sem expor e-mails), por QR code ou por link de convite. O pedido precisa ser aceito.
- Os amigos aparecem numa grade de fotos. O perfil de um amigo mostra:
  - a biblioteca, o que está lendo e o que leu, com as estrelas;
  - os Favoritos e as listas não privadas;
  - a bio e as redes.
- Tocar num livro do amigo adiciona o livro à própria biblioteca.
- **Ficam privados:** notas pessoais, sessões e metas.
- **Bio e redes:** a bio curta (até 120 caracteres) todo mundo no Xilo vê. Os perfis no Instagram, TikTok, X, YouTube, Skoob, Goodreads e um link livre só os amigos veem. O app monta e confere cada link antes de mostrar.
- **Empréstimo:** na ficha, escolha um amigo ou "Outra pessoa…". O amigo vê o livro em "Emprestados para mim". **Devolvido** encerra o empréstimo.
- **Bloquear e denunciar:**
  - **Bloquear** desfaz a amizade, apaga os pedidos e impede novos. **Perfil › Bloqueados** desfaz o bloqueio.
  - **Denunciar** vale para uma pessoa, ou para a capa ou a descrição de um livro. Só admins veem as denúncias.

## Notificações

- O sino no Perfil reúne pedidos de amizade (aceitar ou recusar ali), pedidos aceitos, livros emprestados para a pessoa e correções do catálogo esperando aprovação.
- Um contador vermelho aparece na aba Perfil, no sino e no ícone do app instalado.
- **Push:** com o app fechado, o aviso chega se a pessoa ligar as notificações naquele aparelho (Configurações › Notificações neste aparelho). No iPhone, só com o app instalado na tela de início (iOS 16.4+). O toque abre o sino.

## Compartilhar

- **Stories:** o botão de compartilhar da ficha gera uma imagem 1080×1920 em quatro estilos (Clássico, Cartão, Revista e Card), com capa, título, autor, estrelas, status e o nome da pessoa. Nada importante fica nas faixas que o Instagram cobre. A imagem é desenhada no aparelho.
- **Link do livro:** **Enviar link do livro** manda `?livro=` + id do catálogo. Quem abre vê o livro pronto para adicionar, ou o próprio livro, se já tiver.

## Importar do Goodreads

- Em **Perfil › Configurações › Importar dados**, uma página ensina a exportar o CSV no Goodreads e recebe o arquivo, que é lido no aparelho. A API pública do Goodreads foi fechada.
- **O que vem do Goodreads:**
  - status, estrelas, datas, releituras, formato, editora, ano e ISBN;
  - a resenha e as notas privadas vão para as notas do livro;
  - a estante `favorites` vira ♥, e as outras estantes podem virar listas.
- Livros que já estão na biblioteca são pulados, então dá para importar de novo.
- Depois da importação, em segundo plano, o app busca capa e detalhes de cada livro e os liga ao catálogo. Os admins recebem push de cada importação.

## Seus dados (LGPD)

- **Perfil › Conta › Baixar meus dados** gera um JSON com tudo o que o app guarda da pessoa.
- **Excluir minha conta** (digitando EXCLUIR e confirmando o login) apaga tudo e o login. Os livros cadastrados continuam no catálogo, sem nome nem id de quem cadastrou. A política está em `privacidade.html`.

## Para admins

- **Configurações › Admin** abre o **Painel admin**, com:
  - **visão geral:** pessoas cadastradas, novas e ativas; catálogo; livros sem capa ou sem ISBN; fora do catálogo; importações; denúncias e correções;
  - **pessoas:** e-mail, cadastro, último acesso e número de livros;
  - **livros:** sem capa, sem ISBN e busca no catálogo. A ficha do registro permite editar ou apagar um registro que ninguém tem;
  - **denúncias, importações do Goodreads e ferramentas:** atualizar a busca do catálogo, catálogo sem capa e ligar livros fora do catálogo.
- **Correções no catálogo:** aprovar ou recusar sugestões de qualquer registro.
- Para virar admin, crie no console do Firebase o documento `admins/{seu uid}`. O app não cria nem apaga admins.

## Versão e novidades

A versão aparece na entrada e em **Perfil › Conta**, com link para `novidades.html`. Ao abrir o app e ao voltar para ele, uma faixa no topo avisa quando há versão nova, com **Atualizar** e **O que mudou**.
