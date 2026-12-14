# SEO — Helian Despensa

Plano enxuto no formato do claude-seo (`seo-plan`). Não há dados de SERP nem de volume de busca: os termos abaixo são hipóteses.

## Estrutura

| URL | Indexa? | Papel |
|---|---|---|
| `/` | sim | Página única de apresentação, HTML estático |
| `/app/` | não (`noindex`) | App com dados pessoais |

`/app/` não é bloqueado no `robots.txt` de propósito: o buscador precisa ler o `noindex`.

## Termos-alvo (validar antes de criar conteúdo)

lista de compras online · controle de despensa · controle de estoque doméstico · como organizar a despensa

## Já feito

Title e description, canonical, Open Graph, JSON-LD `WebApplication`, sitemap, robots, llms.txt, um H1, conteúdo sem JavaScript, mobile-first, zero dependências externas.

## Antes de publicar

1. Trocar `SEU-DOMINIO.example` em `index.html`, `robots.txt`, `sitemap.xml` e `llms.txt`.
2. Servir com HTTPS (necessário para offline e instalação).
3. `robots.txt` só vale na raiz do domínio.
4. Criar imagem 1200×630 e adicionar `og:image`.
5. Cadastrar no Google Search Console e rodar `/claude-seo:seo-audit <url>`.

## Depois, se houver tráfego

Um artigo por dúvida real (organizar despensa, validade na geladeira, lista de compras do mês). Sem páginas geradas em massa e sem `FAQPage`/`HowTo`, que o Google quase não exibe mais.
