// Mostra de quais sites a chave web do Firebase aceita pedidos. Só leitura, sem login e sem dados de usuários.
// Uso: node tools/testar-chave.mjs   (sai com 0 quando a chave está limitada, 1 quando não está)
import { request } from 'node:https';
import { pathToFileURL } from 'node:url';
import config from '../web/firebase-config.js';

const ORIGENS = [
  ['site do app', 'https://falta-em-casa.vercel.app/', true],
  ['endereço antigo', 'https://helian-extrato.vercel.app/', true],
  ['páginas de login', 'https://helian-despensa.firebaseapp.com/', true],
  ['site desconhecido', 'https://site-desconhecido.example/', false],
  ['outro site na Vercel', 'https://site-desconhecido.vercel.app/', false],
  ['sem origem', '', false],
];

const APIS = [
  // Configuração pública do login.
  ['Login', `https://identitytoolkit.googleapis.com/v1/projects?key=${config.apiKey}`],
  // Renovação do login, com um token inválido de propósito: nunca abre sessão.
  ['Renovar login', `https://securetoken.googleapis.com/v1/token?key=${config.apiKey}`, 'grant_type=refresh_token&refresh_token=invalido'],
  // O Firestore fica de fora: ele responde igual sem chave ou com chave inválida. Quem o protege são as regras.
];

// Usa node:https porque o fetch não garante o envio do Referer.
const pedir = (url, referer, corpo) => new Promise((ok, erro) => {
  const headers = { ...(referer && { Referer: referer }), ...(corpo && { 'Content-Type': 'application/x-www-form-urlencoded' }) };
  const req = request(url, { method: corpo ? 'POST' : 'GET', headers, timeout: 15_000 }, (res) => {
    let texto = '';
    res.on('data', (p) => { texto += p; }).on('end', () => ok({ status: res.statusCode, texto })).on('error', erro);
  });
  req.on('timeout', () => req.destroy(new Error('tempo esgotado'))).on('error', erro).end(corpo);
});

// O Google recusa a chave com um motivo próprio ou com um ACCESS_DENIED genérico.
export function classificar({ status, texto }) {
  const motivo = texto.match(/API_KEY_[A-Z_]+/)?.[0];
  if (motivo === 'API_KEY_HTTP_REFERRER_BLOCKED' || texto.includes('"ACCESS_DENIED"') || /requests from referer .* are blocked/i.test(texto)) return 'recusado';
  if (motivo) return `erro: ${motivo}`;
  if (status === 200) return 'aceito';
  if (status === 400 && texto.includes('INVALID_REFRESH_TOKEN')) return 'aceito';
  return `erro: HTTP ${status}`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const linhas = await Promise.all(ORIGENS.flatMap(([nome, referer, permitido]) => APIS.map(async ([api, url, corpo]) => {
    const r = await pedir(url, referer, corpo).then(classificar, (e) => `erro: ${e.message}`);
    return { nome, api, r, bom: r === (permitido ? 'aceito' : 'recusado') };
  })));
  for (const { nome, api, r, bom } of linhas) console.log(`${bom ? 'ok   ' : 'FALHA'} ${nome.padEnd(21)} ${api.padEnd(14)} ${r}`);
  const certo = linhas.every((l) => l.bom);
  console.log(certo ? '\nA chave só aceita os sites do app.' : '\nA chave ainda não está limitada como deveria.');
  process.exitCode = certo ? 0 : 1;
}
