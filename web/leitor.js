// Manda as imagens de um folheto para /api/ler e transforma as caixas em recortes.

/** Tamanho em que o Claude enxerga a imagem (lado até 2576 px e 4784 blocos de 28 px). */
export function tamanhoVisto(w, h) {
  const cabe = (a, b) => Math.ceil(a / 28) * 28 <= 2576 && Math.ceil(b / 28) * 28 <= 2576 && Math.ceil(a / 28) * Math.ceil(b / 28) <= 4784;
  if (cabe(w, h)) return [w, h];
  if (h > w) return tamanhoVisto(h, w).reverse();
  const razao = w / h;
  let [menor, maior] = [1, w];
  while (menor + 1 < maior) {
    const meio = Math.floor((menor + maior) / 2);
    if (cabe(meio, Math.max(Math.round(meio / razao), 1))) menor = meio;
    else maior = meio;
  }
  return [menor, Math.max(Math.round(menor / razao), 1)];
}

/** [x1,y1,x2,y2] em pixels → posição em frações da imagem e proporção do recorte. */
export function recorte(caixa, largura, altura) {
  const [w, h] = tamanhoVisto(largura, altura);
  const [x1, y1, x2, y2] = caixa.map((n, i) => Math.min(n, i % 2 ? h : w));
  if (x2 <= x1 || y2 <= y1) return {};
  return { caixa: [x1 / w, y1 / h, (x2 - x1) / w, (y2 - y1) / h], razao: (x2 - x1) / (y2 - y1) };
}

const medir = (src) => new Promise((certo, errado) => {
  const img = new Image();
  img.onload = () => certo([img.naturalWidth, img.naturalHeight]);
  img.onerror = errado;
  img.src = src;
});

/** Token do login, entregue por sync.js. */
function tokenDoLogin() {
  let token = null;
  dispatchEvent(new CustomEvent('despensa:token', { detail: { dar: (t) => { token = t; } } }));
  return token;
}

async function lerUma(src, token) {
  const foto = src.startsWith('data:');
  const r = await fetch(foto ? '/api/ler' : `/api/ler?img=${encodeURIComponent(src)}`, {
    ...(foto ? { method: 'POST', body: JSON.stringify({ imagem: src }) } : {}),
    headers: { 'x-firebase-token': token, ...(foto ? { 'content-type': 'application/json' } : {}) },
    signal: AbortSignal.timeout(130000),
  });
  const corpo = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(corpo.erro || 'A leitura por IA só funciona no site publicado.');
  return corpo.ofertas;
}

/** Lê todas as páginas do folheto, três por vez. `p` é a página de onde veio o recorte. */
export async function lerFolheto(f, progresso) {
  const token = await tokenDoLogin();
  if (!token) throw new Error('Entre com o Google para ler folhetos.');
  const paginas = [f.foto, ...f.imagens].map((src, p) => ({ src, p })).filter((x) => x.src);
  const ofertas = [];
  let falhas = 0;
  let ultimoErro;
  for (let i = 0; i < paginas.length; i += 3) {
    progresso(i, paginas.length);
    await Promise.all(paginas.slice(i, i + 3).map(async ({ src, p }) => {
      try {
        const [lidas, [largura, altura]] = await Promise.all([lerUma(src, token), medir(src)]);
        for (const { caixa, ...o } of lidas) ofertas.push({ ...o, p, ...(caixa ? recorte(caixa, largura, altura) : {}) });
      } catch (e) { falhas++; ultimoErro = e; }
    }));
  }
  if (falhas === paginas.length) throw ultimoErro;
  return { ofertas, falhas };
}
