// 手算案例：在真實畫面照表單輸入，讀畫面上的結果，與 cases.js 的手算常數比對。node ui/hand.js [chrome|edge]
const {main}=require('../browser'),cases=require('../cases'),exe=process.argv[2]||'chrome';
const DEF={wire:{mode:'amp',ic:'0',ir:'0',pc:'0',pr:'0',unit:'kW',volt:'220',phase:'1',pf:'0.85',use:'branch',ins:'pvc',pipe:'pvc',term:'75',n:'3',neutral:'none',nn:'1',earth:'same',temp:'35',run:'long',core:'1',lines:'3',cables:'1',cearth:'same'},
 motor:{phase:'3',volt:'220',voltx:'110',power:'15',unit:'HP',pf:'0.85',eff:'0.88',src:'table',amps:'40',dist:'60',up:'0',pipe:'pvc',ins:'pvc',term:'75',temp:'35',wire:'14mm2',core:'1',cearth:'same'},
 lookup:{view:'one',wire:'5.5mm2',ins:'pvc',pipe:'pvc',term:'75',temp:'35',m:'3'}};
const F={wire:'#f1',motor:'#f2',lookup:'#f4'};
const READ={wire:`(()=>{const t=s=>T.text(s),st=[...document.querySelectorAll('#r1 .stats>div')].map(d=>d.textContent.replace(/\\u00a0/g,' ')),dl=Object.fromEntries([...document.querySelectorAll('#r1 .rows>div')].map(d=>[d.children[0].textContent,d.children[1].textContent.replace(/\\u00a0/g,' ')]));
  return {st,wire:document.querySelector('#r1 .big')?.firstChild.textContent.replace(/\\u00a0/g,' ')||null,plate:t('#r1 .plate'),pipe:t('#r1 .pipe .mid'),pct:[...document.querySelectorAll('#r1 .pipe b')].map(e=>e.textContent).find(s=>s.endsWith('%'))||null,dl,all:t('#r1'),bar:t('#bar')}})()`,
 motor:`(()=>{const P=[...document.querySelectorAll('#r2 .plate')];return {st:[...document.querySelectorAll('#r2 .stats>div')].map(d=>d.textContent.replace(/\\u00a0/g,' ')),mid:P[0]?[...P[0].querySelectorAll('.mid')].map(e=>e.textContent):[],alarm:P[0]?[...P[0].querySelectorAll('.alarm')].map(e=>e.textContent.replace(/\\u00a0/g,' ')).join('；'):'',red:!!P[0]?.querySelector('.alarm.red'),wire:P[1]?.querySelector('.big')?.firstChild.textContent.replace(/\\u00a0/g,' ')||null,plate:P[1]?.textContent||'',pipe:T.text('#r2 .pipe .mid'),all:T.text('#r2'),bar:T.text('#bar')}})()`,
 lookup:`(()=>({cap:document.querySelector('#r4 .big')?.firstChild.textContent||null,plate:T.text('#r4 .plate'),nfb:[...document.querySelectorAll('#r4 tbody tr')].map(r=>r.children[1].textContent.replace(/\\u00a0/g,' ')),bar:T.text('#bar')}))()`};
