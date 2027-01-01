# 電工線徑、安全電流、壓降與配管管徑計算器

台灣水電與電機現場用的查表與試算工具，手機可安裝、可離線使用。

- 網站：https://wire.punkbull.win
- 回報問題或建議：網站最下方「問題回報／功能建議」，或直接開 [Issue](https://github.com/ha20030601/tw-wire-calc/issues/new/choose)

數值依據《用戶用電設備裝置規則》115.11.04 修正版附表。本工具用來查表與試算，不是法規合格證明；施工與送審以主管機關公布條文及電機技師簽證為準。

## 檔案

| 位置 | 內容 |
|---|---|
| `wire-calc/` | 網站本體，沒有建置步驟。`index.html` 內含計算核心（`WireCalc`）、回報模組（`Report`）與畫面 |
| `wire-calc/sw.js` | 離線快取 |
| `tests/` | 測試，不需安裝套件 |
| `tests/acceptance/` | 驗收測試、各版測試報告與截圖、請電機技師填的複核單 |
| `.github/ISSUE_TEMPLATE/` | 回報範本 |

## 修改與上線

```
node tests/serve.js            # 本機預覽 http://localhost:8765
node tests/run.js              # 計算、法規附表、回報內容的測試
node tests/acceptance/run.js   # 驗收測試，約 2 分鐘，需要 Chrome 與 Edge。加 --preview 會連目前分支的預覽站一起測
```

畫面測試：啟動本機預覽後開 http://localhost:8765/__test ，約 30 秒。

1. 開新分支修改，改 `index.html` 的 `APP.version`、`sw.js` 的 `VERSION`、`CHANGELOG.md`。
2. 推上 GitHub 並開 Pull Request，Cloudflare Pages 會產生預覽網址，不影響正式網站。
3. 合併到 `main` 後自動上線。部署前會先跑測試，沒通過就保留舊版。

刻意修改公式或法規參數時，先確認 `tests/official.json` 要不要跟著改，再執行 `node tests/golden.js --write` 更新基準。線材與電纜的外徑、電阻預設值要和 `tests/catalog.json`（大亞、泰通型錄）一致。

## 處理回報

新的 Issue 會自動加上 `bug` 或 `enhancement`，以及 `待確認`。

1. 確認後把 `待確認` 換成 `處理中`，再加上分類標籤（計算結果、法規參數、配管線徑、手機介面、離線功能）。
2. 修好後加上 `已修正`，選擇修正版本的 Milestone，在 `CHANGELOG.md` 寫上 Issue 編號，然後關閉。
3. 不處理的加上 `不處理` 並說明原因。
