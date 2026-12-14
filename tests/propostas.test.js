import test from 'node:test';
import assert from 'node:assert/strict';
import * as n from '../propostas/nucleo.js';

const hoje = new Date('2026-12-14T12:00:00');

test('entrada rápida herda o item do estoque e soma repetidos', () => {
  const e = n.exemplo(hoje);
  e.lista = [];
  n.adicionarNaLista(e, '2 leite');
  n.adicionarNaLista(e, 'Leite integral');
  assert.equal(e.lista.length, 1);
  assert.equal(e.lista[0].nome, 'Leite integral');
  assert.equal(e.lista[0].qtd, 3);
  assert.equal(n.adicionarNaLista(e, '   '), null);
});

test('fechar compra registra gasto do mês e histórico de preço', () => {
  const e = n.vazio();
  n.adicionarNaLista(e, '2 café');
  Object.assign(e.lista[0], { preco: 10, ok: true });
  n.finalizar(e, hoje);
  n.adicionarNaLista(e, 'café');
  Object.assign(e.lista[0], { preco: 12, ok: true });
  n.finalizar(e, hoje);
  assert.equal(n.gastoNoMes(e, '2026-12'), 32);
  assert.equal(n.variacoes(e)[0].pct, 20);
});

test('usar item perto de vencer conta como salvo, sem ficar negativo', () => {
  const e = n.vazio();
  const item = { nome: 'Iogurte', qtd: 0.5, preco: 4, validade: '2026-12-16' };
  assert.equal(n.usar(e, item, hoje), 2);
  assert.equal(item.qtd, 0);
  assert.equal(n.usar(e, item, hoje), 0);
  assert.equal(e.usos.length, 1);
});

test('backup: exemplo sobrevive ao saneamento e foto suspeita é descartada', () => {
  const e = n.exemplo(hoje);
  e.recibos[0].foto = 'javascript:alert(1)';
  const volta = n.limpar(JSON.parse(JSON.stringify(e)));
  assert.equal(volta.estoque.length, e.estoque.length);
  assert.equal(volta.compras.length, e.compras.length);
  assert.equal(volta.recibos[0].foto, '');
  assert.throws(() => n.limpar({}));
});

test('sem espaço no navegador, a mudança é desfeita', () => {
  let cheio = false;
  globalThis.localStorage = { getItem: () => null, setItem: () => { if (cheio) throw new Error('quota'); } };
  globalThis.addEventListener = () => {};
  globalThis.document = { activeElement: null, querySelector: () => ({}) };
  const loja = n.criarLoja('teste', () => {});
  cheio = true;
  assert.equal(loja.tentar(() => loja.e.recibos.push({ mercado: 'x', foto: '' })), false);
  assert.equal(loja.e.recibos.length, 0);
});

test('backup do app atual, sem meta, recebe a meta padrão', () => {
  assert.equal(n.limpar({ estoque: [], lista: [] }).orcamento, 900);
});
