/** Isolated append-only 408 points ledger. No existing worksheet is accessed.
 * _manifest rows reserve each request and immutable server-calculated targets before
 * any score rows are appended. They use the same 11 columns (JSON in item label),
 * never appear in the public events, and let retries finish interrupted batches.
 * All accepted manifests are completed under lock before a later operation runs.
 */
var POINT_SHEET_NAME = '班級集點紀錄';
// Existing bound workbook ID, copied from gas/.clasp.json parentId. Web apps
// cannot rely on the editor's active-spreadsheet context being available.
var POINT_SPREADSHEET_ID = '19zxbbVSalkk4OzfVYDWYVwDUKJyyvCBJD_NdKGHKfJA';
var POINT_HEADERS = ['事件編號', '批次編號', '紀錄時間', '座號', '姓名', '項目代碼', '項目名稱', '分值', '操作類型', '原批次編號', '來源裝置'];
var POINT_SETTINGS_KEY = 'pointSettings';
// Copied from index.html seatRoster; seat 7 intentionally absent.
var POINT_ROSTER = [[1,'游濬謙'],[2,'李晨睿'],[3,'王柏勛'],[4,'劉宸燁'],[5,'鄭又仁'],[6,'簡宇辰'],[8,'楊晨熙'],[9,'林宏哲'],[10,'李亦修'],[11,'汪昱辰'],[12,'李宸緯'],[13,'陳冠宇'],[14,'李茗堃'],[15,'林祐辰'],[16,'蔡秉浩'],[17,'蔡菲芸'],[18,'陳依婕'],[19,'陳依綺'],[20,'柯祉妤'],[21,'程旻薰'],[22,'陳玥筑'],[23,'王梓羽'],[24,'黃庭蓁'],[25,'李玉琳'],[26,'黃樂芙'],[27,'林忻'],[28,'沈盈萱'],[29,'游穠羽'],[30,'沈芷心'],[31,'吳苡熙'],[32,'吳芊妤']];

// 點數拍賣系統（另一個 GAS 專案）的資料試算表；408 得標自動轉成集點扣點。
// AUCTION_SPREADSHEET_ID 定義在 gas/Private.gs（不進版控：repo 公開）
// 此時間之前的得標老師已手動「拍賣扣點」，不可再匯入。
var AUCTION_IMPORT_SINCE = new Date('2026-10-14T06:30:00+08:00');
// 國語測驗平台（另一個 GAS 專案）的成績試算表；408 交卷達標自動加點。
// QUIZ_SPREADSHEET_ID 定義在 gas/Private.gs（不進版控：repo 公開）
var QUIZ_SCORE_SHEETS = ['成語測驗成績單', '閱讀測驗成績單', '字音字形成績單', '綜合練習成績單', '期末考成績單', '閱讀認證成績單'];
var QUIZ_SYSTEM_LABELS = {idiom:'成語', reading:'閱讀', ziyin:'字音字形', general:'綜合練習', exam:'測驗', book:'閱讀認證'};
// 此時間之前交卷的成績不加點（功能上線時間）。
var QUIZ_IMPORT_SINCE = new Date('2026-10-14T09:45:00+08:00');
// 數學鷹架診斷系統（校內中心）：每完成一關（不論通過或需再練）+1 點，每位學生每一關只有一次。
// SCAFFOLD_POINTS_TOKEN 定義在 gas/Private.gs（不進版控）；密碼同中心 .env 的 POINTS_EXPORT_TOKENS。
var SCAFFOLD_POINTS_URL = 'https:/' + '/teacherwu.xdai.tw/scaffold/api/points/class/408/stage-completions';
// 此時間之前完成的關卡不加點（使用者 2026-11-02：從今天第五單元起算）。
var SCAFFOLD_IMPORT_SINCE = new Date('2026-11-02T00:00:00+08:00');
// 四則計算（康軒四上第八單元，校內中心）：408 登入集點，每人每關第一次過關 +1 點，同一活動三關全過再 1 張抽獎券。
// U08_POINTS_TOKEN 定義在 gas/Private.gs（不進版控）；與中心 order-of-ops/.env 的 EXPORT_TOKEN 相同。沒設定＝不匯入。
var U08_POINTS_URL = 'https:/' + '/teacherwu.xdai.tw/order-of-ops/api/points/class/408/stage-completions';
// 此時間之前的過關只算「已完成」（可湊滿三關換券），不加點。2026-12-03 老師決定正式啟用，起算時間＝啟用當下。
var U08_IMPORT_SINCE = new Date('2026-12-03T20:24:00+08:00');
var U08_ACTIVITY_LABELS = {addsub:'加減兩步驟', muldiv:'乘除兩步驟', addmul:'加減與乘', adddiv:'加減與除', mixed:'四則綜合'};

