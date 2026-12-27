// Estado e regras do Falta em Casa. Sem DOM: tudo aqui roda nos testes.
import {
  CATEGORIAS, UNIDADES, LOCAIS, sanear, statusEstoque, diasParaVencer, estimarValidade,
  reporLista, finalizarCompra, isoData, novoId, categoriaPorNome,
} from './logic.js';

export { CATEGORIAS, UNIDADES, LOCAIS, statusEstoque, diasParaVencer, estimarValidade, isoData, novoId, categoriaPorNome };

export const CHAVE = 'despensa.v1';
const arred = (n) => Math.round(n * 100) / 100;
export const mesmo = (a, b) => a.toLocaleLowerCase('pt-BR') === b.toLocaleLowerCase('pt-BR');
export const num = (v) => (Number.isFinite(+v) && +v > 0 ? Math.min(+v, 1e7) : 0);
const texto = (v, max = 80) => String(v ?? '').slice(0, max).trim();
const data = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : isoData());
const categoria = (v) => (CATEGORIAS.includes(v) ? v : 'Outros');
const arr = (v) => (Array.isArray(v) ? v : []);
const soma = (l, f) => arred(l.reduce((s, x) => s + f(x), 0));
export const emDias = (n, base = new Date()) => { const d = new Date(base); d.setDate(d.getDate() + n); return isoData(d); };

export const vazio = () => ({
  v: 2, atualizado: 0, estoque: [], lista: [], compras: [], recibos: [], usos: [],
  orcamento: 0, limites: {}, autoRepor: true, guiaFechado: false, fez: {},
});

/**
 * Aceita o estado salvo, um backup deste app, do app antigo ou das propostas.
 * Entrada não confiável; só acrescenta campos que faltam.
 */
export function limpar(d) {
  const { estoque, lista } = sanear(d);
  // Uma vez só (dados anteriores à v2): corrige a categoria pelo nome. Depois vale a escolha manual.
  const antigo = !(d.v >= 2);
  const corrigir = (i) => { if (antigo) i.cat = categoriaPorNome(i.nome) ?? i.cat; return i; };
  estoque.forEach(corrigir);
  lista.forEach(corrigir);
  return {
    ...vazio(),
    atualizado: num(d.atualizado) ? +d.atualizado : 0,
    estoque, lista,
    orcamento: num(d.orcamento),
    limites: Object.fromEntries(Object.entries(d.limites ?? {}).filter(([c, v]) => CATEGORIAS.includes(c) && num(v)).map(([c, v]) => [c, num(v)])),
    autoRepor: d.autoRepor !== false,
    guiaFechado: d.guiaFechado === true,
    fez: Object.fromEntries(['compra', 'precos', 'exportar'].filter((k) => d.fez?.[k] === true).map((k) => [k, true])),
    compras: arr(d.compras).map((c) => ({
      id: texto(c?.id) || novoId(), data: data(c?.data), mercado: texto(c?.mercado), total: num(c?.total),
      itens: arr(c?.itens).map((i) => corrigir({
        nome: texto(i?.nome), cat: categoria(i?.cat ?? estoque.find((e) => mesmo(e.nome, texto(i?.nome)))?.cat),
        qtd: num(i?.qtd), un: texto(i?.un, 8), preco: num(i?.preco),
      })).filter((i) => i.nome),
    })),
    recibos: arr(d.recibos).map((r) => ({
      id: texto(r?.id) || novoId(), data: data(r?.data), mercado: texto(r?.mercado), total: num(r?.total),
      compra: texto(r?.compra),
      foto: /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(r?.foto) ? r.foto : '',
    })),
    usos: arr(d.usos).map((u) => ({
      nome: texto(u?.nome), data: data(u?.data), qtd: num(u?.qtd), salvo: num(u?.salvo), perdido: num(u?.perdido),
    })).filter((u) => u.nome).slice(-3000),
  };
}

// ---------- lista e estoque ----------

export function adicionarNaLista(e, entrada) {
  const [, qtd, resto] = String(entrada).trim().match(/^(\d+(?:[.,]\d+)?)?\s*(.*)$/);
  const nome = texto(resto);
  if (!nome) return null;
  const n = nome.toLocaleLowerCase('pt-BR');
  const achou = e.estoque.find((i) => mesmo(i.nome, nome)) ?? e.estoque.find((i) => i.nome.toLocaleLowerCase('pt-BR').startsWith(n));
  const quantos = qtd ? num(qtd.replace(',', '.')) || 1 : 1;
  const jaTem = e.lista.find((l) => mesmo(l.nome, achou?.nome ?? nome));
  if (jaTem) { jaTem.qtd = arred(jaTem.qtd + quantos); return jaTem; }
  const novo = {
    id: novoId(), nome: achou?.nome ?? nome, cat: (achou?.cat !== 'Outros' && achou?.cat) || categoriaPorNome(achou?.nome ?? nome) || 'Outros', un: achou?.un ?? 'un',
    preco: achou?.preco ?? 0, qtd: quantos, ok: false,
  };
  e.lista.push(novo);
  return novo;
}

