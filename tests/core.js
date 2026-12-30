// 從 index.html 取出計算核心與回報模組，供測試使用（兩者都不碰畫面，可直接在 Node 執行）
const fs = require('fs'), path = require('path'), vm = require('vm');
const site = path.join(__dirname, '..', 'wire-calc');
const html = fs.readFileSync(path.join(site, 'index.html'), 'utf8');
const load = id => {
  const ctx = { module: { exports: {} } };
  vm.createContext(ctx);
  vm.runInContext(html.match(new RegExp(`<script id="${id}">([\\s\\S]*?)</script>`))[1], ctx);
  return ctx.module.exports;
};
module.exports = { C: load('core'), Report: load('report'), html, site };
