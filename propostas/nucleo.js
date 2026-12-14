// Núcleo das três propostas: dados salvos no navegador, ações e formulários.
// Regras de estoque vêm de ../web/logic.js. O visual é todo de cada proposta.
import {
  CATEGORIAS, UNIDADES, LOCAIS, sanear, statusEstoque, diasParaVencer, estimarValidade,
  reporLista, finalizarCompra, isoData, novoId,
} from '../web/logic.js';

export { CATEGORIAS, LOCAIS, statusEstoque, diasParaVencer, isoData };

const arred = (n) => Math.round(n * 100) / 100;
const mesmo = (a, b) => a.toLocaleLowerCase('pt-BR') === b.toLocaleLowerCase('pt-BR');
const num = (v) => (Number.isFinite(+v) && +v > 0 ? Math.min(+v, 1e6) : 0);
const texto = (v, max = 80) => String(v ?? '').slice(0, max).trim();
const data = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : isoData());
export const emDias = (n, base = new Date()) => { const d = new Date(base); d.setDate(d.getDate() + n); return isoData(d); };

export const vazio = () => ({ estoque: [], lista: [], compras: [], recibos: [], usos: [], orcamento: 900 });

/** Entrada não confiável (backup ou localStorage). */
export function limpar(d) {
  const { estoque, lista } = sanear(d);
  const arr = (v) => (Array.isArray(v) ? v : []);
  return {
    estoque, lista,
    orcamento: 'orcamento' in d ? num(d.orcamento) : 900,
    compras: arr(d.compras).map((c) => ({
      id: texto(c?.id) || novoId(), data: data(c?.data), total: num(c?.total),
      itens: arr(c?.itens).map((i) => ({ nome: texto(i?.nome), qtd: num(i?.qtd), un: texto(i?.un, 8), preco: num(i?.preco) })),
    })),
    recibos: arr(d.recibos).map((r) => ({
      id: texto(r?.id) || novoId(), data: data(r?.data), mercado: texto(r?.mercado) || 'Mercado', total: num(r?.total),
      foto: /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(r?.foto) ? r.foto : '',
    })),
    usos: arr(d.usos).map((u) => ({ nome: texto(u?.nome), data: data(u?.data), qtd: num(u?.qtd), salvo: num(u?.salvo) })).slice(-2000),
  };
}

// ---------- ações puras (recebem o estado) ----------

export function adicionarNaLista(e, entrada) {
  const [, qtd, resto] = entrada.trim().match(/^(\d+(?:[.,]\d+)?)?\s*(.*)$/);
  const nome = texto(resto);
  if (!nome) return null;
  const n = nome.toLocaleLowerCase('pt-BR');
  const achou = e.estoque.find((i) => mesmo(i.nome, nome)) ?? e.estoque.find((i) => i.nome.toLocaleLowerCase('pt-BR').startsWith(n));
  const quantos = qtd ? num(qtd.replace(',', '.')) || 1 : 1;
  const jaTem = e.lista.find((l) => mesmo(l.nome, achou?.nome ?? nome));
  if (jaTem) { jaTem.qtd = arred(jaTem.qtd + quantos); return jaTem; }
  const novo = {
    id: novoId(), nome: achou?.nome ?? nome, cat: achou?.cat ?? 'Outros', un: achou?.un ?? 'un',
    preco: achou?.preco ?? 0, qtd: quantos, ok: false,
  };
  e.lista.push(novo);
  return novo;
}

export const repor = (e) => reporLista(e, novoId);

export function finalizar(e, hoje = new Date()) {
  const itens = e.lista.filter((l) => l.ok).map(({ nome, qtd, un, preco }) => ({ nome, qtd, un, preco }));
  const r = finalizarCompra(e, novoId, hoje);
  if (r.itens) e.compras.push({ id: novoId(), data: isoData(hoje), total: r.total, itens });
  return r;
}

