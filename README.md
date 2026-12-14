# Extrato

Controle do mercado de casa: meta do mês, lista, estoque, preços e recibos. HTML, CSS e JS puros, sem build e sem dependências.

```powershell
python -m http.server 8014 --bind 127.0.0.1 --directory web
```

Abra http://127.0.0.1:8014. Abrir o arquivo direto do disco não funciona, porque o app usa módulos ES.

```powershell
npm test
```

- `web/`: o app, e a única pasta que o `vercel.json` publica.
- No ar: https://helian-despensa.vercel.app
- Sem conta, os dados ficam no navegador. Com login Google, sincronizam entre aparelhos. Backup em Ajustes.
- Guia de uso: [docs/COMO-USAR.md](docs/COMO-USAR.md). Nuvem e deploy: [docs/FIREBASE.md](docs/FIREBASE.md).
- Folhetos: cole as ofertas do WhatsApp; o app cruza com a lista. Ficam só no aparelho.
- `propostas/`: os três estudos de visual; o Extrato foi o escolhido.
