---
project: 班級紀錄器
category: 學科工具集
status: 維護中
version: "GAS @82／全校版 v1.33／3D 花園第六期＋遠足遊樂園（408 預設 3D）"
url: https://script.google.com/macros/s/<見 gas/weburl.txt，已 gitignore>/exec
next_action: "遊樂園頭貼新圖已上線（@82），要讓學生抽到需在集點設定開放；@81 集點匯入一次寫完已上線：觀察全班交卷後班級紀錄器多久出現加點；408 試用大黑板"
updated: 2026-12-21
---

# CLAUDE.md — 班級計時器

單檔 HTML 課堂工具（`index.html`），分頁：倒數計時 / 監考 / 秩序登記 / 含氟每週紀錄。

- **🖍 大黑板分頁（408 版限定）**：打字＋字級＋語音朗讀，存本機 `c408_chalkboard`，不同步雲端；全校版尚未加。測試：`python -m unittest discover -s tests -p test_chalkboard.py -v`。

## 技術框架

- 純前端單檔：`index.html`（HTML + Tailwind CDN + 原生 JS，無建置流程）
- 資料預設存瀏覽器 localStorage
- `gas/`：Apps Script 專案，綁定試算表「碧小408四上聯絡簿」
  （`19zxbbVSalkk4OzfVYDWYVwDUKJyyvCBJD_NdKGHKfJA`），`gas/index.html` 是 root 的複本
- 秩序登記的雲端同步只在 GAS 版啟用，靠 `google.script.run` 是否存在判斷

**兩個網址，行為不同：**

| 網址 | 資料 | 更新方式 |
|---|---|---|
| GAS `/exec`（存於 `gas/weburl.txt`，已 gitignore） | 試算表，跨電腦同步 | `clasp push && clasp deploy --deploymentId …` |
| https://wukolo1206.github.io/classroom-timer/ | 該台瀏覽器本機，顯示「○ 本機模式」 | `git push` |
| https://wukolo1206.github.io/classroom-timer/universal.html（全校通用版） | 該台瀏覽器本機，key 一律 `ctu_` 前綴 | `git push` |

## 不能動的地方

- **試算表只能動「上課表現紀錄」分頁**。同一份檔案裡的 9月～1月份聯絡簿是老師每天在用的資料，任何腳本都不得寫入或重排。
- **班級集點新增授權例外（2026-10-12）**：使用者同意新增「班級集點紀錄」工作表；`gas/Points.gs` 僅可建立與追加這個新分頁，不改原有工作表。11 欄表頭固定，`_manifest` 為重送與部分寫入復原的內部保護紀錄，不可自行刪除或編輯。集點設定獨立存 `pointSettings`，與既有秩序、小組、SR 設定分開。**頭貼收藏（2026-11-18，取代扣點換角色）**：抽獎券、抽到、換上都是分值 0 的集點事件（`ticket:N`／`draw:N`／`equip:N`），擁有清單、券數、目前角色全由事件推導；抽籤只在 Points.gs 鎖內決定（重送不重抽）；舊 `avatar:N` 後端拒絕但歷史仍算擁有；頭貼系列範圍 `POINT_AVATAR_SERIES` 與 `points/avatars.js` 須一致；新增頭貼圖用 `python tools/build_snack_avatars.py` 後再 `python tools/embed_points.py`（見 DECISIONS 2026-11-18）。**拍賣得標自動扣點**：Points.gs 讀「點數拍賣系統資料」得標紀錄_408 匯入（`AUCTION_IMPORT_SINCE`、編號格式須與 `點數拍賣系統/程式碼.js` 一致），408 得標後不要再手動「拍賣扣點」。**數學關卡完成自動加點**：Points.gs 讀數學鷹架診斷系統 `/scaffold/api/points/class/408/stage-completions`（`SCAFFOLD_IMPORT_SINCE`、編號 `scaffold408_<單元>_<關卡>_s<座號>` 須與中心 `server/points-export.js` 一致；密碼 `SCAFFOLD_POINTS_TOKEN` 在 Private.gs，須與中心 .env `POINTS_EXPORT_TOKENS` 相同）。**國語測驗達標自動加點**：Points.gs 讀「國語測驗平台」成績表匯入（`QUIZ_IMPORT_SINCE`、`pointQuizDelta_`、`pointQuizTicket_`（抽獎券＝+2 分數＋老師設定加分，讀測驗試算表「抽獎券標準」B2，預設 5）須與測驗平台 `quizPointAward_` 一致；個別學生門檻讀測驗平台成績試算表「集點加點標準」分頁，`國語測驗平台/scripts/tests/points_award_sim.js` 會檢查）。**秩序本節扣點**：依登記次數，每生一筆 `seatpd_<日期>_p<節>_s<座號>_to<累計次數>`，已扣由集點事件推導（見 DECISIONS 2026-10-14），編號格式不可改，否則已扣標示與補扣會錯。**拍賣系統也顯示角色頭像**：改 `points/avatars.js` 後要到 `點數拍賣系統` 執行 `python tools/embed_avatars.py` 並部署；`pointSettings.avatars` 若有變動，同步拍賣 `程式碼.js` 的 `AVATAR_BASE_408`。
- **「上課表現紀錄」的欄位順序固定**：`日期 | 座號 | 姓名 | 項目 | 次數 | 最後更新 | 項目代碼`。
  G 欄「項目代碼」是程式比對用的 key，改名或刪除會讓舊紀錄對不上檢查項目。
