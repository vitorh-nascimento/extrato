// Folhetos de mercado: leitura do texto de oferta e cruzamento com a lista. Sem DOM.
// Ficam numa chave própria do localStorage, só neste aparelho (não entram na sincronização).

export const CHAVE = 'despensa.folhetos';
/** Máximo de caracteres guardados, contando as imagens (o navegador dá uns 5 milhões ao app todo). */
export const TETO = 1_500_000;

/** Onde ver folhetos em Matão-SP. São páginas de terceiros: o app só abre o link. */
export const FONTES = [
  ['Kimbino Matão', 'https://www.kimbino.com.br/cidade/matao/categoria/supermercados/'],
  ['Tiendeo Matão', 'https://www.tiendeo.com.br/matao/supermercados'],
  ['Matãonet (tabloide do Mortari)', 'https://mataonet.com.br/?s=mortari'],
];

const texto = (v, max = 80) => String(v ?? '').slice(0, max).trim();
const preco = (v) => (Number.isFinite(+v) && +v > 0 && +v < 1e5 ? Math.round(+v * 100) / 100 : 0);

/** Só endereço http(s): um "javascript:" colado não pode virar link. */
export function linkSeguro(v) {
  try {
    const u = new URL(String(v ?? '').trim());
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : '';
  } catch { return ''; }
}

// "22,90" ou "22.90", sem pegar medida ("1,50 L", "2.25kg").
const PRECO = /(?:r\$\s*)?(?<![\d.,])(\d{1,3}(?:\.\d{3})*,\d{2}|\d{1,4}\.\d{2})(?![\d.,])(?!\s*(?:kg|g|ml|l|litros?)\b)/gi;

/** Uma oferta por linha com preço, no formato que se copia do WhatsApp. */
export function lerOfertas(bruto) {
  const ofertas = [];
  let anterior = '';
  for (const linha of String(bruto ?? '').slice(0, 20000).split(/\r?\n/)) {
    const limpa = linha.replace(/[\p{Extended_Pictographic}️*_~]/gu, ' ').replace(/\s+/g, ' ').trim();
    const achados = [...limpa.matchAll(PRECO)];
    const sobra = (achados.length ? limpa.slice(0, achados[0].index) : limpa)
      .replace(/(?:[\s.:\-–—=|>]|\b(?:por|apenas|só|de)\b|r\$)+$/giu, '')
      .replace(/^[\s.:\-–—•>]+/, '');
    if (!achados.length) { anterior = /\p{L}{3}/u.test(sobra) ? sobra : ''; continue; }
    // Preço sozinho na linha: o nome veio na linha de cima.
    const nome = texto(/\p{L}{2}/u.test(sobra) ? sobra : anterior);
    // "de 9,99 por 7,99": vale o último.
    const valor = preco(achados.at(-1)[1].replace(/\.(?=\d{3})/g, '').replace(',', '.'));
    if (nome && valor) ofertas.push({ nome, preco: valor });
    anterior = '';
  }
  return ofertas.slice(0, 200);
}

/** Campos que só existem em oferta lida por IA: página, preço antigo e recorte da foto. */
function daLeitura(o) {
  if (!Number.isInteger(o?.p)) return {};
  const c = o.caixa;
  const recorte = Array.isArray(c) && c.length === 4 && c.every((n) => n >= 0 && n <= 1) && c[2] > 0 && c[3] > 0 && o.razao > 0;
  return { p: o.p, ...(preco(o.de) ? { de: preco(o.de) } : {}), ...(recorte ? { caixa: c.map(Number), razao: +o.razao } : {}) };
}

/** Aceita o que está salvo (entrada não confiável) e descarta o que venceu. */
export function limpar(dados, hoje) {
  return (Array.isArray(dados) ? dados : [])
    .filter((f) => f && typeof f === 'object' && /^\d{4}-\d{2}-\d{2}$/.test(f.validade) && f.validade >= hoje)
    .map((f) => ({
      id: texto(f.id, 40),
      mercado: texto(f.mercado),
      validade: f.validade,
      link: linkSeguro(f.link),
      foto: /^data:image\//.test(f.foto) ? f.foto : '',
      imagens: (Array.isArray(f.imagens) ? f.imagens : []).map((u) => linkSeguro(u)).filter((u) => u.startsWith('https://mataonet.com.br/')).slice(0, 20),
      ofertas: (Array.isArray(f.ofertas) ? f.ofertas : [])
        .map((o) => ({ nome: texto(o?.nome, 120), preco: preco(o?.preco), ...(o?.promo ? { promo: true } : {}), ...daLeitura(o) }))
        .filter((o) => o.nome && o.preco),
    }));
}

// "5kg" e "5 kg" são a mesma coisa.
const palavras = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/(\d)(?=[a-z])/g, '$1 ')
  .split(/[^a-z0-9]+/).filter(Boolean).map((p) => (p.length > 3 ? p.replace(/s$/, '') : p));

/** A oferta serve para o item quando tem todas as palavras do nome dele. */
export function serve(oferta, item) {
  const da = new Set(palavras(oferta));
  const doItem = palavras(item);
  return doItem.length > 0 && doItem.every((p) => da.has(p));
}

/** "Arroz" não é "Vinagre de arroz": em catálogo, a primeira palavra tem de bater. */
export const mesmoTipo = (oferta, item) => palavras(oferta)[0] === palavras(item)[0];

/** Para cada item da lista com oferta, da mais barata para a mais cara. */
export function ofertasDaLista(lista, folhetos) {
  const todas = folhetos.flatMap((f) => f.ofertas.map((o) => ({ ...o, mercado: f.mercado, validade: f.validade, catalogo: f.id === 'auto-savegnago' })));
  return lista
    .map((item) => ({ item, ofertas: todas.filter((o) => serve(o.nome, item.nome)).sort((a, b) => a.preco - b.preco) }))
    .filter((x) => x.ofertas.length);
}
