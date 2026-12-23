// Regras puras da despensa (sem DOM), portadas do MarketService do Controle de Vida.

export const CATEGORIAS = [
  'Mercearia', 'Carnes & Aves', 'Laticínios & Ovos', 'Hortifrúti', 'Padaria', 'Bebidas', 'Congelados',
  'Limpeza & Lavanderia', 'Higiene & Cuidados Pessoais', 'Utilidades & Bazar', 'Pet Shop', 'Farmácia', 'Outros',
];
export const UNIDADES = ['un', 'kg', 'g', 'L', 'ml', 'pct', 'rolo', 'caixa', 'frasco', 'lata', 'dz'];
export const LOCAIS = ['Despensa', 'Geladeira', 'Freezer', 'Armário de Limpeza', 'Banheiro', 'Outro'];

// randomUUID só existe em HTTPS/localhost.
export const novoId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

const LOCAL_POR_CATEGORIA = {
  'Carnes & Aves': 'Freezer',
  'Congelados': 'Freezer',
  'Laticínios & Ovos': 'Geladeira',
  'Hortifrúti': 'Geladeira',
  'Limpeza & Lavanderia': 'Armário de Limpeza',
  'Higiene & Cuidados Pessoais': 'Banheiro',
};

// Termos sem acento; o plural com "s" ou "es" é aceito.
const TERMOS = Object.entries({
  'Mercearia': 'achocolatado|toddy|nescau|chocolate|leite condensado|creme de leite|leite em po|leite de coco|doce de leite|ovo de pascoa|biscoito|bolacha|arroz|feijao|macarrao|acucar|sal|oleo|azeite|vinagre|cafe|farinha|molho|extrato de tomate|milho|ervilha|atum|sardinha|fermento|gelatina|maionese|ketchup|granola|aveia|cereal|batata palha',
  'Carnes & Aves': 'carne|frango|peixe|linguica|salsicha|bacon|picanha|alcatra|patinho|acem|costela|file',
  'Laticínios & Ovos': 'leite|iogurte|queijo|requeijao|manteiga|margarina|mussarela|ricota|coalhada|ovo',
  'Hortifrúti': 'maracuja|banana|maca|laranja|limao|limoes|mamao|mamoes|abacaxi|uva|morango|manga|melancia|melao|meloes|tomate|cebola|alho|batata|cenoura|alface|couve|rucula|espinafre|salsinha|coentro|pimentao|pimentoes|abobrinha|abobora|pepino|mandioca|abacate',
  'Padaria': 'pao|paes|pao de queijo|bolo|baguete|rosca',
  'Bebidas': 'suco|refrigerante|refri|cerveja|vinho|agua|energetico|guarana|coca cola',
  'Congelados': 'sorvete|picole|pizza|lasanha|nugget|hamburguer|polpa',
  'Limpeza & Lavanderia': 'detergente|sabao|amaciante|agua sanitaria|desinfetante|esponja|alvejante|limpador|multiuso|saco de lixo',
  'Higiene & Cuidados Pessoais': 'shampoo|xampu|condicionador|sabonete|creme dental|pasta de dente|escova de dente|fio dental|papel higienico|desodorante|absorvente|fralda',
  'Utilidades & Bazar': 'papel aluminio|papel filme|guardanapo|pilha|lampada|vela|fosforo',
  'Pet Shop': 'racao|areia sanitaria|areia higienica',
  'Farmácia': 'remedio|dipirona|paracetamol|curativo',
}).flatMap(([cat, termos]) => termos.split('|').map((t) => ({ cat, re: new RegExp(`\\b${t}(?:s|es)?\\b`), tam: t.length })));

/** Categoria pelo nome, ou null. Vale o termo que aparece primeiro; no empate, o mais longo. */
export function categoriaPorNome(nome) {
  const n = String(nome).toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  const achados = TERMOS.map((t) => ({ ...t, pos: n.search(t.re) })).filter((t) => t.pos >= 0);
  achados.sort((a, b) => a.pos - b.pos || b.tam - a.tam);
  return achados[0]?.cat ?? null;
}

export const estadoVazio = () => ({ estoque: [], lista: [] });

const arredonda = (n) => Math.round(n * 100) / 100;
const chave = (nome) => nome.trim().toLocaleLowerCase('pt-BR');

export const isoData = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function statusEstoque(item) {
  if (item.qtd <= 0) return 'ESGOTADO';
  return item.qtd <= item.min ? 'BAIXO' : 'OK';
}

