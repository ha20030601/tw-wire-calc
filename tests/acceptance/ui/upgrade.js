// 線上改版實測：同一個網址先開舊版，換成新版後再開，看使用者手機上會發生什麼事。需要網路，分兩步：
//   node ui/upgrade.js before <網址>    開舊版，填輸入、改一個參數，確認離線檔案存好
//   把新版推上同一個分支，等部署完成
//   node ui/upgrade.js after <網址>     連續開啟，看第幾次變新版、舊快取有沒有清掉、資料有沒有保留，最後斷網再開
// 結果寫到 upgrade-<新版本>.json，run.js 會併進報告
const {launch,HELP,TMP,VERSION,wait}=require('../browser'),fs=require('fs'),path=require('path');
const [step,site]=process.argv.slice(2),profile=path.join(TMP,'upgrade'),memo=path.join(TMP,'upgrade.json'),shell=async()=>{const h=await (await fetch(site,{cache:'no-store'})).text();return h.match(/version:'([\d.]+)'/)[1]};
const open=async(B)=>{const p=await B.page({width:390,mobile:true,context:null}),e=await p.go(site);if(e)throw new Error(e);await p.ev(HELP);await wait(300);return p};
const saved=p=>p.ev(`(()=>{const s=JSON.parse(localStorage.getItem('twc.params')||'null');return {ic:document.querySelector('#f1-ic').value,dist:document.querySelector('#f2-dist').value,label:s?.label,amp:s?.amp.pvc60['5.5mm2'][0]}})()`),ver=p=>p.ev(`T.text('#ver')`);
(async()=>{
  if(step==='before'){
    fs.rmSync(profile,{recursive:true,force:true});const B=await launch({profile});try{
      const p=await open(B),v=await ver(p);await p.ev(`navigator.serviceWorker.ready.then(()=>1)`);
      await p.ev(`(async()=>{const w=ms=>new Promise(r=>setTimeout(r,ms)),type=(s,v)=>{const e=document.querySelector(s);e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))};
        T.set('#f1',{mode:'amp',ic:'24',ir:'0'});T.set('#f2',{dist:'77'});await T.go('params');document.querySelectorAll('#secs details').forEach(d=>d.open=true);await w(60);document.querySelector('#b-unlock').click();await w(60);
        type('#secs [data-p="label"]','改版測試');type('#secs [data-p="amp/pvc60/5.5mm2/0"]','27');document.querySelector('#bar [data-act=save]').click();await w(80);if(document.querySelector('#dlg').open){document.querySelector('#dlg button[value=yes]').click();await w(80)}})()`);
      await wait(800);const keys=await p.ev('caches.keys()'),s=await saved(p);fs.writeFileSync(memo,JSON.stringify({v,keys,s,site}));console.log('舊版',v,'快取',keys.join(),JSON.stringify(s),'錯誤',p.log.errors.length)}finally{await B.close()}return}
  const old=JSON.parse(fs.readFileSync(memo)),rows=[],R=(id,what,want,got,ok)=>rows.push({id,what:`線上改版 ${old.v} → ${VERSION}：`+what,want,got:String(got).replace(/\u00a0/g,' '),ok:!!ok});
  const net=await shell();if(net!==VERSION)throw new Error(`網站上還是 ${net}，等部署完成再跑`);
  let B=await launch({profile});const browser=B.version.product;try{
    const seen=[];let p,err=0;for(let i=0;i<4;i++){p=await open(B);seen.push((await ver(p)).match(/[\d.]+/)[0]);await wait(1500);err+=p.log.errors.length;if(i<3)await p.close()}
    R('D07','部署後連續開啟 4 次','第 1 次最多仍是舊版，第 2 次起是新版',seen.join(' → '),seen.slice(1).every(v=>v===VERSION));
    const keys=await p.ev('caches.keys()');R('D08','舊快取','自動清掉，只留新版',`${old.keys.join()} → ${keys.join()}`,keys.join()==='wire-calc-'+VERSION);
    const s=await saved(p);R('D07','使用者的輸入與自訂參數','改版後都還在',`連續負載 ${s.ic} A、距離 ${s.dist} m、「${s.label}」、5.5 mm² 改成 ${s.amp} A`,JSON.stringify(s)===JSON.stringify(old.s)&&s.amp===27);
    await p.ev(`T.go('wire')`);await p.ev(`T.set('#f1',{mode:'amp',ic:'40',ir:'0',use:'branch',ins:'xlpe',core:'4',lines:'3',cables:'1',neutral:'none',cearth:'core',pipe:'pvc',temp:'35'})`);const g=await p.ev(`T.text('#r1 .big')+'，'+T.text('#r1 .pipe .mid')`);R('D07','舊設定檔用新功能','4 芯電纜 40 A → 14 mm²、35 mm',g,/^14 mm²4 芯，35 mm/.test(g));
    R('D07','整段操作的程式錯誤','0',err+p.log.errors.length,err+p.log.errors.length===0)}finally{await B.close()}
  await wait(500);B=await launch({profile,args:['--host-resolver-rules=MAP * ~NOTFOUND']});try{const q=await B.page({width:390,mobile:true,context:null}),e0=await q.go('https://example.com/'),e=await q.go(site);await q.ev(HELP);await wait(300);
    const v=e||await ver(q),s=e?{}:await saved(q);R('D05','改版後斷網重開','新版照常開啟，資料還在',`其他網站 ${e0||'開得到'}；${v}、「${s.label}」、${await q.ev(`T.text('#r1 .big')`)}`,!!e0&&!e&&v.includes(VERSION)&&s.label==='改版測試')}finally{await B.close()}
  fs.writeFileSync(path.join(__dirname,`../upgrade-${VERSION}.json`),JSON.stringify({日期:new Date().toLocaleString('sv-SE',{timeZone:'Asia/Taipei'}),browser,網址:site,rows},null,1)+'\n');
  for(const r of rows)console.log(r.ok?'✓':'✗',r.id,r.what,'→',r.got);process.exitCode=rows.every(r=>r.ok)?0:1;
})().catch(e=>{console.error('✗',e.message);process.exit(1)});
