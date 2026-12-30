// 法規參數：匯入、匯出、恢復、自訂值標示（R10–R16、L12）
const {main,wait,URL,TMP}=require('../browser'),fs=require('fs'),path=require('path'),{C}=require('../../core');
const D=C.defaults(),wrap=p=>JSON.stringify({app:'tw-wire-calc',law:'x',exportedAt:'2026-12-30',params:p}),mod=f=>{const q=C.clone(D);f(q);return wrap(q)};
main('params',{},async({B,page,R})=>{const dl=path.join(TMP,'downloads');fs.rmSync(dl,{recursive:true,force:true});fs.mkdirSync(dl,{recursive:true});
const p=await page({url:URL+'#params'});await B.send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:dl,browserContextId:p.ctx,eventsEnabled:false});
  const saved=()=>p.ev(`localStorage.getItem('twc.params')`),dlg=()=>p.ev(`(()=>{const d=document.querySelector('#dlg');return d.open?{t:d.querySelector('h3').textContent,b:d.querySelector('form>div').innerText.replace(/\\s+/g,' ').slice(0,260)}:null})()`),btn=async v=>{await p.ev(`document.querySelector('#dlg button[value="${v}"]').click()`);await wait(60)};
  const imp=async t=>{await p.ev(`document.querySelector('#b-import').click()`);await wait(50);await p.ev(`(()=>{const a=document.querySelector('#imp-text');a.value=${JSON.stringify(t)};a.dispatchEvent(new Event('input',{bubbles:true}))})()`);await btn('go');return dlg()};
  const base=await saved();
  // R11 錯誤 JSON：全部要擋下，原本設定不變
  for(const [n,t] of [['空白',''],['半截','{"app":"tw-wire-calc","params":{'],['純文字','abc'],['陣列','[]'],['null','null'],['數字','123'],['空物件','{}'],['別的程式','{"app":"other","params":{}}'],['沒有 params','{"app":"tw-wire-calc"}'],['params 是字串','{"app":"tw-wire-calc","params":"x"}'],['params 是陣列','{"app":"tw-wire-calc","params":[]}'],['尾端多逗號',wrap(D).slice(0,-1)+',}']]){const d=await imp(t);const same=await saved()===base;R('R11','錯誤 JSON：'+n,'擋下、設定不變',(d?d.t+'：'+d.b:'沒有訊息').slice(0,70),d?.t==='無法匯入'&&same);if(d)await btn(d.t==='無法匯入'?'ok':'')}
  // R13 超出合理範圍或型別錯
  for(const [n,f] of [['安培 99999',q=>q.amp.pvc60['5.5mm2'][0]=99999],['安培負數',q=>q.amp.pvc60['5.5mm2'][0]=-5],['安培 0',q=>q.amp.pvc60['5.5mm2'][0]=0],['安培是文字 "25"',q=>q.amp.pvc60['5.5mm2'][0]='25'],['3 條以下欄空白',q=>q.amp.pvc60['5.5mm2'][0]=null],['周溫係數 5',q=>q.temp['40'].c60=5],['條數係數 -1',q=>q.count['10-20']=-1],['占積率 150%',q=>q.fill.more=150],['1.25 倍改成 0.5',q=>q.rule.contK=.5],['壓降上限 101%',q=>q.rule.vdLimit=101],['NFB 清單空的',q=>q.nfb=[]],['NFB 清單有文字',q=>q.nfb=[15,'20']],['不存在的線徑',q=>q.earth[0][1]='99mm'],['管內面積 0',q=>q.pipes.pvc[0].area=0],['1e999（無限大）',q=>q.rule.k3='@INF@'],['更新日期亂填',q=>q.updatedAt='昨天'],['版本名稱空白',q=>q.label='  ']]){const d=await imp(mod(f).replace('"@INF@"','1e999'));const same=await saved()===base;R('R13','超出範圍：'+n,'擋下並指出項目',(d?d.t+'：'+d.b:'沒有訊息').slice(0,90),d?.t==='無法匯入'&&/1 個數值無法使用/.test(d.b)&&same);if(d)await btn(d.t==='無法匯入'?'ok':'')}
  // R13 範圍內但不合理：要提醒
  {const d=await imp(mod(q=>q.amp.pvc60['1.6mm'][0]=300));R('R13','範圍內但不合理：1.6 mm 填 300 A','套用前提醒',d?.b.slice(0,160),/請確認這些數值/.test(d?.b||''));await btn('');const same=await saved()===base;R('R13','按取消不套用','設定不變',String(same),same)}
  // R12 缺欄位
  for(const [n,f,k] of [['少一張表',q=>{delete q.amp.metal75},76],['少周溫表',q=>{delete q.temp},15],['少 updatedAt',q=>{delete q.updatedAt},1]]){const d=await imp(mod(f));const m=d?.b.match(/檔案沒有的 (\d+) 項/);R('R12','缺欄位：'+n,'說明會用預設值補上，按下套用前不生效',(d?.b||'').slice(0,120),!!m&&await saved()===base,{缺少項數:m&&+m[1]});await btn('')}
  // R12 params 全空
  {const d=await imp('{"app":"tw-wire-calc","params":{}}');R('R12','params 是空物件','說明缺少並用預設補上',(d?.b||'').slice(0,120),/檔案沒有的/.test(d?.b||''));await btn('')}
  // 3.0 版匯出的檔案：沒有馬達新欄位與 60% 欄，管內面積改過
  {const d=await imp(mod(q=>{q.rev=2;q.motor3=q.motor3.map(m=>m.slice(0,4));q.motor1=q.motor1.map(m=>m.slice(0,3));for(const k in q.pipes)q.pipes[k].forEach(p=>delete p.a60);q.pipes.pvc[7].area=5000}));const said=d?.b||'';await btn('yes');const v=JSON.parse(await saved());R('R12','匯入 3.0 版匯出的檔案','補上新欄位；改過的管內面積照 60% 換算',`${(said.match(/檔案沒有的 \d+ 項/)||[''])[0]}；三相 200 V 5 HP ${v.motor3[6][5]} A、PVC 80 mm 60% 面積 ${v.pipes.pvc[7].a60}`,/檔案沒有的 \d+ 項/.test(said)&&v.motor3[6][5]===15.4&&v.pipes.pvc[7].a60===3000&&v.pipes.pvc[6].a60===2115);await p.ev(`document.querySelector('#b-reset').click()`);await wait(60);await btn('yes')}
  // 惡意內容
  {const d=await imp(mod(q=>q.label='<img src=x onerror=window.__x=1>'));await btn('yes');await wait(60);const g=await p.ev(`({x:window.__x||0,imgs:document.querySelectorAll('img').length,law:T.text('[data-law]')})`);R('B10','匯入檔的版本名稱夾帶 HTML','只當文字顯示',g.law.slice(0,70),!g.x&&!g.imgs);await p.ev(`document.querySelector('#b-reset').click()`);await wait(60);await btn('yes')}
  {const evil='{"app":"tw-wire-calc","params":{"__proto__":{"polluted":1},"constructor":{"prototype":{"polluted":1}}}}';await imp(evil);await btn('');const g=await p.ev(`({}).polluted===undefined`);R('B10','匯入檔夾帶 __proto__','不影響程式',g?'程式沒有受影響':'物件原型被改動',g)}
  // R10 正確 JSON（貼上）
  {const d=await imp(mod(q=>{q.amp.pvc60['5.5mm2'][0]=26;q.label='測試版'}));const okd=/有 2 項不同/.test(d?.b||'')&&/26/.test(d.b);await btn('yes');const v=JSON.parse(await saved());R('R10','貼上正確 JSON（5.5 mm² 改 26 A）','列出差異、確認後套用',d?.b.slice(0,130),okd&&v.amp.pvc60['5.5mm2'][0]===26&&v.custom===true);
   await p.ev(`T.set('#f4',{view:'one',wire:'5.5mm2',ins:'pvc',pipe:'pvc',m:'3',temp:'35'})`);await p.ev(`T.go('lookup')`);const c=await p.ev(`T.text('#r4 .big')`);R('R10','匯入後計算頁立即採用','26A',c,c==='26A')}
  // 用畫面解鎖、修改、儲存，再匯出真的檔案、恢復預設、用檔案匯回
  await p.ev(`T.go('params')`);await p.ev(`document.querySelector('#b-unlock').click()`);await wait(80);await p.ev(`[...document.querySelectorAll('#secs details')].forEach(d=>d.open=true)`);await wait(150);
  for(const [k,v] of [['amp/pvc60/5.5mm2/0','27'],['temp/40/c60','0.9'],['rule/vdLimit','4'],['rule/motorK','1.3'],['wires/5.5mm2/nfbMax','40'],['motor3/9/1','41'],['same/pvc/4/3','35'],['earth/2/1','8mm2'],['label','工地版 115']])await p.ev(`(()=>{const e=document.querySelector('#secs [data-p="${k}"]');e.value=${JSON.stringify(v)};e.dispatchEvent(new Event('input',{bubbles:true}))})()`);
  // 改管內徑時 60% 面積要跟著變；改完再填回官方數字
  {const set=(k,v)=>p.ev(`(()=>{const e=document.querySelector('#secs [data-p="${k}"]');if(!e)return '沒有這一欄';e.value='${v}';e.dispatchEvent(new Event('input',{bubbles:true}));return document.querySelector('#secs [data-p="pipes/pvc/7/a60"]')?.value||'沒有這一欄'})()`),a=await set('pipes/pvc/7/@d','80');await set('pipes/pvc/7/area','4730');const b=await set('pipes/pvc/7/a60','2808');R('R10','改 PVC 80 mm 管內徑','60% 面積跟著換算，也能單獨修改',`內徑 80 mm → ${a}；改回官方值 → ${b}`,a==='3016'&&b==='2808')}
  await p.ev(`document.querySelector('#bar [data-act=save]').click()`);await wait(80);let d=await dlg();if(d)await btn('yes');const custom=await saved();R('R10','畫面上修改 9 項並儲存','全部寫入',`${C.diff(D,JSON.parse(custom)).length} 項不同`,C.diff(D,JSON.parse(custom)).length===9);
  await p.ev(`document.querySelector('#b-export').click()`,{user:true});let file;for(let i=0;i<40&&!file;i++){await wait(100);file=fs.readdirSync(dl).find(f=>f.endsWith('.json'))}
  const text=file?fs.readFileSync(path.join(dl,file),'utf8'):'';R('R14','匯出真的下載檔案','電工參數_日期.json',file||'沒有檔案',/^電工參數_\d{4}-\d\d-\d\d\.json$/.test(file||''));
  await p.ev(`document.querySelector('#b-reset').click()`);await wait(80);d=await dlg();await btn('yes');const after=await saved();R('R15','恢復預設值','和出廠預設完全相同',`${C.diff(D,JSON.parse(after)).length} 項不同；提示「${d?.b.slice(0,40)}」`,JSON.stringify(JSON.parse(after))===JSON.stringify(D));
  const law=await p.ev(`T.text('[data-law]')`);R('R15','恢復後頁首','回到預設標示',law,law===C.lawLine(D));
  // 檔案匯入（真的選檔）
  await p.ev(`document.querySelector('#b-import').click()`);await wait(60);const {root}=await p.S('DOM.getDocument'),{nodeId}=await p.S('DOM.querySelector',{nodeId:root.nodeId,selector:'#imp-file'});await p.S('DOM.setFileInputFiles',{nodeId,files:[path.join(dl,file)]});await wait(200);d=await dlg();await btn('yes');const back=await saved();R('R14','恢復預設後，用匯出的檔案匯入','和匯出前完全一致',`${C.diff(JSON.parse(custom),JSON.parse(back)).length} 項不同`,JSON.stringify(JSON.parse(back))===JSON.stringify(JSON.parse(custom)));
  // 記事本存檔（帶 BOM）也能匯入
  const bom=path.join(dl,'bom.json');fs.writeFileSync(bom,'\ufeff'+text);await p.ev(`document.querySelector('#b-import').click()`);await wait(60);{const {root}=await p.S('DOM.getDocument'),{nodeId}=await p.S('DOM.querySelector',{nodeId:root.nodeId,selector:'#imp-file'});await p.S('DOM.setFileInputFiles',{nodeId,files:[bom]});await wait(200);d=await dlg();R('R14','記事本另存（UTF-8 BOM）的檔案','可以讀取',d?.t+'：'+d?.b.slice(0,60),d?.t==='套用這份設定？');await btn('')}
  // L12／R16：自訂值在各頁有沒有標示
  await p.ev(`T.set('#f1',{mode:'amp',ic:'0',ir:'27',use:'branch',ins:'pvc',pipe:'pvc',n:'3',temp:'35'})`);await p.ev(`T.set('#f2',{phase:'3',volt:'220',power:'15',unit:'HP',src:'table',wire:'14mm2'})`);
  const tags=async(h,res)=>{await p.ev(`T.go('${h}')`);await wait(40);return p.ev(`[...document.querySelectorAll('${res} .basis li')].map(l=>l.querySelector('.tag').textContent+'｜'+l.querySelector('span').textContent)`)};
  const look=await tags('lookup','#r4'),wirep=await tags('wire','#r1'),mot=await tags('motor','#r2');await p.shot('R16-motor-custom','#r2 .stats,#r2 .basis');
  await p.ev(`T.go('table')`);await wait(60);const tab=await p.ev(`({row:[...document.querySelectorAll('#t1 tbody tr')].find(r=>r.children[0].textContent==='5.5 mm²').textContent,all:T.text('#s-table'),marks:/自訂參數|使用者修改|自訂值|自訂/.test(T.text('#s-table'))})`);await p.shot('L12-table-custom','#f3,#t1 .scroll');
  const L=(id,n,l,re)=>{const x=l.find(t=>re.test(t));R(id,n,'標示「自訂參數」',x?.slice(0,90)||'找不到',/^自訂參數/.test(x||''))};
  L('L12','查電流：5.5 mm² 改 27 A',look,/表列安培容量/);R('L12','速查表：5.5 mm² 改 27 A','標示自訂',`${tab.row.slice(0,14)}…；頁面${tab.marks?'有':'沒有'}自訂標示`,tab.marks);
  L('R16','線徑配管：5.5 mm² 改 27 A',wirep,/安全電流：表二五/);L('R16','馬達：1.25 倍改 1.3、15 HP 改 41 A',mot,/滿載電流的/);L('R16','馬達：壓降上限改 4%',mot,/本段不超過/);
  const st=await p.ev(`(T.go('params'),T.text('#p-state'))`);R('R16','法規參數頁說明目前是自訂','說明有幾項不同',st,/目前使用自訂參數/.test(st));
  R('R10','程式錯誤','0',String(p.log.errors.length),p.log.errors.length===0);
});
