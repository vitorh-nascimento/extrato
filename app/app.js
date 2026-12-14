import { CATEGORIAS, UNIDADES, LOCAIS, estadoVazio, sanear, statusEstoque, diasParaVencer, estimarValidade, reporLista, finalizarCompra, isoData, novoId } from './logic.js';

const CHAVE = 'helian-despensa';
const $ = (s) => document.querySelector(s);
const reais = (n) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

function carregar() {
  const bruto = localStorage.getItem(CHAVE);
  if (!bruto) return estadoVazio();
  try {
    return sanear(JSON.parse(bruto));
  } catch {
    // Guarda o conteúdo ilegível antes que o próximo salvamento o sobrescreva.
    localStorage.setItem(`${CHAVE}-corrompido`, bruto);
    return estadoVazio();
  }
}
let estado = carregar();

let timer;
function avisar(msg) {
  $('#aviso').textContent = msg;
  clearTimeout(timer);
  timer = setTimeout(() => { $('#aviso').textContent = ''; }, 3500);
}

function salvar() {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(estado));
  } catch {
    avisar('Não consegui salvar neste navegador. Exporte um backup.');
  }
  desenhar();
}

// Monta elementos com textContent: nada digitado pelo usuário vira HTML.
function el(tag, props = {}, ...filhos) {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...filhos);
  return n;
}
const botao = (texto, rotulo, onclick) => {
  const b = el('button', { type: 'button', textContent: texto, onclick });
  b.setAttribute('aria-label', rotulo);
  return b;
};

function linhaEstoque(it) {
  const status = statusEstoque(it);
  const dias = diasParaVencer(it.validade);
  const detalhe = el('small', {}, `${it.local} · mín. ${it.min} ${it.un}`);
  if (status !== 'OK') detalhe.append(' · ', el('span', { className: 'tag bad', textContent: status === 'BAIXO' ? 'Baixo' : 'Acabou' }));
  if (dias !== null && it.qtd > 0 && dias <= 7) {
    detalhe.append(' · ', el('span', { className: 'tag bad', textContent: dias < 0 ? 'Vencido' : dias === 0 ? 'Vence hoje' : `Vence em ${dias}d` }));
  }
  const info = el('button', { type: 'button', className: 'info', onclick: () => abrir('estoque', it) },
    el('strong', { textContent: it.nome }), detalhe);
  const mudar = (d) => () => {
    it.qtd = Math.max(0, Math.round((it.qtd + d) * 100) / 100);
    salvar();
    $(`[data-foco="${it.id}${d}"]`)?.focus();
  };
  const menos = botao('−', `Tirar 1 de ${it.nome}`, mudar(-1));
  const mais = botao('+', `Somar 1 em ${it.nome}`, mudar(1));
  menos.dataset.foco = `${it.id}-1`;
  mais.dataset.foco = `${it.id}1`;
  return el('li', { className: 'item' }, info, menos, el('span', { className: 'qtd', textContent: `${it.qtd} ${it.un}` }), mais);
}

function linhaLista(c) {
  const check = el('input', { type: 'checkbox', checked: c.ok, onchange: () => { c.ok = check.checked; salvar(); $(`[data-foco="${c.id}"]`)?.focus(); } });
  check.setAttribute('aria-label', `Peguei ${c.nome}`);
  check.dataset.foco = c.id;
  const info = el('button', { type: 'button', className: 'info', onclick: () => abrir('lista', c) },
    el('strong', { textContent: c.nome }),
    el('small', { textContent: `${c.qtd} ${c.un} · ${c.cat}${c.preco ? ` · ${reais(c.preco * c.qtd)}` : ''}` }));
  return el('li', { className: `item${c.ok ? ' feito' : ''}` }, check, info);
}

const vazio = (texto) => el('li', { className: 'vazio', textContent: texto });

function desenhar() {
  const busca = $('#busca').value.trim().toLocaleLowerCase('pt-BR');
  const urgencia = (i) => (statusEstoque(i) === 'OK' ? 1 : 0);
  const itens = estado.estoque
    .filter((i) => i.nome.toLocaleLowerCase('pt-BR').includes(busca))
    .sort((a, b) => urgencia(a) - urgencia(b) || a.nome.localeCompare(b.nome, 'pt-BR'));
  $('#estoque').replaceChildren(...(itens.length ? itens.map(linhaEstoque) : [vazio(busca ? 'Nada com esse nome.' : 'Despensa vazia. Cadastre o primeiro item.')]));

  $('#n-total').textContent = estado.estoque.length;
  $('#n-baixo').textContent = estado.estoque.filter((i) => statusEstoque(i) !== 'OK').length;
  $('#n-vence').textContent = estado.estoque.filter((i) => i.qtd > 0 && i.validade && diasParaVencer(i.validade) <= 7).length;

  const lista = [...estado.lista].sort((a, b) => a.ok - b.ok || a.cat.localeCompare(b.cat, 'pt-BR'));
  $('#lista').replaceChildren(...(lista.length ? lista.map(linhaLista) : [vazio('Lista vazia.')]));
  const soma = (l) => l.reduce((s, c) => s + c.preco * c.qtd, 0);
  $('#total').textContent = lista.length ? `Estimado: ${reais(soma(lista))} · no carrinho: ${reais(soma(lista.filter((c) => c.ok)))}` : '';
  $('#n-lista').textContent = estado.lista.length || '';
  $('#finalizar').disabled = !estado.lista.some((c) => c.ok);
}

