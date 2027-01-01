// 獨立計算：只看條文與官方附表寫成，不引用網站的任何函式或參數。
// 條文：用戶用電設備裝置規則 第 7、19、23、25、38、39、40、50、79、214、328、343 條。
const D=require('./official-pdf.json');
// 導體截面積（規格名稱本身；單線以 πd²/4）與程式的線徑順序：由細到粗
const CU={'1.6mm':Math.PI*.64,'2.0mm':Math.PI,'3.5mm2':3.5,'2.6mm':Math.PI*1.69,'5.5mm2':5.5};
for(const s of [8,14,22,30,38,50,60,80,100,125,150,200,250,325])CU[s+'mm2']=s;
const ORDER=['1.6mm','2.0mm','3.5mm2','2.6mm','5.5mm2',...Object.keys(CU).filter(k=>/mm2$/.test(k)&&parseFloat(k)>=8).sort((a,b)=>parseFloat(a)-parseFloat(b))];
const RATINGS=[15,20,30,40,50,60,75,100,125,150,175,200,225,250,300,350,400,500,600,700,800]; // 市售 NFB 標準額定；規則本文沒有列出這串數字
const tol=1e-9;
// 第 23 條第 4 款：導線、導線管、端子取最低；第 25 條第 2、3 款決定用哪張表
function baseTemp(x){const t=[x.ins==='xlpe'?90:60];if(x.pipe==='pvc')t.push(60);else if(x.ins==='xlpe')t.push(x.term);return Math.min(...t)}
function tableOf(x){return x.pipe==='pvc'?'pvc60':'metal'+baseTemp(x)}
function tempFactor(t,cls){const r=D.temp.find(r=>t<=r[0]);return r?r[{60:1,75:2,90:3}[cls]]:null}
function ampacity(x,id,m){ // 第 25 條第 5、7 款
  const row=D.amp[tableOf(x)][id];let v;
  if(m<=3)v=row[0];else if(m===4)v=row[1];else if(m<=6)v=row[2];else if(m<=9)v=row[3];
  else v=row[0]*D.count.find(([a,b])=>m>=a&&m<=b)[2];
  return v==null?null:v*tempFactor(+x.temp,baseTemp(x));
}
// 表四○（註 1：只適用 PVC 導線；第 40 條第 3 款：金屬管、50 A 以下的分路）
function table40ok(x,id,rating){if(x.use==='feeder'||x.pipe==='pvc'||x.ins!=='pvc'||rating>50)return true;
  const r=D.branch.find(b=>rating<=b[0]);const solid=/mm$/.test(id);
  // 單線只有 15 A 欄列 2.0 mm；其他欄只列絞線，單線以截面積相當或更大者視同（2.6 mm 與 5.5 mm² 在表三二八～五同列）
  const eq={'2.0mm':3.5,'2.6mm':5.5,'1.6mm':2};return (solid?eq[id]:parseFloat(id))>=parseFloat(r[2])}