/** Consome 1 (ou o que restar). Se ia vencer em até 7 dias, conta como salvo do lixo. */
export function usar(e, item, hoje = new Date()) {
  const q = Math.min(1, item.qtd);
  if (!q) return 0;
  const dias = diasParaVencer(item.validade, hoje);
  const salvo = dias !== null && dias >= 0 && dias <= 7 ? arred(item.preco * q) : 0;
  item.qtd = arred(item.qtd - q);
  e.usos.push({ nome: item.nome, data: isoData(hoje), qtd: q, salvo });
  return salvo;
}

/** Dias até acabar, pelo consumo dos últimos 30 dias; null sem histórico. */
export function acabaEm(e, item, hoje = new Date()) {
  const desde = emDias(-30, hoje);
  const gasto = e.usos.filter((u) => u.data >= desde && mesmo(u.nome, item.nome)).reduce((s, u) => s + u.qtd, 0);
  return gasto ? Math.floor(item.qtd / (gasto / 30)) : null;
}

export const historicoPreco = (e, nome) => [...e.compras]
  .sort((a, b) => a.data.localeCompare(b.data))
  .flatMap((c) => c.itens.filter((i) => i.preco && mesmo(i.nome, nome)).map((i) => ({ data: c.data, preco: i.preco })));

export function variacoes(e) {
  return e.estoque.map((it) => {
    const h = historicoPreco(e, it.nome);
    const [antes, agora] = h.slice(-2).map((p) => p.preco);
    return { item: it, h, antes, agora, pct: h.length > 1 ? Math.round((agora / antes - 1) * 100) : 0 };
  }).filter((v) => v.pct);
}

export const gastoNoMes = (e, ym = isoData().slice(0, 7)) => arred(e.compras.filter((c) => c.data.startsWith(ym)).reduce((s, c) => s + c.total, 0));
export function ultimosMeses(e, n = 6, hoje = new Date()) {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() - (n - 1 - i), 1);
    const ym = isoData(d).slice(0, 7);
    return { ym, rotulo: d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''), total: gastoNoMes(e, ym) };
  });
}
export const totalLista = (e, soMarcados = false) => arred(e.lista.filter((c) => !soMarcados || c.ok).reduce((s, c) => s + c.preco * c.qtd, 0));
export const vencendo = (e, dias = 7) => e.estoque
  .filter((i) => i.qtd > 0 && i.validade && diasParaVencer(i.validade) <= dias)
  .sort((a, b) => a.validade.localeCompare(b.validade));
export const salvos = (e) => ({
  vezes: e.usos.filter((u) => u.salvo).length,
  valor: arred(e.usos.reduce((s, u) => s + u.salvo, 0)),
});

export function exemplo(hoje = new Date()) {
  const e = vazio();
  const it = (nome, cat, local, un, qtd, min, preco, vence) =>
    e.estoque.push({ id: novoId(), nome, cat, local, un, qtd, min, preco, validade: emDias(vence, hoje) });
  it('Arroz 5 kg', 'Mercearia', 'Despensa', 'pct', 1, 1, 28.9, 160);
  it('Feijão carioca', 'Mercearia', 'Despensa', 'kg', 0, 2, 8.49, 120);
  it('Café 500 g', 'Mercearia', 'Despensa', 'pct', 1, 2, 24.9, 200);
  it('Macarrão', 'Mercearia', 'Despensa', 'pct', 3, 2, 4.6, 300);
  it('Leite integral', 'Laticínios & Ovos', 'Geladeira', 'L', 5, 4, 5.79, 4);
  it('Iogurte natural', 'Laticínios & Ovos', 'Geladeira', 'un', 4, 2, 3.2, 2);
  it('Ovos', 'Laticínios & Ovos', 'Geladeira', 'dz', 1, 1, 12.9, 12);
  it('Banana', 'Hortifrúti', 'Geladeira', 'kg', 1.5, 1, 6.99, 3);
  it('Frango (peito)', 'Carnes & Aves', 'Freezer', 'kg', 2, 1, 21.9, 60);
  it('Pão de queijo', 'Padaria', 'Freezer', 'pct', 1, 1, 18.5, 45);
  it('Detergente', 'Limpeza & Lavanderia', 'Armário de Limpeza', 'un', 2, 2, 2.79, 300);
  it('Sabão em pó', 'Limpeza & Lavanderia', 'Armário de Limpeza', 'caixa', 1, 1, 17.9, 365);
  it('Papel higiênico', 'Higiene & Cuidados Pessoais', 'Banheiro', 'rolo', 10, 4, 1.6, 700);
  // Cinco meses de compras com preços que sobem e descem.
  [-150, -122, -93, -61, -34, -8].forEach((dias, m) => {
    const itens = e.estoque.map((i, k) => ({
      nome: i.nome, un: i.un, qtd: Math.max(i.min, 1) * (k % 3 ? 3 : 4),
      preco: m === 5 ? i.preco : arred(i.preco * (1 - (5 - m) * 0.02 + ((k + m) % 4) * 0.015)),
    }));
    e.compras.push({ id: novoId(), data: emDias(dias, hoje), total: arred(itens.reduce((s, i) => s + i.preco * i.qtd, 0)), itens });
  });
  for (const [nome, qtd] of [['Leite integral', 18], ['Iogurte natural', 9], ['Café 500 g', 2], ['Frango (peito)', 3], ['Papel higiênico', 12]]) {
    e.usos.push({ nome, qtd, data: emDias(-5, hoje), salvo: 0 });
  }
  e.usos.push({ nome: 'Iogurte natural', qtd: 1, data: emDias(-2, hoje), salvo: 3.2 });
  e.recibos.push({ id: novoId(), data: emDias(-8, hoje), mercado: 'Mercado do Bairro', total: e.compras.at(-1).total, foto: '' });
  repor(e);
  return e;
}

