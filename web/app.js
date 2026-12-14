import * as d from './dados.js';
import * as folhas from './folhetos.js';
import { secoesDoRadar } from './radar.js';
import { lerFolheto } from './leitor.js';
import { $, el, botao, link, avisar, loja, formulario, janela, entrada, escolha, reduzirFoto, baixar, email } from './ui.js';

const { reais, dataCurta, nomeMes } = d;
// Só da sessão: mês exibido, filtros e busca.
const tela = { mes: d.mesDe(), busca: '', filtro: 'todos', preco: '' };

// ---------- peças ----------

const titulo = (texto, ...extra) => el('h1', {}, el('span', { textContent: texto }), ...extra);
const secao = (texto, ...conteudo) => el('section', {}, texto && el('h2', { textContent: texto }), ...conteudo);
const acoes = (...b) => el('div', { className: 'acoes' }, ...b);
const vazio = (texto, ...extra) => el('div', { className: 'vazio' }, el('p', { textContent: texto }), acoes(...extra));
const exemploBotao = () => botao('Carregar exemplo', () => carregarExemplo(), { className: 'principal' });
const td = (conteudo, className = '') => el('td', { className }, conteudo);
const tabela = (cabecas, linhas) => el('div', { className: 'rolagem' }, el('table', {},
  el('thead', {}, el('tr', {}, cabecas.map(([t, c = '']) => el('th', { textContent: t, className: c, scope: 'col' })))),
  el('tbody', {}, linhas)));

function barra(valor, teto, rotulo) {
  const i = el('i');
  i.style.width = `${teto ? Math.min(100, (valor / teto) * 100) : 0}%`;
  const b = el('div', { className: `barra${teto && valor > teto ? ' estourou' : ''}`, role: 'img' }, i);
  b.setAttribute('aria-label', rotulo);
  return b;
}

function seletorMes() {
  const ir = (n) => () => { tela.mes = d.somarMes(tela.mes, n); desenhar(); };
  const atual = tela.mes >= d.mesDe();
  return el('div', { className: 'mes' },
    botao('‹', ir(-1), { ariaLabel: 'Mês anterior' }),
    el('b', { textContent: nomeMes(tela.mes) }),
    botao('›', ir(1), { ariaLabel: 'Próximo mês', disabled: atual }));
}

function graficoMeses() {
  const ms = d.meses(loja.e, tela.mes);
  const teto = Math.max(...ms.map((m) => m.total), loja.e.orcamento, 1);
  return el('div', { className: 'meses' }, ms.map((m) => {
    const i = el('i');
    i.style.height = `${(m.total / teto) * 150}px`;
    const coluna = botao('', () => { tela.mes = m.ym; desenhar(); }, {
      className: m.ym === tela.mes ? 'atual' : '',
      ariaLabel: `${nomeMes(m.ym)}: ${reais(m.total)}`,
    });
    coluna.append(el('span', { textContent: Math.round(m.total).toLocaleString('pt-BR') }), i, el('span', { textContent: nomeMes(m.ym, { month: 'short' }) }));
    return coluna;
  }));
}

function tendencia(h) {
  if (h.length < 2) return el('span', { textContent: '1 compra' });
  const v = h.map((p) => p.preco);
  const [min, max] = [Math.min(...v), Math.max(...v)];
  const pontos = v.map((p, i) => `${2 + (i * 76) / (v.length - 1)},${26 - ((p - min) / (max - min || 1)) * 24}`).join(' ');
  return el('svg:svg', { class: 'tendencia', viewBox: '0 0 80 28', role: 'img', 'aria-label': `de ${reais(v[0])} a ${reais(v.at(-1))}` },
    el('svg:polyline', { points: pontos }));
}

const variacao = (pct) => el('span', { className: pct > 0 ? 'sobe' : pct < 0 ? 'desce' : '', textContent: `${pct > 0 ? '+' : ''}${pct}%` });

// ---------- ações ----------

function carregarExemplo() {
  const e = loja.e;
  if ((e.estoque.length || e.compras.length || e.recibos.length) && !confirm('Substituir seus dados pelo exemplo?')) return;
  loja.tentar(() => { loja.e = d.exemplo(); });
  tela.mes = d.mesDe();
  avisar('Exemplo carregado. Apague em Ajustes quando quiser.');
}

function formItem(tipo, item = null) {
  const i = item ?? { nome: '', cat: 'Mercearia', un: 'un', qtd: 1, min: 1, preco: 0, local: 'Despensa', validade: '' };
  const estoque = tipo === 'estoque';
  formulario({
    titulo: `${item ? 'Editar' : 'Novo'} item ${estoque ? 'em casa' : 'da lista'}`,
    campos: [
      ['nome', 'Nome', entrada({ value: i.nome, required: true, maxLength: 80, autocomplete: 'off' }), true],
      ['cat', 'Categoria', escolha(d.CATEGORIAS, i.cat)],
      ['un', 'Unidade', escolha(d.UNIDADES, i.un)],
      ['qtd', 'Quantidade', entrada({ type: 'number', min: 0, step: 'any', value: i.qtd, required: true })],
      ['preco', 'Preço unitário (R$)', entrada({ type: 'number', min: 0, step: '0.01', value: i.preco || '' })],
      ...(estoque ? [
        ['min', 'Mínimo', entrada({ type: 'number', min: 0, step: 'any', value: i.min })],
        ['local', 'Onde fica', escolha(d.LOCAIS, i.local)],
        ['validade', 'Validade (vazio: estimada)', entrada({ type: 'date', value: i.validade }), true],
      ] : []),
    ],
    aoExcluir: item && (() => { loja.e[tipo] = loja.e[tipo].filter((x) => x.id !== item.id); loja.salvar(); }),
    aoSalvar: (c) => {
      const nome = c.nome.value.trim();
      if (!nome) return;
      const dados = { nome, cat: c.cat.value, un: c.un.value, qtd: d.num(c.qtd.value), preco: d.num(c.preco.value) };
      if (estoque) {
        Object.assign(dados, { min: d.num(c.min.value), local: c.local.value });
        dados.validade = c.validade.value || d.estimarValidade(dados);
      } else {
        dados.qtd ||= 1;
        dados.ok = item?.ok ?? false;
      }
      const alvo = item && loja.e[tipo].find((x) => x.id === item.id);
      if (alvo) Object.assign(alvo, dados);
      else loja.e[tipo].push({ id: d.novoId(), ...dados });
      loja.salvar();
    },
  });
}

