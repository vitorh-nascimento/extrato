// Servidor local: entrega web/ e roda api/ofertas.js, como a Vercel faz no ar.
// Existe porque o `vercel dev` falha no Windows sem permissão para criar links simbólicos.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ofertas from '../api/ofertas.js';

const RAIZ = resolve(fileURLToPath(new URL('../web', import.meta.url)));
const PORTA = Number(process.env.PORT) || 8014;
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://local');
    if (url.pathname === '/api/ofertas') {
      res.status = (s) => { res.statusCode = s; return res; };
      res.json = (o) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)); };
      const query = { ...Object.fromEntries(url.searchParams), q: url.searchParams.getAll('q') };
      return await ofertas({ query, headers: req.headers }, res);
    }
    const arquivo = join(RAIZ, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
    if (!arquivo.startsWith(RAIZ + sep)) throw new Error('fora da pasta');
    const corpo = await readFile(arquivo);
    res.setHeader('content-type', TIPOS[extname(arquivo)] ?? 'application/octet-stream');
    res.end(corpo);
  } catch {
    res.statusCode = 404;
    res.end('não encontrado');
  }
}).listen(PORTA, '127.0.0.1', () => console.log(`Falta em Casa em http://127.0.0.1:${PORTA}`));
