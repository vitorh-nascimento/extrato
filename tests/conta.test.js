import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { abrir, assentar, memoria, novaNuvem } from './apoio/navegador.js';
import { vazio } from '../web/dados.js';

const DOC = 'users/ana/despensa/estado';
const estado = (atualizado = 1000) => ({
  ...vazio(), atualizado, orcamento: 500, compras: [{ id: 'c1', data: '2026-12-01', mercado: 'A', total: 20, itens: [] }],
});
const nuvemCheia = () => {
  const nuvem = novaNuvem();
  nuvem.docs.set(DOC, { json: JSON.stringify(estado()), atualizado: 1000 });
  return nuvem;
};
const disco = (dono = 'ana') => memoria({
  'despensa.v1': JSON.stringify(estado()),
  'despensa.v1.corrompido': '{velho',
  'helian-despensa': JSON.stringify({ estoque: [{ nome: 'Item do app antigo', qtd: 1 }], lista: [] }),
  'despensa.folhetos': JSON.stringify([{ id: 'f', mercado: 'A', validade: '2999-01-01', ofertas: [] }]),
  ...(dono ? { 'despensa.uid': dono } : {}),
});
const comprasNaNuvem = (nuvem) => JSON.parse(nuvem.docs.get(DOC).json).compras.length;
const relogio = (t) => t.mock.timers.enable({ apis: ['setTimeout'] });
/** Passa do 1,5 s que sync.js espera antes de enviar. */
const passarEnvio = async (t) => { t.mock.timers.tick(1600); await assentar(); };
const clicar = async (app, texto) => { app.ativar(); app.botao(texto).click(); await assentar(); };
const chamou = (nuvem, nome) => nuvem.chamadas.filter((c) => c === nome).length;

// ---------- Apagar tudo ----------

test('Apagar tudo com login esvazia a nuvem e o outro aparelho, e o texto avisa', async (t) => {
  relogio(t);
  const nuvem = nuvemCheia();
  const outro = await abrir({ nuvem, conta: 'ana', disco: disco() });
  const app = await abrir({ nuvem, conta: 'ana', disco: disco() });
  await clicar(app, 'Apagar tudo');
  await passarEnvio(t);
  assert.match(app.perguntas[0], /nuvem/);
  assert.match(app.perguntas[0], /outros aparelhos/);
  assert.equal(comprasNaNuvem(nuvem), 0);
  assert.equal(outro.loja.e.compras.length, 0);
  assert.deepEqual(app.disco.chaves(), ['despensa.uid', 'despensa.v1']);
  assert.equal(nuvem.contas.has('ana'), true);
});

test('Apagar tudo sem login limpa só o aparelho; a nuvem volta ao entrar', async (t) => {
  relogio(t);
  const nuvem = nuvemCheia();
  const app = await abrir({ nuvem, disco: disco() });
  await clicar(app, 'Apagar tudo');
  await passarEnvio(t);
  assert.match(app.perguntas[0], /continua lá/);
  assert.deepEqual(app.disco.chaves(), []);
  assert.equal(comprasNaNuvem(nuvem), 1);
  const depois = await abrir({ nuvem, conta: 'ana', disco: app.disco });
  await passarEnvio(t);
  assert.equal(depois.loja.e.compras.length, 1);
  assert.equal(comprasNaNuvem(nuvem), 1);
});

test('Apagar tudo cancelado não muda nada', async (t) => {
  relogio(t);
  const nuvem = nuvemCheia();
  const app = await abrir({ nuvem, conta: 'ana', disco: disco(), aceitar: () => false });
  await clicar(app, 'Apagar tudo');
  await passarEnvio(t);
  assert.equal(app.loja.e.compras.length, 1);
  assert.equal(comprasNaNuvem(nuvem), 1);
});

// ---------- Excluir conta ----------

test('Excluir conta só aparece com login', async () => {
  assert.equal((await abrir({ nuvem: novaNuvem() })).botao('Excluir conta e dados').hidden, true);
  assert.equal((await abrir({ nuvem: nuvemCheia(), conta: 'ana', disco: disco() })).botao('Excluir conta e dados').hidden, false);
});

test('Excluir conta apaga documento, login e aparelho, mesmo com envio pendente', async (t) => {
  relogio(t);
  const nuvem = nuvemCheia();
  const app = await abrir({ nuvem, conta: 'ana', disco: disco() });
  app.loja.salvar(); // deixa um envio agendado
  await clicar(app, 'Excluir conta e dados');
  await passarEnvio(t);
  assert.equal(nuvem.docs.size, 0);
  assert.equal(nuvem.contas.has('ana'), false);
  assert.equal(nuvem.contas.has('bia'), true);
  assert.deepEqual(app.disco.chaves(), []);
  assert.equal(app.loja.e.compras.length, 0);
  assert.equal(app.botao('Excluir conta e dados').hidden, true);
});

