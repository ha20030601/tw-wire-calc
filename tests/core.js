// 從 index.html 取出計算核心，供測試使用（核心不碰畫面，可直接在 Node 執行）
const fs = require('fs'), path = require('path'), vm = require('vm');
const site = path.join(__dirname, '..', 'wire-calc');
const html = fs.readFileSync(path.join(site, 'index.html'), 'utf8');
const ctx = { module: { exports: {} } };
vm.createContext(ctx);
vm.runInContext(html.match(/<script id="core">([\s\S]*?)<\/script>/)[1], ctx);
module.exports = { C: ctx.module.exports, html, site };
