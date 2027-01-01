// 全部測試：node tests/run.js（不需要安裝任何套件）
// Cloudflare Pages 部署前也會執行；任何一項失敗就不會取代正式網站。
const fs = require('fs'), path = require('path');
const { C, Report, html } = require('./core');
const golden = require('./golden'), official = require('./official.json'), catalog = require('./catalog.json');
const P = C.defaults(), root = path.join(__dirname, '..');
let pass = 0; const failed = [];
const eq = (name, got, want, tol = 0) => {
  const ok = typeof got === 'number' && typeof want === 'number' ? Math.abs(got - want) <= tol : JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else failed.push(`${name}\n    得到 ${JSON.stringify(got)}\n    應為 ${JSON.stringify(want)}`);
};
const section = (title, fn) => { const p = pass, f = failed.length, t = Date.now(); fn(); console.log(`${failed.length === f ? '✓' : '✗'} ${title}（${pass - p} 項，${Date.now() - t} ms）`); };
const listed = row => row.filter(v => v != null);

section('既有計算結果沒有改變（黃金基準）', () => {
  const now = golden.run(), old = JSON.parse(fs.readFileSync(golden.file, 'utf8'));
  eq('預設參數', now.params, old.params); eq('總筆數', now.total, old.total);
  for (const g in old.groups) eq(g, now.groups[g], old.groups[g]);
});

section('預設參數與官方附表相符', () => {
  for (const t in official.amp) for (const w of C.WIRES) eq(`${t} ${w.name}`, listed(P.amp[t][w.id]), official.amp[t][w.id]);
  for (const t in official.temp) eq(`周溫 ${t}`, [P.temp[t].c60, P.temp[t].c75, P.temp[t].c90], official.temp[t]);
  for (const k in P.count) eq(`條數 ${k}`, P.count[k], official.count[k]);
  for (const k in P.pipes) for (const p of P.pipes[k]) eq(`${k} ${p.mm} 的 40%`, Math.floor(p.area * .4 + 1e-6), official.pipe40[k][p.mm]);
  for (const k in P.pipes) for (const p of P.pipes[k]) eq(`${k} ${p.mm} 的 60%`, p.a60, official.pipe60[k][p.mm]);
  for (const k in official.same) official.same[k].forEach(([, row], i) => eq(`同線徑 ${k} 第 ${i + 1} 列`, listed(P.same[k][i]), row));
  for (const kind of ['many', 'short']) for (const k in official[kind]) for (const mm in official[kind][k]) eq(`${kind} ${k} ${mm}`, listed(P[kind][k].map(r => r[P.pipes[k].findIndex(p => p.mm == mm)])), official[kind][k][mm]);
  eq('三相馬達', P.motor3.map(m => m.slice(1)), official.motor3); eq('單相馬達', P.motor1.map(m => m.slice(1)), official.motor1);
  eq('接地線', P.earth, official.earth); eq('表四○', P.branch, official.branch);
  for (const k in official.fill) eq(`占積率 ${k}`, P.fill[k], official.fill[k]);
  for (const id in official.nfbMax) eq(`第 79 條 ${id}`, P.wires[id].nfbMax, official.nfbMax[id]);
});

