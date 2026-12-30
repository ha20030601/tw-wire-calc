// 重複計算（X05）：在網站頁面裡連續計算後，再算「表裡沒有的電壓」，結果不可以改變。node ui/engine.js [chrome|edge]
const {main}=require('../browser'),{SEQ,WARM,PROBE,judge}=require('../engine'),exe=process.argv[2]||'chrome';
main('engine',{exe},async({page,R,B})=>{for(const n of [300,1000,4000]){const p=await page(),r=await p.ev(`${SEQ}(WireCalc)(${JSON.stringify(WARM(n))},${JSON.stringify(PROBE)})`),g=judge(r);R('X05',`${B.version.product}：先算 ${n+50} 次`,'結果不變',g.text,g.ok);await p.close()}});
