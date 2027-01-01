// 既有功能的回歸基準：固定一組輸入，把計算結果與複製文字做成雜湊。
// 執行 node tests/golden.js --write 會重寫基準，只有在「刻意」修改公式或參數時才用。
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { C } = require('./core');
const file = path.join(__dirname, 'golden.json');
const P = C.defaults();

function* indoorCases() {
  for (const use of ['branch', 'outlet', 'feeder'])
    for (const [ins, pipe, term] of [['pvc', 'pvc', 75], ['pvc', 'emt', 75], ['pvc', 'rsg', 75], ['xlpe', 'pvc', 90], ['xlpe', 'rsg', 60], ['xlpe', 'emt', 75], ['xlpe', 'rsg', 90]])
      for (const n of [1, 3, 4, 6, 9, 12, 25, 45]) for (const neutral of ['none', 'plain', 'harm']) for (const [temp, earth, short] of [['35', 'same', false], ['30', 'table', true], ['45', 'none', false], ['50', 'same', true]])
        for (const [cont, rest] of [[0, 3], [12, 0], [16, 6], [40, 0], [0, 88], [150, 60], [320, 0]])
          yield { group: `線徑配管 ${use} ${ins}/${pipe}`, x: { mode: 'amp', cont, rest, use, ins, pipe, term, n, neutral, nn: 1, earth, temp, short } };
}
function* motorCases() {
  for (const phase of [3, 1]) for (const volt of [220, 380, 440, 110]) for (const src of ['table', 'calc', 'man']) for (const power of [.5, 3, 10, 50, 100])
    for (const [dist, up] of [[10, 0], [80, 0], [250, 2.6]]) for (const [ins, pipe, term] of [['pvc', 'pvc', 75], ['xlpe', 'emt', 60], ['xlpe', 'rsg', 90]]) for (const wire of ['2.0mm', '14mm2', '150mm2'])
      yield { group: `馬達壓降 ${phase}Φ ${ins}/${pipe}`, x: { phase, volt, power, unit: 'HP', pf: .85, eff: .88, src, amps: 42, dist, up, pipe, ins, term, temp: '40', wire } };
}
function* cableCases() { // XLPE 多芯電纜
  for (const [pipe, term] of [['pvc', 90], ['emt', 75], ['rsg', 90]]) for (const [core, lines, neutral] of [[2, 1, 'plain'], [2, 2, 'none'], [3, 2, 'none'], [3, 2, 'harm'], [3, 3, 'none'], [4, 2, 'plain'], [4, 3, 'none'], [4, 3, 'harm']]) for (const cables of [1, 2, 5]) for (const earth of ['core', 'same', 'table', 'none'])
    for (const [cont, rest] of [[0, 12], [16, 6], [40, 0], [0, 88], [150, 60]]) yield { group: `多芯電纜 ${core} 芯/${pipe}`, x: { mode: 'amp', cont, rest, use: 'branch', ins: 'xlpe', pipe, term, core, cables, n: lines * cables, neutral, nn: cables, earth, temp: '35', short: false } };
}
const num = v => typeof v === 'number' ? +v.toPrecision(10) : v ?? null;
function run() {
  const groups = {}, samples = {};
  const add = (g, x, out) => { (groups[g] ??= { n: 0, h: crypto.createHash('sha256') }).n++; groups[g].h.update(JSON.stringify([x, out]) + '\n'); if (groups[g].n % 97 === 1) (samples[g] ??= []).push([x, out.slice(0, 6)]); };
  for (const { group, x } of [...indoorCases(), ...cableCases()]) { const r = C.indoor(P, x); add(group, x, [r.wire?.id ?? null, num(r.R), num(r.top?.id ?? r.top), num(r.a?.cap), r.pipe?.size?.mm ?? null, num(r.pipe?.pct), num(r.design), C.indoorText(P, r)]); }
  for (const { group, x } of motorCases()) { const r = C.motor(P, x); add(group, x, [r.wire?.id ?? null, num(r.I), num(r.need), num(r.test.pct), num(r.test.cap), r.pipe?.size?.mm ?? null, C.motorText(P, r)]); }
  for (const core of [2, 3, 4]) for (const phase of core < 3 ? [1] : [3, 1]) for (const power of [3, 10, 50]) for (const dist of [10, 70, 200]) for (const [pipe, term] of [['pvc', 90], ['emt', 75]]) { const x = { phase, volt: 220, power, unit: 'HP', pf: .85, eff: .88, src: 'table', amps: 42, dist, up: null, pipe, ins: 'xlpe', term, temp: '35', wire: '14mm2', core, earth: core === 4 ? 'core' : 'same' }, r = C.motor(P, x); add('馬達 多芯電纜', x, [r.wire?.id ?? null, num(r.test.pct), r.pipe?.size?.mm ?? null, C.motorText(P, r)]); }
  const out = { params: crypto.createHash('sha256').update(JSON.stringify(P)).digest('hex'), total: 0, groups: {}, samples };
  for (const [g, { n, h }] of Object.entries(groups)) { out.groups[g] = { n, sha256: h.digest('hex') }; out.total += n; }
  return out;
}
module.exports = { run, file };
if (require.main === module) {
  const now = run();
  if (process.argv.includes('--write')) { fs.writeFileSync(file, JSON.stringify(now, null, 1) + '\n'); console.log('已寫入基準：', now.total, '筆'); }
  else console.log('共', now.total, '筆');
}