// ---------- navegador ----------

export const reais = (n) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const dataCurta = (iso) => iso.split('-').reverse().slice(0, 2).join('/');
export const $ = (s) => document.querySelector(s);
export function el(tag, props = {}, ...filhos) {
  const n = tag.startsWith('svg:') ? document.createElementNS('http://www.w3.org/2000/svg', tag.slice(4)) : document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k in n && !(n instanceof SVGElement)) n[k] = v;
    else n.setAttribute(k, v);
  }
  n.append(...filhos.filter((f) => f !== null && f !== false && f !== undefined));
  return n;
}
export const botao = (rotulo, onclick, props = {}) => el('button', { type: 'button', textContent: rotulo, onclick, ...props });

let timer;
export function avisar(msg) {
  const a = $('#aviso');
  a.textContent = msg;
  clearTimeout(timer);
  timer = setTimeout(() => { a.textContent = ''; }, 3500);
}

/** Estado salvo em localStorage sob a chave da proposta; redesenha a cada mudança. */
export function criarLoja(chave, desenhar) {
  const ler = () => {
    const bruto = localStorage.getItem(chave);
    if (!bruto) return vazio();
    try { return limpar(JSON.parse(bruto)); } catch {
      localStorage.setItem(`${chave}-corrompido`, bruto);
      return vazio();
    }
  };
  const loja = {
    e: ler(),
    salvar() {
      let ok = true;
      try { localStorage.setItem(chave, JSON.stringify(loja.e)); } catch { ok = false; avisar('Sem espaço no navegador. Exporte um backup e apague fotos antigas.'); }
      const foco = document.activeElement?.dataset?.foco;
      desenhar();
      if (foco) $(`[data-foco="${CSS.escape(foco)}"]`)?.focus();
      return ok;
    },
  };
  /** Salva uma mudança grande; se não couber, desfaz. */
  loja.tentar = (mudar) => {
    const antes = JSON.stringify(loja.e);
    mudar();
    if (loja.salvar()) return true;
    loja.e = limpar(JSON.parse(antes));
    loja.salvar();
    avisar('Sem espaço no navegador: nada foi alterado.');
    return false;
  };
  addEventListener('storage', (ev) => { if (ev.key === chave) { loja.e = ler(); desenhar(); } });
  return loja;
}

