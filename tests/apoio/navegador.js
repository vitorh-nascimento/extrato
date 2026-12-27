// Navegador e Firebase de mentira para rodar app.js e sync.js de verdade no node --test.
// Cada abrir() vale por um aparelho com o app recém-aberto. A `nuvem` é compartilhada entre eles.
import { registerHooks } from 'node:module';

const SDK = 'https://www.gstatic.com/firebasejs/';
const falso = new URL('./firebase-falso.js', import.meta.url).href;
registerHooks({
  resolve(alvo, contexto, seguir) {
    // Os módulos do app guardam estado: cada abertura carrega cópias novas.
    const vez = contexto.parentURL && new URL(contexto.parentURL).searchParams.get('vez');
    if (alvo.startsWith(SDK)) return { url: `${falso}?vez=${vez}`, shortCircuit: true };
    const r = seguir(alvo, contexto);
    if (vez && r.url.includes('/web/')) return { ...r, url: `${r.url}?vez=${vez}` };
    return r;
  },
});

export const novaNuvem = () => ({ docs: new Map(), contas: new Set(['ana', 'bia']), ouvintes: new Set(), chamadas: [], falhas: {} });

function elemento(tag) {
  return {
    tag, filhos: [], dataset: {}, style: {}, textContent: '', hidden: false,
    setAttribute(k, v) { this[k] = v; },
    removeAttribute(k) { delete this[k]; },
    append(...f) { this.filhos.push(...f); },
    replaceChildren(...f) { this.filhos = f; },
    remove() {}, focus() {}, click() { this.onclick?.({ currentTarget: this }); },
  };
}
const todos = (n) => [n, ...(n.filhos ?? []).flatMap(todos)];

export function memoria(inicial = {}) {
  const m = new Map(Object.entries(inicial));
  return {
    getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k),
    chaves: () => [...m.keys()].sort(),
  };
}

const definir = (nome, valor) => Object.defineProperty(globalThis, nome, { value: valor, configurable: true, writable: true });
let vez = 0;

/** Abre o app em Ajustes. conta: uid com sessão ativa, ou null. */
export async function abrir({ nuvem, disco = memoria(), conta = null, loginAntigo = false, celular = false, aceitar = () => true }) {
  const eventos = new EventTarget();
  const fixos = Object.fromEntries(['#tela', '#entrar', '#aviso'].map((s) => [s, elemento(s)]));
  const perguntas = [];
  const avisos = [];
  Object.defineProperty(fixos['#aviso'], 'textContent', { get: () => avisos.at(-1) ?? '', set: (t) => { if (t) avisos.push(t); } });
  // Só um aparelho por vez é dono dos globais: chame ativar() antes de agir em outro.
  const ativar = () => {
    definir('localStorage', disco);
    definir('document', {
      createElement: elemento, createElementNS: (_, t) => elemento(t), body: elemento('body'), activeElement: null,
      querySelector: (s) => fixos[s] ?? null, querySelectorAll: () => [],
    });
    definir('location', { hostname: 'falta-em-casa.vercel.app', host: 'falta-em-casa.vercel.app', hash: '#/ajustes', search: '', pathname: '/', replace() {} });
    definir('navigator', { userAgent: celular ? 'Android' : 'Desktop' });
    definir('matchMedia', () => ({ matches: false }));
    definir('scrollTo', () => {});
    definir('confirm', (t) => { perguntas.push(t); return aceitar(t); });
    definir('addEventListener', (...a) => eventos.addEventListener(...a));
    definir('dispatchEvent', (e) => eventos.dispatchEvent(e));
    definir('firebaseFalso', { nuvem, conta, loginAntigo });
  };
  ativar();
  const n = ++vez;
  await import(`../../web/app.js?vez=${n}`);
  await import(`../../web/sync.js?vez=${n}`);
  const { loja } = await import(`../../web/ui.js?vez=${n}`);
  await assentar();
  const botao = (texto) => todos(fixos['#tela']).find((x) => x.tag === 'button' && x.textContent === texto);
  return { ativar, loja, disco, perguntas, avisos, botao, estado: () => todos(fixos['#tela']).find((x) => x.id === 'sync-status')?.textContent };
}

export const assentar = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };
