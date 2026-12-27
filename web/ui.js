// Peças de interface: DOM seguro (textContent), avisos, formulários e salvamento.
import { CHAVE, vazio, limpar } from './dados.js';
import { CHAVE as FOLHETOS } from './folhetos.js';

export const $ = (s) => document.querySelector(s);

export function el(tag, props = {}, ...filhos) {
  const svg = tag.startsWith('svg:');
  const n = svg ? document.createElementNS('http://www.w3.org/2000/svg', tag.slice(4)) : document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (!svg && k in n) n[k] = v;
    else n.setAttribute(k, v);
  }
  n.append(...filhos.flat().filter((f) => f !== null && f !== false && f !== undefined && f !== ''));
  return n;
}
export const botao = (texto, onclick, props = {}) => el('button', { type: 'button', textContent: texto, onclick, ...props });
export const link = (texto, rota, className = '') => el('a', { href: `#/${rota}`, textContent: texto, className });

let timer;
export function avisar(msg) {
  const a = $('#aviso');
  a.textContent = msg;
  clearTimeout(timer);
  timer = setTimeout(() => { a.textContent = ''; }, 4000);
}

// ---------- estado ----------

/** Conta que já sincronizou neste aparelho. */
export const DONO = 'despensa.uid';
const ANTIGA = 'helian-despensa';
const CORROMPIDO = `${CHAVE}.corrompido`;

function ler() {
  // Quem usava o app antigo no mesmo endereço mantém os itens e a lista.
  const bruto = localStorage.getItem(CHAVE) ?? localStorage.getItem(ANTIGA);
  if (!bruto) return vazio();
  try { return limpar(JSON.parse(bruto)); } catch {
    localStorage.setItem(CORROMPIDO, bruto);
    return vazio();
  }
}

export const loja = {
  e: ler(),
  desenhar: () => {},
  salvar({ remoto = false } = {}) {
    if (!remoto) loja.e.atualizado = Date.now();
    let ok = true;
    try { localStorage.setItem(CHAVE, JSON.stringify(loja.e)); } catch { ok = false; }
    const foco = document.activeElement?.dataset?.foco;
    loja.desenhar();
    if (foco) $(`[data-foco="${CSS.escape(foco)}"]`)?.focus();
    if (ok && !remoto) dispatchEvent(new CustomEvent('despensa:mudou'));
    if (!ok) avisar('Sem espaço no navegador. Exporte um backup e apague fotos antigas.');
    return ok;
  },
  /** Mudança grande (foto, importação): se não couber, desfaz. */
  tentar(mudar) {
    const antes = JSON.stringify(loja.e);
    mudar();
    if (loja.salvar()) return true;
    loja.e = limpar(JSON.parse(antes));
    loja.salvar();
    avisar('Sem espaço no navegador: nada foi alterado.');
    return false;
  },
  /**
   * Zera este aparelho. Com `nuvem`, o estado vazio é gravado e segue para a conta. Sem ela, o aparelho
   * também esquece a conta: senão o vazio, por ser mais novo, apagaria a nuvem no próximo login.
   */
  apagar({ nuvem = false } = {}) {
    for (const k of [FOLHETOS, ANTIGA, CORROMPIDO, CHAVE]) localStorage.removeItem(k);
    loja.e = vazio();
    if (nuvem) return loja.salvar();
    localStorage.removeItem(DONO);
    loja.desenhar();
    return true;
  },
};
addEventListener('storage', (ev) => { if (ev.key === CHAVE) { loja.e = ler(); loja.desenhar(); } });

// ---------- diálogos ----------

function abrirDialogo(titulo, ...conteudo) {
  const d = el('dialog', {}, el('h2', { textContent: titulo }), ...conteudo);
  d.setAttribute('aria-label', titulo);
  d.onclose = () => d.remove();
  document.body.append(d);
  d.showModal();
  return d;
}

export const entrada = (props) => el('input', props);
export function escolha(opcoes, valor) {
  const s = el('select', {}, opcoes.map((o) => new Option(o, o)));
  s.value = valor;
  return s;
}

/** campos: [nome, rótulo, controle, largo?]. aoSalvar recebe { nome: controle }. */
export function formulario({ titulo, campos, aoSalvar, aoExcluir, enviar = 'Salvar', texto = '' }) {
  const form = el('form', { method: 'dialog' });
  const controles = {};
  for (const [nome, rotulo, ctrl, largo] of campos) {
    ctrl.name = nome;
    controles[nome] = ctrl;
    form.append(el('label', { className: `campo${largo ? ' largo' : ''}${ctrl.type === 'checkbox' ? ' marcar' : ''}` }, el('span', { textContent: rotulo }), ctrl));
  }
  const d = abrirDialogo(titulo, texto && el('p', { textContent: texto }), form);
  form.append(el('div', { className: 'fim' },
    aoExcluir && botao('Excluir', () => { if (confirm('Excluir?')) { d.close(); aoExcluir(); } }),
    botao('Cancelar', () => d.close()),
    el('button', { type: 'submit', className: 'principal', textContent: enviar })));
  form.onsubmit = (ev) => { ev.preventDefault(); d.close(); aoSalvar(controles); };
  return d;
}

export function janela(titulo, corpo, acoes = []) {
  const d = abrirDialogo(titulo, ...corpo);
  d.append(el('div', { className: 'fim' },
    acoes.map(([rotulo, fn]) => botao(rotulo, () => { d.close(); fn(); })),
    botao('Fechar', () => d.close(), { className: 'principal' })));
  return d;
}

/** Reduz a foto (lado maior 900 px por padrão, JPEG) para caber no navegador. */
export async function reduzirFoto(arquivo, lado = 900) {
  const img = await createImageBitmap(arquivo);
  const k = Math.min(1, lado / Math.max(img.width, img.height));
  const c = el('canvas', { width: Math.round(img.width * k), height: Math.round(img.height * k) });
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.65);
}

export function baixar(nome, conteudo, tipo) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  el('a', { href: url, download: nome }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const email = (assunto, linhas) => {
  location.href = `mailto:?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(linhas.join('\n'))}`;
};
