import test from 'node:test';
import assert from 'node:assert/strict';
import { lerOfertas, limpar, serve, ofertasDaLista, linkSeguro } from '../web/folhetos.js';

test('lê ofertas coladas do WhatsApp', () => {
  const texto = [
    '🔥 *OFERTAS DA SEMANA* 🔥',
    'Arroz Camil 5kg ........ R$ 22,90',
    '✅ Refrigerante 1,50 L - 6.49',
    'Café 500g de 19,99 por R$15,99',
    'Contrafilé kg',
    'R$ 1.039,90',
    'Válido até 20/12',
  ].join('\n');
  assert.deepEqual(lerOfertas(texto), [
    { nome: 'Arroz Camil 5kg', preco: 22.9 },
    { nome: 'Refrigerante 1,50 L', preco: 6.49 },
    { nome: 'Café 500g', preco: 15.99 },
    { nome: 'Contrafilé kg', preco: 1039.9 },
  ]);
});

test('cruza pelo nome inteiro, sem acento nem plural', () => {
  assert.equal(serve('Café Pilão 500g', 'cafe'), true);
  assert.equal(serve('Ovos brancos c/ 30', 'ovo'), true);
  assert.equal(serve('Salsicha 1kg', 'sal'), false);
  const folhetos = [{ mercado: 'A', validade: '2026-12-20', ofertas: [{ nome: 'Leite integral 1L', preco: 5.5 }, { nome: 'Leite Italac integral', preco: 4.8 }] }];
  const [x] = ofertasDaLista([{ nome: 'Leite integral' }, { nome: 'Sabão' }], folhetos);
  assert.equal(x.ofertas[0].preco, 4.8);
});

test('descarta vencidos e links perigosos', () => {
  const salvo = [
    { id: 'a', mercado: 'A', validade: '2026-12-13', ofertas: [] },
    { id: 'b', mercado: 'B', validade: '2026-12-14', link: 'javascript:alert(1)', foto: 'https://x/y.png', ofertas: [{ nome: 'x', preco: -1 }] },
  ];
  const r = limpar(salvo, '2026-12-14');
  assert.deepEqual(r.map((f) => [f.id, f.link, f.foto, f.ofertas.length]), [['b', '', '', 0]]);
  assert.equal(linkSeguro('https://exemplo.com/f.pdf'), 'https://exemplo.com/f.pdf');
  assert.deepEqual(limpar(null, '2026-12-14'), []);
});