function pointError_(message) { throw new Error('永久：' + message); }
function pointText_(value, max, field) {
  if (typeof value !== 'string' || !value.trim() || value.length > max || /[\u0000-\u001f]/.test(value)) pointError_(field + '格式不正確');
  return value.trim();
}
function pointId_(value) {
  value = pointText_(value, 120, '編號');
  if (!/^[a-zA-Z0-9_:.-]+$/.test(value)) pointError_('編號格式不正確');
  return value;
}
function pointSeat_(seat) {
  if (typeof seat !== 'number' || !Number.isInteger(seat)) pointError_('座號格式不正確');
  for (var i = 0; i < POINT_ROSTER.length; i++) if (POINT_ROSTER[i][0] === seat) return {seat: seat, name: POINT_ROSTER[i][1]};
  pointError_('座號不在名冊');
}
function pointDelta_(delta) {
  if (typeof delta !== 'number' || !Number.isInteger(delta) || !delta || Math.abs(delta) > 100) pointError_('分值須為非零整數，範圍 -100 到 100');
  return delta;
}
function pointTargets_(seats) {
  if (!Array.isArray(seats) || !seats.length || seats.length > POINT_ROSTER.length) pointError_('學生清單格式不正確');
  var seen = {};
  return seats.map(function (s) {
    if (!s || typeof s !== 'object') pointError_('學生格式不正確');
    var target = pointSeat_(s.seat);
    if (s.name !== target.name || seen[target.seat]) pointError_('姓名不符或座號重複');
    seen[target.seat] = true;
    return target;
  }).sort(function (a,b) { return a.seat - b.seat; });
}
// 頭貼系列的編號範圍須與 points/avatars.js 的 series 一致（tests/points_avatars_sim.js 會核對）。
var POINT_AVATAR_SERIES = [{id:'classic',from:0,count:24},{id:'snack',from:24,count:14},{id:'festival',from:38,count:12},{id:'study',from:50,count:12},{id:'park',from:62,count:12}];
var POINT_DEFAULT_OPEN_SERIES = ['snack','festival'];
// 測驗達標抽獎券只算這個時間之後交卷的成績（避免一次發出舊成績的券）。
var AVATAR_TICKET_SINCE = new Date('2026-11-18T00:00:00+08:00');
// 2026-11-19 起抽獎券門檻提高：要達「+2 點分數再加 5 分」（預設 95，最高 100）。
// 這之後交的卷，quiz_award 本身不再算券，改由匯入時另寫一筆 ticket:1（編號 quizticket408_…）；之前的卷照舊（已發的券不收回）。
var QUIZ_TICKET_RULE_SINCE = new Date('2026-11-19T16:40:00+08:00');
// 2026-11-23 13:40 起抽獎券門檻放寬：只要有加點（+1 或 +2）就給 1 張；之前交的卷照舊用上面的門檻（不補發）。
var QUIZ_TICKET_ANY_SINCE = new Date('2026-11-23T13:40:00+08:00');
// 防刷題（2026-11-23 起）：成績表 L 欄「新題數」（測驗平台交卷時算：還沒掌握的題目數）不到題數一半 → 不加點、不給券。
// L 欄空白（舊卷、沒有題目 ID 的測驗）照舊。測驗平台 quizPointAward_ 用同一條規則顯示給學生。
var QUIZ_NEW_RULE_SINCE = new Date('2026-11-23T00:00:00+08:00');   // 之前的列本來就沒有 L 欄，設今天 0 點不會有空窗
var QUIZ_TICKET_BONUS = 5;   // 預設（只用於 QUIZ_TICKET_ANY_SINCE 之前的卷）；老師可在測驗平台教師介面改，存測驗成績試算表「抽獎券標準」分頁 B2
function pointAvatarCount_() {
  var last = POINT_AVATAR_SERIES[POINT_AVATAR_SERIES.length - 1];
  return last.from + last.count;
}
function pointAvatarIndex_(itemId) {
  var m = /^avatar:(\d{1,2})$/.exec(itemId || '');
  return m && Number(m[1]) <= 23 ? Number(m[1]) : null;
}
// 舊的扣點換角色事件（avatar:N，只到 23）仍計入擁有；新的抽到 draw:N、換上 equip:N 可到全部編號。
function pointCollectionIndex_(itemId, prefix) {
  var m = new RegExp('^' + prefix + ':(\\d{1,2})$').exec(itemId || '');
  return m && Number(m[1]) < pointAvatarCount_() ? Number(m[1]) : null;
}
function pointOpenSeries_(settings) {
  var list = settings && Array.isArray(settings.openSeries) ? settings.openSeries : POINT_DEFAULT_OPEN_SERIES;
  return POINT_AVATAR_SERIES.filter(function (x) { return list.indexOf(x.id) >= 0; });
}
// seriesId：學生選的主題；沒選（舊版頁面）就從所有開放系列抽。
function pointDrawPool_(settings, seriesId) {
  var pool = [];
  pointOpenSeries_(settings).forEach(function (x) { if (!seriesId || x.id === seriesId) for (var i = 0; i < x.count; i++) pool.push(x.from + i); });
  return pool;
}
// 單一學生的收藏：擁有清單、目前角色、可用抽獎券。已被復原的事件不算。
function pointCollection_(events, settings, seat) {
  var undone = {}, base = settings && settings.avatars || {};
  events.forEach(function (e) { if (e.type === 'undo') undone[e.originalBatchId] = true; });
  var first = Number.isInteger(base[seat]) && base[seat] >= 0 && base[seat] < pointAvatarCount_() ? base[seat] : seat % 8;
  var owned = {}, current = first, tickets = 0, draws = 0, offs = 0;
  owned[first] = true;
  events.forEach(function (e) {
    if (e.seat !== seat || e.type !== 'score' || undone[e.batchId]) return;
    var bought = pointAvatarIndex_(e.itemId), drawn = pointCollectionIndex_(e.itemId, 'draw'), equipped = pointCollectionIndex_(e.itemId, 'equip');
    var grant = /^ticket:(\d{1,2})$/.exec(e.itemId || ''), off = /^ticketoff:(\d{1,2})$/.exec(e.itemId || ''), quiz = /^quiz408_[a-z]+_(\d+)_\d+$/.exec(e.batchId || '');
    if (bought !== null) { owned[bought] = true; current = bought; }
    else if (drawn !== null) { owned[drawn] = true; draws++; }
    else if (equipped !== null) current = equipped;
    else if (grant) tickets += Number(grant[1]);
    else if (off) offs += Number(off[1]);
    else if (e.itemId === 'quiz_award' && e.delta > 0 && quiz && Number(quiz[1]) >= AVATAR_TICKET_SINCE.getTime() && Number(quiz[1]) < QUIZ_TICKET_RULE_SINCE.getTime()) tickets++;
  });
  if (!owned[current]) current = first;
  return {owned:owned, current:current, tickets:Math.max(0, tickets - draws - offs)};
}
function pointBatch_(batch) {
  if (!batch || typeof batch !== 'object') pointError_('批次格式不正確');
  var type = batch.type;
  if (['score','undo','reset','balance'].indexOf(type) < 0) pointError_('操作類型不正確');
  var device = pointText_(batch.device, 100, '裝置');
  if (typeof batch.itemId === 'string' && batch.itemId.trim() === 'board_group') pointError_('項目為保留字');
  if (type === 'undo') {
    var original = pointId_(batch.originalBatchId);
    if (original.indexOf('undo:') === 0 || original.indexOf('boardgrp:') === 0) pointError_('只能復原計分批次');
    return {request:{id:'undo:' + original, type:type, originalBatchId:original}, device:device};
  }
  var id = pointId_(batch.id);
  if (id.indexOf('undo:') === 0 || id.indexOf('manifest:') === 0 || id.indexOf('auction408_') === 0 || id.indexOf('quiz408_') === 0 || id.indexOf('quizticket408_') === 0 || id.indexOf('scaffold408_') === 0 || id.indexOf('u8stage408_') === 0 || id.indexOf('u8ticket408_') === 0 || id.indexOf('boardind:') === 0 || id.indexOf('boardgrp:') === 0) pointError_('編號為保留字');
  var request = {id:id, type:type, seats:pointTargets_(batch.seats), device:device};
  if (type === 'balance') {
    if (!batch.totals || typeof batch.totals !== 'object' || Array.isArray(batch.totals) || Object.keys(batch.totals).length !== request.seats.length) pointError_('總分設定須與學生清單一致');
    request.totals = {};
    request.seats.forEach(function (target) {
      var total = batch.totals[target.seat];
      if (!Object.prototype.hasOwnProperty.call(batch.totals, String(target.seat)) || typeof total !== 'number' || !Number.isInteger(total) || Math.abs(total) > 1000000) pointError_('總分須為 -1000000 到 1000000 的整數');
      request.totals[target.seat] = total;
    });
  }
  if (type === 'score') {
    request.itemId = pointId_(batch.itemId);
    if (request.itemId === 'board_individual') pointError_('項目為保留字');
    request.label = pointText_(batch.label, 80, '項目名稱');
    if (request.itemId === 'auction') {
      if (typeof batch.delta !== 'number' || !Number.isInteger(batch.delta) || batch.delta >= 0 || batch.delta < -1000000) pointError_('拍賣扣點須為 1 到 1000000 的正整數');
      request.delta = batch.delta;
      request.label = '拍賣扣點';
    } else if (request.itemId === 'draw' || /^(draw|equip|ticket|ticketoff):\d{1,2}$/.test(request.itemId)) {
      // 抽頭貼／換上／發券不動點數：分值固定 0。draw:N＝大屏已抽定（後端只檢查券與開放主題）；draw＝舊頁面，由後端抽。
      if (batch.delta !== 0) pointError_('抽頭貼、換上與發券的分值須為 0');
      request.delta = 0;
      if (request.itemId === 'draw') {
        if (request.seats.length !== 1) pointError_('一次只能一位學生抽頭貼');
        request.label = '抽頭貼';
        if (batch.series !== undefined && batch.series !== null && batch.series !== '') {
          if (!POINT_AVATAR_SERIES.some(function (x) { return x.id === batch.series; })) pointError_('抽獎主題不正確');
          request.series = batch.series;
        }
      } else if (request.itemId.indexOf('draw:') === 0) {
        if (pointCollectionIndex_(request.itemId, 'draw') === null || request.seats.length !== 1) pointError_('抽頭貼資料不正確');
        request.label = '抽頭貼';
      } else if (request.itemId.indexOf('equip:') === 0) {
        if (pointCollectionIndex_(request.itemId, 'equip') === null || request.seats.length !== 1) pointError_('換上頭貼資料不正確');
        request.label = '換上頭貼';
      } else if (request.itemId.indexOf('ticketoff:') === 0) {
        // 扣抽獎券（按錯時收回）：張數不能超過學生目前持有的券，檢查在鎖內做
        var off = Number(request.itemId.slice(10));
        if (off < 1 || off > 20) pointError_('扣券張數須為 1 到 20');
        request.label = '老師扣抽獎券';
      } else {
        var count = Number(request.itemId.slice(7));
        if (count < 1 || count > 20) pointError_('發券張數須為 1 到 20');
        request.label = '老師發抽獎券';
      }
    } else request.delta = pointDelta_(batch.delta);
    if (request.itemId.indexOf('avatar:') === 0) pointError_('換角色已改為抽頭貼；請重新整理後使用新功能');
  }
  return {request:request, device:device};
}
// Zero width space prevents formula evaluation without Sheets' apostrophe parser.
// Escape literal leading U+200B as well, so removing one prefix is lossless.
function pointEscape_(value) { return typeof value === 'string' && /^(?:\s*[=+@-]|'|\u200B)/.test(value) ? '\u200B' + value : value; }
function pointUnescape_(value) { return typeof value === 'string' && value.charAt(0) === '\u200B' ? value.slice(1) : value; }
function pointSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(POINT_SPREADSHEET_ID);
  var sheet = ss.getSheetByName(POINT_SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(POINT_SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1,1,1,POINT_HEADERS.length).setValues([POINT_HEADERS]);
    sheet.setFrozenRows(1);
  }
  var headers = sheet.getRange(1,1,1,POINT_HEADERS.length).getValues()[0];
  if (JSON.stringify(headers) !== JSON.stringify(POINT_HEADERS) || sheet.getLastColumn() > 11) pointError_('集點工作表表頭不符，停止寫入');
  return sheet;
}
function pointRead_(sheet) {
  var rows = sheet.getLastRow() > 1 ? sheet.getRange(2,1,sheet.getLastRow()-1,11).getValues() : [];
  var events = [], manifests = [], ids = {};
  rows.forEach(function (raw) {
    var r = raw.map(pointUnescape_);
    if (!r[0] || ids[r[0]]) pointError_('集點紀錄事件編號損壞或重複');
    ids[r[0]] = true;
    if (r[8] === '_manifest') {
      var m;
      try { m = JSON.parse(r[6]); } catch (err) { pointError_('集點批次資料損壞'); }
      if (!m || !m.request || !Array.isArray(m.events) || m.request.id !== r[1] || r[0] !== 'manifest:' + r[1]) pointError_('集點批次資料損壞');
      manifests.push(m);
    } else {
      if (['score','undo','reset','balance'].indexOf(r[8]) < 0 || typeof r[7] !== 'number' || !Number.isSafeInteger(r[7])) pointError_('集點紀錄格式損壞');
      var student = pointSeat_(r[3]);
      if (student.name !== r[4] || r[0] !== r[1] + ':' + r[3]) pointError_('集點紀錄名冊或編號損壞');
      events.push({id:r[0],batchId:r[1],time:r[2] instanceof Date ? r[2].toISOString() : String(r[2]),seat:r[3],name:r[4],itemId:r[5],label:r[6],delta:r[7],type:r[8],originalBatchId:r[9],device:r[10]});
    }
  });
  return {events:events, manifests:manifests};
}
// 輕量讀取：不讀 G 欄（說明與 _manifest 的大段 JSON），只給抽獎與花園名單推導收藏用；不做批次補寫。
function pointReadLight_(sheet) {
  var n = sheet.getLastRow() - 1, events = [], ids = {};
  if (n < 1) return {events:events, manifests:[], ids:ids};
  var left = sheet.getRange(2,1,n,6).getValues(), right = sheet.getRange(2,8,n,4).getValues();
  left.forEach(function (raw, i) {
    var r = raw.map(pointUnescape_), x = right[i].map(pointUnescape_);
    if (!r[0]) pointError_('集點紀錄事件編號損壞或重複');
    ids[r[1]] = true;
    if (x[1] === '_manifest') return;
    if (['score','undo','reset','balance'].indexOf(x[1]) < 0 || typeof x[0] !== 'number' || !Number.isSafeInteger(x[0])) pointError_('集點紀錄格式損壞');
    events.push({id:r[0],batchId:r[1],seat:r[3],itemId:r[5],delta:x[0],type:x[1],originalBatchId:x[2]});
  });
  return {events:events, manifests:[], ids:ids};
}
function pointRow_(event) { return [event.id,event.batchId,event.time,event.seat,event.name,event.itemId,event.label,event.delta,event.type,event.originalBatchId,event.device].map(pointEscape_); }
function pointAppend_(sheet, row) { sheet.getRange(sheet.getLastRow()+1,1,1,11).setValues([row]); }
function pointComplete_(sheet, data) {
  var existing = {}, missing = [];
  data.events.forEach(function (event) { existing[event.id] = event; });
  data.manifests.forEach(function (manifest) {
    manifest.events.forEach(function (event) {
      if (existing[event.id]) {
        if (JSON.stringify(existing[event.id]) !== JSON.stringify(event)) pointError_('既有事件內容衝突');
      } else {
        existing[event.id] = event;
        missing.push(event);
      }
    });
  });
  // One Sheets round trip for all missing entries. Durable manifests remain the
  // source of truth if the service writes only a prefix or loses its response.
  if (missing.length) {
    sheet.getRange(sheet.getLastRow()+1,1,missing.length,11).setValues(missing.map(pointRow_));
    data.events = data.events.concat(missing);
  }
}
function pointDefaultSettings_() {
  return {items:[{id:'focus',label:'認真上課',delta:1},{id:'help',label:'主動幫忙',delta:1},{id:'teamwork',label:'合作',delta:1},{id:'unfinished',label:'未完成任務',delta:-1},{id:'disrupt',label:'影響秩序',delta:-1}],avatars:{},groups:[],muted:false,sound:'chime',avatarCost:5,openSeries:POINT_DEFAULT_OPEN_SERIES.slice()};
}
function pointSettings_() {
  var raw = PropertiesService.getDocumentProperties().getProperty(POINT_SETTINGS_KEY);
  if (!raw) return {settings:pointDefaultSettings_(),revision:0};
  var stored;
  try { stored = JSON.parse(raw); } catch (err) { pointError_('集點設定資料損壞'); }
  if (!stored || !Number.isSafeInteger(stored.revision) || stored.revision < 0 || !stored.settings) pointError_('集點設定資料損壞');
  return stored;
}
function pointBundle_(data) {
  var config = pointSettings_();
  return {events:data.events,settings:config.settings,revision:config.revision,serverTime:new Date().toISOString()};
}
// 最多每 20 秒讀一次；還沒到或讀取失敗回 null（不影響集點同步）。
function pointFetchExternal_(cacheKey, read, label) {
  var cache = CacheService.getScriptCache(), list;
  if (cache.get(cacheKey)) return null;
  try { list = read(); } catch (err) { console.warn(label + '讀取失敗：' + err.message); return null; }
  cache.put(cacheKey, '1', 20);
  return list;
}
function getPointBundle() {
  // 外部來源（拍賣、測驗、數學關卡）在上鎖前先讀好，鎖只用在寫入，抽獎與加點才不用等。
  var wins = pointFetchExternal_('auctionImportChecked', pointAuctionWins_, '拍賣得標');
  var quiz = pointFetchExternal_('quizImportChecked', pointQuizAwards_, '測驗成績');
  var scaffold = pointFetchExternal_('scaffoldImportChecked', pointScaffoldAwards_, '關卡完成名單');
  var u8 = pointFetchExternal_('u8ImportChecked', pointU8Awards_, '四則計算過關名單');
  // 沒有東西要寫就不上鎖，讓抽獎、加點不用排隊。
  var quick = pointReadQuick_(wins, quiz, scaffold, u8);
  if (quick) return pointBundle_(quick);
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var sheet = pointSheet_(), data = pointRead_(sheet);
    pointComplete_(sheet,data);
    if (wins) pointImportAuction_(sheet,data,wins);
    if (quiz) pointImportQuiz_(sheet,data,quiz);
    if (scaffold) pointImportScaffold_(sheet,data,scaffold);
    if (u8) pointImportU8_(sheet,data,u8);
    return pointBundle_(data);
  } finally {
    try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
  }
}
// 不上鎖讀取；有未補完的批次、待匯入的資料或讀取異常就回 null，改走上鎖流程。
function pointReadQuick_(wins, quiz, scaffold, u8) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(POINT_SPREADSHEET_ID), sheet = ss.getSheetByName(POINT_SHEET_NAME);
    if (!sheet || sheet.getLastRow() < 2) return null;
    if (JSON.stringify(sheet.getRange(1,1,1,POINT_HEADERS.length).getValues()[0]) !== JSON.stringify(POINT_HEADERS) || sheet.getLastColumn() > 11) return null;
    var data = pointRead_(sheet), have = {}, done = {}, pending = false;
    data.events.forEach(function (e) { have[e.id] = JSON.stringify(e); });
    data.manifests.forEach(function (m) {
      done[m.request.id] = true;
      m.events.forEach(function (e) { if (have[e.id] !== JSON.stringify(e)) pending = true; });
    });
    if (pending) return null;
    if ((wins || []).some(function (w) { return !done[w.id]; })) return null;
    if ((quiz || []).some(function (a) { return !done[a.id] || (a.ticket && !done[a.id.replace(/^quiz408_/, 'quizticket408_')]); })) return null;
    if ((scaffold || []).some(function (a) { return !done[a.id]; })) return null;
    if (u8 && pointU8Plan_(u8, done).length) return null;
    return data;
  } catch (err) { return null; }
}
// 抽頭貼快速通道：輕量讀取、只回傳這一筆結果。規則與寫入格式和 commitPointBatch 相同。
function drawPointAvatar(batch) {
  var clean = pointBatch_(batch), request = clean.request;
  if (request.type !== 'score' || request.itemId !== 'draw') pointError_('抽頭貼資料不正確');
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var sheet = pointSheet_(), data = pointReadLight_(sheet);
    if (data.ids[request.id]) {   // 同一筆重送：改走完整讀取，回傳原本的結果
      data = pointRead_(sheet);
      var found = data.manifests.filter(function (m) { return m.request.id === request.id; })[0];
      if (!found || !pointSameDraw_(found, request)) pointError_('批次編號內容衝突');
      pointComplete_(sheet, data);
    } else pointCommitLocked_(sheet, data, request, clean.device);
    return {events:data.events.filter(function (e) { return e.batchId === request.id; })};
  } finally {
    try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
  }
}
function pointSameDraw_(found, request) {
  return request.itemId === 'draw' && /^draw:\d{1,2}$/.test(found.request.itemId) && JSON.stringify(Object.assign({}, found.request, {itemId:'draw'})) === JSON.stringify(request);
}
function commitPointBatch(batch) {
  var clean = pointBatch_(batch), request = clean.request;
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var sheet = pointSheet_(), data = pointRead_(sheet), found = null;
    data.manifests.forEach(function (m) { if (m.request.id === request.id) found = m; });
    var sameDraw = found && pointSameDraw_(found, request);
    if (found && !sameDraw && JSON.stringify(found.request) !== JSON.stringify(request)) pointError_('批次編號內容衝突');
    pointComplete_(sheet,data);
    if (found) return pointBundle_(data);
    pointCommitLocked_(sheet, data, request, clean.device);
    return pointBundle_(data);
  } finally {
    try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
  }
}
// Caller holds the script lock and has completed existing manifests.
function pointCommitLocked_(sheet, data, request, device) {
  var targets, totals = {}, originals = [];
  if (request.type === 'undo') {
    originals = data.events.filter(function (e) { return e.batchId === request.originalBatchId && e.type === 'score'; });
    if (!originals.length) pointError_('找不到可復原的計分批次');
    targets = originals.map(function (e) { return {seat:e.seat,name:e.name}; });
  } else targets = request.seats;
  data.events.forEach(function (e) { totals[e.seat] = (totals[e.seat] || 0) + e.delta; });
  if (request.type === 'score' && (/^draw(:|$)/.test(request.itemId) || pointCollectionIndex_(request.itemId, 'equip') !== null)) {
    var config = pointSettings_().settings, collection = pointCollection_(data.events, config, request.seats[0].seat);
    if (/^draw(:|$)/.test(request.itemId)) {
      if (collection.tickets < 1) pointError_('沒有抽獎券');
      var pool = pointDrawPool_(config, request.series);
      if (!pool.length) pointError_(request.series ? '老師尚未開放這個主題，請選別的主題' : '老師尚未開放任何系列，無法抽頭貼');
      if (request.itemId === 'draw') request.itemId = 'draw:' + pool[Math.floor(Math.random() * pool.length)];
      else if (pool.indexOf(pointCollectionIndex_(request.itemId, 'draw')) < 0) pointError_('老師尚未開放這個主題，請選別的主題');
    } else if (!collection.owned[pointCollectionIndex_(request.itemId, 'equip')]) pointError_('尚未擁有這個頭貼');
  }
  if (request.type === 'score' && /^ticketoff:\d{1,2}$/.test(request.itemId)) {
    var offConfig = pointSettings_().settings, offCount = Number(request.itemId.slice(10));
    request.seats.forEach(function (target) {
      if (pointCollection_(data.events, offConfig, target.seat).tickets < offCount) pointError_(target.seat + ' 號的抽獎券不足 ' + offCount + ' 張，無法扣除');
    });
  }
  var time = new Date().toISOString();
  var events = targets.map(function (target, index) {
    var original = originals[index];
    var delta = request.type === 'score' ? request.delta : request.type === 'undo' ? -original.delta : request.type === 'balance' ? request.totals[target.seat] - (totals[target.seat] || 0) : -(totals[target.seat] || 0);
    if (!Number.isSafeInteger(delta)) pointError_('總分超出整數安全範圍');
    return {id:request.id + ':' + target.seat,batchId:request.id,time:time,seat:target.seat,name:target.name,itemId:request.type === 'score' ? request.itemId : request.type === 'undo' ? original.itemId : request.type === 'balance' ? 'balance' : 'reset',label:request.type === 'score' ? request.label : request.type === 'undo' ? original.label : request.type === 'balance' ? '點數設定' : '點數歸零',delta:delta,type:request.type,originalBatchId:request.originalBatchId || '',device:device};
  });
  var manifest = {request:request,events:events};
  var json = JSON.stringify(manifest);
  if (json.length > 45000) pointError_('批次資料太大');
  pointAppend_(sheet, ['manifest:' + request.id,request.id,time,0,'','',''+json,0,'_manifest',request.originalBatchId || '',device].map(pointEscape_));
  data.manifests.push(manifest);
  pointComplete_(sheet,data);
}
// 匯入（測驗、數學關卡、四則計算、拍賣）一次寫完（2026-12-16）：原本每筆 pointCommitLocked_ 要寫兩次試算表（約 1 秒），
// 全班交卷後一次補 24 人＝加點＋抽獎券 48 筆、將近 1 分鐘，這段時間按同步看不到、別台同步也要排隊。
// 這裡先一次寫入全部 _manifest，再由 pointComplete_ 一次補事件；每筆 manifest 與事件內容和 pointCommitLocked_ 相同。
// 只限一般加減分（不含抽頭貼、換頭貼、扣券、復原）。items: [{request, device}]
function pointCommitManyLocked_(sheet, data, items) {
  if (!items.length) return;
  var time = new Date().toISOString(), rows = [];
  items.forEach(function (it) {
    var request = it.request;
    if (request.type !== 'score' || /^draw(:|$)/.test(request.itemId) || pointCollectionIndex_(request.itemId, 'equip') !== null || /^ticketoff:/.test(request.itemId)) pointError_('批次匯入只能用一般加減分');
    if (!Number.isSafeInteger(request.delta)) pointError_('總分超出整數安全範圍');
    var events = request.seats.map(function (target) {
      return {id:request.id + ':' + target.seat,batchId:request.id,time:time,seat:target.seat,name:target.name,itemId:request.itemId,label:request.label,delta:request.delta,type:'score',originalBatchId:request.originalBatchId || '',device:it.device};
    });
    var manifest = {request:request,events:events}, json = JSON.stringify(manifest);
    if (json.length > 45000) pointError_('批次資料太大');
    rows.push(['manifest:' + request.id,request.id,time,0,'','',''+json,0,'_manifest',request.originalBatchId || '',it.device].map(pointEscape_));
    data.manifests.push(manifest);
  });
  sheet.getRange(sheet.getLastRow()+1,1,rows.length,11).setValues(rows);
  pointComplete_(sheet, data);
}
// 得標編號兩個專案必須一致：auction408_<得標時間毫秒>_<座號>（點數拍賣系統 程式碼.js 同名邏輯）。
function pointAuctionWins_() {
  var ss = SpreadsheetApp.openById(AUCTION_SPREADSHEET_ID);
  var roster = ss.getSheetByName('名冊_408'), wins = ss.getSheetByName('得標紀錄_408');
  if (!roster || !wins || roster.getLastRow() < 2 || wins.getLastRow() < 2) return [];
  var seatOf = {}, duplicate = {};
  roster.getRange(2,1,roster.getLastRow()-1,2).getValues().forEach(function (r) {
    var seat = Number(r[0]), name = String(r[1]).trim();
    if (!seat || !name) return;
    if (seatOf[name] !== undefined) duplicate[name] = true;
    seatOf[name] = seat;
  });
  return wins.getRange(2,1,wins.getLastRow()-1,4).getValues().map(function (r) {
    var time = r[0] instanceof Date ? r[0] : null, name = String(r[2]).trim(), amount = Number(r[3]);
    if (!time || time < AUCTION_IMPORT_SINCE || duplicate[name] || seatOf[name] === undefined || !Number.isInteger(amount) || amount <= 0 || amount > 1000000) return null;
    var item = String(r[1]).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 60) || '商品';
    return {id:'auction408_' + time.getTime() + '_' + seatOf[name], seat:seatOf[name], item:item, amount:amount};
  }).filter(Boolean);
}
// 加點標準（與國語測驗平台 Code.gs quizPointAward_ 相同）：題數 20 題以上才計；預設 90 分以上 +2、80 分以上 +1。
// 個別學生的門檻由老師在測驗平台教師介面設定，存在成績試算表「集點加點標準」分頁（座號｜姓名｜+1 分數｜+2 分數）。
function pointQuizDelta_(total, score, rule) {
  if (!(total >= 20)) return 0;
  rule = rule || {plus1:80, plus2:90};
  return score >= rule.plus2 ? 2 : score >= rule.plus1 ? 1 : 0;
}
// 抽獎券門檻（與測驗平台 quizPointAward_ 的 ticket 相同）：20 題以上，且分數 ≥ min(100, +2 分數 + 加分)。
function pointQuizTicket_(total, score, rule, bonus) {
  if (!(total >= 20)) return false;
  rule = rule || {plus1:80, plus2:90};
  if (typeof bonus !== 'number') bonus = QUIZ_TICKET_BONUS;
  return score >= Math.min(100, rule.plus2 + bonus);
}
// 新題數（L 欄）至少題數一半才算；空白或非數字＝沒有資料，照舊給
function pointQuizEnoughNew_(value, total) {
  if (value === '' || value === null || value === undefined) return true;
  var n = Number(value);
  return !isFinite(n) || n * 2 >= total;
}
// 讀老師設定的「+2 分數再加幾分」（0～100 整數）；沒有分頁或格式不對用預設
function pointQuizTicketBonus_(ss) {
  var sheet = ss.getSheetByName('抽獎券標準');
  if (!sheet || sheet.getLastRow() < 2) return QUIZ_TICKET_BONUS;
  var v = sheet.getRange(2, 2, 1, 1).getValues()[0][0], n = Number(v);
  return v !== '' && v !== null && Number.isInteger(n) && n >= 0 && n <= 100 ? n : QUIZ_TICKET_BONUS;
}
function pointQuizRules_(ss) {
  var sheet = ss.getSheetByName('集點加點標準'), out = {};
  if (!sheet || sheet.getLastRow() < 2) return out;
  sheet.getRange(2, 1, sheet.getLastRow() - 1, 4).getValues().forEach(function (r) {
    var seat = Number(r[0]);
    if (!seat) return;
    out[seat] = {plus1: r[2] === '' ? 80 : Number(r[2]), plus2: r[3] === '' ? 90 : Number(r[3])};
  });
  return out;
}
// 成績表時間欄可能是 Date，或 'yyyy/MM/dd HH:mm:ss' 文字（台北時間）。
function pointQuizTime_(value) {
  if (value instanceof Date) return value;
  var m = /^(\d{4})\/(\d{1,2})\/(\d{1,2}) (\d{1,2}):(\d{2}):(\d{2})$/.exec(String(value).trim());
  if (!m) return null;
  var pad = function (x) { return ('0' + x).slice(-2); };
  return new Date(m[1] + '-' + pad(m[2]) + '-' + pad(m[3]) + 'T' + pad(m[4]) + ':' + m[5] + ':' + m[6] + '+08:00');
}
// 每次交卷一筆；編號 quiz408_<系統>_<交卷時間毫秒>_<座號>（閱讀認證例外：quiz408_book_<ISBN>_s<座號>，每本書一筆）。只讀各表最後 300 列（成績依時間追加）。
function pointQuizAwards_() {
  var ss = SpreadsheetApp.openById(QUIZ_SPREADSHEET_ID), out = [], rules = pointQuizRules_(ss), ticketBonus = pointQuizTicketBonus_(ss);
  QUIZ_SCORE_SHEETS.forEach(function (name) {
    var sheet = ss.getSheetByName(name);
    if (!sheet || sheet.getLastRow() < 2) return;
    var start = Math.max(2, sheet.getLastRow() - 299);
    // 只讀 A～I、L 欄（2026-12-16）：J 欄是完整錯題（題目＋選項），300 列就很大，加點用不到
    var n = sheet.getLastRow() - start + 1;
    var colL = sheet.getLastColumn() >= 12 ? sheet.getRange(start, 12, n, 1).getValues() : null;
    // 課別範圍如「1-2」會被試算表自動轉成日期，說明文字改用畫面顯示值（只讀 G 欄）。
    var shownG = sheet.getRange(start, 7, n, 1).getDisplayValues();
    sheet.getRange(start, 1, n, 9).getValues().forEach(function (r, i) {
      r[11] = colL ? colL[i][0] : undefined;
      var time = pointQuizTime_(r[0]), seat = Number(r[2]), system = String(r[4]).replace(/[^a-z]/g, '');
      var total = Number(r[7]), score = Number(r[8]), delta = pointQuizDelta_(total, score, rules[seat]);
      if (!time || time < QUIZ_IMPORT_SINCE || String(r[1]).trim() !== '408' || !Number.isInteger(seat) || !system || !delta) return;
      if (time >= QUIZ_NEW_RULE_SINCE && !pointQuizEnoughNew_(r[11], total)) return;
      var scope = String(shownG[i][0]).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 30);
      // 閱讀認證（測驗平台 BookApi.gs，2026-12-11）：每本書只給一次 → 編號用書號＋座號、不含時間。
      // 結尾 s<座號> 不是純數字，不會被 /^quiz408_[a-z]+_(\d+)_\d+$/（舊抽獎券規則反推交卷時間）誤認。
      var bookIsbn = system === 'book' ? (/^(\d{10,13})\b/.exec(scope) || [])[1] : '';
      if (system === 'book' && !bookIsbn) return;
      if (bookIsbn) scope = scope.replace(/^\d{10,13}\s*/, '').slice(0, 20);
      out.push({id:bookIsbn ? 'quiz408_book_' + bookIsbn + '_s' + seat : 'quiz408_' + system + '_' + time.getTime() + '_' + seat, seat:seat, delta:delta,
        label:('測驗加點：' + (QUIZ_SYSTEM_LABELS[system] || system) + (scope ? ' ' + scope : '') + ' ' + Math.round(score) + '分').slice(0, 80),
        // 走到這裡 delta 一定 > 0：QUIZ_TICKET_ANY_SINCE 之後有加點就有券
        ticket: time >= QUIZ_TICKET_RULE_SINCE && (time >= QUIZ_TICKET_ANY_SINCE || pointQuizTicket_(total, score, rules[seat], ticketBonus))});
    });
  });
  return out;
}
function pointImportQuiz_(sheet, data, awards) {
  var done = {}, batch = [];
  data.manifests.forEach(function (m) { done[m.request.id] = true; });
  awards.forEach(function (a) {
    var ticketId = a.id.replace(/^quiz408_/, 'quizticket408_');
    if (done[a.id] && (!a.ticket || done[ticketId])) return;
    var target;
    try { target = pointSeat_(a.seat); } catch (err) { return; }
    if (!done[a.id]) {
      batch.push({request:{id:a.id,type:'score',seats:[target],itemId:'quiz_award',label:a.label,delta:a.delta}, device:'quiz408'});
      done[a.id] = true;
    }
    // 達抽獎券門檻：另寫一筆 0 分的 ticket:1（與老師發券同一種事件，券數推導不用另寫）
    if (a.ticket && !done[ticketId]) {
      batch.push({request:{id:ticketId,type:'score',seats:[target],itemId:'ticket:1',label:('測驗抽獎券：' + a.label.replace(/^測驗加點：/, '')).slice(0, 80),delta:0}, device:'quiz408'});
      done[ticketId] = true;
    }
  });
  pointCommitManyLocked_(sheet, data, batch);
}
// 名單編號 scaffold408_<單元>_<關卡>_s<座號>，與中心 server/points-export.js 一致；不可改，否則會重複加點。
function pointScaffoldAwards_() {
  var token = typeof SCAFFOLD_POINTS_TOKEN === 'string' ? SCAFFOLD_POINTS_TOKEN : '';
  if (!token) return [];
  var res = UrlFetchApp.fetch(SCAFFOLD_POINTS_URL, {headers:{Authorization:'Bearer ' + token}, muteHttpExceptions:true, followRedirects:false});
  if (res.getResponseCode() !== 200) throw new Error('HTTP ' + res.getResponseCode());
  var body = JSON.parse(res.getContentText()), out = [];
  if (!body || body.class_code !== '408' || !Array.isArray(body.completions)) throw new Error('名單格式不正確');
  body.completions.forEach(function (c) {
    if (!c || typeof c.id !== 'string' || !/^scaffold408_[A-Za-z0-9-]+_[A-Za-z0-9-]+_s\d{1,2}$/.test(c.id) || !Number.isInteger(c.seat)) return;
    if (c.id.slice(-('_s' + c.seat).length) !== '_s' + c.seat) return;
    var time = new Date(c.completed_at);
    if (isNaN(time.getTime()) || time < SCAFFOLD_IMPORT_SINCE) return;
    var unit = Number.isInteger(c.unit_no) ? '第' + c.unit_no + '單元 ' : '';
    var stage = String(c.stage_name || '').replace(/[\u0000-\u001f]/g, '').slice(0, 10);
    var name = String(c.label || '').replace(/[\u0000-\u001f]/g, '').slice(0, 30);
    out.push({id:c.id, seat:c.seat, label:('關卡完成：' + unit + stage + (name ? ' ' + name : '')).slice(0, 80)});
  });
  return out;
}
// 中心連不上（如網路中斷）不影響集點同步；最多每 20 秒檢查一次，已匯入的編號靠 _manifest 去重。
function pointImportScaffold_(sheet, data, awards) {
  var done = {}, batch = [];
  data.manifests.forEach(function (m) { done[m.request.id] = true; });
  awards.forEach(function (a) {
    if (done[a.id]) return;
    var target;
    try { target = pointSeat_(a.seat); } catch (err) { return; }
    batch.push({request:{id:a.id,type:'score',seats:[target],itemId:'scaffold_stage',label:a.label,delta:1}, device:'scaffold408'});
    done[a.id] = true;
  });
  pointCommitManyLocked_(sheet, data, batch);
}
// 四則計算過關名單。編號 u8stage408_<活動>_g<關>_s<座號>，與中心 center/server/server.js 一致；不可改，否則會重複加點。
// 回傳 {stages:[{id,seat,activity,stage,award}], excluded:[...]}；award=false 表示只算完成資格、不加點（上線前或老師排除）。
function pointU8Awards_() {
  var token = typeof U08_POINTS_TOKEN === 'string' ? U08_POINTS_TOKEN : '';
  if (!token) return {stages:[], excluded:[]};
  var res = UrlFetchApp.fetch(U08_POINTS_URL, {headers:{Authorization:'Bearer ' + token}, muteHttpExceptions:true, followRedirects:false});
  if (res.getResponseCode() !== 200) throw new Error('HTTP ' + res.getResponseCode());
  var body = JSON.parse(res.getContentText());
  if (!body || body.class_code !== '408' || !Array.isArray(body.completions)) throw new Error('名單格式不正確');
  // 名冊沒有的座號直接略過（否則快讀會一直以為還有待寫的資料）
  var inRoster = function (seat) { try { pointSeat_(seat); return true; } catch (err) { return false; } };
  var ok = function (c) { return c && Number.isInteger(c.seat) && inRoster(c.seat) && U08_ACTIVITY_LABELS.hasOwnProperty(c.activity) && Number.isInteger(c.stage) && c.stage >= 1 && c.stage <= 3; };
  var key = function (c) { return 'u8stage408_' + c.activity + '_g' + c.stage + '_s' + c.seat; };
  var excluded = {};
  (Array.isArray(body.excluded_completions) ? body.excluded_completions : []).forEach(function (c) { if (ok(c)) excluded[key(c)] = {seat:c.seat, activity:c.activity, stage:c.stage}; });
  var stages = [], seen = {};
  body.completions.forEach(function (c) {
    if (!ok(c) || c.id !== key(c) || seen[c.id]) return;
    var time = new Date(c.completed_at);
    if (isNaN(time.getTime())) return;
    seen[c.id] = true;
    stages.push({id:c.id, seat:c.seat, activity:c.activity, stage:c.stage, award:!excluded[c.id] && time >= U08_IMPORT_SINCE});
  });
  return {stages:stages, excluded:Object.keys(excluded).map(function (k) { return excluded[k]; })};
}
// 算出還要寫哪些事件（done＝已入帳的批次編號）。點數先寫，同一活動三關都有完成資格、且至少一關是正式加點過關才發券。
function pointU8Plan_(u8, done) {
  var out = [], qualify = {}, formal = {};
  var actKey = function (c) { return c.activity + '_s' + c.seat; };
  (u8.excluded || []).forEach(function (c) { qualify[actKey(c) + '_' + c.stage] = true; });
  (u8.stages || []).forEach(function (c) {
    qualify[actKey(c) + '_' + c.stage] = true;
    if (!c.award) return;
    formal[actKey(c)] = {seat:c.seat, activity:c.activity};
    if (!done[c.id]) out.push({id:c.id, seat:c.seat, itemId:'u8_stage', delta:1, label:'四則計算｜' + U08_ACTIVITY_LABELS[c.activity] + ' 第 ' + c.stage + ' 關'});
  });
  Object.keys(formal).forEach(function (k) {
    var f = formal[k], ticketId = 'u8ticket408_' + f.activity + '_s' + f.seat;
    if (done[ticketId] || !qualify[k + '_1'] || !qualify[k + '_2'] || !qualify[k + '_3']) return;
    out.push({id:ticketId, seat:f.seat, itemId:'ticket:1', delta:0, label:'四則計算｜' + U08_ACTIVITY_LABELS[f.activity] + ' 三關全過'});
  });
  return out;
}
// 中心連不上不影響集點同步；最多每 20 秒檢查一次，已匯入的編號靠 _manifest 去重（老師復原也不會再發）。
function pointImportU8_(sheet, data, u8) {
  var done = {};
  data.manifests.forEach(function (m) { done[m.request.id] = true; });
  var batch = [];
  pointU8Plan_(u8, done).forEach(function (a) {
    var target;
    try { target = pointSeat_(a.seat); } catch (err) { return; }
    batch.push({request:{id:a.id,type:'score',seats:[target],itemId:a.itemId,label:a.label,delta:a.delta}, device:'u8408'});
  });
  pointCommitManyLocked_(sheet, data, batch);
}
// 讀拍賣表失敗不影響集點同步；最多每 20 秒檢查一次，已匯入的編號靠 _manifest 去重。
function pointImportAuction_(sheet, data, wins) {
  var done = {}, batch = [];
  data.manifests.forEach(function (m) { done[m.request.id] = true; });
  wins.forEach(function (w) {
    if (done[w.id]) return;
    var target;
    try { target = pointSeat_(w.seat); } catch (err) { return; }
    batch.push({request:{id:w.id,type:'score',seats:[target],itemId:'auction_win',label:'拍賣得標：' + w.item,delta:-w.amount}, device:'auction408'});
    done[w.id] = true;
  });
  pointCommitManyLocked_(sheet, data, batch);
}
function pointValidateSettings_(settings) {
  if (!settings || typeof settings !== 'object' || !Array.isArray(settings.items) || !settings.items.length || settings.items.length > 40 || !Array.isArray(settings.groups) || settings.groups.length > 16 || !settings.avatars || Array.isArray(settings.avatars) || typeof settings.avatars !== 'object' || typeof settings.muted !== 'boolean') pointError_('集點設定格式不正確');
  var sound = typeof settings.sound === 'undefined' ? 'chime' : settings.sound;
  if (['chime','dingdong','levelup','sparkle'].indexOf(sound) < 0) pointError_('音效設定不正確');
  var avatarCost = typeof settings.avatarCost === 'undefined' ? 5 : settings.avatarCost;
  if (!Number.isInteger(avatarCost) || avatarCost < 1 || avatarCost > 100) pointError_('換角色扣點須為 1～100 的整數');
  var openSeries = typeof settings.openSeries === 'undefined' ? POINT_DEFAULT_OPEN_SERIES.slice() : settings.openSeries;
  if (!Array.isArray(openSeries) || openSeries.length > POINT_AVATAR_SERIES.length) pointError_('開放系列格式不正確');
  var seriesSeen = {};
  openSeries.forEach(function (id) {
    if (typeof id !== 'string' || seriesSeen[id] || !POINT_AVATAR_SERIES.some(function (x) { return x.id === id; })) pointError_('開放系列不正確');
    seriesSeen[id] = true;
  });
  var ids = {}, positive = false, negative = false;
  var items = settings.items.map(function (item) {
    if (!item) pointError_('項目格式不正確');
    var id = pointId_(item.id), delta = pointDelta_(item.delta);
    if (id === 'draw' || /^(avatar|equip|ticket|ticketoff|draw):/.test(id)) pointError_('項目編號為保留字');
    if (ids[id]) pointError_('項目編號重複'); ids[id] = true;
    if (delta > 0) positive = true; else negative = true;
    return {id:id,label:pointText_(item.label,80,'項目名稱'),delta:delta};
  });
  if (!positive || !negative) pointError_('必須保留加點與扣點項目');
  var avatars = {};
  Object.keys(settings.avatars).forEach(function (key) {
    var seat = pointSeat_(Number(key)).seat, avatar = settings.avatars[key];
    if (String(seat) !== key || !Number.isInteger(avatar) || avatar < 0 || avatar >= pointAvatarCount_()) pointError_('角色格式不正確');
    avatars[key] = avatar;
  });
  var grouped = {}, groupIds = {};
  var groups = settings.groups.map(function (group) {
    if (!group || !Array.isArray(group.seats) || group.seats.length > POINT_ROSTER.length) pointError_('小組格式不正確');
    var id = pointId_(group.id);
    if (groupIds[id]) pointError_('小組編號重複'); groupIds[id] = true;
    var seats = group.seats.map(function (seat) {
      seat = pointSeat_(seat).seat;
      if (grouped[seat]) pointError_('學生不可重複分組'); grouped[seat] = true;
      return seat;
    }).sort(function (a,b) {return a-b;});
    return {id:id,name:pointText_(group.name,40,'組名'),seats:seats};
  });
  return {items:items,avatars:avatars,groups:groups,muted:settings.muted,sound:sound,avatarCost:avatarCost,openSeries:openSeries};
}
function savePointSettings(settings, revision) {
  var clean = pointValidateSettings_(settings);
  if (!Number.isSafeInteger(revision) || revision < 0) pointError_('設定修訂號不正確');
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var old = pointSettings_();
    if (old.revision !== revision) pointError_('集點設定修訂衝突，請重新整理後再儲存');
    var result = {settings:clean,revision:revision+1}, json = JSON.stringify(result);
    if (Utilities.newBlob(json).getBytes().length > 8000) pointError_('集點設定太大');
    PropertiesService.getDocumentProperties().setProperty(POINT_SETTINGS_KEY,json);
    return result;
  } finally { lock.releaseLock(); }
}
