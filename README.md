# Helian Despensa

Lista de compras e estoque doméstico. HTML, CSS e JS puros: sem build e sem dependências.

```powershell
python -m http.server 8012 --bind 127.0.0.1
```

Abra http://127.0.0.1:8012 (landing) ou http://127.0.0.1:8012/app/ (app). Abrir o arquivo direto do disco não funciona, porque o app usa módulos ES.

```powershell
npm test
```

- Dados em `localStorage`, só no navegador. Backup por Exportar/Importar.
- Não sincroniza entre aparelhos e não lê o banco do Controle de Vida.
- SEO e checklist de publicação: [SEO.md](SEO.md).

## Extrato (`web/`)

Protótipo completo da proposta escolhida. É a pasta que o `vercel.json` publica; `app/`, a landing e `propostas/` ficam fora do deploy.

```powershell
python -m http.server 8014 --bind 127.0.0.1 --directory web
```

Abra http://127.0.0.1:8014. Guia de uso: [docs/COMO-USAR.md](docs/COMO-USAR.md). Nuvem e deploy: [docs/FIREBASE.md](docs/FIREBASE.md).

`web/logic.js` é cópia de `app/logic.js`, porque a pasta publicada precisa se bastar.