function usarItem(item, perdeu = false) {
  const r = d.usar(loja.e, item, { perdeu });
  loja.salvar();
  const partes = [];
  if (r.salvo) partes.push(`Salvo do lixo: ${reais(r.salvo)}.`);
  if (r.repos) partes.push(`${item.nome} entrou na lista.`);
  if (partes.length) avisar(partes.join(' '));
}

async function guardarRecibo(recibo, arquivo) {
  if (arquivo) {
    try { recibo.foto = await reduzirFoto(arquivo); } catch { avisar('Não consegui ler essa imagem. Recibo salvo sem foto.'); }
  }
  return loja.tentar(() => { loja.e.recibos.unshift(recibo); });
}

function fecharCompra() {
  const marcados = loja.e.lista.filter((l) => l.ok);
  const soma = d.totalLista(loja.e, true);
  const mercados = [...new Set(loja.e.compras.map((c) => c.mercado).filter(Boolean))];
  const mercado = entrada({ required: true, maxLength: 80, autocomplete: 'off' });
  const sugestoes = el('datalist', { id: 'mercados' }, mercados.map((m) => new Option(m, m)));
  mercado.setAttribute('list', 'mercados');
  const janelaForm = formulario({
    titulo: 'Fechar compra',
    texto: `${marcados.length} item(ns) marcados, somando ${reais(soma)}.`,
    enviar: 'Lançar no extrato',
    campos: [
      ['mercado', 'Mercado', mercado, true],
      ['total', 'Total pago (R$)', entrada({ type: 'number', min: 0, step: '0.01', value: soma ? soma.toFixed(2) : '' })],
      ['dia', 'Data', entrada({ type: 'date', value: d.isoData(), required: true })],
      ['foto', 'Foto do recibo (opcional)', entrada({ type: 'file', accept: 'image/*' }), true],
    ],
    aoSalvar: async (c) => {
      let compra;
      const lancou = loja.tentar(() => {
        compra = d.finalizar(loja.e, { mercado: c.mercado.value, totalPago: c.total.value, dia: c.dia.value });
        if (compra) loja.e.fez.compra = true;
      });
      if (!lancou || !compra) return;
      const arquivo = c.foto.files[0];
      const guardou = !arquivo || await guardarRecibo({ id: d.novoId(), data: compra.data, mercado: compra.mercado, total: compra.total, compra: compra.id, foto: '' }, arquivo);
      tela.mes = compra.data.slice(0, 7);
      avisar(guardou ? `Lançado: ${reais(compra.total)}. O estoque foi abastecido.`
        : 'Compra lançada, mas a foto não coube no navegador. Exporte um backup e apague fotos antigas.');
      location.hash = '#/extrato';
    },
  });
  janelaForm.append(sugestoes);
}

function formRecibo() {
  formulario({
    titulo: 'Guardar recibo',
    campos: [
      ['mercado', 'Mercado', entrada({ required: true, maxLength: 80, autocomplete: 'off' }), true],
      ['total', 'Total (R$)', entrada({ type: 'number', min: 0, step: '0.01', required: true })],
      ['dia', 'Data', entrada({ type: 'date', value: d.isoData(), required: true })],
      ['foto', 'Foto', entrada({ type: 'file', accept: 'image/*' }), true],
      ['lancar', 'Lançar no extrato (compra feita fora da lista)', entrada({ type: 'checkbox' }), true],
    ],
    aoSalvar: async (c) => {
      const r = { id: d.novoId(), data: c.dia.value, mercado: c.mercado.value.trim(), total: d.num(c.total.value), compra: '', foto: '' };
      if (c.lancar.checked) {
        r.compra = d.novoId();
        loja.e.compras.push({ id: r.compra, data: r.data, mercado: r.mercado, total: r.total, itens: [] });
      }
      if (await guardarRecibo(r, c.foto.files[0])) avisar('Recibo guardado.');
    },
  });
}

function verRecibo(r) {
  janela(`${r.mercado || 'Mercado'} · ${dataCurta(r.data)}`, [
    r.foto ? el('img', { src: r.foto, alt: `Foto do recibo de ${r.mercado}`, className: 'foto' }) : el('p', { textContent: 'Recibo sem foto neste aparelho.' }),
    el('p', { className: 'grande', textContent: reais(r.total) }),
  ], [['Excluir recibo', () => {
    if (!confirm('Excluir o recibo? O lançamento no extrato continua.')) return;
    loja.e.recibos = loja.e.recibos.filter((x) => x.id !== r.id);
    loja.salvar();
  }]]);
}

function verCompra(c) {
  const recibo = loja.e.recibos.find((r) => r.compra === c.id);
  const itens = c.itens.length
    ? tabela([['Item'], ['Qtd', 'n'], ['Unitário', 'n']], c.itens.map((i) => el('tr', {}, td(i.nome), td(`${i.qtd} ${i.un}`, 'n'), td(reais(i.preco), 'n'))))
    : el('p', { textContent: 'Lançamento sem itens detalhados.' });
  janela(`${c.mercado || 'Mercado'} · ${dataCurta(c.data)}`, [el('p', { className: 'grande', textContent: reais(c.total) }), itens], [
    ...(recibo ? [['Ver recibo', () => verRecibo(recibo)]] : []),
    ...(c.itens.length ? [['Repetir na lista', () => { const n = d.repetirCompra(loja.e, c); loja.salvar(); avisar(`${n} item(ns) na lista.`); }]] : []),
    ['Excluir lançamento', () => {
      if (!confirm('Excluir o lançamento do extrato? O estoque não muda.')) return;
      loja.e.compras = loja.e.compras.filter((x) => x.id !== c.id);
      loja.salvar();
    }],
  ]);
}