- **部署一律帶 `--deploymentId <見 gas/weburl.txt，已 gitignore>`**，
  新建部署會產生新網址，大屏與各電腦的書籤就失效。
- **同步一律送絕對值 `setSeatCount`**，不可改回 `+1` 相對值（重送會算錯，見 PITFALLS）。
- **408 分頁隱藏**：⚙️「顯示」勾選存 `timerTabHidden`，只存本機、不同步雲端（順序才同步）。測試：`test_tab_hidden_408.py`。
- **秩序登記分節**（設計 `docs/2026-10-10-seat-period-design.md`）：「上課表現紀錄」H 欄＝節次（空白＝未分節），**不可退回舊 7 欄後端**；要回復就把 `SEAT_PERIOD_UI` 改成 false 再部署。節次代碼（m、1～7、n）在 `gas/Code.gs` 的 `SEAT_PERIOD_TEXT` 與 index.html／universal.html 的 `SEAT_PERIODS` 三處必須一致。清除與匯入一律經 `seatCommitDestructive`（先寫本機、再存佇列＋opId），不可直接呼叫後端。測試：`test_seat_backend.py`、`test_seat_period_408.py`、`test_seat_period_universal.py`。
- **GAS 網址不可寫進程式碼**，repo 是公開的，網址等於寫入權限。
- **外部試算表 ID 放 `gas/Private.gs`**（不進版控、clasp 會推上 GAS）：國語測驗平台成績試算表共用設定是「知道連結者可編輯」，ID 公開等於寫入權限。換電腦要從 GAS 編輯器或舊電腦複製 `gas/Private.gs`，否則部署後拍賣／測驗匯入會失效。
- 名冊姓名一律從試算表或既有程式碼複製，不可憑記憶輸入。

## 全校通用版 universal.html

