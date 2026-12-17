# Cloud Functions

O código fica em `functions/`, com entrada em `functions/index.js`. Todas rodam em `us-central1`, junto do Firestore, com `maxInstances: 5` para limitar o custo de um bug ou abuso. A lógica pura fica em módulos testados em `tests/`:

| Módulo | Conteúdo |
|---|---|
| `notify.js` | Texto e destino de cada push |
| `friends.js` | `mutualFriends`: amizade a partir de dois pedidos cruzados |
| `cover.js` | Capas para os stories: hosts aceitos, caminho no Storage, download com limite de tamanho |
| `shared/` | Cópia gerada de módulos de `public/js/books` (`isbn.js`, `text.js`, `duplicates.js`, `catalogSync.js`). Não edite: mude o original e rode `npm run sync:shared` (o deploy das Functions também roda). Um teste falha se a cópia estiver velha |
| `catalogLink.js` | Ligar ao catálogo as cópias que ficaram fora dele |
| `admin.js` | Números e listas do painel admin |

## Notificações push

Os avisos ficam no sino do app; o push só chama atenção para eles. Cada pessoa liga o push por aparelho, e o token fica em `users/{uid}/devices/{id}`. Tokens que não valem mais são apagados no envio.

| Function | Gatilho | Para quem |
|---|---|---|
| `onRequestCreate` | `requests/{rid}` criado | Quem recebeu o pedido de amizade. Se já existe o pedido no sentido contrário (as duas pessoas pediram quase ao mesmo tempo), aceita pelas duas numa transação, sem push de pedido: cada uma recebe o de pedido aceito (`onFriendCreate`) |
| `onFriendCreate` | `users/{uid}/friends/{fid}` criado | Quem fez o pedido aceito |
| `onLoanCreate` | `loans/{lid}` criado | O amigo que pegou o livro |
| `onEditWrite` | `catEdits/{eid}` gravado | A dona do registro, quando chega uma sugestão |
| `onImportLog` | `importLog/{id}` criado | Todos os admins |

## Catálogo

| Function | Tipo | O que faz |
|---|---|---|
| `onCatalogUpdate` | `catalog/{id}` gravado | Se a versão subiu, atualiza todas as cópias ligadas ao registro (`copyPatch`) |
| `syncAllCopies` | HTTP privada | Acerto geral das cópias. `?force=1` confere também as que já estão na versão. Devolve `{copies, records, missing, changed}` |
| `linkCopies` | Callable, só admin | Liga ao catálogo as cópias de todas as bibliotecas que ficaram sem `cid`: usa o registro existente ou cria um em nome da dona da cópia |

## Capas para os stories

| Function | Tipo | O que faz |
|---|---|---|
| `onCatalogCover` | `catalog/{id}` gravado | Capa nova ou trocada: guarda a cópia em `covers/{sha1}` |
| `cacheCovers` | HTTP privada | Copia as capas do catálogo que ainda não têm cópia |
| `storyCover` | Callable, logado | Devolve a capa (base64); se ainda não há cópia, busca e guarda. Só hosts de capa conhecidos |

## Painel admin

| Function | Tipo | O que faz |
|---|---|---|
| `adminData` | Callable, só admin | `op: 'overview'`: números, pessoas, registros sem capa e sem ISBN. Cada parte é lida separadamente: se uma falhar, o painel mostra o resto e diz o que faltou (`warn`). `op: 'copies'`: quantas cópias usam um registro |

As callables de admin conferem `admins/{uid}` no servidor antes de ler qualquer coisa. As regras do Firestore continuam sem deixar ninguém ler os dados dos outros.

## Chamar uma função HTTP privada

As funções `syncAllCopies` e `cacheCovers` só aceitam quem tem acesso ao projeto no Google Cloud:

```sh
curl -H "Authorization: Bearer $(gcloud auth print-identity-token)" \
  "https://syncallcopies-aqtx4qj7xq-uc.a.run.app?force=1"
```

O endereço de cada uma aparece em `gcloud functions describe <nome> --region us-central1 --project xilo-library`.

## Publicar

As Functions saem pelo workflow **Deploy do site**, com os nomes no campo `functions` (ver [desenvolvimento.md](desenvolvimento.md)). Function nova ou alterada precisa ser listada pelo nome; senão continua a versão antiga.