// ---------- folhetos ----------

function lerFolhetos() {
  try { return folhas.limpar(JSON.parse(localStorage.getItem(folhas.CHAVE)), d.isoData()); } catch { return []; }
}
// Os vencidos saem na leitura, então gravar já libera o espaço das fotos deles.
function gravarFolhetos(lista) {
  try { localStorage.setItem(folhas.CHAVE, JSON.stringify(lista)); } catch { avisar('Sem espaço no navegador. Apague um folheto ou fotos antigas.'); return false; }
  desenhar();
  return true;
}

function formFolheto(colado = '') {
  const mercados = [...new Set([...loja.e.compras, ...lerFolhetos()].map((c) => c.mercado).filter(Boolean))];
  const mercado = entrada({ required: true, maxLength: 80, autocomplete: 'off' });
  mercado.setAttribute('list', 'mercados');
  formulario({
    titulo: 'Novo folheto',
    texto: 'Cole a mensagem de ofertas do WhatsApp ou digite uma oferta por linha, como “Arroz 5kg 22,90”.',
    campos: [
      ['mercado', 'Mercado', mercado, true],
      ['validade', 'Vale até', entrada({ type: 'date', value: d.emDias(7), min: d.isoData(), required: true })],
      ['ofertas', 'Ofertas', el('textarea', { rows: 6, value: colado }), true],
      ['link', 'Link do folheto (opcional)', entrada({ type: 'url', placeholder: 'https://' }), true],
      ['foto', 'Imagem do folheto (opcional)', entrada({ type: 'file', accept: 'image/*' }), true],
    ],
    aoSalvar: async (c) => {
      const ofertas = folhas.lerOfertas(c.ofertas.value);
      const folheto = { id: d.novoId(), mercado: c.mercado.value.trim(), validade: c.validade.value, link: c.link.value, foto: '', ofertas };
      const arquivo = c.foto.files[0];
      let leitura = '';
      if (arquivo) {
        try {
          folheto.foto = await reduzirFoto(arquivo, 1200);
          // Lê já, a partir de uma cópia maior: mesmo que a foto não caiba, as ofertas ficam.
          avisar('Lendo a foto…');
          const lido = await lerFolheto({ foto: await reduzirFoto(arquivo, 1600), imagens: [] }, () => {});
          folheto.ofertas = [...ofertas, ...lido.ofertas];
          leitura = `${lido.ofertas.length} oferta(s) lidas pela IA. Confira no folheto.`;
        } catch (e) {
          if (!folheto.foto) avisar('Não consegui ler essa imagem. Folheto salvo sem ela.');
          else leitura = e.name === 'Error' ? e.message : 'Não consegui ler a foto agora.';
        }
      }
      const outros = lerFolhetos();
      // As fotos dividem o espaço do navegador com as compras: acima do teto, entra sem a imagem.
      const semImagem = folheto.foto && JSON.stringify([folheto, ...outros]).length > folhas.TETO;
      if (semImagem) folheto.foto = '';
      if (gravarFolhetos(folhas.limpar([folheto, ...outros], d.isoData()))) {
        avisar(leitura ? `${leitura}${semImagem ? ' A imagem não coube.' : ''}`
          : semImagem ? 'Salvo sem a imagem, para não faltar espaço. Use o link do folheto.'
          : ofertas.length ? `${ofertas.length} oferta(s) lidas.` : 'Folheto salvo. Nenhuma linha com preço foi encontrada.');
      }
    },
  }).append(el('datalist', { id: 'mercados' }, mercados.map((m) => new Option(m, m))));
}