const base = { mode: 'amp', cont: 0, rest: 50, use: 'branch', ins: 'pvc', pipe: 'pvc', term: 75, n: 3, neutral: 'none', nn: 1, earth: 'same', temp: '35', short: false };
const IN = o => C.indoor(P, { ...base, ...o });
section('線徑配管：法規案例', () => {
  let r = IN({ rest: 38, n: 6 }); eq('6 條 38 A 選 22 mm²', [r.wire.name, r.a.cap], ['22 mm²', 50]);
  r = IN({ cont: 40, rest: 0 }); eq('連續 40 A', [r.design, r.wire.name, r.R, r.pipe.size.mm], [50, '14 mm²', 50, 28]);
  r = IN({ rest: 17 }); eq('17 A 不能用 2.0 mm（NFB 15 A）', r.wire.name, '3.5 mm²');
  r = IN({ rest: 24, use: 'outlet' }); eq('插座分路不能用高一級', r.wire.name, '8 mm²');
  r = IN({ rest: 25, pipe: 'emt' }); eq('EMT 25 A 依表四○', r.wire.name, '8 mm²');
  eq('XLPE 穿 PVC 管用 60°C 表', IN({ ins: 'xlpe', term: 90 }).b.table, 'pvc60');
  const short = (id, n, earth) => C.conduit(P, { pipe: 'pvc', ins: 'pvc', wire: C.wire(id), n, earth: earth && C.wire(earth), short: true }).size.mm;
  eq('PVC 80 mm 短管照官方 60% 欄 2,808 mm²', [short('22mm2', 41), short('22mm2', 42), short('80mm2', 14), short('80mm2', 14, '80mm2')], [80, 100, 80, 100]);
  eq('說明沒有計入壓降', [IN({}).notes.some(n => /沒有計入電壓降/.test(n.text)), /沒有計入壓降/.test(C.indoorText(P, IN({})))], [true, true]);
  eq('中性線無諧波不計、有諧波要計', [IN({ neutral: 'plain' }).m, IN({ neutral: 'harm' }).m], [3, 4]);
});
section('馬達壓降：法規案例', () => {
  const MO = o => C.motor(P, { phase: 3, volt: 220, power: 15, unit: 'HP', pf: .85, eff: .88, src: 'table', amps: 0, dist: 60, up: 0, pipe: 'pvc', ins: 'pvc', term: 75, temp: '35', wire: '14mm2', ...o });
  let r = MO({}); eq('15 HP', [r.I, r.need, r.wire.name], [40, 50, '14 mm²']); eq('簡化公式', r.test.simple, 30.8 * 40 * 60 / 14000, 1e-9);
  r = MO({ power: 100, dist: 200, wire: '250mm2' }); eq('大線徑要看阻抗法', [r.test.simple / 220 < .03, r.test.okV, r.wire], [true, false, null]);
  eq('1 HP 至少 3.5 mm²', MO({ power: 1 }).wire.name, '3.5 mm²');
  const FL = o => { const r = MO({ dist: 10, ...o }); return [r.src, +r.I.toFixed(2), r.wire?.name]; };
  eq('200、208、115 V 用官方欄位', [FL({ volt: 200, power: 5 }), FL({ volt: 200, power: 20 }), FL({ phase: 1, volt: 208, power: 10 }), FL({ volt: 115, power: 2 })], [['table', 15.4, '2.6 mm'], ['table', 60.5, '38 mm²'], ['table', 55, '30 mm²'], ['table', 11.9, '3.5 mm²']]);
  eq('表裡沒有的不冒充表列', [FL({ volt: 115, power: 3 })[0], FL({ power: 4, unit: 'kW' })[0], FL({ power: 160, unit: 'kW', volt: 380 })[0]], ['calc', 'calc', 'calc']);
  eq('慣用對應 0.2 kW＝1/4 HP、0.4 kW＝1/2 HP', [FL({ phase: 1, power: .2, unit: 'kW' })[1], FL({ power: .4, unit: 'kW' })[1]], [3, 2]);
  r = MO({ power: 90, unit: 'kW' }); eq('比表列小一點的採用大一級並說明', [r.fla, r.notes.some(n => n.tag === '保守' && /大一級 125 HP 的 297 A/.test(n.text)), /214/.test(C.motorText(P, r).match(/依據：.*/)[0])], [297, true, true]);
  // 舊寫法在 V8 14.6 連續計算幾百次後，表外電壓會把馬力數當成電流（tests/acceptance/engine.js）
  for (let i = 0; i < 50; i++) MO({ volt: [220, 380, 440][i % 3], power: [1, 5, 15, 50][i % 4] }); for (let i = 0; i < 1000; i++) MO({ phase: 1, volt: [110, 120, 220, 240][i % 4], power: [.5, 1, 3, 10, .25][i % 5] });
  eq('連續計算上千次後結果不變', FL({ volt: 400, power: 50 }), ['calc', 71.98, '50 mm²']);
  r = MO({ up: null }); eq('上游壓降不知道時要說明', [/檢核 14 mm²：估算壓降.*本段沒有超過上限/.test(C.motorText(P, r)), /要在 2\.49% 以內，合計才不超過 5%/.test(C.motorText(P, r)), r.notes.some(n => /還沒確認/.test(n.text))], [true, true, true]);
  eq('上游填 0 就照 0 計算', /上游/.test(C.motorText(P, MO({}))), false);
  // 沒超過、超過 3%、加上游超過 5%、電流不足、沒有單條線徑可用：都要標「估算」，不能寫合格。「上游壓降」是使用者填的，不算
  eq('壓降標示估算，不寫合格', [{}, { up: null }, { dist: 100 }, { up: 2.6 }, { wire: '5.5mm2' }, { dist: 3000 }].map(o => { const t = C.motorText(P, MO(o)); return [/檢核 \S+ mm²：估算壓降 /.test(t), /\n估算壓降 ≤ 3%：/.test(t), /；壓降為工程估算，/.test(t), /合格|超標|(?<!估算|上游)壓降 [\d≤]/.test(t)]; }), Array(6).fill([true, true, true, false]));
});