export const repor = (e) => reporLista(e, novoId);

/** Fecha a compra dos itens marcados. totalPago cobre desconto ou taxa; vazio usa a soma dos itens. */
export function finalizar(e, { mercado = '', totalPago = 0, dia } = {}, hoje = new Date()) {
  const itens = e.lista.filter((l) => l.ok).map(({ nome, cat, qtd, un, preco }) => ({ nome, cat, qtd, un, preco }));
  if (!itens.length) return null;
  const r = finalizarCompra(e, novoId, hoje);
  const compra = { id: novoId(), data: dia ? data(dia) : isoData(hoje), mercado: texto(mercado), total: num(totalPago) || r.total, itens };
  e.compras.push(compra);
  return compra;
}

/** Repõe na lista os itens de uma compra antiga. */
export function repetirCompra(e, compra) {
  let n = 0;
  for (const i of compra.itens) {
    if (e.lista.some((l) => mesmo(l.nome, i.nome))) continue;
    e.lista.push({ id: novoId(), ...i, preco: ultimoPreco(e, i.nome) || i.preco, ok: false });
    n++;
  }
  return n;
}

/** Consome 1 (ou o que restar). perdeu = foi para o lixo. */
export function usar(e, item, { perdeu = false } = {}, hoje = new Date()) {
  const q = Math.min(1, item.qtd);
  if (!q) return { salvo: 0, perdido: 0, repos: false };
  const dias = diasParaVencer(item.validade, hoje);
  const valor = arred(item.preco * q);
  const salvo = !perdeu && dias !== null && dias >= 0 && dias <= 7 ? valor : 0;
  const perdido = perdeu ? valor : 0;
  item.qtd = arred(item.qtd - q);
  e.usos.push({ nome: item.nome, data: isoData(hoje), qtd: perdeu ? 0 : q, salvo, perdido });
  let repos = false;
  if (e.autoRepor && statusEstoque(item) !== 'OK' && !e.lista.some((l) => mesmo(l.nome, item.nome))) {
    e.lista.push({
      id: novoId(), nome: item.nome, cat: item.cat, un: item.un, preco: item.preco, ok: false,
      qtd: Math.max(arred((item.min || 1) * 2 - item.qtd), 1),
    });
    repos = true;
  }
  return { salvo, perdido, repos };
}

/** Dias até acabar pelo consumo dos últimos 30 dias; null sem histórico. */
export function acabaEm(e, item, hoje = new Date()) {
  const desde = emDias(-30, hoje);
  const gasto = soma(e.usos.filter((u) => u.data >= desde && mesmo(u.nome, item.nome)), (u) => u.qtd);
  return gasto ? Math.floor(item.qtd / (gasto / 30)) : null;
}

export const vencendo = (e, dias = 7, hoje = new Date()) => e.estoque
  .filter((i) => i.qtd > 0 && i.validade && diasParaVencer(i.validade, hoje) <= dias)
  .sort((a, b) => a.validade.localeCompare(b.validade));
export const paraRepor = (e) => e.estoque.filter((i) => statusEstoque(i) !== 'OK');

// ---------- dinheiro ----------

export const mesDe = (d = new Date()) => isoData(d).slice(0, 7);
export function somarMes(ym, n) {
  const [a, m] = ym.split('-').map(Number);
  return mesDe(new Date(a, m - 1 + n, 1));
}
export const comprasDoMes = (e, ym = mesDe()) => e.compras.filter((c) => c.data.startsWith(ym))
  .sort((a, b) => a.data.localeCompare(b.data));
export const gastoNoMes = (e, ym = mesDe()) => soma(comprasDoMes(e, ym), (c) => c.total);
export const totalLista = (e, soMarcados = false) => soma(e.lista.filter((c) => !soMarcados || c.ok), (c) => c.preco * c.qtd);

/** Extrato do mês: mais recente primeiro, com o saldo da meta depois de cada compra. */
export function extrato(e, ym = mesDe()) {
  let saldo = e.orcamento;
  return comprasDoMes(e, ym).map((c) => {
    saldo = arred(saldo - c.total);
    return { compra: c, saldo };
  }).reverse();
}

export const meses = (e, ate = mesDe(), n = 6) => Array.from({ length: n }, (_, i) => {
  const ym = somarMes(ate, i - n + 1);
  return { ym, total: gastoNoMes(e, ym) };
});