// Busca o tabloide do Mortari e os preços do site do Savegnago para os itens da lista.
async function atualizarFolhetos(ev) {
  const b = ev.currentTarget;
  b.disabled = true;
  b.textContent = 'Atualizando…';
  try {
    const q = new URLSearchParams(loja.e.lista.map((l) => ['q', l.nome]));
    const r = await fetch(`/api/ofertas?${q}`, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(r.status);
    const { mortari, savegnago, erros } = await r.json();
    const novos = [
      mortari,
      savegnago.length ? { id: 'auto-savegnago', mercado: 'Savegnago', validade: d.isoData(), link: 'https://www.savegnago.com.br/', ofertas: savegnago } : null,
    ].filter(Boolean);
    // Troca só a importação anterior da mesma fonte; o que foi colado à mão fica.
    // Mesmo tabloide de antes: não perde o que a IA já leu.
    const lido = lerFolhetos().find((f) => f.id === 'auto-mortari');
    if (mortari && lido?.link === mortari.link) mortari.ofertas = lido.ofertas;
    const trocar = new Set(novos.map((f) => f.id));
    const vigentes = folhas.limpar(novos, d.isoData());
    if (!gravarFolhetos([...vigentes, ...lerFolhetos().filter((f) => !trocar.has(f.id))])) return;
    avisar(erros.length ? `Não consegui consultar: ${erros.join(' e ')}.`
      : `${savegnago.length} preço(s) do Savegnago. ${vigentes.some((f) => f.id === 'auto-mortari') ? 'Tabloide do Mortari atualizado.' : 'Sem tabloide vigente do Mortari.'}`);
  } catch {
    avisar('Não consegui atualizar agora. Confira a internet e tente de novo.');
  } finally {
    b.disabled = false;
    b.textContent = 'Atualizar ofertas';
  }
}

const verImagens = (f) => janela(`${f.mercado} · até ${dataCurta(f.validade)}`,
  [f.foto, ...f.imagens].filter(Boolean).map((src, k) => el('img', { src, alt: `Folheto de ${f.mercado}, página ${k + 1}`, className: 'foto', loading: 'lazy' })));

async function lerComIA(ev, id) {
  const b = ev.currentTarget;
  const f = lerFolhetos().find((x) => x.id === id);
  if (!f) return;
  b.disabled = true;
  try {
    const { ofertas, falhas } = await lerFolheto(f, (i, n) => { b.textContent = `Lendo ${i + 1} de ${n}…`; });
    // Relê o armazenamento: o folheto pode ter sido apagado durante a leitura.
    const todos = lerFolhetos();
    const alvo = todos.find((x) => x.id === id);
    if (!alvo) return;
    alvo.ofertas = ofertas;
    if (gravarFolhetos(todos)) avisar(`${ofertas.length} oferta(s) lidas pela IA.${falhas ? ` ${falhas} página(s) falharam.` : ''} Confira no folheto.`);
  } catch (e) {
    avisar(e.name === 'Error' ? e.message : 'Não consegui ler agora. Tente de novo.');
    b.disabled = false;
    b.textContent = 'Ler preços com IA';
  }
}

function porNaLista(oferta) {
  // Quem já está na lista fica como está: preço de folheto não é preço pago.
  const jaTem = loja.e.lista.find((l) => folhas.serve(oferta.nome, l.nome));
  if (jaTem) return avisar(`${jaTem.nome} já está na lista.`);
  const item = d.adicionarNaLista(loja.e, oferta.nome);
  if (!item) return;
  item.preco = oferta.preco;
  loja.salvar();
  avisar(`${item.nome} na lista.`);
}

function folhetosTela() {
  const e = loja.e;
  const folhetos = lerFolhetos();
  const daLista = folhas.ofertasDaLista(e.lista, folhetos);
  return [
    titulo('Folhetos'),
    ...secoesDoRadar(folhetos),
    el('h2', { textContent: 'Tabloides e ofertas salvas' }),
    acoes(botao('Atualizar ofertas', atualizarFolhetos, { className: 'principal' }), botao('Colar oferta', () => formFolheto())),
    el('p', { className: 'nota', textContent: 'Atualizar traz o tabloide do Mortari (imagens) e os preços do site do Savegnago para os itens da sua lista.' }),
    daLista.length ? secao('Preços para a sua lista', el('ul', { className: 'lista' }, daLista.map(({ item, ofertas: [o] }) => {
      const antes = d.resumoPreco(e, item.nome);
      return el('li', {}, el('div', { className: 'cresce' }, el('b', { textContent: item.nome }),
        el('small', {}, `${o.nome} no ${o.mercado}, até ${dataCurta(o.validade)}`,
          // No catálogo, sem tamanho no nome do item, o produto pode ser de outra embalagem.
          antes && o.preco < antes.menor.preco && (!o.catalogo || /\d/.test(item.nome)) ? el('span', { className: 'desce', textContent: ` · abaixo do seu menor (${reais(antes.menor.preco)})` }) : '')),
        el('b', { textContent: reais(o.preco) }));
    }))) : null,
    folhetos.length ? folhetos.map((f) => secao(`${f.mercado} · até ${dataCurta(f.validade)}`,
      acoes(
        f.foto || f.imagens.length ? botao(f.imagens.length ? `Ver tabloide (${f.imagens.length})` : 'Ver imagem', () => verImagens(f)) : null,
        f.foto || f.imagens.length ? botao('Ler preços com IA', (ev) => lerComIA(ev, f.id)) : null,
        f.link ? el('a', { href: f.link, target: '_blank', rel: 'noopener noreferrer', className: 'btn', textContent: f.id === 'auto-savegnago' ? 'Abrir o site' : 'Abrir folheto' }) : null,
        botao('Apagar', () => { if (confirm(`Apagar o folheto de ${f.mercado}?`)) gravarFolhetos(lerFolhetos().filter((x) => x.id !== f.id)); }, { className: 'fraco' })),
      f.id === 'auto-savegnago' ? el('p', { className: 'nota', textContent: 'Preços do site do Savegnago. Na loja de Matão podem ser diferentes.' }) : null,
      f.ofertas.length ? el('ul', { className: 'lista compra' }, f.ofertas.map((o) => el('li', {},
        el('div', { className: 'cresce' }, el('span', { textContent: o.nome }), o.promo ? el('small', { className: 'desce', textContent: ' em promoção' }) : null),
        el('b', { textContent: reais(o.preco) }),
        f.id === 'auto-savegnago' ? null : botao('+ lista', () => porNaLista(o), { ariaLabel: `Pôr ${o.nome} na lista` })))) : null))
      : vazio('Nenhum folheto válido. Toque em “Atualizar ofertas” ou cole as que chegam no WhatsApp.'),
    secao('Onde ver folhetos em Matão', acoes(...folhas.FONTES.map(([nome, href]) => el('a', { href, target: '_blank', rel: 'noopener noreferrer', className: 'btn', textContent: nome }))),
      el('p', { className: 'nota', textContent: 'São páginas de terceiros e algumas ofertas são de outras cidades. Confirme no mercado. Os folhetos salvos ficam só neste aparelho e somem quando vencem.' })),
  ];
}

// ---------- telas ----------

function inicio() {
  const e = loja.e;
  const atual = tela.mes === d.mesDe();
  const gasto = d.gastoNoMes(e, tela.mes);
  const sobra = e.orcamento - gasto;
  const p = d.previsao(e);

  const saldo = el('div', { className: 'saldo' },
    el('p', { textContent: !e.orcamento ? 'Gasto no mês' : sobra >= 0 ? 'Disponível na meta' : 'Acima da meta' }),
    el('b', { textContent: reais(e.orcamento ? Math.abs(sobra) : gasto) }),
    e.orcamento ? el('p', { textContent: `Gasto ${reais(gasto)} de ${reais(e.orcamento)}` }) : link('Definir a meta do mês', 'metas'),
    e.orcamento ? barra(gasto, e.orcamento, `${Math.round((gasto / e.orcamento) * 100)}% da meta usada`) : null);

  const avisos = [];
  if (atual && e.orcamento && p.comLista > e.orcamento) avisos.push([`Com a lista de agora, o mês fecha em ${reais(p.comLista)}, acima da meta.`, 'compra', 'Revisar lista']);
  const emOferta = folhas.ofertasDaLista(e.lista, lerFolhetos());
  if (emOferta.length) avisos.push([`${emOferta.length} item(ns) da lista em oferta nos folhetos.`, 'folhetos', 'Ver ofertas']);
  const venc = d.vencendo(e);
  if (venc.length) avisos.push([`${venc.length} item(ns) vencendo em até 7 dias: ${venc.slice(0, 3).map((i) => i.nome).join(', ')}.`, 'estoque', 'Ver estoque']);
  const falta = d.paraRepor(e);
  if (falta.length) avisos.push([`${falta.length} item(ns) para repor.`, 'compra', 'Ir para a compra']);
  const alta = d.nomesComPreco(e).map((n) => d.resumoPreco(e, n)).filter((r) => r.pct >= 5).sort((a, b) => b.pct - a.pct)[0];
  if (alta) avisos.push([`${alta.nome} subiu ${alta.pct}%. Menor preço: ${reais(alta.menor.preco)}${alta.menor.mercado ? ` no ${alta.menor.mercado}` : ''}.`, 'precos', 'Comparar']);

  const pendente = d.passos(e).filter((x) => !x.feito);
  const cats = d.porCategoria(e, tela.mes);
  const perdas = d.desperdicio(e);

  return [
    titulo('Resumo', seletorMes()),
    saldo,
    pendente.length && !e.guiaFechado ? el('div', { className: 'faixa' },
      el('p', { textContent: `Passo a passo: faltam ${pendente.length}. Próximo: ${pendente[0].titulo.toLowerCase()}.` }),
      acoes(link('Continuar', 'guia', 'btn principal'), botao('Ocultar', () => { e.guiaFechado = true; loja.salvar(); }))) : null,
    atual && e.compras.length ? el('dl', { className: 'numeros' },
      [['No ritmo atual, fecha em', reais(p.ritmo)], ['Com a lista de agora', reais(p.comLista)], ['Salvo do lixo', reais(perdas.salvo)], ['Jogado fora', reais(perdas.perdido)]]
        .map(([k, v]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: v })))) : null,
    avisos.length && atual ? secao('Para resolver', el('ul', { className: 'avisos' }, avisos.map(([texto, rota, acao]) =>
      el('li', {}, el('span', { textContent: texto }), link(acao, rota, 'btn'))))) : null,
    el('div', { className: 'duas' },
      secao('Gasto por mês', graficoMeses()),
      secao('Por categoria', cats.length ? el('ul', { className: 'cats' }, cats.map((c) => el('li', {},
        el('span', { textContent: c.cat }), el('b', { textContent: c.limite ? `${reais(c.total)} de ${reais(c.limite)}` : reais(c.total) }),
        barra(c.total, c.limite || cats[0].total, `${c.cat}: ${reais(c.total)}`)))) : vazio('Sem gasto neste mês.'))),
    !e.compras.length && !e.estoque.length ? vazio('Ainda não há nada aqui. Siga o passo a passo ou veja como fica com dados.', link('Ver passo a passo', 'guia', 'btn'), exemploBotao()) : null,
  ];
}