const LK = o => C.lookup(P, { wire: '5.5mm2', ins: 'pvc', pipe: 'pvc', term: 75, temp: '35', m: 3, ...o });
const tags = r => [...r.rows.map(x => x[2]), ...r.notes, ...r.limits, ...r.uses.map(u => u.why).filter(Boolean)];
section('線徑查電流：查表、修正與限制', () => {
  let r = LK({}); eq('5.5 mm²、PVC、3 條、35°C', [r.a.listed, r.cap, r.b.ref, r.uses.map(u => u.top), r.uses.map(u => u.cont)], [25, 25, '表二五～五', [30, 20, 30], [20, 16, 20]]);
  // 每個線徑 × 每張表 × 每個欄位，都要等於官方附表 × 係數
  for (const [ins, pipe, term, t, k] of [['pvc', 'pvc', 75, 'pvc60', 0], ['xlpe', 'pvc', 90, 'pvc60', 0], ['pvc', 'emt', 75, 'metal60', 0], ['pvc', 'rsg', 90, 'metal60', 0], ['xlpe', 'emt', 60, 'metal60', 0], ['xlpe', 'rsg', 75, 'metal75', 1], ['xlpe', 'emt', 90, 'metal90', 2]])
    for (const w of C.WIRES) for (const temp in official.temp) for (const [m, col, f] of [[1, 0, 1], [3, 0, 1], [4, 1, 1], [5, 2, 1], [6, 2, 1], [7, 3, 1], [9, 3, 1], [10, 0, .5], [20, 0, .5], [21, 0, .45], [40, 0, .4], [41, 0, .35]]) {
      const q = LK({ wire: w.id, ins, pipe, term, temp, m }), o = official.amp[t][w.id][col];
      if (o == null) eq(`${t} ${w.id} ${m} 條未列`, [q.cap, q.rows.length, q.uses.length, /不外推/.test(q.limits[0].text)], [null, 0, 0, true]);
      else eq(`${t} ${w.id} ${m} 條 ${temp}°C`, q.cap, o * f * official.temp[temp][k], 1e-9);
    }
  eq('2.0 mm 受 NFB 15 A 限制', (q => [q.cap, q.uses[0].top, q.uses[0].cont, q.uses[0].rest])(LK({ wire: '2.0mm', ins: 'xlpe', pipe: 'emt', term: 90 })), [28, 15, 12, 15]);
  eq('1.6 mm 不能當分路導線', LK({ wire: '1.6mm' }).uses.map(u => u.top), [null, null, null]);
  eq('2.6 mm 的 NFB 上限是工程估算', LK({ wire: '2.6mm' }).uses[0].why.tag, '估算'); eq('5.5 mm² 的 NFB 上限是法規', LK({}).uses[0].why.tag, '法規');
  eq('接地線不計入', /載流導線數不含接地線/.test(LK({}).limits.map(n => n.text).join()), true);
  for (const w of C.WIRES) for (const m of [3, 6, 8, 12]) for (const ins of ['pvc', 'xlpe']) { const q = LK({ wire: w.id, m, ins, pipe: 'emt' }); eq(`${w.id} 每項都有依據`, tags(q).every(n => ['法規', '保守', '估算', '範圍'].includes(n.tag) && /第 \d|表|不外推/.test(n.text)), true); eq('文字正常', /undefined|NaN|null/.test(C.lookupText(P, q)), false); }
});
section('線徑查電流：自訂參數不冒充法規', () => {
  const Q = C.clone(P); Q.amp.pvc60['5.5mm2'][0] = 27; Q.temp['40'].c60 = .9; Q.wires['5.5mm2'].nfbMax = 40;
  const q = C.lookup(Q, { wire: '5.5mm2', ins: 'pvc', pipe: 'pvc', term: 75, temp: '40', m: 3 });
  eq('改過的數值標成自訂', [q.rows[0][2].tag, q.rows[1][2].tag, q.rows[2][2].tag, q.uses[0].why.tag], ['自訂', '法規', '自訂', '自訂']); eq('沒改過的仍是法規', LK({}).rows.map(x => x[2].tag), ['法規', '法規', '法規']);
  const t = C.lookupTable(Q, { pipe: 'pvc', term: 75, temp: '35', m: 3 }), own = t.rows.filter(r => C.isOwn(r.pvc)).map(r => r.wire.id);
  eq('整張表只標改過的那一格', own, ['5.5mm2']); eq('複製文字也標示', C.lookupTableText(Q, t).match(/（自訂）/g).length, 2);
});
section('線徑配管與馬達：自訂參數不冒充法規', () => {
  const Q = C.clone(P), has = (r, re) => r.notes.find(n => re.test(n.text))?.tag; Q.amp.pvc60['5.5mm2'][0] = 27; Q.motor3[9][1] = 41; Q.rule.vdLimit = 4; Q.wires['5.5mm2'].nfbMax = 40;
  let r = C.indoor(Q, { ...base, rest: 26, earth: 'none' }); eq('線徑配管', [r.wire.name, has(r, /^安全電流/), has(r, /^NFB 上限/), has(r, /^設計電流/), /使用者修改過/.test(C.indoorText(Q, r))], ['5.5 mm²', '自訂', '自訂', '法規', true]);
  const m = { phase: 3, volt: 220, power: 15, unit: 'HP', pf: .85, eff: .88, src: 'table', amps: 0, dist: 60, up: 0, pipe: 'pvc', ins: 'pvc', term: 75, temp: '35', wire: '14mm2' };
  r = C.motor(Q, m); eq('馬達', [has(r, /滿載電流的/), has(r, /本段不超過/), has(r, /^小型電動機/), r.ampOwn], ['自訂', '自訂', '保守', false]);
  Q.amp.pvc60['14mm2'][0] = 55; eq('選線用到改過的安全電流', C.motor(Q, m).ampOwn, true); Q.pipes.pvc[2].area = 700; eq('選管', has(C.indoor(Q, { ...base, cont: 40, rest: 0, earth: 'table' }), /^選管/), '自訂');
  for (const x of [{ rest: 26 }, { cont: 40 }, { rest: 84, use: 'outlet' }, { rest: 24, use: 'feeder', short: true }]) eq('沒改過就沒有自訂', [...IN(x).notes, ...C.motor(P, m).notes].some(n => n.tag === '自訂'), false);
});
section('XLPE 多芯電纜與同級線徑', () => {
  const big = id => [0, 1, 2].map(i => Math.max(catalog.大亞.多芯[id][i], catalog.泰通.多芯[id]?.[i] ?? 0));
  for (const w of C.WIRES) eq(`${w.name} 型錄數字`, [P.wires[w.id].xlpeOd, P.cable[w.id], P.cableR[w.id], C.CABLE_OD.大亞[w.i], C.CABLE_OD.泰通[w.i]], [catalog.大亞.單芯[w.id], big(w.id), catalog.電阻.多芯[w.id], catalog.大亞.多芯[w.id], catalog.泰通.多芯[w.id] ?? null]);
  const tag2 = (r, re) => r.notes.find(n => re.test(n.text))?.tag, CB = o => IN({ ins: 'xlpe', core: 4, cables: 1, earth: 'core', ...o }), pipe = r => [r.wire.name, r.pipe.size?.mm ?? null, +(r.pipe.pct ?? 0).toFixed(1), r.pipe.cable.inside, r.pipe.earth?.name ?? null], line = (r, re) => C.indoorText(P, r).split('\n').find(l => re.test(l)) ?? null;
  eq('4 芯三相，地線用芯線：53%', pipe(CB({})), ['14 mm²', 35, 36.1, true, null]); eq('依廠牌', line(CB({}), /^依廠牌/), '依廠牌：大亞電纜外徑 20 mm，配 28 mm，暴露裝設防護用 35 mm');
  eq('3 芯三相，地線另穿：31%', pipe(CB({ core: 3, rest: 36, pipe: 'emt', earth: 'same' })), ['8 mm²', 39, 27.5, false, '8 mm²']);
  eq('三條 3 芯：40%，條數照相線合計', [pipe(CB({ core: 3, n: 6, cables: 3, rest: 25 })), CB({ core: 3, n: 6, cables: 3 }).m], [['8 mm²', 52, 33.4, true, null], 6]);
  eq('有空芯但選另外穿，就不放進電纜', [pipe(CB({ earth: 'same' })), C.coreUse(CB({ earth: 'same' }).pipe.cable)], [['14 mm²', 52, 19.8, false, '14 mm²'], '相線 3 芯、空 1 芯']);
  const guard = (r, c = r.pipe) => [c.size?.mm ?? null, c.guard === undefined ? '不適用' : c.guard?.mm ?? null];
  eq('暴露裝設防護用：內徑超過外徑 1.5 倍（第 381 條）', [CB({}), CB({ rest: 60 }), CB({ core: 3, earth: 'same' }), CB({ n: 6, cables: 2 }), CB({ rest: 250, use: 'feeder', pipe: 'emt' }), CB({ rest: 300, use: 'feeder', pipe: 'emt' }), IN({ ins: 'xlpe' })].map(r => guard(r)), [[35, 35], [35, 41], [41, '不適用'], [65, '不適用'], [75, null], [null, '不適用'], [IN({ ins: 'xlpe' }).pipe.size.mm, '不適用']]);
  eq('防護用的管徑寫進複製文字', [CB({}), CB({ rest: 60 }), CB({ rest: 250, use: 'feeder', pipe: 'emt' })].map(r => line(r, /^暴露裝設/)), [null, '暴露裝設防護用：41 mm（內徑超過電纜外徑 1.5 倍，第 381 條）', '暴露裝設防護用：這種管不夠大（內徑超過電纜外徑 1.5 倍，第 381 條）']);
  eq('依據：安培容量第 380 條、防護第 381 條', [tag2(CB({ pipe: 'emt' }), /和單芯線一樣查表二五～三（第 380 條）/), tag2(CB({}), /照表二五～二至四（第 380 條）；穿 PVC 管時用較低的表二五～五/), tag2(CB({}), /21 × 1\.5＝31\.5 mm，35 mm 管的內徑是 35 mm，符合/), tag2(CB({ rest: 60 }), /24 × 1\.5＝36 mm，要用 41 mm 管（內徑 40 mm）/), tag2(CB({ core: 3, earth: 'same' }), /第 381 條/)], ['法規', '法規', '法規', '法規', undefined]);
  eq('芯線用完就改另外穿，並提醒芯色', [pipe(CB({ neutral: 'harm', rest: 45 })), ...[CB({ neutral: 'harm' }), CB({}), CB({ earth: 'none' })].map(r => r.notes.filter(n => /沒有綠色芯線/.test(n.text)).length)], [['22 mm²', 52, 25.8, false, '22 mm²'], 1, 0, 0]);
  eq('電纜同級線徑', (r => [r.wire.name, r.pipe.size.mm, r.twin.name, r.twinPipe.size.mm, /同級 5\.5 mm² 也可（配 20 mm，暴露裝設防護用 28 mm）/.test(C.indoorText(P, r))])(CB({ rest: 20 })), ['2.6 mm', 16, '5.5 mm²', 20, true]);
  eq('單芯 XLPE 同級線徑也列', (r => [r.pipe.size.mm, r.twinPipe.size.mm, line(r, /同級/)])(IN({ ins: 'xlpe', rest: 20 })), [16, 20, '最小合格線徑：2.6 mm（安全電流 24.0 A），同級 5.5 mm² 也可（配 20 mm）']); eq('PVC 線查同一列，不必另列', [IN({ rest: 20 }).twinPipe, /配 \d+ mm/.test(C.indoorText(P, IN({ rest: 20 })))], [null, false]);
  const tag = (r, re) => r.notes.find(n => re.test(n.text))?.tag, r = CB({}), r3 = CB({ core: 3, n: 2 }), rs = CB({ core: 3, earth: 'same' });
  eq('依據標示', [tag(r, /^選管：4 芯電纜整條當 1 條.*第 343 條第 4 款、表三二八～八註 3/), tag(r, /外徑 21 mm 取大亞、泰通型錄較大者/), tag(r, /綠色芯線（第 94 條第 7 款）/), tag(r3, /一般只有黑、白、紅.*第 94 條第 7、8 款/), tag(rs, /另外穿的地線用 XLPE 單芯線外徑/), tag(r, /第 362 條.*第 25 條第 8 款/), tag(r, /第 290 條/)], ['法規', '估算', '法規', '法規', '保守', '範圍', undefined]);
  eq('複製文字', [/XLPE 90°C 4 芯電纜/, /4 芯電纜 1 條（外徑 21 mm，每條相線 3 芯、地線 1 芯）/, /依據：規則第 .*94.*343、380、381 條/].every(re => re.test(C.indoorText(P, r))) && !/undefined|NaN|null/.test(C.indoorText(P, r)), true);
  const Q = C.clone(P); Q.cable['14mm2'][2] = 20; const q = C.indoor(Q, { ...base, ins: 'xlpe', core: 4, cables: 1, earth: 'core' });
  eq('自訂外徑：影響管徑、標示自訂、不再列廠牌', [q.pipe.size.mm, q.notes.filter(n => n.tag === '自訂').length, q.brands, C.sanity(Q)], [28, 2, [], []]); Q.cable['14mm2'][2] = 12; Q.cableR['14mm2'] = 13.3; eq('外徑、電阻打錯會提醒', C.sanity(Q).length, 3);
  const MO = o => C.motor(P, { phase: 3, volt: 220, power: 15, unit: 'HP', pf: .85, eff: .88, src: 'table', amps: 0, dist: 60, up: 0, pipe: 'pvc', ins: 'xlpe', term: 75, temp: '35', wire: '14mm2', core: 4, earth: 'core', ...o });
  eq('馬達管徑：4 芯、3 芯＋地線', [MO({}).pipe.size.mm, MO({ core: 3, earth: 'same' }).pipe.size.mm], [35, 41]);
  eq('馬達壓降：電纜用標準電阻，單芯不變', [MO({}), MO({ core: 1 }), MO({ dist: 70 }), MO({ dist: 70, core: 1 })].map(m => [+m.test.v.toFixed(3), m.test.okV, m.wire.name]), [[5.745, true, '14 mm²'], [5.505, true, '14 mm²'], [6.702, false, '22 mm²'], [6.423, true, '14 mm²']]);
  eq('馬達同級線徑：單芯、電纜都列管徑；自訂後不合格就不列', [1, 4].map(core => (m => [m.wire.name, m.pipe.size.mm, m.twin.name, m.twinPipe.size.mm])(MO({ power: 5, dist: 60, core }))).concat([C.motor((q => (q.amp.pvc60['5.5mm2'] = q.amp.pvc60['5.5mm2'].map(() => 10), q))(C.clone(P)), { ...MO({}).x, power: 5, dist: 60, core: 1 }).twin]), [['2.6 mm', 16, '5.5 mm²', 20], ['2.6 mm', 16, '5.5 mm²', 20], null]);
  eq('馬達標示工程估算', [tag(MO({}), /CNS 2655 最大導體電阻（14 mm² 為 1\.33 Ω\/km，20°C）/), /壓降為工程估算/.test(C.motorText(P, MO({}))), /壓降為工程估算/.test(C.motorText(P, MO({ core: 1 }))), tag(MO({}), /消防幫浦的壓降也另有規定（第 844 條）/), /第 [^條]*844/.test(C.motorText(P, MO({})))], ['估算', true, true, '範圍', false]);
  for (const x of [{ rest: 26 }, { cont: 40 }, { rest: 84, use: 'outlet' }, { rest: 24, use: 'feeder', n: 6 }]) for (const pipe of ['pvc', 'emt']) { const a = IN({ ins: 'xlpe', pipe, ...x }), b = IN({ ins: 'xlpe', pipe, ...x, core: 1, cables: 3 }); eq('單芯線不受電纜欄位影響', [C.indoorText(P, a), a.notes], [C.indoorText(P, b), b.notes]); }
});
section('雙向一致：查電流的容許值，反推回去必須合格；多一點就不合格', () => {
  const lvOk = (r, w) => r.wire && r.wire.i <= w.i;
  for (const [ins, pipe, term] of [['pvc', 'pvc', 75], ['pvc', 'emt', 75], ['xlpe', 'pvc', 90], ['xlpe', 'rsg', 60], ['xlpe', 'emt', 75], ['xlpe', 'rsg', 90]]) for (const temp of ['30', '35', '45', '50']) for (const m of [2, 4, 6, 8, 12, 25, 45]) for (const w of C.WIRES) {
    const q = LK({ wire: w.id, ins, pipe, term, temp, m });
    for (const u of q.uses) {
      if (u.top == null) continue;
      const go = (cont, rest) => IN({ use: u.use, ins, pipe, term, temp, n: m, cont, rest });
      const name = `${w.id} ${ins}/${pipe}/${term} ${temp}°C ${m}條 ${u.use}`;
      eq(name + ' 連續', !!lvOk(go(+C.down(u.cont), 0), w), true); eq(name + ' 非連續', !!lvOk(go(0, +C.down(u.rest)), w), true);
      eq(name + ' 連續超過', go(u.cont * 1.002, 0).wire?.id === w.id, false); eq(name + ' 非連續超過', go(0, u.rest * 1.002).wire?.id === w.id, false);
    }
  }
});
section('整張速查表：每一格等於官方附表 × 係數', () => {
  for (const [pipe, term] of [['pvc', 75], ['emt', 60], ['rsg', 75], ['emt', 90]]) for (const temp of ['35', '45']) for (const m of [3, 5, 9, 30]) {
    const t = C.lookupTable(P, { pipe, term, temp, m }), text = C.lookupTableText(P, t);
    for (const r of t.rows) for (const ins of ['pvc', 'xlpe']) {
      const c = ins === 'pvc' || pipe === 'pvc' ? 60 : term, o = official.amp[pipe === 'pvc' ? 'pvc60' : 'metal' + c][r.wire.id][{ 3: 0, 5: 2, 9: 3, 30: 0 }[m]];
      const want = o == null ? null : o * (m === 30 ? .45 : 1) * official.temp[temp][{ 60: 0, 75: 1, 90: 2 }[c]];
      eq(`${r.wire.id} ${ins} ${pipe} ${m} 條`, r[ins].cap, want, 1e-9); eq('複製文字有這一格', text.includes(want == null ? '規則未列' : C.down(want) + ' A'), true);
    }
    eq('文字正常', [/undefined|NaN|null/.test(text), text.split('\n').length], [false, C.WIRES.length + 5]);
  }
});

