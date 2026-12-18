// Servidor estático da pasta public/ para os testes de ponta a ponta (sem dependências).
// Não aplica os cabeçalhos do firebase.json: a CSP de produção não deixaria o app falar com os emuladores.
// Com SANDBOX=1 (npm run sandbox), as páginas já chegam com localStorage.xiloEmu = '1': o app abre ligado aos emuladores.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../public/', import.meta.url));
const PORT = +(process.env.PORT || 5055);
const SANDBOX = process.env.SANDBOX === '1';
const EMU_ON = "<script>localStorage.setItem('xiloEmu','1')</script>";
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.jpg': 'image/jpeg', '.txt': 'text/plain; charset=utf-8',
};

createServer(async (req, res) => {
  let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path.endsWith('/')) path += 'index.html';
  const file = normalize(join(ROOT, path));
  if (!file.startsWith(ROOT.replace(/[\\/]$/, '') + sep)) { res.writeHead(403).end(); return; }
  try {
    let body = await readFile(file);
    if (SANDBOX && extname(file) === '.html') body = Buffer.from(String(body).replace(/<head>/i, m => m + EMU_ON));
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(body);
  } catch {
    res.writeHead(404).end('não encontrado');
  }
}).listen(PORT, '127.0.0.1', () => console.log(`public/ em http://127.0.0.1:${PORT}`));
