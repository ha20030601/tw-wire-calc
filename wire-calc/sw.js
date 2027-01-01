// 離線快取：先用本機檔案（沒訊號也能開），有網路時在背景更新，下次開啟就是新版。
// 改過任何檔案後，版本號要跟 index.html 的 APP.version 一起改，舊快取會自動清掉。
const VERSION = 'wire-calc-3.1.1';
// 首頁只存 './'：Cloudflare Pages 會把 /index.html 轉址到 /，轉址過的回應不能拿來開頁面
const FILES = ['./', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
const OWN = new Set(FILES.map(f => new URL(f, location).href));

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('wire-calc-') && k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const { request } = e, url = new URL(request.url), plain = url.origin + url.pathname, own = OWN.has(plain);
  if (request.method !== 'GET' || !(own || request.mode === 'navigate')) return; // 其他請求照瀏覽器原本的方式處理
  const stored = key => caches.open(VERSION).then(c => c.match(key));
  // 自己的檔案用網址抓，不沿用 request：這支程式剛被喚醒時，Chrome 會讓開頁的下載和快取賽跑，快取先到就取消下載，新版會存不進來
  const network = fetch(own ? plain : request, { cache: 'no-cache' }).then(async res => {
    if (own && res.ok && !res.redirected) await (await caches.open(VERSION)).put(plain, res.clone());
    return res;
  });
  if (!own) return e.respondWith(network.catch(() => stored('./'))); // 打錯的網址：有網路顯示 404 頁，離線時開計算器
  e.waitUntil(network.catch(() => {}));
  e.respondWith(stored(plain).then(hit => hit || network));
});