/** Backup, exemplo e apagar tudo. */
export function botoesDados(loja) {
  const trocar = (novo, pergunta) => {
    const temDados = loja.e.estoque.length || loja.e.lista.length || loja.e.recibos.length || loja.e.compras.length;
    if (temDados && !confirm(pergunta)) return;
    loja.tentar(() => { loja.e = novo; });
  };
  const arquivo = el('input', { type: 'file', accept: 'application/json', hidden: true });
  arquivo.onchange = async () => {
    const f = arquivo.files[0];
    arquivo.value = '';
    if (!f) return;
    try {
      if (f.size > 8e6) throw new Error('grande');
      trocar(limpar(JSON.parse(await f.text())), 'Substituir os dados atuais pelo backup?');
    } catch { avisar('Esse arquivo não é um backup válido.'); }
  };
  return [
    botao('Carregar exemplo', () => trocar(exemplo(), 'Substituir seus dados pelo exemplo?')),
    botao('Exportar backup', () => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(loja.e)], { type: 'application/json' }));
      el('a', { href: url, download: `despensa-${isoData()}.json` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }),
    botao('Importar backup', () => arquivo.click()),
    botao('Apagar tudo', () => trocar(vazio(), 'Apagar estoque, lista, compras e recibos desta proposta?')),
    arquivo,
  ];
}

const mail = (assunto, linhas) => { location.href = `mailto:?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(linhas.join('\n'))}`; };
export const emailLista = (e) => mail('Lista de compras', e.lista.length
  ? [...e.lista.map((c) => `- ${c.qtd} ${c.un} ${c.nome}`), '', `Estimado: ${reais(totalLista(e))}`]
  : ['A lista está vazia.']);
export const emailResumo = (e) => mail('Resumo do mês da despensa', [
  `Gasto no mês: ${reais(gastoNoMes(e))} de ${reais(e.orcamento)}`,
  '', 'Para repor:', ...e.estoque.filter((i) => statusEstoque(i) !== 'OK').map((i) => `- ${i.nome}`),
  '', 'Subiram de preço:', ...variacoes(e).filter((v) => v.pct > 0).map((v) => `- ${v.item.nome}: ${v.pct}%`),
]);

/** Reduz a foto para caber no navegador (lado maior 900 px, JPEG). */
async function reduzir(arquivo) {
  const img = await createImageBitmap(arquivo);
  const k = Math.min(1, 900 / Math.max(img.width, img.height));
  const c = el('canvas', { width: Math.round(img.width * k), height: Math.round(img.height * k) });
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.65);
}

function dialogo(titulo, campos, aoSalvar, aoExcluir) {
  const form = el('form', { method: 'dialog' });
  const d = el('dialog', {}, el('h2', { textContent: titulo }), form);
  d.setAttribute('aria-label', titulo);
  for (const [nome, rotulo, ctrl] of campos) {
    ctrl.name = nome;
    form.append(el('label', { className: `campo campo-${nome}` }, el('span', { textContent: rotulo }), ctrl));
  }
  form.append(el('div', { className: 'fim' },
    aoExcluir && botao('Excluir', () => { if (confirm('Excluir?')) { aoExcluir(); d.close(); } }),
    botao('Cancelar', () => d.close()),
    el('button', { type: 'submit', className: 'principal', textContent: 'Salvar' })));
  form.onsubmit = (ev) => { ev.preventDefault(); aoSalvar(form.elements); d.close(); };
  d.onclose = () => d.remove();
  document.body.append(d);
  d.showModal();
}
const entrada = (props) => el('input', props);
const escolha = (opcoes, valor) => {
  const s = el('select', {}, ...opcoes.map((o) => new Option(o, o)));
  s.value = valor;
  return s;
};