function extratoTela() {
  const e = loja.e;
  const linhas = d.extrato(e, tela.mes);
  const gasto = d.gastoNoMes(e, tela.mes);
  return [
    titulo('Extrato', seletorMes()),
    linhas.length ? tabela([['Data'], ['Mercado'], ['Valor', 'n'], ...(e.orcamento ? [['Saldo da meta', 'n']] : [])],
      linhas.map(({ compra: c, saldo }) => el('tr', {},
        td(dataCurta(c.data)),
        td(el('div', {}, botao(c.mercado || 'Mercado', () => verCompra(c), { className: 'link' }),
          el('small', { textContent: c.itens.length ? `${c.itens.length} itens` : 'sem itens' }))),
        td(reais(c.total), 'n'),
        e.orcamento ? td(reais(saldo), `n ${saldo < 0 ? 'sobe' : ''}`) : null)))
      : vazio('Nenhum lançamento neste mês. Feche uma compra para ela aparecer aqui.', link('Ir para a compra', 'compra', 'btn principal')),
    linhas.length ? el('p', { className: 'fecho' }, el('span', { textContent: 'Total do mês' }), el('b', { textContent: reais(gasto) })) : null,
    linhas.length ? acoes(
      botao('Enviar por e-mail', () => { email(`Extrato de ${nomeMes(tela.mes)}`, d.textoRelatorio(e, tela.mes)); marcarExportado(); }),
      botao('Baixar CSV', () => exportarCsv()),
      botao('Imprimir ou salvar PDF', () => print())) : null,
  ];
}

