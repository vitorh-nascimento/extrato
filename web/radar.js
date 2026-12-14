// Radar de ofertas: canais dos mercados e busca ao vivo no catálogo do site do Savegnago.
import * as d from './dados.js';
import { el, botao, entrada, avisar, loja } from './ui.js';
import { serve } from './folhetos.js';

const LOJAS = [
  ['Savegnago', 'Matão', 'Jornal de ofertas e comunidade de WhatsApp da cidade.', [['Jornal', 'https://www.savegnago.com.br/jornal-de-ofertas/matao'], ['WhatsApp e loja', 'https://www.savegnago.com.br/matao']]],
  ['Mortari', 'Matão', 'Tabloide semanal publicado no Matãonet.', [['Tabloide', 'https://mataonet.com.br/?s=mortari']]],
  ['Supermercado Paulista', 'Matão', 'Site do mercado, com açougue e assados.', [['Site', 'https://www.supermercadopaulistamatao.com.br/']]],
  ['Jaú Serve', 'Região', 'Folhetos de ofertas no site da rede.', [['Folhetos', 'https://www.jauservesupermercados.com.br/']]],
  ['Tenda Atacado', 'Atacado', 'Preços de atacado para compra do mês.', [['Site', 'https://www.tendaatacado.com.br/']]],
];

const TERMOS = ['Leite integral', 'Arroz 5kg', 'Café', 'Azeite', 'Peito de frango', 'Sabão em pó', 'Detergente', 'Cerveja'];

// Só da sessão: nada da busca é gravado. `chave` é a consulta mostrada ('' = destaques).
const radar = { termo: '', chave: null, produtos: [], estado: '', vez: 0, mercado: '' };

