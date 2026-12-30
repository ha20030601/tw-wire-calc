// 重複計算（X05）：同一組輸入，先算過幾百次別的條件再算，結果要一樣。
// 3.0.1 的寫法在 Node 26.15.1（V8 14.6，與 Chrome 146 同一代引擎）會把「表裡沒有的電壓」算成「電流＝馬力數」；關掉最佳化就正確，所以是引擎最佳化的問題，不是公式。3.1.0 改用等價寫法避開。
const SEQ=`(C=>{const P=C.defaults(),X=o=>({phase:3,volt:220,power:5,unit:'HP',pf:.85,eff:.88,src:'table',amps:0,dist:10,up:0,pipe:'pvc',ins:'pvc',term:75,temp:'35',wire:'14mm2',...o});return (warm,probe)=>{for(const [n,o] of warm)for(let i=0;i<n;i++){const q={};for(const k in o)q[k]=Array.isArray(o[k])?o[k][i%o[k].length]:o[k];C.motor(P,X(q))}return probe.map(o=>{const r=C.motor(P,X(o));return {src:r.src,I:+r.I.toFixed(2),wire:r.wire&&r.wire.name}})}})`;
const WARM=n=>[[50,{phase:3,volt:[220,380,440],power:[.5,1,5,10,15,50,100,200]}],[n,{phase:1,volt:[110,115,120,220,230,240],power:[.167,.25,.333,.5,.75,1,1.5,2,3,5,7.5,10]}]];
const PROBE=[{phase:3,volt:400,power:50},{phase:3,volt:208,power:50}]; // 400 V 不在官方表內；208 V 官方表有列（3.1.0 起收錄，134.3 A）
// 400 V 50 HP 的公式值：37300÷(√3×400×0.85×0.88)＝71.98 A
const judge=r=>({ok:Math.abs(r[0].I-71.98)<.01&&r[1].I>100,text:`三相 400 V 50 HP → ${r[0].I} A、${r[0].wire}；208 V 50 HP → ${r[1].I} A、${r[1].wire}`});
module.exports={SEQ,WARM,PROBE,judge};
if(require.main===module){
  if(process.argv[2]==='child'){console.log(JSON.stringify(judge(eval(SEQ)(require('../core').C)(WARM(1000),PROBE))));process.exit()}
  const {execFileSync}=require('child_process'),fs=require('fs'),path=require('path'),rows=[];
  for(const [k,f] of [['預設',[]],['關閉最佳化',['--jitless']]]){const r=JSON.parse(execFileSync(process.execPath,[...f,__filename,'child'],{encoding:'utf8'}));rows.push({id:'X05',what:`Node ${process.version}（V8 ${process.versions.v8.split('-')[0]}，${k}）：先算 1,050 次`,want:'結果不變',got:r.text,ok:r.ok});console.log(r.ok?'✓':'✗',rows.at(-1).what,r.text)}
  const OUT=path.join(require('os').tmpdir(),'twc-accept/out');fs.mkdirSync(OUT,{recursive:true});fs.writeFileSync(path.join(OUT,'engine-node.json'),JSON.stringify({browser:'Node '+process.version,rows}));
}
