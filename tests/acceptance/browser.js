// 以 DevTools 協定操作本機瀏覽器（不安裝套件）。每個分頁用獨立的瀏覽器環境，互不影響。
const {spawn}=require('child_process'),fs=require('fs'),path=require('path'),os=require('os');
// 瀏覽器位置；裝在別處時用環境變數 CHROME、EDGE 指定
const find=l=>l.find(p=>p&&fs.existsSync(p)),EXE={chrome:find([process.env.CHROME,'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Google/Chrome/Application/chrome.exe','/usr/bin/google-chrome','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']),edge:find([process.env.EDGE,'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Microsoft/Edge/Application/msedge.exe'])};
const TMP=path.join(os.tmpdir(),'twc-accept'),OUT=path.join(TMP,'out'),VERSION=fs.readFileSync(path.join(__dirname,'../../wire-calc/index.html'),'utf8').match(/version:'([\d.]+)'/)[1],SCREENS=path.join(__dirname,'screens',VERSION),URL_=process.env.SITE||'http://127.0.0.1:8765/';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function launch({exe='chrome',profile,args=[]}){
  fs.mkdirSync(profile,{recursive:true});const portFile=path.join(profile,'DevToolsActivePort');try{fs.unlinkSync(portFile)}catch{}
  const proc=spawn(EXE[exe],['--headless=new','--remote-debugging-port=0',`--user-data-dir=${path.resolve(profile)}`,'--no-first-run','--no-default-browser-check','--disable-extensions','--disable-component-update','--lang=zh-TW',...args,'about:blank'],{stdio:'ignore'});
  let info;for(let i=0;i<150&&!info;i++){await wait(100);try{const t=fs.readFileSync(portFile,'utf8').split('\n');if(t[1])info=t}catch{}}
  if(!info){proc.kill();throw new Error('瀏覽器沒有啟動')}
  const ws=new WebSocket(`ws://127.0.0.1:${info[0]}${info[1]}`);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
  let id=0;const wait4=new Map(),subs=[];
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=wait4.get(m.id);wait4.delete(m.id);m.error?p.j(new Error(m.error.message+' '+(m.error.data||''))):p.r(m.result)}else for(const s of subs)s(m)};
  ws.onclose=()=>{for(const p of wait4.values())p.j(new Error('瀏覽器中斷連線（結束代碼 '+proc.exitCode+'）'));wait4.clear()};
  const send=(method,params={},sessionId)=>new Promise((r,j)=>{if(ws.readyState!==1)return j(new Error('瀏覽器已關閉'));const i=++id;wait4.set(i,{r,j});ws.send(JSON.stringify({id:i,method,params,sessionId}))});
  const version=await send('Browser.getVersion');
  const B={send,proc,version,subs,
    async close(){if(B.closed)return;B.closed=true;try{await Promise.race([send('Browser.close'),wait(3000)])}catch{}await wait(300);if(proc.exitCode==null)proc.kill()},
    async page({width=390,height=844,mobile=false,context,js=true,ua,dpr=1,url,scheme='dark'}={}){
      const ctx=context===undefined?(await send('Target.createBrowserContext')).browserContextId:context;
      const {targetId}=await send('Target.createTarget',{url:'about:blank',...(ctx?{browserContextId:ctx}:{})});
      const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true}),S=(m,p)=>send(m,p,sessionId);
      const log={errors:[],console:[],requests:[],dialogs:[],navs:0};
      subs.push(m=>{if(m.sessionId!==sessionId)return;const p=m.params;
        if(m.method==='Runtime.exceptionThrown')log.errors.push(p.exceptionDetails.exception?.description||p.exceptionDetails.text);
        if(m.method==='Runtime.consoleAPICalled')log.console.push(p.type+': '+p.args.map(a=>a.value??a.description).join(' '));
        if(m.method==='Log.entryAdded'&&p.entry.level==='error')log.console.push('log-error: '+p.entry.text+' '+(p.entry.url||''));
        if(m.method==='Network.requestWillBeSent')log.requests.push({url:p.request.url,method:p.request.method,type:p.type,body:p.request.postData||null});
        if(m.method==='Page.javascriptDialogOpening'){log.dialogs.push(p.type+': '+p.message);S('Page.handleJavaScriptDialog',{accept:true}).catch(()=>{})}});
      await Promise.all([S('Page.enable'),S('Runtime.enable'),S('Network.enable'),S('Log.enable')]);
      if(!js)await S('Emulation.setScriptExecutionDisabled',{value:true});
      if(ua)await S('Network.setUserAgentOverride',{userAgent:ua});
      const size=(w,h,mob=mobile)=>S('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:dpr,mobile:mob,screenOrientation:{type:w>h?'landscapePrimary':'portraitPrimary',angle:w>h?90:0}});
      await size(width,height);if(mobile)await S('Emulation.setTouchEmulationEnabled',{enabled:true});
      const ev=async(expr,{user=false}={})=>{const r=await S('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true,userGesture:user});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value};
      const P={S,ev,log,size,ctx,targetId,sessionId,
        async go(u,{timeout=20000}={}){let ok;const done=new Promise(r=>ok=r),sub=m=>{if(m.sessionId===sessionId&&m.method==='Page.loadEventFired')ok()};subs.push(sub);const r=await S('Page.navigate',{url:u});if(r.errorText||!r.loaderId){subs.splice(subs.indexOf(sub),1);return r.errorText||''}await Promise.race([done,wait(timeout)]);subs.splice(subs.indexOf(sub),1);return ''},
        async reload(){let ok;const done=new Promise(r=>ok=r),sub=m=>{if(m.sessionId===sessionId&&m.method==='Page.loadEventFired')ok()};subs.push(sub);await S('Page.reload');await Promise.race([done,wait(20000)]);subs.splice(subs.indexOf(sub),1)},
        async shot(name,sel){ // 截圖存到 screens/；給選擇器就只截那一塊
          fs.mkdirSync(SCREENS,{recursive:true});let clip;if(sel){clip=await ev(`(()=>{const r=[...document.querySelectorAll(${JSON.stringify(sel)})].map(e=>e.getBoundingClientRect()),x=Math.min(...r.map(q=>q.left)),y=Math.min(...r.map(q=>q.top));return {x:x+scrollX-8,y:y+scrollY-8,width:Math.max(...r.map(q=>q.right))-x+16,height:Math.max(...r.map(q=>q.bottom))-y+16}})()`);await ev(`document.querySelectorAll('#bar,nav,#toast').forEach(e=>e.style.visibility='hidden')`)}
          const r=await S('Page.captureScreenshot',{format:'webp',quality:80,captureBeyondViewport:!!sel,...(clip?{clip:{...clip,scale:1}}:{})});if(sel)await ev(`document.querySelectorAll('#bar,nav,#toast').forEach(e=>e.style.visibility='')`);fs.writeFileSync(path.join(SCREENS,name+'.webp'),Buffer.from(r.data,'base64'));return name},
        async click(sel){const r=await ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;e.scrollIntoView({block:'center',behavior:'instant'});const b=e.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2,w:b.width,h:b.height}})()`);if(!r||!r.w)throw new Error('點不到 '+sel);for(const type of ['mousePressed','mouseReleased'])await S('Input.dispatchMouseEvent',{type,x:r.x,y:r.y,button:'left',clickCount:1});await wait(60)},
        async type(sel,text){await P.click(sel);await ev(`document.querySelector(${JSON.stringify(sel)}).select?.()`);await S('Input.insertText',{text});await wait(30)},
        async key(key,code=key,vk=0){for(const type of ['keyDown','keyUp'])await S('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode:vk});await wait(30)},
        async close(){await send('Target.closeTarget',{targetId}).catch(()=>{})}};
      if(url)await P.go(url);return P;
    }};
  return B;
}
// 頁內小工具：照使用者操作設定表單並讀結果文字
const HELP=`window.T={q:s=>document.querySelector(s),
 text:s=>(document.querySelector(s)?.textContent||'').replace(/\\u00a0/g,' '),
 vis:s=>{const e=document.querySelector(s);return !!e&&!e.closest('[hidden]')&&e.getClientRects().length>0},
 set(form,v){const f=document.querySelector(form);for(const [k,x] of Object.entries(v)){const e=f.elements[k];if(!e)throw new Error('沒有欄位 '+k);if(e.type==='checkbox')e.checked=x;else{e.value=String(x);if(e.value!==String(x))throw new Error('選不到 '+k+'='+x)}}f.dispatchEvent(new Event('input',{bubbles:true}))},
 go(h){location.hash='#'+h;return new Promise(r=>setTimeout(r,40))}};0`;
// 一組測試：run 收到 {B, page, R}；R(編號, 測什麼, 預期, 實際, 是否通過, 截圖)
async function suite(name,opt,run){
  const exe=opt.exe||'chrome',rows=[],t=Date.now(),R=(id,what,want,got,ok,shot)=>{rows.push({id,what,want,got:String(got).replace(/\u00a0/g,' ').slice(0,400),ok:!!ok,...(shot?{shot}:{})});return !!ok};
  if(!EXE[exe])throw new Error('找不到瀏覽器 '+exe);const profile=path.join(TMP,name+'-'+exe);fs.rmSync(profile,{recursive:true,force:true});
  const B=await launch({exe,profile,args:opt.args});
  const page=async(o={})=>{const p=await B.page({url:URL_,mobile:(o.width||390)<768,...o});await p.ev(HELP);return p};
  try{await run({B,page,R,profile,exe})}finally{await B.close().catch(()=>{})}
  fs.mkdirSync(OUT,{recursive:true});fs.writeFileSync(path.join(OUT,`${name}${exe==='chrome'?'':'-'+exe}.json`),JSON.stringify({browser:B.version.product,rows}));
  const bad=rows.filter(r=>!r.ok);console.log(`${bad.length?'✗':'✓'} ${name}（${B.version.product}）${rows.length} 項，不符 ${bad.length}，${((Date.now()-t)/1000).toFixed(1)} 秒`);for(const b of bad)console.log('   ✗',b.id,b.what,'→',b.got.slice(0,160));
}
const main=(...a)=>suite(...a).catch(e=>{console.error('✗',a[0],e);process.exit(1)});
module.exports={launch,wait,HELP,EXE,OUT,SCREENS,TMP,VERSION,URL:URL_,main};
