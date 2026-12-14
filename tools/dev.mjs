// Servidor local: entrega web/ e roda as funções de api/, como a Vercel faz no ar.
// Existe porque o `vercel dev` falha no Windows sem permissão para criar links simbólicos.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ofertas from '../api/ofertas.js';
import ler from '../api/ler.js';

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
    const funcao = { '/api/ofertas': ofertas, '/api/ler': ler }[url.pathname];
    if (funcao) {
      res.status = (s) => { res.statusCode = s; return res; };
      res.json = (o) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)); };
      const query = { ...Object.fromEntries(url.searchParams), q: url.searchParams.getAll('q') };
      let corpoPedido = '';
      for await (const parte of req) {
        corpoPedido += parte;
        if (corpoPedido.length > 4_500_000) throw new Error('grande');
      }
      const body = corpoPedido ? JSON.parse(corpoPedido) : undefined;
      return await funcao({ method: req.method, headers: req.headers, query, body }, res);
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
}).listen(PORTA, '127.0.0.1', () => console.log(`Extrato em http://127.0.0.1:${PORTA}`));