export function formItem(loja, tipo, item = null) {
  const i = item ?? { nome: '', cat: 'Mercearia', un: 'un', qtd: 1, min: 1, preco: 0, local: 'Despensa', validade: '' };
  const estoque = tipo === 'estoque';
  dialogo(`${item ? 'Editar' : 'Novo'} item ${estoque ? 'em casa' : 'da lista'}`, [
    ['nome', 'Nome', entrada({ value: i.nome, required: true, maxLength: 80, autocomplete: 'off' })],
    ['cat', 'Categoria', escolha(CATEGORIAS, i.cat)],
    ['un', 'Unidade', escolha(UNIDADES, i.un)],
    ['qtd', 'Quantidade', entrada({ type: 'number', min: 0, step: 'any', value: i.qtd, required: true })],
    ['preco', 'Preço unitário (R$)', entrada({ type: 'number', min: 0, step: '0.01', value: i.preco || '' })],
    ...(estoque ? [
      ['min', 'Mínimo', entrada({ type: 'number', min: 0, step: 'any', value: i.min })],
      ['local', 'Onde fica', escolha(LOCAIS, i.local)],
      ['validade', 'Validade (vazio: estimada)', entrada({ type: 'date', value: i.validade })],
    ] : []),
  ], (c) => {
    const nome = c.nome.value.trim();
    if (!nome) return;
    const dados = { nome, cat: c.cat.value, un: c.un.value, qtd: num(c.qtd.value), preco: num(c.preco.value) };
    if (estoque) {
      Object.assign(dados, { min: num(c.min.value), local: c.local.value });
      dados.validade = c.validade.value || estimarValidade(dados);
    } else {
      dados.qtd ||= 1;
      dados.ok = item?.ok ?? false;
    }
    if (item) Object.assign(item, dados);
    else loja.e[tipo].push({ id: novoId(), ...dados });
    loja.salvar();
  }, item && (() => { loja.e[tipo] = loja.e[tipo].filter((x) => x !== item); loja.salvar(); }));
}

export function formRecibo(loja, arquivo = null) {
  const soma = el('input', { type: 'checkbox' });
  const foto = el('input', { type: 'file', accept: 'image/*' });
  const mercado = entrada({ required: true, maxLength: 80, autocomplete: 'off' });
  dialogo('Guardar recibo', [
    ['mercado', 'Mercado', mercado],
    ['total', 'Total pago (R$)', entrada({ type: 'number', min: 0, step: '0.01', required: true })],
    ['dia', 'Data', entrada({ type: 'date', value: isoData(), required: true })],
    ...(arquivo ? [] : [['foto', 'Foto (opcional)', foto]]),
    ['soma', 'Somar ao gasto do mês (compra fora da lista)', soma],
  ], async (c) => {
    const r = { id: novoId(), mercado: texto(c.mercado.value) || 'Mercado', total: num(c.total.value), data: data(c.dia.value), foto: '' };
    const somar = soma.checked;
    const f = arquivo ?? foto.files[0];
    if (f) { try { r.foto = await reduzir(f); } catch { avisar('Não consegui ler essa imagem. Recibo salvo sem foto.'); } }
    const guardou = loja.tentar(() => {
      loja.e.recibos.unshift(r);
      if (somar) loja.e.compras.push({ id: novoId(), data: r.data, total: r.total, itens: [] });
    });
    if (guardou) avisar('Recibo guardado.');
  });
}

export function verRecibo(loja, r) {
  const d = el('dialog', { className: 'ver' },
    el('h2', { textContent: `${r.mercado} · ${dataCurta(r.data)}` }),
    r.foto ? el('img', { src: r.foto, alt: `Foto do recibo de ${r.mercado}` }) : el('p', { textContent: 'Recibo sem foto.' }),
    el('p', { textContent: reais(r.total) }),
    el('div', { className: 'fim' },
      botao('Excluir', () => { if (!confirm('Excluir o recibo?')) return; loja.e.recibos = loja.e.recibos.filter((x) => x !== r); d.close(); loja.salvar(); }),
      botao('Fechar', () => d.close(), { className: 'principal' })));
  d.onclose = () => d.remove();
  document.body.append(d);
  d.showModal();
}

/** Botões [data-aba] mostram a seção #aba-* correspondente. */
export function abas() {
  const bts = [...document.querySelectorAll('[data-aba]')];
  const ir = (nome) => {
    for (const b of bts) {
      b.setAttribute('aria-pressed', String(b.dataset.aba === nome));
      $(`#aba-${b.dataset.aba}`).hidden = b.dataset.aba !== nome;
    }
  };
  for (const b of bts) b.onclick = () => ir(b.dataset.aba);
}