section('參數備份、匯入與舊版轉換', () => {
  const a = C.adopt(JSON.parse(JSON.stringify(P))); eq('原樣匯入', [a.errors.length, a.missing.length, C.diff(P, a.value).length], [0, 0, 0]); eq('預設值合理性', C.sanity(P), []);
  const old = C.clone(P); old.schema = 1; old.wires['2.6mm'].nfbMax = 30; delete old.wires['2.6mm'].nfbEst; old.count = { 2: 1, 4: .8, '10-20': .5 }; old.amp.pvc60['5.5mm2'][0] = 27; delete old.amp.metal75; delete old.many;
  const u = C.adopt(old); eq('第 1 版設定檔', [u.errors, u.value.schema, u.value.amp.pvc60['5.5mm2'][0], u.value.wires['2.6mm'].nfbMax, u.value.wires['2.6mm'].nfbEst, u.value.count['41+']], [[], 2, 27, null, 30, .35]);
  // 3.0 匯出的檔案沒有馬達的 115／200／208 V 欄與 60% 欄
  const v30 = C.clone(P); v30.rev = 2; v30.motor3 = v30.motor3.map(m => m.slice(0, 4)); v30.motor1 = v30.motor1.map(m => m.slice(0, 3)); for (const k in v30.pipes) v30.pipes[k].forEach(p => delete p.a60); v30.pipes.pvc[7].area = 5000; v30.motor3[9][1] = 41;
  const w = C.adopt(v30); eq('3.0 設定檔', [w.errors, w.value.motor3[9], w.value.motor1[9], w.value.pipes.pvc[7], w.value.pipes.pvc[6].a60, C.diff(P, w.value).length], [[], [15, 41, 23.2, 20, null, 44, 42.3], [5, 56, 29, 32.2, 30.8], { mm: 80, inch: '3"', area: 5000, a60: 3000 }, 2115, 3]);
  const v31 = C.clone(P); delete v31.cable; delete v31.cableR; v31.amp.pvc60['5.5mm2'][0] = 26; const z = C.adopt(v31); eq('3.1 設定檔沒有電纜外徑與電阻', [z.errors, z.missing, z.value.cable['8mm2'], z.value.cableR['8mm2'], C.diff(P, z.value).length], [[], ['cable', 'cableR'], [16, 17, 18.5], 2.36, 1]);
  const bad = C.clone(P); bad.amp.pvc60['8mm2'][0] = 'x'; bad.temp['40'].c60 = -1; eq('擋下壞資料', C.adopt(bad).errors.length, 2);
});

