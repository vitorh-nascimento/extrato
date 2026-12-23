import test from 'node:test';
import assert from 'node:assert/strict';
import * as d from '../web/dados.js';

const hoje = new Date('2026-12-14T12:00:00');
const compra = (data, total, extra = {}) => ({ id: data, data, mercado: '', total, itens: [], ...extra });
const item = (nome, preco, qtd = 1, cat = 'Mercearia') => ({ nome, cat, qtd, un: 'un', preco });

test('extrato: mais recente primeiro, com saldo acumulado da meta', () => {
  const e = { ...d.vazio(), orcamento: 100, compras: [compra('2026-12-10', 30), compra('2026-12-02', 20), compra('2026-11-30', 99)] };
  assert.deepEqual(d.extrato(e, '2026-12').map((l) => [l.compra.data, l.saldo]), [['2026-12-10', 50], ['2026-12-02', 80]]);
});

test('meses atravessam a virada do ano', () => {
  assert.equal(d.somarMes('2026-01', -1), '2025-12');
  assert.deepEqual(d.meses(d.vazio(), '2026-02', 3).map((m) => m.ym), ['2025-12', '2026-01', '2026-02']);
});

test('categorias somam itens e deixam a taxa sem detalhe', () => {
  const e = { ...d.vazio(), limites: { Mercearia: 50 }, compras: [compra('2026-12-01', 25, { itens: [item('Arroz', 10, 2)] })] };
  assert.deepEqual(d.porCategoria(e, '2026-12'), [
    { cat: 'Mercearia', total: 20, limite: 50 }, { cat: 'Sem detalhe', total: 5, limite: 0 },
  ]);
});

test('previsão usa o ritmo do mês e a lista', () => {
  const e = { ...d.vazio(), compras: [compra('2026-12-02', 140)], lista: [item('Café', 20, 2)] };
  assert.deepEqual(d.previsao(e, hoje), { gasto: 140, ritmo: 310, comLista: 180 });
});

test('preços: menor, mercado e cesta por mercado', () => {
  const e = {
    ...d.vazio(), lista: [item('Café', 0, 2)],
    compras: [
      compra('2026-11-01', 18, { mercado: 'A', itens: [item('Café', 18)] }),
      compra('2026-12-01', 22, { mercado: 'B', itens: [item('café', 22)] }),
    ],
  };
  const r = d.resumoPreco(e, 'Café');
  assert.equal(r.menor.mercado, 'A');
  assert.equal(r.pct, 22);
  assert.deepEqual(d.cestaPorMercado(e).map((m) => [m.mercado, m.total]), [['A', 36], ['B', 44]]);
});

test('fechar compra guarda mercado e total pago; repetir devolve à lista', () => {
  const e = d.vazio();
  d.adicionarNaLista(e, '2 café');
  Object.assign(e.lista[0], { preco: 10, ok: true });
  const c = d.finalizar(e, { mercado: 'A', totalPago: 18 }, hoje);
  assert.equal(c.total, 18);
  assert.equal(c.mercado, 'A');
  assert.equal(e.lista.length, 0);
  assert.equal(d.finalizar(e, {}, hoje), null);
  assert.equal(d.repetirCompra(e, c), 1);
  assert.equal(d.repetirCompra(e, c), 0);
});

test('usar repõe sozinho no mínimo; jogar fora conta como perda, não como consumo', () => {
  const e = d.vazio();
  const i = { id: '1', nome: 'Iogurte', cat: 'Outros', un: 'un', qtd: 2, min: 1, preco: 4, validade: '2026-12-16' };
  e.estoque.push(i);
  assert.deepEqual(d.usar(e, i, {}, hoje), { salvo: 4, perdido: 0, repos: true });
  assert.deepEqual(d.usar(e, i, { perdeu: true }, hoje), { salvo: 0, perdido: 4, repos: false });
  assert.deepEqual(d.desperdicio(e), { salvo: 4, vezes: 1, perdido: 4 });
  assert.equal(e.lista.length, 1);
});

test('csv neutraliza fórmula e usa vírgula decimal', () => {
  const e = { ...d.vazio(), compras: [compra('2026-12-01', 10.5, { mercado: '=cmd()' })] };
  const linha = d.csv(e).split('\r\n')[1];
  assert.match(linha, /"'=cmd\(\)"/);
  assert.match(linha, /"10,50"/);
});

test('passos do guia se marcam pelo estado real', () => {
  assert.equal(d.passos(d.vazio()).filter((p) => p.feito).length, 0);
  const e = { ...d.exemplo(hoje), fez: { compra: true, precos: true, exportar: true } };
  assert.ok(d.passos(e).every((p) => p.feito));
});

test('importa backup do app antigo e da proposta Extrato', () => {
  const antigo = d.limpar({ estoque: [{ nome: 'Arroz', qtd: 1 }], lista: [] });
  assert.equal(antigo.orcamento, 0);
  assert.equal(antigo.estoque[0].nome, 'Arroz');
  const proposta = d.limpar({
    estoque: [{ nome: 'Café', cat: 'Mercearia', qtd: 1 }], lista: [], orcamento: 700,
    compras: [{ data: '2026-12-01', total: 20, itens: [{ nome: 'Café', qtd: 1, preco: 20 }] }],
    recibos: [{ mercado: 'X', total: 20, foto: '' }], usos: [{ nome: 'Café', qtd: 1 }],
  });
  assert.equal(proposta.compras[0].itens[0].cat, 'Mercearia');
  assert.equal(proposta.compras[0].mercado, '');
  assert.equal(proposta.orcamento, 700);
  const e = d.exemplo(hoje);
  assert.deepEqual(d.limpar(JSON.parse(JSON.stringify(e))).compras, e.compras);
});

test('categoria pelo nome', () => {
  const casos = {
    'Maracujá': 'Hortifrúti', 'Pote de sorvete de creme': 'Congelados', 'Creme de Leite': 'Mercearia',
    'Leite Condensado': 'Mercearia', 'Leite em Pó': 'Mercearia', 'Chocolate Meio Amargo': 'Mercearia',
    'Leite de caixinha': 'Laticínios & Ovos', 'Achocolatado Em Pó Light Toddy Pote 380G': 'Mercearia',
    'Biscoito Champanhe': 'Mercearia', 'Suco de maracujá': 'Bebidas', 'Pão de queijo': 'Padaria',
    'Iogurte de chocolate': 'Laticínios & Ovos', 'Água sanitária': 'Limpeza & Lavanderia', 'Ovos': 'Laticínios & Ovos',
  };
  for (const [nome, cat] of Object.entries(casos)) assert.equal(d.categoriaPorNome(nome), cat, nome);
  assert.equal(d.categoriaPorNome('Parafuso'), null);
});

test('dado antigo tem a categoria corrigida uma vez só', () => {
  const lista = [{ id: '1', nome: 'Leite Condensado', cat: 'Laticínios & Ovos', un: 'un', qtd: 4, preco: 7.98 }];
  const novo = d.limpar({ v: 1, estoque: [], lista });
  assert.equal(novo.lista[0].cat, 'Mercearia');
  novo.lista[0].cat = 'Outros';
  assert.equal(d.limpar(JSON.parse(JSON.stringify(novo))).lista[0].cat, 'Outros');
});
