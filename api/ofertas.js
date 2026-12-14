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

/** Resposta da busca do Savegnago → até 3 produtos mais baratos que servem para o item. */
export function daBusca(resposta, item) {
  return (resposta?.products ?? []).flatMap((p) => {
    const nome = String(p.productName ?? '');
    if (!serve(nome, item) || !mesmoTipo(nome, item)) return [];
    const oferta = p.items?.[0]?.sellers?.map((s) => s.commertialOffer).find((o) => o?.AvailableQuantity > 0 && o.Price > 0);
    return oferta ? [{ nome, preco: oferta.Price, promo: oferta.Price < oferta.ListPrice }] : [];
  }).sort((a, b) => a.preco - b.preco).slice(0, 3);
}

export default async function handler(req, res) {
  const itens = [...new Set([req.query.q ?? []].flat().map((q) => String(q).slice(0, 80).trim()).filter(Boolean))].slice(0, 15);
  const [post, ...buscas] = await Promise.allSettled([
    pegar(MATAONET),
    ...itens.map((i) => pegar(`${SAVEGNAGO}/api/io/_v/api/intelligent-search/product_search/?query=${encodeURIComponent(i)}&count=20&sc=1`)),
  ]);
  const erros = [];
  if (post.status === 'rejected') erros.push('Mortari');
  if (buscas.some((b) => b.status === 'rejected')) erros.push('Savegnago');
  // Resposta com falha não fica no cache.
  res.setHeader('Cache-Control', erros.length ? 'no-store' : 's-maxage=3600');
  res.status(200).json({
    mortari: post.status === 'fulfilled' ? doPost(post.value[0]) : null,
    savegnago: buscas.flatMap((b, k) => (b.status === 'fulfilled' ? daBusca(b.value, itens[k]) : [])),
    erros,
  });
}
