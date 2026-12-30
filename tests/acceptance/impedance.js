// 多芯電纜的實際阻抗估算：只用型錄的導體尺寸與標準公式，和網站程式無關。用來檢查程式的壓降是不是偏保守
const K=require('../catalog.json'),f=60;
// 電感 L＝1.02×(K＋0.2 ln(2S/d)) mH/km，1.02 是多芯電纜的修正。S 是芯線中心距＝導體外徑＋2×絕緣厚度；4 芯電纜的三相取幾何平均距 S×2^(1/6)。
// K 依導體股數。公式與 BICC 常數：https://mycableengineering.com/knowledge-base/inductance
const inner=n=>n===1?.05:n<=7?.0642:n<=19?.0554:n<=37?.0528:.0514;
function reactance(id,core){const q=K.多芯導體[id],s=q.導體外徑+2*q.絕緣厚度;return 2*Math.PI*f*1.02*(inner(q.股數)+.2*Math.log(2*(core===4?s*2**(1/6):s)/q.導體外徑))/1000}
// 交流電阻：最大直流電阻換算溫度後，乘上集膚與鄰近效應（IEC 60287-1-1，圓形導體 ks＝kp＝1）
function resistance(id,core,T){const q=K.多芯導體[id],r=K.電阻.多芯[id]*(1+.00393*(T-20)),x2=8*Math.PI*f*1e-7/(r/1000),x4=x2*x2,F=x4/(192+.8*x4),s=q.導體外徑+2*q.絕緣厚度,k=(q.導體外徑/s)**2;return r*(1+F+(core===2?F*k*2.9:F*k*(.312*k+1.18/(F+.27))))}
// 鋼管會讓電抗變大，取 1.25 倍（NEC Table 9 鋼管欄與 PVC 管欄的比值）
const drop=({phase,amps,dist,pf,core,steel,T},id)=>(phase===3?Math.sqrt(3):2)*amps*dist/1000*(resistance(id,core,T)*pf+reactance(id,core)*(steel?1.25:1)*Math.sqrt(1-pf*pf));
module.exports={reactance,resistance,drop};
