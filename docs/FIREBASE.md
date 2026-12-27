# Nuvem e deploy

No ar em https://falta-em-casa.vercel.app (o endereço antigo, https://helian-extrato.vercel.app, também abre o app), com login Google e sincronização pelo projeto Firebase `helian-despensa` (Firestore em `southamerica-east1`, plano gratuito).

## Publicar mudanças

```
npx vercel --prod
npx firebase-tools deploy --only firestore,auth
```

O primeiro publica a pasta `web/`. O segundo só é preciso quando `firestore.rules` ou `firebase.json` mudarem.

O `firebase.json` não traz o `supportEmail` do login com Google, para não expor um e-mail pessoal. O e-mail de suporte é definido no console do Firebase, em Authentication. Depois de um deploy de `auth`, confira lá se ele continua preenchido e teste o login.

## Como sincroniza

- O `localStorage` é a cópia de trabalho; o estado vai para `users/{uid}/despensa/estado`.
- Fotos de recibo não sobem (limite de 1 MiB por documento). Para isso falta o Cloud Storage, que exige o plano Blaze.
- Se dois aparelhos mudarem os dados ao mesmo tempo, vale a gravação mais recente.

## Testar sem tocar no projeto real

Precisa de Java. Com o app servido em `127.0.0.1:8014`:

```
npx firebase-tools emulators:start --project demo-despensa
```

Abra http://127.0.0.1:8014/?emu. O botão Entrar usa uma conta de teste. O CSP do `index.html` bloqueia os emuladores; para o teste, desative o CSP no navegador de automação.

## Login

O `authDomain` é o domínio da Vercel, e o `vercel.json` repassa `/__/auth` ao Firebase (o Safari do iPhone precisa disso). Se trocar de domínio, atualize `web/firebase-config.js`, `firebase.json`, os domínios autorizados no console do Firebase e os sites aceitos pela chave ([passo a passo](CHAVE-FIREBASE.md)).

O login não funciona em `localhost`, que não está nos domínios autorizados.
