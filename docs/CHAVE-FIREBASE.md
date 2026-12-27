# Limitar a chave do Firebase

A chave em `web/firebase-config.js` é pública. Limitar reduz abuso; quem protege os dados são as regras do Firestore.

## 1. Antes: publicar a nova versão do Firebase

**Não mexa na chave antes disto.** Até a versão 11.10.0, o Firebase escondia o endereço do site nas chamadas de login, e a chave limitada poderia recusar o próprio app. O Firebase corrigiu isso na 12.15.0; o app passou para a 13.5.1.

1. Libere o endereço do app no login. Sem isto, o Google recusa a entrada:
   - No [Firebase](https://console.firebase.google.com/project/helian-despensa/authentication/settings), em **Authorized domains** (Domínios autorizados), adicione `falta-em-casa.vercel.app`.
   - No [Google Cloud](https://console.cloud.google.com/apis/credentials?project=helian-despensa), abra o cliente OAuth da Web, que costuma se chamar "Web client (auto created by Google Service)". Em **Authorized redirect URIs** (URIs de redirecionamento autorizados), adicione `https://falta-em-casa.vercel.app/__/auth/handler`. Não apague os que já estão lá.
2. Publique o app.
3. Feche e abra o app em cada aparelho.
4. Confira se o login e a sincronização seguem funcionando.
5. Rode o teste. Antes da mudança, ele mostra `FALHA` para os sites desconhecidos:

```
node tools/testar-chave.mjs
```

## 2. Limitar os sites

1. Abra https://console.cloud.google.com/apis/credentials?project=helian-despensa
2. Clique na chave com o mesmo valor de `apiKey` em `web/firebase-config.js`. O nome costuma ser "Browser key (auto created by Firebase)".
3. Tire um print da tela inteira. Ele serve para desfazer.
4. Em **Application restrictions** (Restrições de aplicativo), escolha **Websites** (Sites).
5. Adicione estes seis endereços:

```
falta-em-casa.vercel.app
falta-em-casa.vercel.app/*
helian-extrato.vercel.app
helian-extrato.vercel.app/*
helian-despensa.firebaseapp.com
helian-despensa.firebaseapp.com/*
```

6. Clique em **Save** (Salvar) e espere uns minutos. O Google não informa o tempo exato.

Não use `*.vercel.app`: qualquer pessoa pode ter um endereço ali. `localhost` fica de fora, porque o login não funciona nele e os emuladores usam outra chave.

## 3. Testar

Rode `node tools/testar-chave.mjs` de novo. Tudo deve aparecer como `ok`. O teste cobre o login; o Firestore responde igual com ou sem chave, e quem o protege são as regras. Depois confira:

- [ ] Sair e entrar com Google no computador.
- [ ] Sair e entrar com Google no Safari do iPhone, que usa outro caminho de login.
- [ ] Salvar um item e vê-lo em outro aparelho.
- [ ] Usar o app de novo depois de mais de 1 hora, quando o login se renova.

## 4. Limitar as APIs

Só depois que a parte 3 der certo, para saber qual mudança causou um eventual erro.

Na mesma chave, em **API restrictions** (Restrições de API):

- **Se já houver uma lista:** confira se as APIs abaixo estão nela e não tire outras sem necessidade. O Firebase costuma criar a chave já com uma lista.
- **Se estiver sem restrição:** escolha **Restrict key** (Restringir chave) e marque as APIs abaixo.

| API | Para quê |
|---|---|
| Identity Toolkit API | Login; o app chama |
| Token Service API | Renovar o login; o app chama |
| Cloud Firestore API | Sincronizar; o app chama |
| Cloud Datastore API | O Firebase pede junto com o Firestore |
| Firebase Management API | O Firebase pede para todos os produtos |
| Cloud Logging API | O Firebase pede para todos os produtos |

A **Generative Language API** (Gemini) não pode estar na lista. Salve, espere uns minutos e repita a parte 3.

## Se o login quebrar

1. Na mesma chave, volte **Application restrictions** para **None** (Nenhuma).
2. Se a parte 4 já foi feita, deixe **API restrictions** como no print.
3. Salve, espere uns minutos e entre de novo no app.

Os dados não se perdem: ficam no aparelho e no Firestore.

## Referrer-Policy

O `strict-origin-when-cross-origin` do `vercel.json` não atrapalha: o navegador envia só o domínio, e a chave é limitada por domínio inteiro. Não troque por `no-referrer`.

Fontes: [chaves do Firebase](https://firebase.google.com/docs/projects/api-keys), [restrições no Google Cloud](https://docs.cloud.google.com/docs/authentication/api-keys), [correção no Firebase](https://github.com/firebase/firebase-js-sdk/pull/10049).
