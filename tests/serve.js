// 本機預覽：模擬 Cloudflare Pages 的行為（/index.html 轉址到 /、找不到回 404.html、套用 _headers）
const http = require('http'), fs = require('fs'), path = require('path');
const site = path.join(__dirname, '..', 'wire-calc'), port = +process.argv[2] || 8765;
const type = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const headers = () => Object.fromEntries(fs.readFileSync(path.join(site, '_headers'), 'utf8').split('\n').map(l => l.match(/^\s+([\w-]+):\s*(.+)$/)).filter(Boolean).map(m => [m[1], m[2]]));
http.createServer((q, r) => {
  const url = new URL(q.url, 'http://x'), p = decodeURIComponent(url.pathname);
  const send = (code, file, extra) => { r.writeHead(code, { 'Content-Type': type[path.extname(file)] || 'application/octet-stream', ...extra }); fs.createReadStream(file).pipe(r); };
  // 畫面測試，只在本機有
  if (p === '/__test') return r.writeHead(200, { 'Content-Type': type['.html'] }).end('<!DOCTYPE html><meta charset="utf-8"><title>畫面測試</title><pre id="out">測試中，約 30 秒…</pre><script src="/__ui.js"></script>');
  if (p === '/__ui.js') return send(200, path.join(__dirname, 'ui.js'), { 'Cache-Control': 'no-store' });
  if (p === '/index.html') return r.writeHead(308, { Location: '/' + url.search }).end();
  const file = path.join(site, p === '/' ? 'index.html' : p);
  const ok = file.startsWith(site) && p !== '/_headers' && fs.existsSync(file) && !fs.statSync(file).isDirectory();
  send(ok ? 200 : 404, ok ? file : path.join(site, '404.html'), headers());
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