const form = $('#form');
const campos = form.elements;
let alvo; // { tipo: 'estoque' | 'lista', item: objeto em edição ou null }

for (const [nome, opcoes] of [['cat', CATEGORIAS], ['un', UNIDADES], ['local', LOCAIS]]) {
  campos[nome].append(...opcoes.map((o) => new Option(o, o)));
}

function abrir(tipo, item = null) {
  alvo = { tipo, item };
  form.reset();
  const ini = item ?? { qtd: 1, min: 1 };
  for (const [k, v] of Object.entries(ini)) if (campos[k]) campos[k].value = v;
  form.querySelectorAll('.so-estoque').forEach((n) => { n.hidden = tipo !== 'estoque'; });
  $('#dialogo-titulo').textContent = `${item ? 'Editar' : 'Novo'} item ${tipo === 'lista' ? 'da lista' : 'do estoque'}`;
  $('#excluir').hidden = !item;
  $('#dialogo').showModal();
}

form.addEventListener('submit', (ev) => {
  const nome = campos.nome.value.trim();
  if (!nome) { ev.preventDefault(); campos.nome.focus(); return; }
  const dados = { nome, cat: campos.cat.value, un: campos.un.value, qtd: +campos.qtd.value || 0, preco: +campos.preco.value || 0 };
  if (alvo.tipo === 'estoque') {
    Object.assign(dados, { min: +campos.min.value || 0, local: campos.local.value });
    dados.validade = campos.validade.value || estimarValidade(dados);
  } else {
    dados.ok = alvo.item?.ok ?? false;
    dados.qtd = dados.qtd || 1;
  }
  if (alvo.item) Object.assign(alvo.item, dados);
  else estado[alvo.tipo].push({ id: novoId(), ...dados });
  salvar();
});

$('#excluir').onclick = () => {
  if (!confirm(`Excluir "${alvo.item.nome}"?`)) return;
  estado[alvo.tipo] = estado[alvo.tipo].filter((x) => x !== alvo.item);
  $('#dialogo').close();
  salvar();
};
$('#cancelar').onclick = () => $('#dialogo').close();
$('#novo-estoque').onclick = () => abrir('estoque');
$('#novo-lista').onclick = () => abrir('lista');
$('#busca').oninput = desenhar;

$('#repor').onclick = () => {
  const n = reporLista(estado, novoId);
  salvar();
  avisar(n ? `${n} item(ns) adicionados à lista.` : 'Nada novo para repor.');
};
$('#finalizar').onclick = () => {
  const { itens, total } = finalizarCompra(estado, novoId);
  salvar();
  avisar(`${itens} item(ns) guardados no estoque. Total: ${reais(total)}.`);
};

for (const b of document.querySelectorAll('[data-aba]')) {
  b.onclick = () => {
    for (const o of document.querySelectorAll('[data-aba]')) o.setAttribute('aria-pressed', String(o === b));
    $('#aba-estoque').hidden = b.dataset.aba !== 'estoque';
    $('#aba-lista').hidden = b.dataset.aba !== 'lista';
    $('#titulo').textContent = b.dataset.aba === 'estoque' ? 'Estoque' : 'Lista de compras';
  };
}

$('#exportar').onclick = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(estado, null, 2)], { type: 'application/json' }));
  el('a', { href: url, download: `despensa-${isoData()}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$('#importar').onclick = () => $('#arquivo').click();
$('#arquivo').onchange = async (ev) => {
  const arquivo = ev.target.files[0];
  ev.target.value = '';
  if (!arquivo) return;
  try {
    if (arquivo.size > 1e6) throw new Error('Arquivo grande demais.');
    const novo = sanear(JSON.parse(await arquivo.text()));
    if (!confirm('Substituir a despensa atual pelo backup?')) return;
    estado = novo;
    salvar();
    avisar('Backup importado.');
  } catch (e) {
    avisar(e instanceof SyntaxError ? 'Arquivo não é um JSON válido.' : e.message);
  }
};

// Outra aba do mesmo navegador salvou: recarrega para não sobrescrever.
window.addEventListener('storage', (e) => { if (e.key === CHAVE) { estado = carregar(); desenhar(); } });

desenhar();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('../sw.js');
