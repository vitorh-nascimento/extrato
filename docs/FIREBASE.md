# Ligar a sincronização e publicar

A sincronização ainda não foi testada com um projeto real. Teste com duas contas antes de usar com dados importantes.

## Vercel

1. Na pasta do projeto, rode `npx vercel` para uma prévia.
2. Rode `npx vercel --prod` para publicar. O `vercel.json` já publica só a pasta `web/`.

## Firebase

1. No console do Firebase, crie um projeto só para este app.
2. Ative **Authentication** com o provedor Google.
3. Crie o banco **Firestore**.
4. Registre um app web e cole a configuração em `web/firebase-config.js`, no formato `export default { apiKey: '...', authDomain: '...', projectId: '...', appId: '...' };`.
5. Publique as regras:

   ```
   npx firebase-tools login
   npx firebase-tools deploy --only firestore:rules --project SEU-PROJETO
   ```

6. Em Authentication › Settings, adicione o domínio da Vercel aos domínios autorizados.

## Login no iPhone

O Safari pode bloquear o login quando o `authDomain` é `firebaseapp.com`. Como no Quem Fica:

1. Em `firebase-config.js`, use o domínio da Vercel em `authDomain`.
2. Em `vercel.json`, acrescente, trocando `SEU-PROJETO`:

   ```json
   "rewrites": [
     { "source": "/__/auth/:path*", "destination": "https://SEU-PROJETO.firebaseapp.com/__/auth/:path*" },
     { "source": "/__/firebase/:path*", "destination": "https://SEU-PROJETO.firebaseapp.com/__/firebase/:path*" }
   ]
   ```

3. No Google Cloud Console, adicione `https://SEU-DOMINIO/__/auth/handler` aos redirecionamentos do cliente OAuth.

## O que fica de fora

- **Fotos de recibo:** só no aparelho. Para sincronizar, falta o Cloud Storage (plano Blaze).
- **Conflito:** se dois aparelhos mudarem os dados ao mesmo tempo, vale a gravação mais recente.
- **E-mail automático:** hoje o app abre o seu programa de e-mail.
