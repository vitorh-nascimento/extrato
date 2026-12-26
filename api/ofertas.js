// Importa ofertas para a aba Folhetos. Roda na Vercel porque os dois sites não liberam
// leitura direta pelo navegador. Só consulta endereços fixos; a entrada são nomes de itens.
import { serve, mesmoTipo } from '../web/folhetos.js';

const MATAONET = 'https://mataonet.com.br/wp-json/wp/v2/posts?search=mortari&per_page=1&orderby=date&_fields=date,link,content';
const SAVEGNAGO = 'https://www.savegnago.com.br';

const pegar = async (url) => {
  const r = await fetch(url, { headers: { 'user-agent': 'Extrato/1.0', accept: 'application/json' }, signal: AbortSignal.timeout(7000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
};

/** Post do Matãonet → folheto só com as imagens do tabloide. */
export function doPost(post) {
  if (!post) return null;
  const html = String(post.content?.rendered ?? '');
  const datas = [...html.matchAll(/\b(\d\d)\/(\d\d)\/(\d\d)\b/g)].map(([, d, m, a]) => `20${a}-${m}-${d}`);
  let validade = datas[1] ?? datas[0];
  if (!validade) {
    const d = new Date(`${String(post.date).slice(0, 10)}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 7);
    validade = d.toISOString().slice(0, 10);
  }
  const imagens = [...new Set([...html.matchAll(/href=['"](https:\/\/mataonet\.com\.br\/wp-content\/uploads\/[^'"]+\.(?:jpe?g|png|webp))['"]/gi)].map((x) => x[1]))].slice(0, 20);
  return { id: 'auto-mortari', mercado: 'Mortari', validade, link: post.link, imagens, ofertas: [] };
}

/** Preços de um produto, ou null se não há estoque. "De" irreal (tabela do fabricante) é ignorado. */
export function produto(p) {
  const item = p?.items?.[0];
  const o = item?.sellers?.map((s) => s.commertialOffer).find((x) => x?.AvailableQuantity > 0 && x.Price > 0);
  if (!o) return null;
  const por = o.Price;
  const de = o.PriceWithoutDiscount > por ? o.PriceWithoutDiscount : o.ListPrice > por && o.ListPrice <= por * 2.2 ? o.ListPrice : por;
  const pct = Math.round((1 - por / de) * 100);
  const imagem = String(item.images?.[0]?.imageUrl ?? '');
  return {
    nome: String(p.productName ?? '').slice(0, 80),
    marca: String(p.brand ?? '').slice(0, 40),
    de: pct >= 5 ? de : por,
    por,
    pct: pct >= 5 ? pct : 0,
    link: new URL(String(p.link ?? '/'), SAVEGNAGO).href,
    imagem: imagem.startsWith('https://') ? imagem : '',
  };
}

const produtos = (resposta) => (resposta?.products ?? []).map(produto).filter(Boolean);
const porDesconto = (a, b) => b.pct - a.pct || a.por - b.por;
export const maioresDescontos = (respostas) => respostas.flatMap((r) => produtos(r).filter((p) => p.pct).sort(porDesconto).slice(0, 3)).sort(porDesconto).slice(0, 12);

/** Resposta da busca do Savegnago → até 3 produtos mais baratos que servem para o item. */
export function daBusca(resposta, item) {
  return produtos(resposta)
    .filter((p) => serve(p.nome, item) && mesmoTipo(p.nome, item))
    .map((p) => ({ nome: p.nome, preco: p.por, promo: p.pct > 0 }))
    .sort((a, b) => a.preco - b.preco)
    .slice(0, 3);
}

const buscar = (termo) => pegar(`${SAVEGNAGO}/api/io/_v/api/intelligent-search/product_search/?query=${encodeURIComponent(termo)}&count=20&sc=1`);
const DESTAQUES = ['leite integral', 'café', 'arroz 5kg', 'feijão', 'detergente', 'papel higiênico', 'azeite', 'peito de frango'];
const cache = (res, erros) => res.setHeader('Cache-Control', erros.length ? 'no-store' : 's-maxage=3600');

// Limite por IP. A contagem vive na memória de cada instância da função: segura abuso simples,
// não ataque distribuído. O que sai do cache da Vercel não chega aqui e não conta.
const JANELA = 60_000;
export const LIMITE = 20;
let inicio = 0;
const chamadas = new Map();

/** Segundos a esperar, ou 0 se a chamada pode seguir. */
export function espera(ip, agora = Date.now()) {
  if (agora - inicio >= JANELA) {
    inicio = agora;
    chamadas.clear();
  }
  const n = (chamadas.get(ip) ?? 0) + 1;
  chamadas.set(ip, n);
  return n > LIMITE ? Math.ceil((inicio + JANELA - agora) / 1000) : 0;
}

export default async function handler(req, res) {
  // x-real-ip é escrito pela Vercel; o visitante não consegue forjar.
  const segundos = espera(req.headers['x-real-ip'] ?? 'local');
  if (segundos) {
    res.setHeader('Retry-After', String(segundos));
    res.setHeader('Cache-Control', 'no-store');
    return res.status(429).json({ erro: 'Muitas buscas seguidas.' });
  }
  // Radar: busca livre ou os maiores descontos.
  const termo = String(req.query.busca ?? '').slice(0, 80).trim();
  if (termo || req.query.destaques) {
    const buscas = await Promise.allSettled((termo ? [termo] : DESTAQUES).map(buscar));
    const ok = buscas.filter((b) => b.status === 'fulfilled').map((b) => b.value);
    const erros = ok.length ? [] : ['Savegnago'];
    cache(res, erros);
    return res.status(200).json({ produtos: termo ? produtos(ok[0]).sort(porDesconto).slice(0, 12) : maioresDescontos(ok), erros });
  }
  const itens = [...new Set([req.query.q ?? []].flat().map((q) => String(q).slice(0, 80).trim()).filter(Boolean))].slice(0, 15);
  const [post, ...buscas] = await Promise.allSettled([
    pegar(MATAONET),
    ...itens.map(buscar),
  ]);
  const erros = [];
  if (post.status === 'rejected') erros.push('Mortari');
  if (buscas.some((b) => b.status === 'rejected')) erros.push('Savegnago');
  // Resposta com falha não fica no cache.
  cache(res, erros);
  res.status(200).json({
    mortari: post.status === 'fulfilled' ? doPost(post.value[0]) : null,
    savegnago: buscas.flatMap((b, k) => (b.status === 'fulfilled' ? daBusca(b.value, itens[k]) : [])),
    erros,
  });
}