test('Excluir conta cancelado não chama a nuvem', async () => {
  const nuvem = nuvemCheia();
  const app = await abrir({ nuvem, conta: 'ana', disco: disco(), aceitar: () => false });
  await clicar(app, 'Excluir conta e dados');
  assert.equal(chamou(nuvem, 'deleteDoc') + chamou(nuvem, 'deleteUser'), 0);
  assert.equal(app.loja.e.compras.length, 1);
});

test('login antigo é confirmado antes de apagar qualquer coisa', async () => {
  const nuvem = nuvemCheia();
  const app = await abrir({ nuvem, conta: 'ana', disco: disco(), loginAntigo: true });
  await clicar(app, 'Excluir conta e dados');
  const ordem = nuvem.chamadas.filter((c) => ['reauthenticateWithPopup', 'deleteDoc', 'deleteUser'].includes(c));
  assert.deepEqual(ordem, ['reauthenticateWithPopup', 'deleteDoc', 'deleteUser']);
});

test('confirmação de login recusada: nada é apagado e a sincronização segue', async (t) => {
  relogio(t);
  for (const codigo of ['auth/popup-closed-by-user', 'auth/user-mismatch']) {
    const nuvem = nuvemCheia();
    nuvem.falhas.reauthenticateWithPopup = codigo;
    const app = await abrir({ nuvem, conta: 'ana', disco: disco(), loginAntigo: true });
    await clicar(app, 'Excluir conta e dados');
    assert.match(app.avisos.at(-1), /Nada foi apagado/);
    assert.equal(chamou(nuvem, 'deleteDoc'), 0);
    app.loja.e.compras.push({ ...estado().compras[0], id: 'c2' });
    app.loja.salvar();
    await passarEnvio(t);
    assert.equal(comprasNaNuvem(nuvem), 2);
  }
});

test('no celular o login é confirmado por redirecionamento, sem apagar antes', async () => {
  const nuvem = nuvemCheia();
  const app = await abrir({ nuvem, conta: 'ana', disco: disco(), loginAntigo: true, celular: true });
  await clicar(app, 'Excluir conta e dados');
  assert.match(app.perguntas.at(-1), /de novo/);
  assert.equal(chamou(nuvem, 'reauthenticateWithRedirect'), 1);
  assert.equal(chamou(nuvem, 'deleteDoc'), 0);
  assert.equal(app.loja.e.compras.length, 1);
});

test('sem internet, falha antes de apagar', async () => {
  const nuvem = nuvemCheia();
  const app = await abrir({ nuvem, conta: 'ana', disco: disco() });
  nuvem.falhas.getIdToken = 'auth/network-request-failed';
  await clicar(app, 'Excluir conta e dados');
  assert.match(app.avisos.at(-1), /Nada foi apagado/);
  assert.equal(chamou(nuvem, 'deleteDoc'), 0);
  assert.equal(app.loja.e.compras.length, 1);
});

test('Firestore recusa: conta e dados ficam, e a sincronização volta', async (t) => {
  relogio(t);
  const nuvem = nuvemCheia();
  nuvem.falhas.deleteDoc = 'permission-denied';
  const app = await abrir({ nuvem, conta: 'ana', disco: disco() });
  await clicar(app, 'Excluir conta e dados');
  assert.match(app.avisos.at(-1), /Nada foi apagado/);
  assert.equal(nuvem.contas.has('ana'), true);
  app.loja.e.compras = [];
  app.loja.salvar();
  await passarEnvio(t);
  assert.equal(comprasNaNuvem(nuvem), 0);
});

test('dados apagados mas login não: avisa, não reenvia e deixa repetir', async (t) => {
  relogio(t);
  const nuvem = nuvemCheia();
  nuvem.falhas.deleteUser = 'auth/network-request-failed';
  const app = await abrir({ nuvem, conta: 'ana', disco: disco() });
  await clicar(app, 'Excluir conta e dados');
  await passarEnvio(t);
  assert.match(app.estado(), /login ainda existe/);
  assert.equal(nuvem.docs.size, 0);
  delete nuvem.falhas.deleteUser;
  await clicar(app, 'Excluir conta e dados');
  assert.equal(nuvem.contas.has('ana'), false);
});

// ---------- outros aparelhos depois da exclusão ----------