function compraTela() {
  const e = loja.e;
  const marcados = e.lista.filter((l) => l.ok);
  const naLista = new Set(e.lista.map((l) => l.nome.toLocaleLowerCase('pt-BR')));
  const sug = e.estoque.map((i) => [i, d.acabaEm(e, i)]).filter(([i, dias]) => !naLista.has(i.nome.toLocaleLowerCase('pt-BR')) && dias !== null && dias <= 10);

  const campo = entrada({ placeholder: 'Ex.: 2 leite', autocomplete: 'off', maxLength: 80, ariaLabel: 'Adicionar à lista' });
  campo.dataset.foco = 'novo';
  const form = el('form', { className: 'entrada' }, campo, el('button', { className: 'principal', textContent: 'Adicionar' }));
  form.onsubmit = (ev) => { ev.preventDefault(); if (d.adicionarNaLista(e, campo.value)) { campo.value = ''; loja.salvar(); } };

  const ofertas = new Map(folhas.ofertasDaLista(e.lista, lerFolhetos()).map(({ item, ofertas: [o] }) => [item.id, o]));
  const linha = (c) => {
    const check = entrada({ type: 'checkbox', checked: c.ok, onchange: () => { c.ok = check.checked; loja.salvar(); } });
    check.dataset.foco = c.id;
    check.setAttribute('aria-label', `Peguei ${c.nome}`);
    const preco = entrada({ type: 'number', min: 0, step: '0.01', value: c.preco || '', inputMode: 'decimal', className: 'preco', onchange: () => { c.preco = d.num(preco.value); loja.salvar(); } });
    preco.dataset.foco = `p${c.id}`;
    preco.setAttribute('aria-label', `Preço unitário de ${c.nome}`);
    const antes = d.resumoPreco(e, c.nome);
    const oferta = ofertas.get(c.id);
    return el('li', { className: c.ok ? 'pego' : '' }, check,
      el('div', { className: 'cresce' }, botao(c.nome, () => formItem('lista', c), { className: 'link' }),
        el('small', { textContent: `${c.qtd} ${c.un}${antes ? ` · menor ${reais(antes.menor.preco)}${antes.menor.mercado ? ` no ${antes.menor.mercado}` : ''}` : ''}${oferta ? ` · oferta ${reais(oferta.preco)} no ${oferta.mercado}` : ''}` })),
      el('label', { className: 'unit' }, el('span', { textContent: 'R$' }), preco),
      botao('×', () => { e.lista = e.lista.filter((x) => x.id !== c.id); loja.salvar(); }, { ariaLabel: `Remover ${c.nome}` }));
  };
  const cats = [...new Set(e.lista.map((c) => c.cat))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const cesta = d.cestaPorMercado(e);

  return [
    titulo('Compra', el('b', { textContent: reais(d.totalLista(e)) })),
    form,
    sug.length ? el('div', { className: 'chips' }, el('span', { textContent: 'Acabando:' }),
      sug.map(([i, dias]) => botao(`+ ${i.nome} (${dias}d)`, () => { d.adicionarNaLista(e, i.nome); loja.salvar(); }))) : null,
    acoes(
      botao('Repor o que falta', () => { const n = d.repor(e); loja.salvar(); avisar(n ? `${n} item(ns) na lista.` : 'Nada novo para repor.'); }),
      botao('Enviar lista', () => email('Lista de compras', d.textoLista(e)), { disabled: !e.lista.length }),
      navigator.share ? botao('Compartilhar', () => navigator.share({ title: 'Lista de compras', text: d.textoLista(e).join('\n') }).catch(() => {}), { disabled: !e.lista.length }) : null),
    cats.length ? cats.map((cat) => secao(cat, el('ul', { className: 'lista compra' }, e.lista.filter((c) => c.cat === cat).map(linha))))
      : vazio('Lista vazia. Escreva um item acima ou toque em “Repor o que falta”.'),
    cesta.length ? secao('Onde a lista sai mais barata', tabela([['Mercado'], ['Itens com preço', 'n'], ['Estimativa', 'n']],
      cesta.map((m) => el('tr', {}, td(m.mercado), td(`${m.com} de ${m.de}`, 'n'), td(reais(m.total), 'n'))))) : null,
    e.lista.length ? el('div', { className: 'fechar' },
      el('p', {}, el('small', { textContent: `No carrinho (${marcados.length})` }), el('b', { textContent: reais(d.totalLista(e, true)) })),
      botao('Fechar compra', fecharCompra, { className: 'principal', disabled: !marcados.length })) : null,
  ];
}

function estoqueTela() {
  const e = loja.e;
  const corpo = el('div');
  const filtrar = () => {
    const q = tela.busca.toLocaleLowerCase('pt-BR');
    const itens = e.estoque
      .filter((i) => i.nome.toLocaleLowerCase('pt-BR').includes(q))
      .filter((i) => tela.filtro === 'todos' || (tela.filtro === 'repor' ? d.statusEstoque(i) !== 'OK' : tela.filtro === 'vencendo' ? i.qtd > 0 && d.diasParaVencer(i.validade) !== null && d.diasParaVencer(i.validade) <= 7 : i.local === tela.filtro))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    corpo.replaceChildren(itens.length ? el('ul', { className: 'lista' }, itens.map((i) => {
      const dias = d.diasParaVencer(i.validade);
      const acaba = d.acabaEm(e, i);
      const usar = botao('Usei 1', () => usarItem(i), { disabled: !i.qtd });
      usar.dataset.foco = i.id;
      return el('li', {},
        el('div', { className: 'cresce' }, botao(i.nome, () => formItem('estoque', i), { className: 'link' }),
          el('small', {}, `${i.qtd} ${i.un} · ${i.local}`,
            d.statusEstoque(i) !== 'OK' ? el('span', { className: 'sobe', textContent: ' · repor' }) : acaba !== null ? ` · acaba em ${acaba} dias` : '',
            i.qtd && dias !== null && dias <= 7 ? el('span', { className: 'sobe', textContent: dias < 0 ? ' · vencido' : ` · vence em ${dias} dias` }) : '')),
        usar,
        botao('+1', () => { i.qtd = Math.round((i.qtd + 1) * 100) / 100; loja.salvar(); }, { ariaLabel: `Somar 1 em ${i.nome}` }),
        botao('Joguei fora', () => { if (confirm(`Registrar 1 de "${i.nome}" como jogado fora?`)) usarItem(i, true); }, { className: 'fraco', disabled: !i.qtd }));
    })) : vazio(e.estoque.length ? 'Nada com esse filtro.' : 'Cadastre o que você tem em casa.', !e.estoque.length ? exemploBotao() : null));
  };
  filtrar();
  const busca = entrada({ type: 'search', value: tela.busca, placeholder: 'Buscar item', ariaLabel: 'Buscar item', oninput: () => { tela.busca = busca.value; filtrar(); } });
  const filtro = el('select', { ariaLabel: 'Filtrar', onchange: () => { tela.filtro = filtro.value; filtrar(); } },
    [['todos', 'Todos'], ['repor', 'Para repor'], ['vencendo', 'Vencendo'], ...d.LOCAIS.map((l) => [l, l])].map(([v, t]) => new Option(t, v)));
  filtro.value = tela.filtro;
  return [
    titulo('Estoque', botao('Novo item', () => formItem('estoque'), { className: 'principal' })),
    el('div', { className: 'entrada' }, busca, filtro),
    corpo,
  ];
}

function precosTela() {
  const e = loja.e;
  if (e.compras.length && !e.fez.precos) { e.fez.precos = true; queueMicrotask(() => loja.salvar()); }
  const nomes = d.nomesComPreco(e);
  if (!nomes.length) return [titulo('Preços'), vazio('O histórico nasce das compras fechadas, com o preço de cada item.', link('Ir para a compra', 'compra', 'btn principal'), exemploBotao())];
  const resumos = nomes.map((n) => d.resumoPreco(e, n)).sort((a, b) => b.pct - a.pct);
  const escolhido = resumos.find((r) => r.nome === tela.preco);
  return [
    titulo('Preços'),
    escolhido ? secao(escolhido.nome,
      el('dl', { className: 'numeros' }, [['Último', escolhido.agora], ['Menor', escolhido.menor.preco], ['Média', escolhido.media], ['Maior', escolhido.maior]]
        .map(([k, v]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: reais(v) })))),
      tabela([['Data'], ['Mercado'], ['Preço', 'n']], [...escolhido.h].reverse().map((p) => el('tr', {}, td(dataCurta(p.data)), td(p.mercado || 'não informado'), td(reais(p.preco), 'n'))))) : null,
    secao('Todos os itens', tabela([['Item'], ['Tendência', 'opcional'], ['Último', 'n'], ['Menor', 'n'], ['Variação', 'n']],
      resumos.map((r) => el('tr', {},
        td(el('div', {}, botao(r.nome, () => { tela.preco = r.nome; desenhar(); scrollTo(0, 0); }, { className: 'link' }), el('small', { textContent: r.menor.mercado ? `menor no ${r.menor.mercado}` : '' }))),
        td(tendencia(r.h), 'opcional'), td(reais(r.agora), 'n'), td(reais(r.menor.preco), 'n'), td(variacao(r.pct), 'n'))))),
  ];
}

