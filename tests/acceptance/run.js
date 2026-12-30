// 驗收測試總控：node tests/acceptance/run.js [--offline] [--preview]
// --preview 會多測目前分支的預覽站，要先推上 GitHub 並等部署完成
// 每一組是獨立的程序，預設同時 4 組，約 2 分鐘；電腦在忙時可以加 --jobs=2。用較低的優先權執行，不和其他程式搶處理器。結果寫到 results-<版本>.json
const {spawn}=require('child_process'),fs=require('fs'),path=require('path'),http=require('http'),os=require('os'),groups=require('./items'),dir=__dirname,out=path.join(os.tmpdir(),'twc-accept/out');
const version=fs.readFileSync(path.join(dir,'../../wire-calc/index.html'),'utf8').match(/version:'([\d.]+)'/)[1],offline=process.argv.includes('--offline'),JOBS=+(process.argv.find(a=>a.startsWith('--jobs='))||'').slice(7)||4;
os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); // 子程序會沿用
// 計算測試關掉 Maglev 最佳化，避免 Node 26.15.1 的引擎問題混進結果；那個問題另外由 engine.js 測（X05）
const jobs=[...['pipe','law','wire','amp','volt','motor'].map(p=>['--no-maglev','calc.js',p]),['engine.js'],['ui/input.js'],['ui/pwa.js'],['ui/params.js'],['ui/hand.js','chrome'],['ui/hand.js','edge'],['ui/sweep.js','wire'],['ui/table.js'],['ui/layout.js','chrome'],['ui/layout.js','edge'],['ui/report.js'],['ui/sweep.js','motor'],['ui/sweep.js','lookup'],['ui/pages.js'],['ui/engine.js','chrome'],['ui/engine.js','edge'],...(offline?[]:[['ui/live.js'],...(process.argv.includes('--preview')?[['ui/live.js','preview'],['ui/live.js','preview','edge']]:[])])];
const run=a=>new Promise(r=>{const p=spawn(process.execPath,a,{cwd:dir});let t='';p.stdout.on('data',d=>t+=d);p.stderr.on('data',d=>t+=d);p.on('close',c=>r({a,t,c}))}),up=()=>new Promise(r=>http.get('http://127.0.0.1:8765/',s=>{s.resume();r(true)}).on('error',()=>r(false)));
(async()=>{
  fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});let srv;if(!await up()){srv=spawn(process.execPath,[path.join(dir,'../serve.js'),'8765'],{stdio:'ignore'});for(let i=0;i<30&&!await up();i++)await new Promise(r=>setTimeout(r,100))}
  const t0=Date.now(),q=[...jobs],broken=[];await Promise.all(Array.from({length:JOBS},async()=>{while(q.length){const r=await run(q.shift()),name=r.a.filter(x=>!x.startsWith('--')).join(' ');const first=r.t.trim().split('\n').filter(l=>/^[✓✗]/.test(l));console.log(r.c===0&&first.length?`完成 ${name}`:`✗ ${name} 沒有跑完\n${r.t.slice(-600)}`);if(r.c!==0||!first.length)broken.push(r.a)}}));
  // 同時開多個瀏覽器偶爾會斷線：沒跑完的組別最後單獨補跑一次
  for(const x of [...broken]){const r=await run(x);console.log('補跑',x.join(' '),r.c===0&&/^[✓✗].*項，不符/m.test(r.t)?'完成':'仍沒有跑完\n'+r.t.slice(-600));if(r.c===0&&/^[✓✗]/m.test(r.t))broken.splice(broken.indexOf(x),1)}if(srv)srv.kill();
  // 合併：計算結果＋畫面結果 → 逐項判定
  const calc={},ui={},browsers=new Set();for(const f of fs.readdirSync(out)){const j=JSON.parse(fs.readFileSync(path.join(out,f)));if(f.startsWith('calc-'))Object.assign(calc,Object.fromEntries(Object.entries(j).map(([id,r])=>{const o=calc[id];return [id,o?{n:o.n+r.n,bad:o.bad+r.bad,list:[...o.list,...r.list],ex:[...o.ex,...r.ex]}:r]})));else{browsers.add(j.browser);for(const r of j.rows)(ui[r.id]??=[]).push({在:j.browser,...r})}}
  const up_=path.join(dir,`upgrade-${version}.json`);if(fs.existsSync(up_)){const j=JSON.parse(fs.readFileSync(up_));for(const r of j.rows)(ui[r.id]??=[]).push({在:j.browser,...r})} // ui/upgrade.js 的線上改版實測
  const special={D03:['未測','安裝條件全部符合，但沒有實體 Android 手機可以實際安裝'],D12:['部分未測','Chrome、Edge 結果相同；這台電腦沒有 Firefox'],D13:['替代','專案沒有設定 GitHub Actions；同一套測試由 Cloudflare Pages 在每次部署前執行，失敗就不上線']};
  const items=groups.flatMap(([group,l])=>l.map(i=>{const c=calc[i.id],u=ui[i.id]||[],bad=(c?.bad||0)+u.filter(r=>!r.ok).length,s=special[i.id];return {編號:i.id,級別:i.lv,類別:group,名稱:i.name,條件:i.cond,預期:i.want,判定:bad?'不通過':s?s[0]:c||u.length?'通過':'未測',...(s?{說明:s[1]}:{}),...(c?{計算:{組數:c.n,不符:c.bad,例子:c.ex,不符內容:c.list}}:{}),...(u.length?{畫面:u}:{})}}));
  const count=l=>l.reduce((m,i)=>(m[i.判定]=(m[i.判定]||0)+1,m),{}),listed=items.filter(i=>!i.編號.startsWith('X'));
  const r={版本:version,日期:new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Taipei'}),環境:{系統:`${os.type()} ${os.release()}`,瀏覽器:[...browsers].sort()},清單內:{總數:listed.length,...count(listed)},清單外:count(items.filter(i=>i.編號.startsWith('X'))),觀察:{計算:calc.OBS?.ex||[],畫面:(ui.OBS||[]).map(r=>`${r.what}：${r.got}`)},計算組數:Object.values(calc).reduce((s,c)=>s+c.n,0),沒跑完:broken.map(x=>x.join(' ')),items};
  fs.writeFileSync(path.join(dir,`results-${version}.json`),JSON.stringify(r,null,1)+'\n');
  console.log(`\n${((Date.now()-t0)/1000).toFixed(0)} 秒。清單 ${listed.length} 項：${JSON.stringify(count(listed))}；清單外 ${JSON.stringify(r.清單外)}；計算比對 ${r.計算組數.toLocaleString()} 組`);
  for(const lv of ['P0','P1','P2'])console.log(lv,JSON.stringify(count(items.filter(i=>i.級別===lv))),'不通過：',items.filter(i=>i.級別===lv&&i.判定==='不通過').map(i=>i.編號).join('、')||'無');if(broken.length)console.log('沒跑完：',broken.map(x=>x.join(' ')).join('、'));
  process.exitCode=broken.length||items.some(i=>i.級別==='P0'&&i.判定==='不通過')?1:0;
})();
