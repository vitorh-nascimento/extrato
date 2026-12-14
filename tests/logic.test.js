import { test } from 'node:test';
import assert from 'node:assert/strict';
import { statusEstoque, diasParaVencer, estimarValidade, reporLista, finalizarCompra, sanear, estadoVazio } from '../app/logic.js';

const hoje = new Date(2026, 0, 30);
let seq = 0;
const id = () => `id${++seq}`;
const item = (o) => ({ id: id(), nome: 'Arroz', cat: 'Mercearia', un: 'kg', local: 'Despensa', qtd: 1, min: 2, preco: 6, validade: '', ...o });

test('status do estoque', () => {
  assert.equal(statusEstoque(item({ qtd: 0 })), 'ESGOTADO');
  assert.equal(statusEstoque(item({ qtd: 2 })), 'BAIXO');
  assert.equal(statusEstoque(item({ qtd: 3 })), 'OK');
});

test('validade: dias restantes e estimativa', () => {
  assert.equal(diasParaVencer('', hoje), null);
  assert.equal(diasParaVencer('2026-01-29', hoje), -1);
  assert.equal(estimarValidade({ nome: 'Leite integral', cat: 'Laticínios & Ovos', local: 'Geladeira' }, hoje), '2026-02-06');
  assert.equal(estimarValidade({ nome: 'Frango', cat: 'Carnes & Aves', local: 'Freezer' }, hoje), '2026-04-30');
});

test('reposição repõe até o dobro do mínimo sem duplicar', () => {
  const e = { ...estadoVazio(), estoque: [item({}), item({ nome: 'Café', qtd: 5 })] };
  assert.equal(reporLista(e, id), 1);
  assert.equal(e.lista[0].qtd, 3);
  assert.equal(reporLista(e, id), 0);
});

test('finalizar compra abastece o estoque e mantém o não marcado', () => {
  const e = { estoque: [item({})], lista: [
    { id: id(), nome: 'arroz', cat: 'Mercearia', un: 'kg', qtd: 3, preco: 7, ok: true },
    { id: id(), nome: 'Sal', cat: 'Mercearia', un: 'kg', qtd: 1, preco: 3, ok: false },
    { id: id(), nome: 'Feijão', cat: 'Mercearia', un: 'kg', qtd: 2, preco: 8, ok: true },
  ] };
  assert.deepEqual(finalizarCompra(e, id, hoje), { itens: 2, total: 37 });
  assert.equal(e.estoque[0].qtd, 4);
  assert.equal(e.estoque[0].preco, 7);
  assert.equal(e.estoque.length, 2);
  assert.deepEqual(e.lista.map((l) => l.nome), ['Sal']);
});

test('backup inválido é recusado e campos estranhos são saneados', () => {
  assert.throws(() => sanear({}));
  assert.throws(() => sanear({ estoque: [{ nome: ' ' }], lista: [] }));
  const s = sanear({ estoque: [{ nome: 'X', qtd: -5, un: 'ton', validade: 'ontem' }], lista: [] });
  assert.deepEqual([s.estoque[0].qtd, s.estoque[0].un, s.estoque[0].validade], [0, 'un', '']);
});

test('item novo comprado ganha local e validade pela categoria', () => {
  const e = { estoque: [], lista: [{ id: id(), nome: 'Frango', cat: 'Carnes & Aves', un: 'kg', qtd: 1, preco: 20, ok: true }] };
  finalizarCompra(e, id, hoje);
  assert.deepEqual([e.estoque[0].local, e.estoque[0].validade], ['Freezer', '2026-04-30']);
});

test('backup exportado volta igual ao importar', () => {
  const e = { estoque: [item({ validade: '2026-03-01' })], lista: [{ id: id(), nome: 'Sal', cat: 'Mercearia', un: 'kg', qtd: 1, preco: 3, ok: true }] };
  assert.deepEqual(sanear(JSON.parse(JSON.stringify(e))), e);
});
