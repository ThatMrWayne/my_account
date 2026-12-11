# 個人記帳網站

這是以 Google Apps Script 執行的個人記帳網站。 `Code.gs` 從 Google 試算表的「支出明細」讀取資料，`Index.html` 顯示月統計、單日查詢、摘要及分頁明細，`appsscript.json` 定義 Apps Script 執行環境及唯讀試算表權限。

## 新對話與任務範圍

- 在既有專案工作。本機根目錄為 `/Users/wayne/my_account`，以 `git rev-parse --show-toplevel` 核對。用 `git remote -v`、`git branch -vv` 確認 `origin` 指向 `ThatMrWayne/my_account`，正式分支為 `master`。若位置、遠端或分支不符，先釐清，勿直接切換、改遠端或另建帳本。
- 開始先看 `git status --short --branch`、`git diff`、`git diff --cached` 和最近提交。檢查與任務相關的未追蹤檔，保留使用者與其他對話留下的工作。接續任務時先核對已完成的步驟，不重做、不覆蓋。
- 「先看預覽」只用虛構資料做預覽。「套用、開發」修改本機並測試。「推送 GitHub」含必要的提交與推送。「照專案流程發布／上線」指完成測試、提交、推送 GitHub，再上傳 Apps Script 並更新原網址。使用者另有限定時依其範圍執行。
- `git push`、`clasp push`、部署都需使用者授權。當次已明確授權的步驟不重複詢問。先前任務的發布授權不沿用到新任務。執行環境要求的權限仍須依規定申請。
- 維持 Google 試算表唯讀。不要修改支出資料、另建主檔、擴大存取權或將登入資訊、真實資料、截圖、驗收紀錄及本機預覽納入提交。調整頁面檔名時保持 `doGet`、檔名大小寫與 `.claspignore` 一致。

## 本機驗證

- `npm test` 使用 Node.js 內建工具執行 `test/*.test.cjs` 的後端與統計邏輯測試，建議使用 Node.js 22 以上。
- 首次準備瀏覽器測試時，執行 `npm ci` 安裝鎖定的開發依賴，再執行 `npx playwright install chromium` 安裝對應的瀏覽器。
- `npm run test:ui` 使用 Chromium 執行 `ui/*.spec.cjs`。測試用本機伺服器提供正式的 `Index.html`，固定日期並注入非同步的 `google.script.run` 模擬服務。桌面與手機寬度的截圖存於 `test-results/` 各專案的測試子目錄，重跑時會更新。
- `clasp status` 檢查預計上傳的檔案。清單應只有 `Code.gs`、`Index.html`、`appsscript.json`。
- 測試以模擬的 Sheets 和 HtmlService 執行 `Code.gs`，不需要登入 Google，也不讀寫真實記帳資料。

- 修改後依序確認兩套測試都通過，分別記錄結果，不寫死測試數量。畫面變更要看桌面及手機截圖。依修改範圍補測日期與月份切換、0／15／16 筆、翻頁、排序、重新整理、統計分群、退款和空資料。測試失敗或受阻時先處理，不得當作通過發布。

## 完整發布順序

1. **核對範圍**。執行 `git diff --check`，只用 `git add -- <本次檔案>` 加入相關程式與測試，包含新檔。檢查 `git diff --cached --check` 和實際待提交內容。勿使用 `git add .`，不要夾帶 `work/` 或其他已暫存修改。若同檔混有其他工作，先按區塊隔離，不能安全區分時再詢問。
2. **提交並推送 GitHub**。用繁中訊息提交，核對 `git show --stat -1` 以及本機尚未推送的提交範圍。執行 `git push origin master`，比對 `git rev-parse HEAD` 與 `git ls-remote origin refs/heads/master` 的完整雜湊。未確認遠端與預定版本一致前，不得跳到 Apps Script。純文件或流程設定不需部署。
3. **核對既有 Apps Script**。確認本機已有正確的 `.clasp.json`，不顯示或提交其內容。用 `clasp status` 核對上述三個檔案，確認它們與已推送的提交一致。用 `clasp list-deployments --json` 記下原正式部署 ID 及舊版號。比對下方原網址，排除開發用 HEAD。找不到對應部署時停止發布，不要猜測或新建。不要直接在有修改的目錄執行 `clasp pull`。
4. **更新原網址**。依序執行 `clasp push`、`clasp create-version "功能摘要，對應 Git commit <短雜湊>"`、`clasp update-deployment <原部署ID> --versionNumber <實際新版本號> --json`。使用建立版本時回傳的號碼，勿自行加一或另建部署。再用 `clasp list-deployments --json` 確認同一 ID 指向新版。
5. **回報**。分列功能變更、測試通過及受阻數、GitHub 提交連結、正式部署前後版本、原網址和真實驗收狀態。未執行的步驟明確標記。若發布中斷，先查遠端提交、`clasp list-versions --json` 和部署狀態，確認對應同一份程式後才從未完成步驟接續，避免重複提交或建版。

正式網址為 [個人記帳 Web App](https://script.google.com/macros/s/AKfycbwnbAoeLcamsqeib69PHqBbCOzVVnOU41OxcyDuG86tvQabnRjM6S5Xmr5yNCInW-w/exec)。網址中 `/s/` 與 `/exec` 之間的字串是部署 ID。

## 權限與失敗處理

- 區分任務授權、執行環境權限、帳號登入三件事。遇到受限的 Git 寫入、網路或 Chromium 啟動，若環境允許，直接針對必要操作申請最小範圍權限後重試。不要要求使用者先手動執行整套流程。
- `.git/index.lock` 建立被拒時檢查寫入限制。若提示檔案已存在，先確認是否有其他 Git 程序，不直接刪鎖。遇到遠端領先或分支分歧時先檢查差異，禁止強制推送或破壞既有修改。
- `Could not resolve host` 或 `ENOTFOUND` 優先排查網路與名稱解析。可用上述唯讀遠端查詢及部署清單分別驗證連線。能讀取不保證能寫入。只有明確的驗證或授權錯誤才排查帳號權限，不因連線失敗要求重登。
- 若環境不提供權限申請、申請被拒或仍無法操作，遵守限制，繼續可獨立完成的工作。交接時列出專案路徑、分支、修改檔案、測試結果、最後成功步驟、具體錯誤與下一步。不跳過 GitHub，不以其他管道繞過限制。

## 真實 Apps Script 網站驗收

由有權限的使用者在已登入的瀏覽器驗收。`/dev` 用於檢查最新程式，正式發布後以原 `/exec` 網址為準。只將真實頁面完成的操作記為通過。登入受阻記為「受阻」，尚未操作記為「未驗證」。本機模擬測試、部署確認及原始試算表核對分開記錄。

1. 等待「最近讀取（台灣時間）」出現，清除群組篩選。跨所有分頁核對筆數與淨支出，單頁最多 15 筆。月圖表金額只計正數支出，退款另列，筆數含退款與零元。
2. 切換分類與付款方式，選取群組後核對該群組所有頁面的筆數與淨額，全月摘要應維持不變。切換日期或月份後回第一頁。僅有一個月份時跨月切換記為「未驗證」。
3. 點「重新整理」，確認讀取時間更新、按鈕恢復可用，再核對明細與摘要。