- 設計見 `docs/universal-design.md`。從 index.html 複製後分開維護，**改 index.html 不會自動帶到 universal.html**，反之亦然。
- **不可影響 `sh150-tracker/universal.html`**（已分享給其他老師）：同網域共用 localStorage，universal.html 只能寫 `ctu_` 開頭的 key，對 `sh150_*` 只讀。
- **不可寫入 408 學生姓名或 GAS 網址**；名冊一律來自老師自己的班級設定。
- 每學期更新程式頂端 `CTU_SEMESTER`（開學週星期一、SH150 週數）。
- **🔊 音量計分頁**（全校版預設隱藏；408 版也有，程式兩版相同，改一邊要同步另一邊）：設定經 `ctuStore` 存 `ctu_noiseSettings`／`c408_noiseSettings`。GAS 網址拿不到麥克風（已實測），GAS 版只顯示連到 `classroom-timer/?tab=noise` 的按鈕。全校版新增預設隱藏的分頁時要加進 `defaultTabHidden`，`TABS_BEFORE_KNOWN` 不要改（舊設定遷移靠它）。測試：`python -m unittest discover -s tests -p test_noise_meter.py -v`。
- SH150 分頁是嵌入的原版原始碼（`#sh150-source`），更新方式見 DECISIONS。
- SH150 學校表單填報只能寫 `ctu_school_form_config`；計分規則不可放進設定。說明見 `docs/sh150-school-form-guide.md`。
- **📚 SR 閱讀小卡分頁**：原始檔 `sr-reading/sr-tool.html`，改完執行 `python tools/embed_sr.py` 嵌入 `#sr-source`，**不要直接改 universal.html 裡的嵌入區塊**。原始檔不可出現 `<\!--`、`<\/script`（結尾標籤用 `'<' + '/script>'`）。資料只寫 `ctu_sr_records`（依座號、學期鍵 `115-1`）。測試：`python -m unittest discover -s tests -p test_sr_tab.py -v`。
- **408 版（index.html）也有 SR 分頁**：同一份原始檔，`embed_sr.py` 會同時嵌入 universal.html 與 index.html 並複製到 gas/index.html。408 版名冊讀 `seatRoster`、資料存 `c408_sr_records` 並同步到 GAS 文件屬性（`getSrRecords`／`saveSrRecords`，分段 `srRecords_*`）。測試：`python -m unittest discover -s tests -p test_sr_408.py -v`。
- 408 自用的單機版在 `G:\我的雲端硬碟\碧華國小班級\116碧小408\01_班級日常營運\閱讀能力與SR適性診斷\index.html`（含 408 姓名，key `sr408-roster-v1`），與本專案分開維護。

## 子資料夾 sh150-tracker/（獨立 repo）

- `sh150-tracker/` 是 **另一個 git repo**（`wukolo1206/sh150-tracker`，分支 `main`），外層已用 `.gitignore` 排除；在外層 commit 不會包含它，**要進到 `sh150-tracker/` 裡另外 commit、push**。
- 網址：408 版 `https://wukolo1206.github.io/sh150-tracker/`；全校各班通用版 `…/sh150-tracker/universal.html`（**已分享給其他老師在用**）。
- **舊資料名稱不可改**：408 版 `408_sh150_records`；通用版 `sh150_class_config`、`sh150_universal_all_records`。填報設定另存 `408_sh150_school_form_config`／`sh150_school_form_config`。
- 填報功能在 `school-form.js`（兩頁共用）；計算邏輯與本專案 `universal.html` 的 `ctuSchoolForm` 相同，改一邊要同步另一邊。
- 408 版會連 408 的 GAS 並寫入試算表「SH150運動明細」；測試一律攔截 `script.google.com`。測試：`cd sh150-tracker && python -m unittest discover -s tests -p test_school_form.py -v`。
- 通用版頁尾版本「第 N 版」每次發佈要加 1。

## 部署後驗證清單

`clasp deploy` 後用無痕視窗開 GAS 網址確認：

1. 四個分頁都在，順序符合雲端設定，⚙️ 可開分頁順序視窗
2. 切到秩序登記：狀態列顯示「☁ 已同步至試算表」（不是「⚠ 待同步」或「○ 本機模式」）
3. 檢查項目與座位表是雲端那份（不是預設三項）
4. 連點同一人 3 下 → 試算表該列次數精準為 3（驗證佇列沒有重送問題）
5. 測試後把測試列從「上課表現紀錄」刪掉，並還原被測試改動的雲端設定