/** Gasto por categoria no mês. A diferença entre o pago e os itens vira "Sem detalhe". */
export function porCategoria(e, ym = mesDe()) {
  const t = new Map();
  for (const c of comprasDoMes(e, ym)) {
    let detalhado = 0;
    for (const i of c.itens) {
      const v = i.preco * i.qtd;
      detalhado += v;
      t.set(i.cat, (t.get(i.cat) ?? 0) + v);
    }
    // Desconto reparte para baixo; taxa ou compra sem itens fica sem detalhe.
    if (c.total - detalhado > 0.009) t.set('Sem detalhe', (t.get('Sem detalhe') ?? 0) + c.total - detalhado);
  }
  return [...t].map(([cat, total]) => ({ cat, total: arred(total), limite: e.limites[cat] ?? 0 }))
    .filter((x) => x.total > 0).sort((a, b) => b.total - a.total);
}

/** Mês atual: no ritmo dos dias já passados, em quanto fecha; e quanto fica com a lista comprada. */
export function previsao(e, hoje = new Date()) {
  const gasto = gastoNoMes(e, mesDe(hoje));
  const dia = hoje.getDate();
  const diasNoMes = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0).getDate();
  return { gasto, ritmo: arred((gasto / dia) * diasNoMes), comLista: arred(gasto + totalLista(e)) };
}

// ---------- preços ----------

export const historicoPreco = (e, nome) => [...e.compras]
  .sort((a, b) => a.data.localeCompare(b.data))
  .flatMap((c) => c.itens.filter((i) => i.preco && mesmo(i.nome, nome)).map((i) => ({ data: c.data, preco: i.preco, mercado: c.mercado })));
export const ultimoPreco = (e, nome) => historicoPreco(e, nome).at(-1)?.preco ?? 0;

export function resumoPreco(e, nome) {
  const h = historicoPreco(e, nome);
  if (!h.length) return null;
  const valores = h.map((p) => p.preco);
  const menor = h.reduce((m, p) => (p.preco <= m.preco ? p : m));
  const [antes, agora] = valores.length > 1 ? valores.slice(-2) : [valores[0], valores[0]];
  return {
    nome, h, agora, antes, menor,
    maior: Math.max(...valores),
    media: arred(valores.reduce((s, v) => s + v, 0) / valores.length),
    pct: Math.round((agora / antes - 1) * 100),
  };
}

