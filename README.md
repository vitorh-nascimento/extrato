# Falta em Casa

Controle do mercado de casa: meta do mês, lista, estoque, preços e recibos. HTML, CSS e JS puros, sem build e sem dependências.

```powershell
node tools/dev.mjs
```

Abra http://127.0.0.1:8014. Abrir o arquivo direto do disco não funciona, porque o app usa módulos ES.

```powershell
npm test
```

- `web/`: o app, e a única pasta que o `vercel.json` publica.
- No ar: https://falta-em-casa.vercel.app
- Sem conta, os dados ficam no navegador. Com login Google, sincronizam entre aparelhos. Backup e exclusão de conta em Ajustes.
- O que é guardado e enviado: [política de privacidade](https://falta-em-casa.vercel.app/privacidade.html) (`web/privacidade.html`).
- Guia de uso: [docs/COMO-USAR.md](docs/COMO-USAR.md). Nuvem e deploy: [docs/FIREBASE.md](docs/FIREBASE.md).
- Folhetos: **Atualizar ofertas** (`api/ofertas.js`) traz o tabloide do Mortari e os preços do site do Savegnago; também dá para colar ou compartilhar texto do WhatsApp. Ficam só no aparelho. A mesma aba tem o radar: canais dos mercados e busca de preços no site do Savegnago.
- `propostas/`: os três estudos de visual; o Extrato foi o escolhido.