// 第 79 條：一個額定 s 能不能保護安培容量 cap 的導線
function protects(x,id,cap,s){
  if(D.nfbMax[id]&&s>D.nfbMax[id])return false;                       // 第 2 項
  if(id==='1.6mm'&&s>15||id==='2.6mm'&&s>30)return false;             // 規則未列，程式採工程推估（比照同級），此處照程式宣告的設定核對
  if(!table40ok(x,id,s))return false;
  if(s<=cap+tol)return true;
  if(x.use==='outlet')return false;                                   // 第 39 條第 2 款、第 79 條第 1 項第 2 款第 1 目
  const above=RATINGS.find(v=>v>=cap-tol);                            // 標準額定無法配合時的高一級
  return s===above&&s<=800;
}
/* ---- 選管 ---- */
const AREA_X={'1.6mm':4.3,'2.0mm':4.7,'3.5mm2':5.1,'2.6mm':5.3,'5.5mm2':5.7,'8mm2':6.7,'14mm2':8.6,'22mm2':9.7,'30mm2':10.5,'38mm2':11.8,'50mm2':13.7,'60mm2':14.7,'80mm2':16,'100mm2':17.4,'125mm2':20.4,'150mm2':22,'200mm2':23.9,'250mm2':26.2,'325mm2':29.4}; // XLPE 線外徑 mm（型錄值）
const K=require('../catalog.json'),CABLE_X=id=>[0,1,2].map(i=>Math.max(K.大亞.多芯[id][i],K.泰通.多芯[id]?.[i]??0)); // 多芯電纜外徑 mm：兩家型錄取大
const many=x=>x.ins==='xlpe'&&x.core>1;
// 第 328、343 條第 4 款與表三二八～八註 3：多芯電纜不論幾芯都是 1 條；註 2：另外穿的地線也要算 1 條。
// 地線指定用芯線時，要扣掉相線與中性線還有空位才放得進去（第 290 條：同回路導線與地線同管或同電纜）
function cableConduit(x,id,earth,od=CABLE_X(id)[x.core-2]){
  const used=x.lines+(x.neutral&&x.neutral!=='none'?1:0),room=x.core-used,inside=!!earth&&x.earth==='core'&&room>=1,k=x.cables??1;
  const items=Array(k).fill(od);if(earth&&!inside)items.push(AREA_X[earth]);
  const sum=items.reduce((s,d)=>s+Math.round(Math.PI*d*d/4*10)/10,0),share=items.length===1?.53:items.length===2?.31:.40;
  const p=D.pipe[x.pipe].filter(p=>x.pipe!=='emt'||p.mm!==15).find(p=>sum<=p.a40/.4*share+1e-6);
  // 第 381 條第 1 款第 3 目：暴露裝設、以導線管防護單條電纜，內徑要超過電纜外徑 1.5 倍。內徑平方＝4×管內截面積÷π
  const guard=p&&items.length===1?D.pipe[x.pipe].filter(q=>x.pipe!=='emt'||q.mm!==15).find(q=>q.mm>=p.mm&&4*q.a40/.4/Math.PI>(1.5*od)**2)?.mm??null:undefined;
  return {mm:p?.mm??null,guard,rule:'第 4 款',sum,pct:p?sum/(Math.round(p.a40/.4*10)/10)*100:null,inside,items:items.length};
}
// 換成某一家的外徑，管徑不同的才列出。防護用的管徑不同時寫成「28/35」
const sizes=c=>`${c.mm??''}${c.guard===undefined||c.guard===c.mm?'':'/'+(c.guard??'無')}`;
const byBrand=(x,id,earth,now)=>['大亞','泰通'].map(b=>[b,K[b].多芯[id]?.[x.core-2]]).filter(([,d])=>d&&d!==CABLE_X(id)[x.core-2]).map(([b,d])=>[b,d,cableConduit(x,id,earth,d)]).filter(r=>r[2].mm!==now.mm||r[2].guard!==now.guard).map(([b,d,c])=>`${b} ${d} ${sizes(c)}`).join('；');
const TWIN={'2.0mm':'3.5mm2','2.6mm':'5.5mm2'}; // 同級線徑（表三二八～五同一列）
const areaOf=(ins,id)=>ins==='xlpe'?Math.round(Math.PI/4*AREA_X[id]**2*10)/10:D.area[id];
function conduit(x,id,n,earth,literal60=true){ // n 為相線＋中性線；回傳管徑 mm 或 null
  const k=x.pipe,sizes=D.pipe[k].filter(p=>k!=='emt'||p.mm!==15); // 程式沒有 EMT 15 mm，官方有；差異另外列
  const N=n+(earth?1:0),total=areaOf(x.ins,id)*n+(earth?areaOf(x.ins,earth):0);
  const whole=p=>p.a40/.4,pct=(p,l)=>l===60&&literal60?p.a60:l===40?p.a40:whole(p)*l/100;
  const by=(l,list=sizes)=>list.find(p=>total<=pct(p,l)+1e-6)?.mm??null;
  const single=N===1?53:N===2?31:40;
  if(x.ins==='xlpe')return {mm:by(single),rule:'第 4 款'};
  const same=!earth||D.area[earth]===D.area[id]&&(earth===id||['2.0mm,3.5mm2','3.5mm2,2.0mm','2.6mm,5.5mm2','5.5mm2,2.6mm'].includes(earth+','+id));
  if(!same)return {mm:by(40),rule:'第 3 款'};
  const over100=mm=>mm==null&&k==='pvc'?(by(single,sizes.filter(p=>p.mm>=100))):mm; // 表三四三～一註 2
  if(x.short){const t=D.short[k][id];let mm=null;if(t){const e=Object.entries(t).map(([a,b])=>[+a,b]).filter(([a])=>k!=='emt'||a!==15).sort((a,b)=>a[0]-b[0]).find(([,c])=>c>=N);mm=e?e[0]:null;if(mm==null)mm=by(60,sizes.slice(Object.keys(t).filter(a=>k!=='emt'||+a!==15).length))}else mm=by(60);return {mm:over100(mm),rule:'第 2 款'}}
  const S=D.same[k];
  if(N<=9&&N>=S.from){const v=S.rows[id]?.[N-S.from];return {mm:over100(v==null?null:sizes.find(p=>p.mm>=v).mm),rule:'第 1 款'}}
  if(N>9&&D.many[k][id]){const e=Object.entries(D.many[k][id]).map(([a,b])=>[+a,b]).sort((a,b)=>a[0]-b[0]).find(([,c])=>c>=N);return {mm:over100(e?e[0]:null),rule:'第 1 款'}}
  return {mm:over100(by(single)),rule:'第 4 款'};
}
/* ---- 室內配線 ---- */
function indoor(x){
  const A=p=>x.mode==='amp'?p:p*(x.unit==='kW'?1000:1)/(x.phase===3?Math.sqrt(3)*x.volt*x.pf:x.volt*x.pf);
  const c=A(x.cont),r=A(x.rest),design=1.25*c+r;
  const need=x.use==='feeder'?design:Math.max(c+r,c/.8);         // 第 50 條／第 38 條
  const nfb=RATINGS.find(s=>s>=need-tol)??null,nn=x.neutral==='none'?0:x.nn,m=x.n+(x.neutral==='harm'?nn:0);
  if(nfb==null)return {design,nfb,wire:null,m};
  const id=ORDER.slice(1).find(id=>{const cap=ampacity(x,id,m);return cap!=null&&cap>=design-tol&&protects(x,id,cap,nfb)})??null; // 第 19 條：從 2.0 mm 起
  if(!id)return {design,nfb,wire:null,m};
  const cap=ampacity(x,id,m),top=RATINGS.filter(s=>protects(x,id,cap,s)).pop();
  const earth=x.earth==='none'?null:x.earth!=='table'?id:(D.earth.find(e=>nfb<=e[0])[1]||D.earth.find(e=>nfb<=e[0])[2]);
  const twin=x.ins==='xlpe'&&TWIN[id],twinEarth=x.earth==='table'?earth:earth&&twin;
  if(many(x)){const pipe=cableConduit(x,id,earth);return {design,nfb,wire:id,cap,top,m,earth,pipe,twinPipe:twin&&cableConduit(x,twin,twinEarth),brands:byBrand(x,id,earth,pipe)}}
  return {design,nfb,wire:id,cap,top,m,earth,pipe:conduit(x,id,x.n+nn,earth),pipe40:conduit(x,id,x.n+nn,earth,false),twinPipe:twin&&conduit(x,twin,x.n+nn,twinEarth)};
}
/* ---- 馬達 ---- */
function tableAmps(phase,volt,hp,full=true){ // 表二五八～二、三；表註：110–120、220–240、440–480 V 可用同欄
  const T=phase===3?D.motor3:D.motor1,row=T.rows[hp];if(!row)return null;
  const col=volt>=110&&volt<=120?115:volt>=220&&volt<=240?220:volt>=440&&volt<=480?440:volt;
  if(!full&&(col===200||col===208||phase===3&&col===115))return null;
  const i=T.volts.indexOf(col);return i<0?null:row[i];
}
const HP={3:[.5,.75,1,1.5,2,3,5,7.5,10,15,20,25,30,40,50,60,75,100,125,150,200],1:[.167,.25,.333,.5,.75,1,1.5,2,3,5,7.5,10]};
function dropPct(x,id,I){ // 壓降：簡化公式（三相 30.8、單相 35.6）與阻抗法取大
  const L=x.dist/1000,S=CU[id],three=x.phase===3;
  const simple=(three?30.8:35.6)*I*x.dist/(1000*S);
  const T=baseTemp(x),R=(many(x)?K.電阻.多芯[id]:17.8/S)*(1+.00393*(T-20)),X=x.pipe==='pvc'?.14:.18;
  const z=(three?Math.sqrt(3):2)*I*L*(R*x.pf+X*Math.sqrt(1-x.pf*x.pf));
  return {simple,z,v:Math.max(simple,z),pct:Math.max(simple,z)/x.volt*100};
}
// 馬達規格的 kW 與馬力慣用對照；不在這張表、也不在官方表的馬力，就是「表裡沒有」
const KW={.125:.167,.2:.25,.25:.333,.4:.5,.55:.75,.75:1,1.1:1.5,1.5:2,2.2:3,3.7:5,5.5:7.5,7.5:10,11:15,15:20,18.5:25,22:30,30:40,37:50,45:60,55:75,75:100,90:125,110:150,150:200};
function motorPipes(x,w,n){
  const y={...x,lines:n,neutral:'none',cables:1},go=id=>many(x)?cableConduit(y,id,id):conduit(x,id,n,id),pipe=go(w),twin=x.ins==='xlpe'&&TWIN[w];
  return {pipe,twinPipe:twin&&go(twin),brands:many(x)?byBrand(y,w,w,pipe):''};
}
function motor(x,full=true){
  const kw=x.unit==='HP'?x.power*.746:x.power,name=x.unit==='HP'?x.power:KW[x.power],near=HP[x.phase].includes(name)?name:null;
  const fla=near==null?null:tableAmps(x.phase,x.volt,near,full);
  const calc=kw*1000/((x.phase===3?Math.sqrt(3):1)*x.volt*x.pf*x.eff);
  const I=x.src==='man'?x.amps:x.src==='table'&&fla!=null?fla:calc,need=1.25*Math.max(I,fla??0),n=x.phase===3?3:2; // 第 214 條
  const okA=id=>{const c=ampacity(x,id,n);return c!=null&&c>=need-tol},okV=id=>{const p=dropPct(x,id,I).pct;return p<=3+tol&&p+(x.up??0)<=5+tol}; // 第 7 條
  const list=ORDER.slice(2),wire=list.find(id=>okA(id)&&okV(id))??null;
  return {fla,calc,I,need,wire,byAmp:list.find(okA)??null,byDrop:list.find(okV)??null,drop:id=>dropPct(x,id,I),okA,okV,...(wire?motorPipes(x,wire,n):{})};
}
module.exports={CABLE_X,cableConduit,byBrand,sizes,D,CU,ORDER,RATINGS,HP,KW,baseTemp,tableOf,tempFactor,ampacity,protects,conduit,indoor,motor,tableAmps,dropPct,areaOf};