async function consultar(termo) {
  const vez = ++radar.vez;
  Object.assign(radar, { termo, chave: termo.trim(), produtos: [], estado: 'Buscando…' });
  loja.desenhar();
  let produtos = [];
  let estado = '';
  try {
    const q = new URLSearchParams(radar.chave ? { busca: radar.chave } : { destaques: 1 });
    const r = await fetch(`/api/ofertas?${q}`, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(r.status);
    const resposta = await r.json();
    produtos = resposta.produtos;
    if (resposta.erros.length) estado = 'O site do Savegnago não respondeu. Tente de novo.';
    else if (!produtos.length) estado = 'Nada encontrado.';
  } catch {
    estado = 'Não consegui buscar agora. Confira a internet e toque em Buscar.';
  }
  if (vez !== radar.vez) return; // chegou uma busca mais nova
  Object.assign(radar, { produtos, estado });
  loja.desenhar();
}

function porNaLista(p) {
  if (loja.e.lista.some((l) => d.mesmo(l.nome, p.nome))) return avisar('Esse produto já está na lista.');
  loja.e.lista.push({ id: d.novoId(), nome: p.nome, cat: 'Outros', un: 'un', qtd: 1, preco: p.por, ok: false });
  loja.salvar();
  avisar('Adicionado à lista.');
}

function porNaDespensa(p) {
  const tem = loja.e.estoque.find((i) => d.mesmo(i.nome, p.nome));
  if (tem) tem.qtd += 1;
  else {
    const item = { id: d.novoId(), nome: p.nome, cat: 'Outros', un: 'un', qtd: 1, min: 1, preco: p.por, local: 'Despensa', validade: '' };
    item.validade = d.estimarValidade(item);
    loja.e.estoque.push(item);
  }
  loja.salvar();
  avisar(tem ? 'Somei 1 no estoque.' : 'Adicionado ao estoque.');
}

const fora = (texto, href, className = 'btn') => el('a', { href, textContent: texto, className, target: '_blank', rel: 'noopener noreferrer' });

// Recorte da foto do produto dentro da página do folheto.
function figura(p) {
  if (p.imagem) return el('img', { src: p.imagem, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' });
  if (!p.pagina || !p.caixa) return el('div', { className: 'semfoto', textContent: 'sem foto' });
  const [x, y, w, h] = p.caixa;
  const corte = el('div');
  Object.assign(corte.style, {
    aspectRatio: String(p.razao), backgroundImage: `url("${p.pagina}")`, backgroundSize: `${100 / w}% ${100 / h}%`,
    backgroundPosition: `${w < 1 ? (x / (1 - w)) * 100 : 0}% ${h < 1 ? (y / (1 - h)) * 100 : 0}%`,
    ...(p.razao > 1 ? { width: '100%' } : { height: '100%' }),
  });
  return el('div', { className: 'corte' }, corte);
}

// Ofertas lidas por IA viram o mesmo cartão do Savegnago.
const doFolheto = (folhetos) => folhetos.filter((f) => f.id !== 'auto-savegnago').flatMap((f) => f.ofertas.map((o) => {
  const de = o.de > o.preco ? o.de : o.preco;
  return {
    mercado: f.mercado, nome: o.nome, marca: `válido até ${d.dataCurta(f.validade)}`, por: o.preco, de, pct: Math.round((1 - o.preco / de) * 100),
    link: f.link, pagina: [f.foto, ...f.imagens][o.p] ?? '', caixa: o.caixa, razao: o.razao,
  };
}));

const cartaoProduto = (p) => el('li', {},
  el('span', { className: 'etiqueta', textContent: p.mercado }),
  figura(p),
  el('small', { textContent: p.marca }),
  p.link ? fora(p.nome, p.link, 'nome') : el('span', { className: 'nome', textContent: p.nome }),
  el('p', {},
    p.pct ? el('s', { textContent: d.reais(p.de) }) : null,
    el('b', { textContent: d.reais(p.por) }),
    p.pct ? el('span', { className: 'desce', textContent: `-${p.pct}%` }) : null),
  el('div', { className: 'acoes' },
    botao('Lista', () => porNaLista(p), { ariaLabel: `Pôr ${p.nome} na lista` }),
    botao('Despensa', () => porNaDespensa(p), { ariaLabel: `Pôr ${p.nome} no estoque` })));

export function secoesDoRadar(folhetos = []) {
  if (radar.chave === null) queueMicrotask(() => { if (radar.chave === null) consultar(''); });
  const campo = entrada({ type: 'search', value: radar.termo, maxLength: 80, placeholder: 'Ex.: leite, arroz, café', ariaLabel: 'Buscar produto', oninput: () => { radar.termo = campo.value; } });
  campo.dataset.foco = 'radar';
  const form = el('form', { className: 'entrada' }, campo, el('button', { className: 'principal', textContent: 'Buscar' }));
  form.onsubmit = (ev) => { ev.preventDefault(); consultar(campo.value); };

  const lidas = doFolheto(folhetos).filter((p) => !radar.chave || serve(p.nome, radar.chave));
  const todos = [...lidas, ...radar.produtos.map((p) => ({ ...p, mercado: 'Savegnago' }))];
  const mercados = [...new Set(todos.map((p) => p.mercado))];
  if (!mercados.includes(radar.mercado)) radar.mercado = '';
  const etiqueta = (nome, valor) => {
    const b = botao(nome, () => { radar.mercado = valor; loja.desenhar(); });
    b.setAttribute('aria-pressed', String(radar.mercado === valor));
    return b;
  };

  return [
    el('section', {}, el('h2', { textContent: 'Mercados' }),
      el('ul', { className: 'lojas' }, LOJAS.map(([nome, onde, texto, links]) => el('li', {},
        el('h3', {}, el('span', { textContent: nome }), el('small', { textContent: onde })),
        el('p', { textContent: texto }),
        el('div', { className: 'acoes' }, links.map(([t, href]) => fora(t, href))))))),
    el('section', {}, el('h2', { textContent: radar.chave ? `Busca: ${radar.chave}` : 'Ofertas' }),
      form,
      el('div', { className: 'chips' }, TERMOS.map((t) => botao(t, () => consultar(t)))),
      radar.estado ? el('p', { role: 'status', textContent: radar.estado }) : null,
      mercados.length > 1 ? el('div', { className: 'chips etiquetas' }, etiqueta('Todos', ''), mercados.map((m) => etiqueta(m, m))) : null,
      el('ul', { className: 'produtos' }, todos.filter((p) => !radar.mercado || p.mercado === radar.mercado).map(cartaoProduto)),
      el('p', { className: 'nota', textContent: 'Savegnago: preços do site, que podem diferir na loja. Outros mercados: lidos do folheto por IA, que pode errar.' })),
  ];
}
