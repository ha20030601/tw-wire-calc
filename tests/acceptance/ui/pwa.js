// PWA：首次載入、Service Worker、離線、改版更新、部署失敗、404、無 JavaScript（在暫存資料夾的副本上模擬改版，不動網站檔案）
// 每個請求延遲 120 ms，並測「Service Worker 休眠後再開啟」：手機隔一段時間再開就是這樣，3.1.0 以前的背景更新在這時會失敗
const {main,wait,HELP,TMP}=require('../browser'),fs=require('fs'),path=require('path'),http=require('http');
const SRC=path.join(__dirname,'../../../wire-calc'),DIR=path.join(TMP,'site-pwa'),VER=fs.readFileSync(path.join(SRC,'sw.js'),'utf8').match(/wire-calc-([\d.]+)/)[1];fs.rmSync(DIR,{recursive:true,force:true});fs.cpSync(SRC,DIR,{recursive:true});
const type={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.webmanifest':'application/manifest+json','.png':'image/png'};let hits=[],broken=null,srv;
const start=()=>new Promise(r=>{srv=http.createServer(async(q,s)=>{await wait(120);const u=new globalThis.URL(q.url,'http://x'),p=decodeURIComponent(u.pathname);hits.push(p);if(p==='/index.html')return s.writeHead(308,{Location:'/'}).end();const f=path.join(DIR,p==='/'?'index.html':p),ok=f.startsWith(DIR)&&p!=='/_headers'&&p!==broken&&fs.existsSync(f)&&!fs.statSync(f).isDirectory(),g=ok?f:path.join(DIR,'404.html');s.writeHead(ok?200:404,{'Content-Type':type[path.extname(g)]||'application/octet-stream','Cache-Control':'public, max-age=0, must-revalidate, no-transform','X-Frame-Options':'DENY'});fs.createReadStream(g).pipe(s)}).listen(8791,'127.0.0.1',r)}),stop=()=>new Promise(r=>{srv.closeAllConnections();srv.close(r)});
const U='http://127.0.0.1:8791/',edit=(f,a,b)=>{const p=path.join(DIR,f),t=fs.readFileSync(p,'utf8');if(!t.includes(a))throw new Error(f+' 找不到 '+a);fs.writeFileSync(p,t.replaceAll(a,b))};
main('pwa',{},async({B,R})=>{await start();try{let p=await B.page({width:390,mobile:true});const t0=Date.now();await p.go(U);const ms=Date.now()-t0;await p.ev(HELP);
  R('D02','首次載入','畫面正常、沒有錯誤',`${ms} ms，標題「${await p.ev('document.title')}」，錯誤 ${p.log.errors.length}`,p.log.errors.length===0&&await p.ev(`T.vis('#r1 .plate')`));
  const sw=await p.ev(`navigator.serviceWorker.ready.then(r=>({scope:r.scope,state:r.active.state,url:r.active.scriptURL}))`);await wait(400);const cache=await p.ev(`caches.keys().then(async k=>({k,f:(await (await caches.open(k[0])).keys()).map(r=>new globalThis.URL(r.url).pathname)}))`);
  R('D06','Service Worker 註冊','啟用，範圍為整站',JSON.stringify(sw),/activated|activating/.test(sw.state)&&sw.scope===U);R('D06','離線檔案','首頁、manifest、三個圖示',cache.k+' '+cache.f.join(' '),cache.k.join()==='wire-calc-'+VER+''&&cache.f.length===5);
  await p.ev(`T.go('params')`);R('D06','安裝狀態文字','告知可離線',await p.ev(`T.text('#i-state')`),/離線檔案已存好/.test(await p.ev(`T.text('#i-state')`)));
    const err=await p.S('Page.getAppManifest').then(m=>JSON.parse(m.data));R('D03','Android 安裝條件（manifest 欄位）','name、短名、192／512 圖示、standalone、起始網址',`${err.short_name}／${err.display}／${err.icons.map(i=>i.sizes+':'+i.purpose).join('、')}`,err.display==='standalone'&&['192x192','512x512'].every(s=>err.icons.some(i=>i.sizes===s))&&err.icons.some(i=>i.purpose==='maskable'));
  // 離線：伺服器整個關掉
  await p.ev(`T.set('#f1',{mode:'amp',ic:'24',ir:'0'})`);await stop();await p.reload();await p.ev(HELP);await wait(150);R('D05','斷網後重新整理','照常開啟，上次輸入還在',await p.ev(`T.text('#r1 .big')+'；連續負載 '+document.querySelector('#f1-ic').value`),await p.ev(`T.text('#r1 .big').startsWith('8 mm²')&&document.querySelector('#f1-ic').value==='24'`));
  for(const h of ['lookup','motor','table','params','report']){await p.go(U+'#'+h);await p.ev(HELP);await wait(60)}await p.go('about:blank');const e=await p.go(U+'?utm=x#motor');await p.ev(HELP);await wait(100);R('D05','斷網後從主畫面網址（含參數）重新開啟','照常開啟',e||await p.ev(`T.text('#r2 .big')`),!e&&await p.ev(`T.text('#r2 .big').startsWith('14 mm²')`));
  const e2=await p.go(U+'typo-page');R('D16','斷網時打錯網址','仍開啟計算器',e2||await p.ev('document.title'),!e2&&/計算器/.test(await p.ev('document.title')));
  await start();const e3=await p.go(U+'typo-page');R('D16','有網路時打錯網址','顯示說明頁，不是白畫面',await p.ev('document.title+"｜"+document.body.innerText.replace(/\\s+/g," ")'),/找不到這個頁面/.test(await p.ev('document.title')));
  // 改版：版本號與內容更新後，第幾次開啟會看到新版
  await p.go(U);await wait(500);edit('index.html',"version:'"+VER+"'","version:'9.9.9'");edit('sw.js','wire-calc-'+VER+'','wire-calc-9.9.9');const seen=[];for(let i=0;i<4;i++){await p.go('about:blank');await p.go(U);seen.push(await p.ev(`document.querySelector('#ver').textContent`));await wait(900)}
  const keys=await p.ev('caches.keys()');R('D07','推出新版後連續開啟','最晚第 2 次開啟就是新版',seen.join(' → '),seen[1]==='9.9.9'&&seen.slice(1).every(v=>v==='9.9.9'));R('D08','舊快取','自動清掉，只留新版',keys.join('、'),keys.join()==='wire-calc-9.9.9');
  // 有網路但分頁一直開著：下一次重新整理要能拿到更新
  edit('index.html',"version:'9.9.9'","version:'9.9.10'");edit('sw.js','wire-calc-9.9.9','wire-calc-9.9.10');await p.reload();const a=await p.ev(`document.querySelector('#ver').textContent`);await wait(900);await p.reload();const b=await p.ev(`document.querySelector('#ver').textContent`);R('D08','分頁沒關，重新整理兩次','第 2 次就是新版',a+' → '+b,b==='9.9.10');
  // 只改內容、忘了改版本號
  edit('index.html',"version:'9.9.10'","version:'9.9.11'");await p.reload();await wait(700);await p.reload();const c=await p.ev(`document.querySelector('#ver').textContent`);R('D08','忘了改 sw.js 版本號','仍會在背景更新',c,c==='9.9.11');
  // 部署不完整：新版缺檔，舊版要能繼續用
  edit('index.html',"version:'9.9.11'","version:'9.9.12'");edit('sw.js','wire-calc-9.9.10','wire-calc-9.9.12');broken='/icons/icon-512.png';await p.reload();await wait(900);await stop();await p.reload();await wait(200);const d=await p.ev(`document.querySelector('#ver')?.textContent||'白畫面'`);R('D08','新版缺檔又斷網','舊快取保留，仍可使用',d,/^9\.9/.test(d));broken=null;await start();
  // 更新時不影響使用者資料
  const inp=await p.ev(`document.querySelector('#f1-ic').value`);R('D07','改版後使用者輸入','保留',inp,inp==='24');
  R('D02','整段操作的程式錯誤','0',p.log.errors.join('|')||'0',p.log.errors.length===0);await p.close();
  // 另一位使用者：Service Worker 休眠後再開啟，每次只停留 1 秒。第 2 次開啟就要是新版
  fs.rmSync(DIR,{recursive:true,force:true});fs.cpSync(SRC,DIR,{recursive:true});const z=await B.page({width:390,mobile:true});await z.go(U);await z.ev('navigator.serviceWorker.ready.then(()=>1)');await wait(900);await z.S('ServiceWorker.enable');
  const cold=[];edit('index.html',"version:'"+VER+"'","version:'9.9.9'");for(let i=0;i<3;i++){await z.go('about:blank');await z.S('ServiceWorker.stopAllWorkers');await wait(150);await z.go(U);cold.push(await z.ev(`document.querySelector('#ver').textContent`));await wait(1000)}
  R('D07','休眠後再開啟，每次只停留 1 秒','第 2 次開啟就是新版',cold.join(' → '),cold.slice(1).every(v=>v==='9.9.9'));await z.close();
  // 無 JavaScript
  const q=await B.page({width:390,js:false});await q.go(U);await wait(300);await q.shot('D17-no-javascript');const {root}=await q.S('DOM.getDocument',{depth:-1}),{outerHTML}=await q.S('DOM.getOuterHTML',{nodeId:root.nodeId});const box=async s=>{const {nodeId}=await q.S('DOM.querySelector',{nodeId:root.nodeId,selector:s});if(!nodeId)return null;try{return (await q.S('DOM.getBoxModel',{nodeId})).model.height}catch{return 0}},msg=await box('.nojs'),form=await box('main'),said=(outerHTML.match(/<p class="nojs">([^<]*)/)||[])[1];R('D17','停用 JavaScript','看得到說明，不顯示不會動的表單',msg?`顯示「${said}」，表單${form?'還在':'已隱藏'}`:'沒有任何提示',msg>0&&!form);await q.close();
}finally{try{await stop()}catch{}}});
