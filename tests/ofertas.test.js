import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { doPost, daBusca } from '../api/ofertas.js';
import { limpar, serve } from '../web/folhetos.js';

test('post do Matãonet vira tabloide com validade e imagens', () => {
  const [post] = JSON.parse(readFileSync(new URL('./dados/mortari.json', import.meta.url)));
  const f = doPost(post);
  assert.equal(f.validade, '2026-12-16');
  assert.equal(f.imagens.length, 10);
  assert.equal(limpar([f], '2026-12-14')[0].imagens.length, 10);
  assert.equal(limpar([f], '2026-12-17').length, 0);
  assert.equal(doPost(undefined), null);
});

test('busca do Savegnago só aceita o mesmo produto, disponível, mais barato primeiro', () => {
  const p = (productName, Price, ListPrice = Price, AvailableQuantity = 10) => ({ productName, items: [{ sellers: [{ commertialOffer: { Price, ListPrice, AvailableQuantity } }] }] });
  const r = daBusca({ products: [p('Vinagre Arroz 750ml', 3), p('Arroz Caro 5kg', 30), p('Arroz Camil 5kg', 22, 26), p('Arroz Sumido 5kg', 1, 1, 0), p('Arroz Camil 1kg', 6)] }, 'Arroz 5 kg');
  assert.deepEqual(r, [{ nome: 'Arroz Camil 5kg', preco: 22, promo: true }, { nome: 'Arroz Caro 5kg', preco: 30, promo: false }]);
  assert.equal(serve('Leite Italac 1L', 'leite 1 l'), true);
});
