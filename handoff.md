# 工作交接 — 2026-12-05（GAS @77 新頭貼／遠足遊樂園場景上線）

## 已完成
- 音量計「按開始沒反應」：程式各版本實測正常；問題在老師端（後來回報已恢復），未改程式。
- 頭貼新增「課堂學習精靈」「遊樂園精靈」各 12 款（共 74 款），GAS @77 部署、GitHub 推送、拍賣系統 @69 同步；新系列預設不開放。
- 遠足遊樂園 3D 場景：`garden3d/park-world.js`、`garden3d/park-fixtures3d.js`；預覽頁 `garden3d-preview.html?scene=park`；總覽圖 `docs/design/park-eight-stages-preview.png`。
- 正式 408 花園加「場景：祕密花園／遠足遊樂園（3D）」選單（存 `c408_garden_scene`，活動中鎖住，3D 關閉自動退回花園，全校版不顯示）；活動紀錄、PNG 檔名、階段與新發現名稱隨場景換。
- 設計文件 `docs/superpowers/specs/2026-12-04-amusement-park-scene-design.md`、DECISIONS、老師說明 `docs/secret-garden-guide.md` 已更新。

## 目前狀態
全部已 commit 並推上 GitHub（最後 5ec6d78＋本次交接 commit）；線上 garden/build.txt = f8ec2d1c00。GAS @77。

## 本次驗證
- points_avatars_sim（74 款）、points_backend_sim 47 組、test_points 59 項（開放系列改 5 個）通過。
- test_garden 60 項、test_garden3d 18 項（新增遊樂園預覽 1 項＋正式場景 2 項）、花園單元測試通過；moonlight 一項整套跑時邊緣超時，單獨重跑通過（修改前版本同樣 186 秒，見 PITFALLS）。
- 部署前 clasp pull 比對：線上＝上次 commit。

## 下次接續
1. 408 實際用遠足遊樂園：大屏順不順、學生反應。
2. 老師決定是否開放新頭貼系列（集點 ⚙️ 設定勾選）。
3. 視需要做遊樂園專用小活動（排隊、拍照…），目前沿用花園活動。

## 注意事項
- 改 garden.html 載入的任何 js／css 後，push 前要跑 `python tools/stamp_garden.py`。
- 新增頭貼系列要同步：`points/avatars.js`、`gas/Points.gs` 的 `POINT_AVATAR_SERIES`、`garden/core.js` 上限、拍賣 `AVATAR_COUNT_408`＋`embed_avatars.py`。
- 三個原圖資料夾（課堂學習 45MB 等）刻意不進 git。
- 遊樂園設施、軌道、燈桿都放在夥伴草地外（layout.js 的 meadow）；鏡頭往下看，天空只剩遠山上方一小條，天空物件要放在那裡才看得到。
