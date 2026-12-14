import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, createSign } from 'node:crypto';
import handler, { quemE, pode, sanear } from '../api/ler.js';
import { tamanhoVisto, recorte } from '../web/leitor.js';
import { limpar } from '../web/folhetos.js';

const par = () => generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
const { publicKey, privateKey } = par();
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const agora = Math.floor(Date.now() / 1000);
const dados = { aud: 'helian-despensa', iss: 'https://securetoken.google.com/helian-despensa', sub: 'u1', email: 'a@exemplo.test', email_verified: true, iat: agora, exp: agora + 3600 };
const token = (d = dados, chave = privateKey, alg = 'RS256') => {
  const corpo = `${b64({ alg, kid: 'k' })}.${b64(d)}`;
  return `${corpo}.${createSign('RSA-SHA256').update(corpo).sign(chave, 'base64url')}`;
};

test('só aceita token assinado, do projeto e dentro do prazo', () => {
  const certs = { k: publicKey };
  assert.equal(quemE(token(), certs).sub, 'u1');
  for (const ruim of [
    undefined, '', 'a.b.c', token(dados, par().privateKey), token({ ...dados, aud: 'outro' }),
    token({ ...dados, exp: agora - 1 }), token(dados, privateKey, 'none'), `${token()}.x`,
  ]) assert.equal(quemE(ruim, certs), null);
});

test('só lê quem está na lista, com e-mail verificado', () => {
  assert.equal(pode(dados, ' A@exemplo.test ,b@x.test'), true);
  assert.equal(pode(dados, 'b@x.test'), false);
  assert.equal(pode(dados, ''), false);
  assert.equal(pode({ ...dados, email_verified: false }, 'a@exemplo.test'), false);
});

test('sem configuração, a função não chama a IA', async () => {
  let status;
  const res = { setHeader() {}, status(s) { status = s; return this; }, json() {} };
  delete process.env.ANTHROPIC_API_KEY;
  await handler({ method: 'GET', headers: {}, query: {} }, res);
  assert.equal(status, 503);
});

test('limpa a resposta do modelo e calcula o recorte', () => {
  const r = sanear([{ nome: 'Arroz', preco: 19.9, de: 10, caixa: [10, 20, 110, 220] }, { nome: '', preco: 1 }, { nome: 'x', preco: -1 }, { nome: 'Café', preco: 15, de: 18, caixa: [5, 5, 1, 9] }]);
  assert.deepEqual(r, [{ nome: 'Arroz', preco: 19.9, caixa: [10, 20, 110, 220] }, { nome: 'Café', preco: 15, de: 18 }]);
  assert.deepEqual(tamanhoVisto(1080, 1350), [1080, 1350]);
  const [w, h] = tamanhoVisto(3000, 4000);
  assert.ok(w < 3000 && Math.ceil(w / 28) * Math.ceil(h / 28) <= 4784);
  assert.deepEqual(recorte([108, 135, 324, 405], 1080, 1350), { caixa: [0.1, 0.1, 0.2, 0.2], razao: 0.8 });
  const [f] = limpar([{ id: 'a', mercado: 'M', validade: '2099-01-01', ofertas: [{ nome: 'Arroz', preco: 9, p: 1, caixa: [0.1, 0.1, 0.2, 0.2], razao: 0.8 }] }], '2026-01-01');
  assert.deepEqual(f.ofertas[0], { nome: 'Arroz', preco: 9, p: 1, caixa: [0.1, 0.1, 0.2, 0.2], razao: 0.8 });
});
