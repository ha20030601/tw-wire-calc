// 畫面測試：先執行 node tests/serve.js，再開 http://localhost:8765/__test
// 把網站放進頁框，照使用者的操作走一遍，並對照計算核心的結果。
// 剪貼簿、下載、開新分頁都換成假的，不會動到電腦的剪貼簿，也不會真的開 GitHub。
(async () => {
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) return; // 會清除這個網址的儲存資料，只准在本機執行
  const wait = ms => new Promise(r => setTimeout(r, ms)), bad = [], errors = [];
  let count = 0, where = '';
  const ok = (name, pass) => { count++; if (!pass) bad.push(`${where}：${name}`); };

  // 每次都抓最新的檔案，不用離線快取
  for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
  for (const k of await caches.keys()) await caches.delete(k);
  const source = await (await fetch('/', { cache: 'no-store' })).text();

  // 開一個網站頁框；回傳操作用的小工具
  async function open(width = 390) {
    const f = document.createElement('iframe');
    f.style.cssText = `position:fixed;left:0;top:0;width:${width}px;height:820px;opacity:0;pointer-events:none;z-index:-1`;
    f.srcdoc = source; document.body.append(f); await new Promise(r => f.onload = r);
    const w = f.contentWindow, d = f.contentDocument, log = { copied: [], opened: [], files: [], name: '' };
    w.addEventListener('error', e => errors.push(e.message)); w.addEventListener('unhandledrejection', e => errors.push(String(e.reason)));
    d.execCommand = c => { const e = d.activeElement; log.copied.push(e.value.slice(e.selectionStart, e.selectionEnd)); return c === 'copy'; };
    Object.defineProperty(w.navigator, 'clipboard', { configurable: true, value: { writeText: async t => { log.copied.push(t); } } });
    w.URL.createObjectURL = b => { log.files.push(b); return 'blob:test'; };
    const click = w.HTMLAnchorElement.prototype.click;
    w.HTMLAnchorElement.prototype.click = function () { if (this.download) log.name = this.download; else click.call(this); };
    w.addEventListener('click', e => {
      const a = e.target.closest?.('a'); if (!a) return;
      if (a.target === '_blank' && !e.defaultPrevented) log.opened.push(a.href);
      if (a.getAttribute('href')?.startsWith('#') && !e.defaultPrevented) w.location.hash = a.getAttribute('href'); // 頁框裡的 # 連結會解析成外層網址，這裡自己換
      e.preventDefault();
    });
    const q = s => d.querySelector(s), all = s => [...d.querySelectorAll(s)];
    return {
      w, d, log, q, all, C: w.eval('WireCalc'), Report: w.eval('Report'),
      text: s => q(s).textContent.replace(/\u00a0/g, ' '),
      shown: s => !q(s).closest('[hidden]') && q(s).offsetParent !== null,
      set(form, values) {
        const F = q(form);
        for (const [k, v] of Object.entries(values)) { const e = F.elements[k]; if (e.type === 'checkbox') e.checked = v; else { e.value = v; if (e.value !== v) throw new Error(`${form} 選不到 ${k}=${v}`); } }
        F.dispatchEvent(new w.Event('input', { bubbles: true }));
      },
      async go(hash) { w.location.hash = '#' + hash; await wait(30); },
      close() { f.remove(); }
    };
  }

  async function lookup() {
    const p = await open(), P = p.C.defaults(); await p.go('lookup');
    const temps = [...p.q('#f4-temp').options].map(o => o.value);
    for (const pipe of ['pvc', 'emt', 'rsg']) for (const ins of ['pvc', 'xlpe']) for (const term of ['60', '75', '90']) for (const temp of [temps[0], temps.at(-2)]) for (const m of ['3', '4', '9', '41']) for (const wire of p.C.WIRES) {
      const x = { view: 'one', wire: wire.id, ins, pipe, term, temp, m }; p.set('#f4', x);
      const r = p.C.lookup(P, { ...x, term: +term, m: +m }), t = p.text('#r4'), id = Object.values(x).slice(1).join(' ');
      ok(id + ' 沒有異常文字', !/NaN|undefined|Infinity|null/.test(t + p.text('#bar')));
      if (r.cap == null) { ok(id + ' 明確說明規則未列', /規則沒有列這個條件/.test(t) && !p.q('#r4 .big') && /規則未列/.test(p.text('#bar'))); continue; }
      ok(id + ' 載流量', p.text('#r4 .big') === p.C.down(r.cap) + 'A');
      const A = v => v == null ? '不可用' : p.C.down(v) + ' A', want = r.uses.map(u => [u.top == null ? '不可用' : u.top + ' A', A(u.cont), A(u.rest)].join());
      ok(id + ' NFB 與負載', p.all('#r4 tbody tr').map(tr => [...tr.querySelectorAll('td')].map(c => c.textContent.replace(/\u00a0/g, ' ')).join()).join('|') === want.join('|'));
      ok(id + ' 依據標籤', p.all('#r4 .tag').length >= r.rows.length + r.notes.length + r.limits.length && p.all('#r4 .tag').every(e => ['法規明定', '保守設定', '工程估算', '適用範圍'].includes(e.textContent)));
    }
    for (const pipe of ['pvc', 'emt']) for (const term of ['60', '75', '90']) for (const m of ['3', '5', '9', '12']) {
      p.set('#f4', { view: 'all', pipe, term, m, temp: '35' }); const rows = p.all('#r4 tbody tr');
      p.C.WIRES.forEach((w, i) => ['pvc', 'xlpe'].forEach((ins, j) => {
        const r = p.C.lookup(P, { wire: w.id, ins, pipe, term: +term, temp: '35', m: +m }), u = r.uses[0], c = rows[i].querySelectorAll('td')[j];
        const note = !u ? '' : u.top == null ? '不可作分路' : u.top < r.cap ? `NFB 限 ${u.top} A${u.why.tag === '估算' ? '＊' : ''}` : '';
        ok(`整張表 ${w.name} ${ins} ${pipe} ${term} ${m}`, c.textContent.replace(/\u00a0/g, ' ') === (r.cap == null ? '—' : p.C.down(r.cap) + note));
      }));
    }
    p.q('#r4 [data-pick="22mm2"]').click(); ok('點線徑切到單一查詢', p.q('#f4').elements.view.value === 'one' && /^22 mm²/.test(p.text('#bar strong')));
    ok('選擇有存起來', JSON.parse(localStorage.getItem('twc.inputs')).f4.wire === '22mm2'); p.close();
  }

  // 馬達壓降是估算：每一種結果都要標示，畫面與底部列不能寫合格，也不能有沒標「估算」的壓降數字
  async function motor() {
    const p = await open(), P = p.C.defaults(), base = { phase: '3', volt: '220', power: '15', unit: 'HP', pf: '0.85', eff: '0.88', src: 'table', dist: '60', up: '0', pipe: 'pvc', ins: 'pvc', temp: '35', wire: '14mm2' }; await p.go('motor');
    for (const [name, x, says, bar] of [
      ['沒超過、上游不知道', { up: '' }, /^安全電流 50\.0 A 足夠，本段估算壓降沒有超過 3%。$/, /^估算壓降 2\.50%・上游未填$/], ['沒超過、上游填 0', {}, /^安全電流 50\.0 A 足夠，估算壓降沒有超過 3%，加上游沒有超過 5%。$/, /^估算壓降 2\.50%・占積率/],
      ['超過 3%', { dist: '100' }, /^估算壓降 4\.17% 超過 3%，線徑太小。$/, /^檢核的 14 mm² 估算壓降 4\.17%$/], ['加上游超過 5%', { up: '2.6' }, /^估算壓降加上游 2\.6% 合計 5\.10%，超過 5%。$/, /^檢核的 14 mm² 估算壓降 2\.50%$/],
      ['電流不足', { dist: '10', wire: '5.5mm2' }, /^電流不足：/, /^檢核的 5\.5 mm² 電流不足$/], ['單條線徑不夠', { dist: '3000' }, /^估算壓降 [\d.]+% 超過 3%/, /^請改並聯或分管$/]]) {
      p.set('#f2', { ...base, ...x }); const t = p.text('#r2'), b = p.text('#bar span'), v = { ...base, ...x }, r = p.C.motor(P, { ...v, phase: 3, volt: 220, power: 15, pf: .85, eff: .88, amps: 0, dist: +v.dist, up: v.up === '' ? null : +v.up, term: 75 });
      ok(name + ' 說明', says.test(p.text('#r2 .alarm'))); ok(name + ' 底部列', bar.test(b)); ok(name + ' 欄名', p.all('#r2 .pair p:first-child').map(e => e.textContent).join() === '估算電壓降,估算百分比' && /壓降是工程估算，不保證符合法規。/.test(p.text('#r2 .plate')) && /估算壓降 ≤\u00a03%/.test(p.q('#r2 .rows').textContent));
      ok(name + ' 數字', p.all('#r2 .pair .mid').map(e => e.textContent.replace(/\u00a0/g, ' ')).join() === `${r.test.v.toFixed(2)} V,${r.test.pct.toFixed(2)}%`); ok(name + ' 不寫合格、壓降數字都標估算', !/合格|超標|(?<!估算電?|上游)壓降 ?[\d≤]/.test(t + b));
    }
    p.set('#f2', { ...base, up: '' }); p.q('#bar [data-copy]').click(); await wait(20); ok('複製的文字相同標示', /估算壓降 5\.51 V（2\.50%）本段沒有超過上限/.test(p.log.copied.at(-1)) && !/合格/.test(p.log.copied.at(-1))); p.close();
  }

  async function report() {
    const p = await open(), { q, set, log, shown } = p, F = q('#f5');
    set('#f1', { ic: '43.21' }); set('#f2', { dist: '77.7' }); set('#f4', { wire: '38mm2', ins: 'xlpe', pipe: 'emt', m: '6' }); // 特殊數字，用來找有沒有偷偷附上
    await p.go('lookup'); q('footer .btn').click(); await wait(40);
    ok('頁尾按鈕開啟回報頁', shown('#f5') && !shown('#rp')); ok('預設都不附', !F.elements.diag.checked && !F.elements.calc.checked);
    q('#rp-preview').click(); ok('空白不能預覽', !shown('#rp') && p.all('#f5 .msg').length === 2);
    for (const [type, name] of p.Report.TYPES) for (const diag of [false, true]) for (const calc of [false, true]) {
      set('#f5', { type, title: '標題 & <b>', detail: '描述內容', steps: '步驟內容', expect: '預期內容', actual: '實際內容', diag, calc });
      q('#rp-preview').click(); const t = q('#rp-text').value, id = `${name} 診斷 ${diag} 計算 ${calc} `, copied = log.copied.length, opened = log.opened.length;
      ok(id + '內容', shown('#rp') && [name, '描述內容', '步驟內容', '預期內容', '實際內容'].every(s => t.includes(s)));
      ok(id + '診斷只在勾選時附上', ['工具版本：' + p.Report.APP.version, '回報日期', '瀏覽器：', '系統或裝置：', '使用中的功能：線徑查電流'].every(s => t.includes(s) === diag));
      ok(id + '計算只在勾選時附上', ['38 mm²', '修正後允許載流量'].every(s => t.includes(s) === calc) && !/43\.21|77\.7|適用法規：/.test(t));
      q('#rp-open').click(); q('#rp-copy').click(); await wait(0); ok(id + '沒確認不能送出', log.copied.length === copied && log.opened.length === opened);
      q('#rp-ok').click(); q('#rp-text').value += '\n補充'; q('#rp-open').click(); await wait(0);
      const u = new URL(log.opened.at(-1)); ok(id + '開啟 GitHub 並複製改過的內容', log.opened.length === opened + 1 && u.pathname === '/ha20030601/tw-wire-calc/issues/new' && u.searchParams.get('template') === (type === 'idea' ? 'feature_request.yml' : 'bug_report.yml') && u.searchParams.get('title') === `[${name}] 標題 & <b>` && log.copied.at(-1) === t + '\n補充');
      q('#rp-copy').click(); await wait(0); ok(id + '只複製', log.copied.length === copied + 2 && log.opened.length === opened + 1); q('#rp-back').click();
    }
    set('#f5', { detail: '請打 0912-345-678' }); q('#rp-preview').click(); ok('手機號碼提醒', shown('#rp-warn')); ok('內容不寫進儲存空間', !/描述內容|0912/.test(JSON.stringify(localStorage)));
    q('#rp-ok').click(); q('#rp-copy').click(); await wait(0); await p.go('motor'); q('#r2 [data-tell]').click(); await wait(40);
    ok('新的一則重新勾選', shown('#f5') && !F.elements.title.value && !F.elements.calc.checked && !F.elements.diag.checked && F.elements.from.value === 'motor'); p.close();
  }

  async function params() {
    let p = await open(); const { q, log } = p, saved = () => JSON.parse(localStorage.getItem('twc.params')), cell = 'amp/pvc60/5.5mm2/0', value = () => saved().amp.pvc60['5.5mm2'][0];
    const type = (path, v) => { const e = q(`#secs [data-p="${path}"]`); e.value = v; e.dispatchEvent(new p.w.Event('input', { bubbles: true })); }, press = async v => { q(`#dlg button[value="${v}"]`).click(); await wait(40); };
    await p.go('params'); p.all('#secs details').forEach(d => d.open = true); await wait(40); ok('預設唯讀', p.all('#secs input').every(i => i.readOnly) && p.all('#secs select').every(i => i.disabled));
    q('#b-unlock').click(); await wait(40); type('label', '測試版'); type(cell, 'abc'); q('#bar [data-act=save]').click(); await wait(40); ok('打錯字不能存', value() === 25);
    type(cell, '27'); ok('存檔前不影響計算', value() === 25); q('#bar [data-act=save]').click(); await wait(40); if (q('#dlg').open) await press('yes'); ok('儲存', value() === 27 && /測試版/.test(p.text('[data-law]')));
    p.set('#f4', { view: 'one', wire: '5.5mm2', pipe: 'pvc', m: '3' }); await p.go('lookup'); ok('查電流標示自訂', p.text('#r4 .big') === '27A' && /自訂參數/.test(p.text('#r4')));
    p.set('#f5', { title: 't', detail: 'd', diag: true, calc: true, from: 'lookup' }); await p.go('report'); q('#rp-preview').click(); ok('回報不含自訂參數', !/測試版|"params"/.test(q('#rp-text').value));
    await p.go('params'); q('#b-export').click(); await wait(40); const text = await log.files.at(-1).text(); ok('匯出', /^電工參數_[\d-]+\.json$/.test(log.name) && JSON.parse(text).params.amp.pvc60['5.5mm2'][0] === 27);
    q('#b-reset').click(); await wait(40); await press('yes'); ok('恢復預設', value() === 25);
    q('#b-import').click(); await wait(40); const a = q('#imp-text'); a.value = text; a.dispatchEvent(new p.w.Event('input', { bubbles: true })); await press('go'); await press('yes'); ok('匯入', value() === 27 && saved().label === '測試版');
    p.close(); p = await open(); await p.go('lookup'); ok('重新開啟後還在', p.text('#r4 .big') === '27A'); p.close();
  }

  async function layout() {
    for (const w of [320, 360, 390, 768, 1280]) {
      const p = await open(w), { d, q, all } = p;
      const check = name => {
        ok(`${w}px ${name} 左右溢出`, d.documentElement.scrollWidth <= w);
        for (const e of all('a,button,select,input:not([type=radio]):not([type=file]),textarea,summary,.opts label')) {
          if (e.closest('[hidden]') || !e.offsetParent && p.w.getComputedStyle(e).position !== 'fixed') continue;
          const r = (e.type === 'checkbox' ? e.closest('label') : e).getBoundingClientRect(); if (!r.width) continue;
          if (r.height < 43.5 || !e.closest('.scroll') && (r.right > w + .5 || r.left < -.5)) ok(`${w}px ${name} 太小或超出畫面：${e.id || e.textContent.trim().slice(0, 12)}`, false);
        }
        for (const e of all('nav a,.btn,.opts span,.tag,td,th,dd,.big,.mid')) if (e.offsetParent && e.clientWidth && e.scrollWidth > e.clientWidth + 1) ok(`${w}px ${name} 文字被截掉：${e.textContent.trim().slice(0, 12)}`, false);
      };
      for (const t of ['wire', 'lookup', 'motor', 'table', 'params', 'report']) { await p.go(t); check(t); }
      await p.go('lookup'); for (const x of [{ wire: '325mm2', ins: 'xlpe', pipe: 'rsg', m: '5' }, { wire: '1.6mm' }, { view: 'all', pipe: 'emt', term: '90', m: '9' }]) { p.set('#f4', x); check('查電流 ' + Object.values(x).join(' ')); }
      await p.go('report'); p.set('#f5', { title: '很長的標題'.repeat(16), detail: '長內容'.repeat(60), diag: true, calc: true }); check('回報勾選'); q('#rp-preview').click(); q('#rp-ok').click(); q('#rp-copy').click(); await wait(20); check('回報預覽');
      await p.go('params'); q('#b-unlock').click(); await wait(20); all('#secs details').forEach(x => x.open = true); await wait(60); check('參數編輯'); p.close();
    }
  }

  const lines = [], out = document.querySelector('#out');
  for (const [name, run] of [['查電流', lookup], ['馬達壓降', motor], ['問題回報', report], ['參數與備份', params], ['排版', layout]]) {
    localStorage.clear(); where = name; const n = count, b = bad.length, t = performance.now();
    try { await run(); } catch (e) { bad.push(`${name}：${e.message}`); }
    lines.push(`${bad.length === b ? '✓' : '✗'} ${name}（${count - n} 項，${Math.round(performance.now() - t)} ms）`); out.textContent = lines.join('\n'); await wait(0);
  }
  localStorage.clear(); if (errors.length) bad.push(`程式錯誤 ${errors.length} 次：${errors[0]}`);
  out.textContent += `\n\n通過 ${count - bad.length} 項，失敗 ${bad.length} 項\n${bad.slice(0, 30).map(b => '✗ ' + b).join('\n')}`; document.title = bad.length ? '✗ 畫面測試' : '✓ 畫面測試';
})();
