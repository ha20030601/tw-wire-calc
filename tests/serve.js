// 本機預覽：模擬 Cloudflare Pages 的行為（/index.html 轉址到 /、套用 _headers）
const http = require('http'), fs = require('fs'), path = require('path');
const site = path.join(__dirname, '..', 'wire-calc'), port = +process.argv[2] || 8765;
const type = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const headers = Object.fromEntries(fs.readFileSync(path.join(site, '_headers'), 'utf8').split('\n').map(l => l.match(/^\s+([\w-]+):\s*(.+)$/)).filter(Boolean).map(m => [m[1], m[2]]));
http.createServer((q, r) => {
  const url = new URL(q.url, 'http://x'), p = decodeURIComponent(url.pathname);
  if (p === '/index.html') return r.writeHead(308, { Location: '/' + url.search }).end();
  const file = path.join(site, p === '/' ? 'index.html' : p);
  if (!file.startsWith(site) || p === '/_headers' || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return r.writeHead(404).end('Not found');
  r.writeHead(200, { 'Content-Type': type[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'public, max-age=0, must-revalidate', ...headers });
  fs.createReadStream(file).pipe(r);
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
