# Nuvem e deploy

No ar em https://helian-despensa.vercel.app, com login Google e sincronização pelo projeto Firebase `helian-despensa` (Firestore em `southamerica-east1`, plano gratuito).

## Publicar mudanças

```
npx vercel --prod
npx firebase-tools deploy --only firestore,auth
```

O primeiro publica a pasta `web/`. O segundo só é preciso quando `firestore.rules` ou `firebase.json` mudarem.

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

O `authDomain` é o domínio da Vercel, e o `vercel.json` repassa `/__/auth` ao Firebase (o Safari do iPhone precisa disso). Se trocar de domínio, atualize `web/firebase-config.js`, `firebase.json` e os domínios autorizados no console do Firebase.

O login não funciona em `localhost`, que não está nos domínios autorizados.

## Leitura de folhetos por IA

`api/ler.js` manda a imagem para o Claude e cobra por uso. Precisa de duas variáveis na Vercel, criadas por você:

```
npx vercel env add ANTHROPIC_API_KEY production
npx vercel env add LEITORES production
npx vercel --prod
```

- `ANTHROPIC_API_KEY`: chave criada em https://platform.claude.com. Não cole em arquivo do projeto.
- `LEITORES`: e-mails Google que podem pedir leitura, separados por vírgula.
- `MODELO` (opcional): troca o modelo; o padrão é `claude-opus-5-5`.