section('問題回報', () => {
  eq('七種類型', Report.TYPES.map(t => t[1]), ['計算結果錯誤', '法規或參數疑問', '配管或線徑問題', '手機介面及操作問題', '離線功能問題', '功能改善建議', '其他問題']);
  const f = { type: 'calc', title: '5.5 平方算錯', detail: '描述內容', steps: '步驟內容', expect: '預期內容', actual: '實際內容' }, diag = { 工具版本: '3.0.0', 瀏覽器: 'Chrome 143' }, calc = '負載：連續 40.0 A';
  const plain = Report.build(f), full = Report.build(f, { diag, calc });
  eq('填的欄位都在', ['計算結果錯誤', '描述內容', '步驟內容', '預期內容', '實際內容'].every(s => plain.includes(s)), true);
  eq('沒勾選就不附診斷與計算', /診斷資訊|工具版本|計算輸入|40\.0/.test(plain), false); eq('勾選才附', [full.includes('Chrome 143'), full.includes(calc)], [true, true]);
  eq('只勾一項只附一項', [/計算輸入/.test(Report.build(f, { diag })), /診斷資訊/.test(Report.build(f, { calc }))], [false, false]); eq('空白欄位不出現', /操作步驟|預期結果/.test(Report.build({ type: 'ui', title: 'x', detail: 'y' })), false);
  for (const [type, name] of Report.TYPES) {
    const u = new URL(Report.issueUrl({ ...f, type, title: '測'.repeat(90) }));
    eq(name + ' 的網址', [u.origin + u.pathname, [...u.searchParams.keys()], u.searchParams.get('template'), u.searchParams.get('title').startsWith(`[${name}]`), u.href.length < 1500], ['https://github.com/ha20030601/tw-wire-calc/issues/new', ['template', 'title'], type === 'idea' ? 'feature_request.yml' : 'bug_report.yml', true, true]);
  }
  eq('網址不含內容', Report.issueUrl(f).includes(encodeURIComponent('描述內容')), false);
  for (const [ua, touch, want] of [
    ['Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36', 5, ['Chrome 143', 'Android 手機']],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 19_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.2 Mobile/15E148 Safari/604.1', 5, ['Safari 19', 'iPhone（iOS）']],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 19_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/15.20.0', 5, ['LINE 內建瀏覽器 15', 'iPhone（iOS）']],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.1 Safari/605.1.15', 5, ['Safari 19', 'iPad（iPadOS）']],
    ['Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36', 5, ['Samsung Internet 29', 'Android 手機']],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0', 0, ['Edge 143', 'Windows 電腦']],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0', 0, ['Firefox 146', 'Windows 電腦']]]) eq(want.join(' '), Object.values(Report.env(ua, touch)), want);
  eq('個資提醒', ['abc@example.com', '0912-345-678', 'A123456789', '5.5 mm² 25 A 0.09', '14 mm²、60 m、220 V'].map(Report.personal), [true, true, true, false, false]);
  eq('網頁沒有對外連線或定位的程式', html.match(/\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|geolocation|getUserMedia/), null);
});

