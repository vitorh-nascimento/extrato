# Firebase + Vercel (vale para qualquer das três propostas)

Nada disto está implementado. As propostas salvam no `localStorage`, cada uma com a sua chave (`helian-proposta-*`).

Para a nuvem, repetir o padrão do `quem-fica` e do `tridia`: `firebase-config.js` (nulo = só no aparelho), um `sync.js` com o SDK por CDN, `firestore.rules` restritas a `users/{uid}`, `vercel.json` com cabeçalhos de segurança e `sw.js` sem cache, e o rewrite `/__/auth` do `quem-fica` para o login no iPhone.

## Mantém

HTML, CSS e módulos ES, sem build. `app/logic.js` continua sendo a regra de negócio. `localStorage` segue como modo sem conta.

## Entra

| Necessidade | Serviço | Observação |
|---|---|---|
| Hospedagem e HTTPS | Vercel, site estático | Sem comando de build |
| Login e sincronização | Firebase Auth e Firestore | SDK por import ESM de `www.gstatic.com/firebasejs/<versão>/` |
| Foto dos recibos | Cloud Storage for Firebase | Exige o plano Blaze (confirmar no console) |
| E-mail automático (resumo semanal) | Função `api/email` na Vercel + provedor (ex.: Resend) + Vercel Cron | Chave só no servidor |
| Itens pela nota (NFC-e) | Função `api/nfce` na Vercel | A página da SEFAZ bloqueia leitura direta do navegador (CORS); o formato muda por estado |

## Pontos de atenção

- **CSP:** hoje `app/index.html` usa `default-src 'self'`, o que bloqueia o Firebase. Liberar `script-src` para `https://www.gstatic.com`, `connect-src` para `https://*.googleapis.com` e `img-src` para `data:` e `https://firebasestorage.googleapis.com`.
- **Regras de segurança:** cada usuário lê e grava só os próprios documentos e fotos (`request.auth.uid == uid`), com limite de tamanho no Storage.
- **Funções:** validar o ID token do Firebase em `api/email` e `api/nfce`, e aceitar em `api/nfce` apenas URLs de domínios oficiais da SEFAZ.
- **QR no celular:** `BarcodeDetector` funciona no Chrome para Android e não no Safari do iPhone. Prever foto ou digitação da chave.
- **Fontes:** as propostas usam fontes do sistema; se o visual pedir outra, hospedar o arquivo junto.

- **Recibos hoje:** ficam como `data:` JPEG no `localStorage`, só até o Storage entrar. O espaço é pequeno e dividido por todo o site.
- **E-mail, alternativa:** o `quem-fica` já roda Firebase Functions (plano Blaze); um e-mail disparado por gravação no Firestore dispensa a função na Vercel.

## Ordem sugerida

1. Levar o visual escolhido para `app/`.
2. Vercel.
3. Firebase Auth e Firestore.
4. Recibos no Storage.
5. E-mail agendado.
6. Leitura da NFC-e.

Você precisa criar os projetos no Firebase e na Vercel e informar a configuração web do Firebase.
