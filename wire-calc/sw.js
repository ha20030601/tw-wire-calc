// 離線快取：先用本機檔案（沒訊號也能開），有網路時在背景更新，下次開啟就是新版。
// 改過任何檔案後，版本號要跟 index.html 的 APP.version 一起改，舊快取會自動清掉。
const VERSION = 'wire-calc-3.0.0';
// 首頁只存 './'：Cloudflare Pages 會把 /index.html 轉址到 /，轉址過的回應不能拿來開頁面
const FILES = ['./', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('wire-calc-') && k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  const cached = caches.open(VERSION).then(c => c.match(request, { ignoreSearch: true })
    .then(hit => hit || (request.mode === 'navigate' ? c.match('./') : undefined)));
  const network = fetch(request, { cache: 'no-cache' }).then(async res => {
    if (res.ok && !res.redirected && !new URL(request.url).search) (await caches.open(VERSION)).put(request, res.clone());
    return res;
  });
  e.waitUntil(network.catch(() => {}));
  e.respondWith(cached.then(hit => hit || network));
});