test('aparelho aberto não recria os dados: sai da conta e guarda a cópia local', async (t) => {
  relogio(t);
  const nuvem = nuvemCheia();
  const outro = await abrir({ nuvem, conta: 'ana', disco: disco() });
  const app = await abrir({ nuvem, conta: 'ana', disco: disco() });
  await clicar(app, 'Excluir conta e dados');
  outro.ativar();
  outro.loja.salvar();
  await passarEnvio(t);
  assert.equal(nuvem.docs.size, 0);
  assert.equal(outro.loja.e.compras.length, 1);
  assert.match(outro.avisos.concat(app.avisos).join(' '), /excluída em outro aparelho/);
});

test('aparelho que estava fechado não recria os dados ao abrir', async (t) => {
  relogio(t);
  const nuvem = novaNuvem();
  nuvem.contas.delete('ana');
  const app = await abrir({ nuvem, conta: 'ana', disco: disco() });
  app.loja.salvar();
  await passarEnvio(t);
  assert.equal(nuvem.docs.size, 0);
  assert.equal(app.loja.e.compras.length, 1);
});

test('gravação que chega depois da exclusão, antes do aviso, não recria o documento', async (t) => {
  relogio(t);
  const nuvem = nuvemCheia();
  const app = await abrir({ nuvem, conta: 'ana', disco: disco() });
  nuvem.docs.delete(DOC); // sem avisar os ouvintes, como numa fila offline
  app.loja.salvar();
  await passarEnvio(t);
  assert.equal(nuvem.docs.size, 0);
});

test('depois da exclusão, a cópia do outro aparelho entra na conta nova sem perguntar', async (t) => {
  relogio(t);
  for (const aberto of [true, false]) {
    const nuvem = aberto ? nuvemCheia() : novaNuvem();
    if (!aberto) nuvem.contas.delete('ana');
    const outro = await abrir({ nuvem, conta: 'ana', disco: disco() });
    if (aberto) {
      nuvem.docs.delete(DOC);
      for (const o of [...nuvem.ouvintes]) o.fn({ metadata: {}, exists: () => false });
      await assentar();
    }
    // O mesmo Google volta com outro código de conta.
    const volta = await abrir({ nuvem, conta: 'bia', disco: outro.disco });
    await passarEnvio(t);
    assert.deepEqual(volta.perguntas, []);
    assert.equal(volta.loja.e.compras.length, 1);
    assert.equal(JSON.parse(nuvem.docs.get('users/bia/despensa/estado').json).compras.length, 1);
  }
});

test('conta nova, ainda sem documento, sincroniza', async (t) => {
  relogio(t);
  const nuvem = novaNuvem();
  await abrir({ nuvem, conta: 'ana', disco: disco(null) });
  await passarEnvio(t);
  assert.equal(comprasNaNuvem(nuvem), 1);
});

// ---------- cache e política ----------

test('service worker não guarda endereço com texto compartilhado e limpa os antigos', async () => {
  const guardados = ['https://x.test/', 'https://x.test/?text=oferta'];
  const cache = {
    put: async (r) => guardados.push(r.url),
    keys: async () => guardados.map((url) => ({ url })),
    delete: async (r) => guardados.splice(guardados.indexOf(r.url), 1),
  };
  const ouvintes = {};
  const pendentes = [];
  new Function('self', 'caches', 'fetch', 'location', readFileSync(new URL('../web/sw.js', import.meta.url), 'utf8'))(
    { addEventListener: (nome, fn) => { ouvintes[nome] = fn; } }, { open: async () => cache },
    async () => ({ ok: true, clone: () => ({}) }), { origin: 'https://x.test' },
  );
  const evento = (url) => ({ request: { url, method: 'GET' }, waitUntil: (p) => pendentes.push(p), respondWith: (p) => pendentes.push(p) });
  ouvintes.activate(evento());
  ouvintes.fetch(evento('https://x.test/?text=segredo'));
  ouvintes.fetch(evento('https://x.test/app.js'));
  await assentar();
  await Promise.all(pendentes);
  assert.deepEqual(guardados, ['https://x.test/', 'https://x.test/app.js']);
});

test('política: publicada, com link no app e com os nomes reais dos botões', () => {
  const ler = (f) => readFileSync(new URL(`../web/${f}`, import.meta.url), 'utf8');
  const politica = ler('privacidade.html');
  const app = ler('app.js');
  assert.match(ler('index.html'), /href="privacidade\.html"/);
  assert.match(ler('sw.js'), /'privacidade\.html'/);
  for (const nome of ['Excluir conta e dados', 'Apagar tudo', 'Exportar backup']) {
    assert.ok(politica.includes(nome), nome);
    assert.ok(app.includes(`botao('${nome}'`), nome);
  }
});