/** Dias até vencer (negativo = vencido); null sem validade. */
export function diasParaVencer(validade, hoje = new Date()) {
  if (!validade) return null;
  return Math.round((Date.parse(validade) - Date.parse(isoData(hoje))) / 86400000);
}

export function estimarValidade({ nome, cat, local }, hoje = new Date()) {
  const n = chave(nome);
  let dias = 180;
  if (/limpeza|higiene|utilidades/i.test(cat) || /limpeza|banheiro/i.test(local)) dias = 365;
  else if (local === 'Freezer' || n.includes('congelad')) dias = 90;
  else if (local === 'Geladeira') {
    if (/alface|rúcula|couve|espinafre|salsinha|coentro/.test(n)) dias = 5;
    else if (cat === 'Carnes & Aves') dias = 4;
    else if (/\bovos?\b/.test(n)) dias = 21;
    else if (/\bleite\b/.test(n) && !/condensado|creme/.test(n)) dias = 7;
    else dias = 15;
  } else if (cat === 'Padaria' || cat === 'Hortifrúti') dias = 7;
  const d = new Date(hoje);
  d.setDate(d.getDate() + dias);
  return isoData(d);
}

/** Põe na lista o que está baixo/esgotado e ainda não está nela. Retorna quantos entraram. */
export function reporLista(estado, novoId) {
  const naLista = new Set(estado.lista.map((l) => chave(l.nome)));
  let n = 0;
  for (const it of estado.estoque) {
    if (statusEstoque(it) === 'OK' || naLista.has(chave(it.nome))) continue;
    estado.lista.push({
      id: novoId(), nome: it.nome, cat: it.cat, un: it.un, preco: it.preco, ok: false,
      qtd: Math.max(arredonda((it.min || 1) * 2 - it.qtd), 1),
    });
    naLista.add(chave(it.nome));
    n++;
  }
  return n;
}

/** Move os itens marcados da lista para o estoque. Retorna { itens, total }. */
export function finalizarCompra(estado, novoId, hoje = new Date()) {
  const comprados = estado.lista.filter((l) => l.ok);
  let total = 0;
  for (const c of comprados) {
    total += c.preco * c.qtd;
    let it = estado.estoque.find((e) => chave(e.nome) === chave(c.nome) && e.un === c.un);
    if (!it) {
      it = { id: novoId(), nome: c.nome, cat: c.cat, un: c.un, local: LOCAL_POR_CATEGORIA[c.cat] ?? 'Despensa', qtd: 0, min: 1, preco: 0, validade: '' };
      estado.estoque.push(it);
    }
    // Se ainda há sobra, mantém a validade mais antiga (a que vence primeiro).
    if (it.qtd <= 0 || !it.validade) it.validade = estimarValidade(it, hoje);
    it.qtd = arredonda(it.qtd + c.qtd);
    if (c.preco > 0) it.preco = c.preco;
  }
  estado.lista = estado.lista.filter((l) => !l.ok);
  return { itens: comprados.length, total: arredonda(total) };
}

/** Valida backup importado ou dado salvo (entrada não confiável). Lança Error se inválido. */
export function sanear(dado) {
  if (!dado || !Array.isArray(dado.estoque) || !Array.isArray(dado.lista)) throw new Error('Arquivo de backup inválido.');
  const texto = (v, max = 80) => String(v ?? '').slice(0, max).trim();
  const num = (v) => (Number.isFinite(+v) && +v > 0 ? Math.min(+v, 1e6) : 0);
  const base = (x) => {
    const nome = texto(x?.nome);
    if (!nome) throw new Error('Arquivo de backup tem item sem nome.');
    return {
      id: texto(x.id) || novoId(), nome,
      cat: CATEGORIAS.includes(x.cat) ? x.cat : 'Outros',
      un: UNIDADES.includes(x.un) ? x.un : 'un',
      qtd: num(x.qtd), preco: num(x.preco),
    };
  };
  return {
    estoque: dado.estoque.map((x) => ({
      ...base(x), min: num(x.min),
      local: LOCAIS.includes(x.local) ? x.local : 'Outro',
      validade: /^\d{4}-\d{2}-\d{2}$/.test(x.validade) ? x.validade : '',
    })),
    lista: dado.lista.map((x) => ({ ...base(x), ok: x.ok === true })),
  };
}