function recibosTela() {
  const e = loja.e;
  return [
    titulo('Recibos', botao('Guardar recibo', formRecibo, { className: 'principal' })),
    e.recibos.length ? el('ul', { className: 'recibos' }, [...e.recibos].sort((a, b) => b.data.localeCompare(a.data)).map((r) => {
      const b = botao('', () => verRecibo(r));
      b.append(r.foto ? el('img', { src: r.foto, alt: '' }) : el('span', { className: 'sem', textContent: 'sem foto' }),
        el('b', { textContent: reais(r.total) }), el('span', { textContent: `${r.mercado || 'Mercado'} · ${dataCurta(r.data)}` }));
      return el('li', {}, b);
    })) : vazio('Nenhum recibo guardado. Anexe a foto ao fechar a compra ou guarde um aqui.'),
    el('p', { className: 'nota', textContent: 'As fotos ficam neste aparelho e ocupam o espaço do navegador.' }),
  ];
}

function metasTela() {
  const e = loja.e;
  const geral = entrada({ type: 'number', min: 0, step: '10', value: e.orcamento || '', inputMode: 'decimal' });
  const limites = d.CATEGORIAS.map((cat) => [cat, entrada({ type: 'number', min: 0, step: '10', value: e.limites[cat] || '', inputMode: 'decimal' })]);
  const auto = entrada({ type: 'checkbox', checked: e.autoRepor });
  const form = el('form', { className: 'metas' },
    el('label', { className: 'meta-geral' }, el('span', { textContent: 'Meta do mês para o mercado (R$)' }), geral),
    el('h2', { textContent: 'Limite por categoria (opcional)' }),
    el('div', { className: 'grade' }, limites.map(([cat, c]) => el('label', {}, el('span', { textContent: cat }), c))),
    el('label', { className: 'marcar' }, auto, el('span', { textContent: 'Pôr na lista quando um item chegar ao mínimo' })),
    el('button', { className: 'principal', textContent: 'Salvar metas' }));
  form.onsubmit = (ev) => {
    ev.preventDefault();
    e.orcamento = d.num(geral.value);
    e.limites = Object.fromEntries(limites.map(([cat, c]) => [cat, d.num(c.value)]).filter(([, v]) => v));
    e.autoRepor = auto.checked;
    loja.salvar();
    avisar('Metas salvas.');
  };
  return [titulo('Metas'), form];
}

function marcarExportado() { loja.e.fez.exportar = true; loja.salvar(); }
function exportarCsv() { baixar(`extrato-${d.isoData()}.csv`, d.csv(loja.e), 'text/csv;charset=utf-8'); marcarExportado(); }