export function nomesComPreco(e) {
  const nomes = new Map();
  for (const c of e.compras) for (const i of c.itens) if (i.preco) nomes.set(i.nome.toLocaleLowerCase('pt-BR'), i.nome);
  return [...nomes.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

/** Quanto a lista atual custaria em cada mercado, pelo último preço pago lá. */
export function cestaPorMercado(e) {
  const mercados = [...new Set(e.compras.map((c) => c.mercado).filter(Boolean))];
  return mercados.map((mercado) => {
    let total = 0;
    let com = 0;
    for (const l of e.lista) {
      const p = historicoPreco(e, l.nome).filter((x) => x.mercado === mercado).at(-1);
      if (p) { total += p.preco * l.qtd; com++; }
    }
    return { mercado, total: arred(total), com, de: e.lista.length };
  }).filter((m) => m.com).sort((a, b) => b.com - a.com || a.total - b.total);
}

export const desperdicio = (e) => ({
  salvo: soma(e.usos, (u) => u.salvo),
  vezes: e.usos.filter((u) => u.salvo).length,
  perdido: soma(e.usos, (u) => u.perdido),
});

// ---------- guia e saídas ----------

export function passos(e) {
  return [
    ['meta', 'Defina a meta do mês', 'Quanto você quer gastar no mercado. Todo o extrato é medido contra esse valor.', 'metas', 'Definir meta', e.orcamento > 0],
    ['estoque', 'Cadastre o que tem em casa', 'Comece pelo que compra toda semana, com quantidade e mínimo.', 'estoque', 'Abrir estoque', e.estoque.length > 0],
    ['lista', 'Monte a lista de compras', 'Escreva “2 leite” ou toque em “Repor o que falta”.', 'compra', 'Abrir compra', e.lista.length > 0 || e.compras.length > 0],
    ['mercado', 'No mercado, marque e anote o preço', 'Marque cada item pego e corrija o preço que viu na prateleira.', 'compra', 'Ir às compras', e.lista.some((l) => l.ok) || e.fez.compra === true],
    ['fechar', 'Feche a compra e guarde o recibo', 'Informe o mercado e o total pago. A foto do recibo é opcional.', 'compra', 'Fechar compra', e.fez.compra === true],
    ['precos', 'Compare os preços', 'Veja o que subiu e onde cada item saiu mais barato.', 'precos', 'Ver preços', e.fez.precos === true],
    ['backup', 'Envie ou salve um relatório', 'E-mail, planilha CSV ou backup completo.', 'ajustes', 'Ver opções', e.fez.exportar === true],
  ].map(([id, titulo, detalhe, rota, acao, feito]) => ({ id, titulo, detalhe, rota, acao, feito }));
}

/** CSV com ; e vírgula decimal (Excel em português). Neutraliza fórmulas. */
export function csv(e) {
  const celula = (v) => {
    let s = typeof v === 'number' ? v.toFixed(2).replace('.', ',') : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replaceAll('"', '""')}"`;
  };
  const linhas = [['Data', 'Mercado', 'Item', 'Categoria', 'Qtd', 'Unidade', 'Preço unitário', 'Subtotal', 'Total da compra']];
  for (const c of [...e.compras].sort((a, b) => a.data.localeCompare(b.data))) {
    if (!c.itens.length) linhas.push([c.data, c.mercado, '', '', '', '', '', '', c.total]);
    for (const i of c.itens) linhas.push([c.data, c.mercado, i.nome, i.cat, i.qtd, i.un, i.preco, arred(i.preco * i.qtd), c.total]);
  }
  return `﻿${linhas.map((l) => l.map(celula).join(';')).join('\r\n')}`;
}

export const reais = (n) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const dataCurta = (iso) => iso.split('-').reverse().slice(0, 2).join('/');
export const nomeMes = (ym, opcoes = { month: 'long', year: 'numeric' }) => new Date(`${ym}-15T12:00`).toLocaleDateString('pt-BR', opcoes).replace('.', '');

export function textoRelatorio(e, ym = mesDe()) {
  const gasto = gastoNoMes(e, ym);
  return [
    `Extrato do mercado: ${nomeMes(ym)}`,
    `Gasto ${reais(gasto)}${e.orcamento ? ` de ${reais(e.orcamento)}` : ''}`,
    '', 'Compras:', ...comprasDoMes(e, ym).map((c) => `- ${dataCurta(c.data)} ${c.mercado || 'Mercado'}: ${reais(c.total)}`),
    '', 'Por categoria:', ...porCategoria(e, ym).map((c) => `- ${c.cat}: ${reais(c.total)}`),
  ];
}
export const textoLista = (e) => (e.lista.length
  ? ['Lista de compras', '', ...e.lista.map((c) => `- ${c.qtd} ${c.un} ${c.nome}`), '', `Estimado: ${reais(totalLista(e))}`]
  : ['A lista está vazia.']);

// ---------- exemplo ----------

export function exemplo(hoje = new Date()) {
  const e = vazio();
  e.orcamento = 900;
  e.limites = { Mercearia: 320, 'Laticínios & Ovos': 180 };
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
  it('Detergente', 'Limpeza & Lavanderia', 'Armário de Limpeza', 'un', 2, 2, 2.79, 300);
  it('Papel higiênico', 'Higiene & Cuidados Pessoais', 'Banheiro', 'rolo', 10, 4, 1.6, 700);
  const fator = { 'Mercado do Bairro': 1.04, 'Atacado Central': 0.94 };
  [[-160, 0], [-146, 1], [-128, 0], [-113, 1], [-97, 0], [-82, 1], [-66, 0], [-51, 1], [-36, 0], [-21, 1], [-11, 0], [-3, 1]].forEach(([dias, m], k) => {
    const mercado = Object.keys(fator)[m];
    const itens = e.estoque.filter((_, j) => (j + k) % 3 !== 0).map((i, j) => ({
      nome: i.nome, cat: i.cat, un: i.un, qtd: Math.max(i.min, 1) + ((j + k) % 2),
      preco: arred(i.preco * fator[mercado] * (0.9 + k * 0.008 + ((j + k) % 4) * 0.012)),
    }));
    e.compras.push({ id: novoId(), data: emDias(dias, hoje), mercado, total: soma(itens, (i) => i.preco * i.qtd), itens });
  });
  for (const [nome, qtd] of [['Leite integral', 18], ['Iogurte natural', 9], ['Café 500 g', 2], ['Frango (peito)', 3], ['Papel higiênico', 12]]) {
    e.usos.push({ nome, qtd, data: emDias(-5, hoje), salvo: 0, perdido: 0 });
  }
  e.usos.push({ nome: 'Iogurte natural', qtd: 1, data: emDias(-2, hoje), salvo: 3.2, perdido: 0 });
  e.usos.push({ nome: 'Banana', qtd: 0, data: emDias(-9, hoje), salvo: 0, perdido: 6.99 });
  const ultima = e.compras.at(-1);
  e.recibos.push({ id: novoId(), data: ultima.data, mercado: ultima.mercado, total: ultima.total, compra: ultima.id, foto: '' });
  repor(e);
  return e;
}