section('網站檔案', () => {
  const read = f => fs.readFileSync(path.join(root, f), 'utf8'), has = f => fs.existsSync(path.join(root, f)), sw = read('wire-calc/sw.js'), mf = JSON.parse(read('wire-calc/manifest.webmanifest'));
  const version = html.match(/version:'([\d.]+)'/)?.[1];
  eq('版本號一致（畫面、離線快取、更新紀錄）', [sw.includes(`wire-calc-${version}'`), read('CHANGELOG.md').includes(`## ${version}`)], [true, true]);
  for (const f of sw.match(/const FILES = \[([^\]]+)\]/)[1].match(/'[^']+'/g).map(s => s.slice(1, -1))) eq(`離線檔案 ${f}`, f === './' || has('wire-calc/' + f), true);
  for (const i of mf.icons) eq(`圖示 ${i.src}`, has('wire-calc/' + i.src), true);
  eq('起始網址用相對路徑', [mf.start_url, mf.scope], ['./', './']);
  const repo = html.match(/repo:'([^']+)'/)[1]; eq('儲存庫名稱', repo, 'ha20030601/tw-wire-calc');
  for (const [k, t] of Object.entries({ bug: 'bug_report.yml', feature: 'feature_request.yml' })) eq(`範本 ${t}`, [html.includes(t), has('.github/ISSUE_TEMPLATE/' + t)], [true, true]);
  for (const m of html.matchAll(/<script(?: id="\w+")?>([\s\S]*?)<\/script>/g)) eq('程式語法', !!new (require('vm').Script)(m[1]), true);
  const files = fs.readdirSync(root, { recursive: true }).map(String).filter(f => !/^(\.git|node_modules|\.claude)([\\/]|$)/.test(f) && /\.(html|js|json|ya?ml|md|webmanifest)$/.test(f));
  for (const f of files) if (!f.endsWith('run.js')) eq(`沒有金鑰 ${f}`, /gh[pousr]_[A-Za-z0-9]{20}|github_pat_|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY|@gmail\.com/.test(read(f)), false);
  eq('找不到頁面時有自己的說明頁', /<a href="\/">/.test(read('wire-calc/404.html')), true); eq('網頁不被中途改寫', /^ {2}Cache-Control: .*no-transform$/m.test(read('wire-calc/_headers')), true);
  eq('停用 JavaScript 時有說明', /<noscript><p[^>]*>[^<]*JavaScript/.test(html), true);
  eq('不從外部網站載入程式或樣式', /<(?:script|link)[^>]+(?:src|href)="https?:/.test(html), false);
});

console.log(`\n通過 ${pass} 項，失敗 ${failed.length} 項`);
if (failed.length) { console.log(failed.slice(0, 20).map(f => '✗ ' + f).join('\n')); process.exit(1); }