function ajustesTela() {
  const e = loja.e;
  const arquivo = entrada({ type: 'file', accept: 'application/json', hidden: true });
  arquivo.onchange = async () => {
    const f = arquivo.files[0];
    arquivo.value = '';
    if (!f) return;
    try {
      if (f.size > 8e6) throw new Error('grande');
      const novo = d.limpar(JSON.parse(await f.text()));
      if (!confirm('Substituir os dados atuais pelo backup?')) return;
      if (loja.tentar(() => { loja.e = novo; })) avisar('Backup importado.');
    } catch { avisar('Esse arquivo não é um backup válido.'); }
  };
  return [
    titulo('Ajustes'),
    secao('Relatórios', acoes(
      botao('Enviar resumo do mês', () => { email('Resumo do mercado', d.textoRelatorio(e)); marcarExportado(); }),
      botao('Baixar CSV (planilha)', exportarCsv, { disabled: !e.compras.length }))),
    secao('Backup', el('p', { textContent: 'O arquivo leva estoque, lista, compras, metas e recibos com as fotos.' }), acoes(
      botao('Exportar backup', () => { baixar(`extrato-backup-${d.isoData()}.json`, JSON.stringify(e), 'application/json'); marcarExportado(); }),
      botao('Importar backup', () => arquivo.click()), arquivo)),
    secao('Conta e nuvem', el('p', { id: 'sync-status', textContent: estadoSync }),
      acoes(botao('Entrar com Google', () => dispatchEvent(new CustomEvent('despensa:entrar')), { hidden: !temNuvem || logado }),
        botao('Sair', () => dispatchEvent(new CustomEvent('despensa:sair')), { hidden: !logado }))),
    secao('Dados de teste', acoes(exemploBotao(), botao('Apagar tudo', () => {
      if (!confirm('Apagar estoque, lista, compras, metas e recibos deste aparelho?')) return;
      loja.e = d.vazio();
      localStorage.removeItem(folhas.CHAVE);
      loja.salvar();
      avisar('Dados apagados.');
    }, { className: 'perigo' }))),
  ];
}

function guiaTela() {
  const lista = d.passos(loja.e);
  const feitos = lista.filter((p) => p.feito).length;
  const proximo = lista.find((p) => !p.feito);
  return [
    titulo('Como usar'),
    el('p', { textContent: `${feitos} de ${lista.length} passos feitos. Cada passo se marca sozinho quando você faz.` }),
    barra(feitos, lista.length, `${feitos} de ${lista.length} passos`),
    el('ol', { className: 'passos' }, lista.map((p, k) => el('li', { className: p.feito ? 'feito' : p === proximo ? 'agora' : '' },
      el('span', { className: 'num', textContent: p.feito ? '✓' : String(k + 1) }),
      el('div', {}, el('h2', { textContent: p.titulo }), el('p', { textContent: p.detalhe }),
        p.feito ? el('small', { textContent: 'Feito' }) : null),
      link(p.acao, p.rota, `btn${p === proximo ? ' principal' : ''}`)))),
    secao('Para instalar no celular', el('p', { textContent: 'No Android, abra o menu do Chrome e toque em “Instalar app”. No iPhone, abra no Safari, toque em compartilhar e em “Adicionar à Tela de Início”.' })),
    !loja.e.estoque.length && !loja.e.compras.length ? acoes(exemploBotao()) : null,
  ];
}

const maisTela = () => [titulo('Mais'), el('ul', { className: 'avisos' },
  [['Folhetos', 'folhetos', 'Ofertas dos mercados'], ['Preços', 'precos', 'Histórico e menor preço'], ['Recibos', 'recibos', 'Fotos das notas'], ['Metas', 'metas', 'Meta do mês e limites'], ['Ajustes', 'ajustes', 'E-mail, planilha e backup'], ['Como usar', 'guia', 'Passo a passo']]
    .map(([t, rota, det]) => el('li', {}, el('span', { textContent: det }), link(t, rota, 'btn'))))];

// ---------- rotas e nuvem ----------

const TELAS = { inicio, folhetos: folhetosTela, extrato: extratoTela, compra: compraTela, estoque: estoqueTela, precos: precosTela, recibos: recibosTela, metas: metasTela, ajustes: ajustesTela, guia: guiaTela, mais: maisTela };

let temNuvem = false;
let logado = false;
let estadoSync = 'Sincronização não configurada. Os dados ficam só neste navegador.';
$('#entrar').onclick = () => dispatchEvent(new CustomEvent('despensa:entrar'));
addEventListener('despensa:sync', (ev) => {
  ({ temNuvem, logado, texto: estadoSync } = ev.detail);
  $('#entrar').hidden = !temNuvem || logado;
  if (rota() === 'ajustes') desenhar();
});

const rota = () => {
  const r = location.hash.slice(2);
  return Object.hasOwn(TELAS, r) ? r : 'inicio';
};

function desenhar() {
  const atual = rota();
  $('#tela').replaceChildren(...TELAS[atual]().flat().filter(Boolean));
  for (const a of document.querySelectorAll('nav a')) {
    const aqui = a.hash === `#/${atual}` || (a.hash === '#/mais' && ['folhetos', 'precos', 'recibos', 'metas', 'ajustes', 'guia'].includes(atual));
    if (aqui) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  for (const c of document.querySelectorAll('[data-conta]')) c.textContent = loja.e.lista.length || '';
}
loja.desenhar = desenhar;
// Folheto vencido sai do armazenamento ao abrir o app, mesmo sem visitar a aba.
if (localStorage.getItem(folhas.CHAVE)) gravarFolhetos(lerFolhetos());

addEventListener('hashchange', () => {
  if (location.hash === '#tela') return;
  document.querySelector('dialog')?.close();
  desenhar();
  scrollTo(0, 0);
});
// Mensagem compartilhada do WhatsApp para o app instalado (share_target do manifesto).
const chegou = new URLSearchParams(location.search);
const compartilhado = ['title', 'text', 'url'].map((k) => chegou.get(k)).filter(Boolean).join('\n');
if (compartilhado) history.replaceState(null, '', `${location.pathname}#/folhetos`);
// Primeiro uso, sem nada salvo: abre no passo a passo.
if (!location.hash && !loja.e.atualizado) location.replace('#/guia');
desenhar();
if (compartilhado) formFolheto(compartilhado);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