const n=s=>{const m=String(s).match(/-?\d+(\.\d+)?/);return m?+m[0]:null},near=(a,b,t)=>a!=null&&Math.abs(a-b)<=t;
function judge(c,g){const w=c.want,bad=[],got={},ck=(k,ok,v)=>{got[k]=v;if(!ok)bad.push(k)};
  if(c.page==='wire'){
    if(w.none){ck('超出範圍訊息',w.none.test(g.plate)&&!g.wire,g.plate.slice(0,60));return {bad,got}}
    if(w.load!=null)ck('load',near(n(g.st[0].replace('實際負載電流','')),w.load,.051),n(g.st[0].replace('實際負載電流','')));
    if(w.design!=null)ck('design',near(n(g.st[1].replace('設計電流','')),w.design,.051),n(g.st[1].replace('設計電流','')));
    if(w.nfb!=null)ck('nfb',n(g.st[3].replace('NFB',''))===w.nfb,n(g.st[3].replace('NFB','')));
    ck('wire',g.wire===w.wire,g.wire);
    if(w.cap!=null)ck('cap',near(n(g.plate.split('安全電流')[1]),w.cap,.051),n(g.plate.split('安全電流')[1]));
    if(w.pipe!=null)ck('pipe',n(g.pipe)===w.pipe,n(g.pipe));if(w.pct!=null)ck('pct',near(n(g.pct),w.pct,.051),n(g.pct));
    if(w.twin)ck('twin',g.plate.includes('同級 '+w.twin),/同級/.test(g.plate));if(w.twinPipe)ck('twinPipe',+(g.plate.match(/同級.*?配 (\d+) mm/)||[])[1]===w.twinPipe,g.plate.match(/同級.*?mm \(/)?.[0]);if('guard' in w){const m=g.all.match(/暴露裝設防護用：(?:(\d+) mm|這種管不夠大)/),v=m?m[1]?+m[1]:null:parseInt(g.pipe);ck('guard',v===w.guard,m?.[0]||'和占積率選的相同')}if(w.brand)ck('brand',w.brand.test(g.all),g.all.match(/大亞電纜外徑.{0,20}/)?.[0]);if(w.earth)ck('earth',g.dl['接地線']===w.earth,g.dl['接地線']);
    if(w.noPipe)ck('無管徑',/配管超出範圍/.test(g.all)&&!g.pipe,/配管超出範圍/.test(g.all));if(w.top)ck('top',/這條線的上限/.test(g.st[3]),g.st[3]);
  }else if(c.page==='motor'){
    if(w.I!=null)ck('I',near(n(g.st[0].replace('額定運轉電流 I','')),w.I,.051),n(g.st[0].replace('額定運轉電流 I','')));
    if(w.need!=null)ck('need',near(n(g.st[1].replace('導線至少 1.25 倍','')),w.need,.051),n(g.st[1].replace('導線至少 1.25 倍','')));
    if(w.v!=null)ck('v',near(n(g.mid[0]),w.v,.0051),n(g.mid[0]));if(w.pct!=null)ck('pct',near(n(g.mid[1]),w.pct,.0051),n(g.mid[1]));
    if(w.ok!=null)ck('ok',!g.red===w.ok,g.alarm);if('wire' in w)ck('wire',g.wire===w.wire,g.wire??g.plate.slice(0,30));if(w.pipe!=null)ck('pipe',n(g.pipe)===w.pipe,n(g.pipe));if(w.text)ck('text',w.text.test(g.all),g.alarm);
  }else{
    if(w.none){ck('未列訊息',w.none.test(g.plate)&&!g.cap,g.plate.slice(0,60));return {bad,got}}
    ck('cap',+g.cap===w.cap,+g.cap);ck('nfb',JSON.stringify(g.nfb.map(n))===JSON.stringify(w.nfb),g.nfb);
  }return {bad,got}}
main('hand',{exe},async({page,R})=>{const p=await page({width:1280,height:900});
  for(const c of cases){await p.ev(`T.go('${c.page}')`);const v=Object.fromEntries(Object.entries({...DEF[c.page],...c.form}).map(([k,x])=>[k,String(x)]));await p.ev(`T.set('${F[c.page]}',${JSON.stringify(v)})`);const {bad,got}=judge(c,await p.ev(READ[c.page]));
    R(c.id,'手算：'+c.name,JSON.stringify(c.want,(k,x)=>x instanceof RegExp?String(x):x)+'｜'+c.calc,JSON.stringify(got),!bad.length);
    if(exe==='chrome'&&/200 V 5 HP/.test(c.name))await p.shot('M04-200V-5HP','#r2 .stats,#r2 .plate');if(exe==='chrome'&&/兩條 4 芯/.test(c.name))await p.shot('X06-two-cables','#r1 .plate,#r1 .pipe,#r1 .rows')}
  R('D12',`${exe==='edge'?'Edge':'Chrome'}：${cases.length} 筆手算案例`,'結果相同、沒有程式錯誤','錯誤 '+p.log.errors.length,!p.log.errors.length)});
