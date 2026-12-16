// 匯入一次寫完（2026-12-16）比對測試：同一批測驗／關卡／四則／拍賣資料，
// 用改動前的 Points.gs（一筆一筆寫）與新版（一次寫完）各跑一次，集點表內容須逐格相同（時間欄除外），
// 並確認新版寫入次數大幅減少、讀測驗成績不讀 J 欄。
// 執行：node tests/points_import_batch_sim.js [舊版 Points.gs 路徑，預設取 git 6928c1a]
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const NEW = path.join(__dirname, '../gas/Points.gs');
// 舊版：commit 6928c1a（一筆一筆寫的最後版本）；也可用參數指定檔案
const OLD = process.argv[2] || (() => {
  const f = path.join(require('os').tmpdir(), 'points_gs_6928c1a.gs');
  fs.writeFileSync(f, require('child_process').execFileSync('git', ['show', '6928c1a:gas/Points.gs'], {cwd: path.join(__dirname, '..'), encoding: 'utf8'}));
  return f;
})();

const T0 = new Date('2026-12-14T13:59:00+08:00').getTime();
const t = s => new Date(T0 + s * 1000);
// 測驗成績：24 人交卷，J 欄放大段錯題文字；另有 3 筆未達標
function quizRows() {
  const out = [];
  for (let seat = 1; seat <= 24; seat++) {
    out.push([t(seat * 20), '408', String(seat).padStart(2, '0'), 'x', 'exam', '社會', '4-1', 20, seat % 2 ? 95 : 85,
      JSON.stringify(Array.from({length: 3}, () => ({id: 'Q', stem: '很長的題目'.repeat(30)}))), '[]', 20]);
  }
  out.push([t(900), '408', '25', 'x', 'exam', '社會', '4-1', 20, 50, '[]', '[]', 20]);
  out.push([t(901), '408', '26', 'x', 'exam', '社會', '4-1', 10, 100, '[]', '[]', 10]);
  out.push([t(902), '408', '27', 'x', 'exam', '社會', '4-1', 20, 100, '[]', '[]', 5]);
  return out;
}

function run(file) {
  const rows = [];
  let setCalls = 0, jReads = 0;
  const cache = {};
  const sheet = {
    getLastRow: () => rows.length, getLastColumn: () => Math.max(0, ...rows.map(r => r.length)),
    getRange: (r, c, nr = 1, nc = 1) => ({
      getValues: () => Array.from({length: nr}, (_, i) => Array.from({length: nc}, (_, j) => (rows[r + i - 1] || [])[c + j - 1] ?? '')),
      setValues: values => { setCalls++; values.forEach((v, i) => { rows[r + i - 1] = v.slice(); }); },
    }),
    setFrozenRows: () => {},
  };
  const book = {getSheetByName: () => sheet, insertSheet: () => sheet};
  const qrows = quizRows();
  const quizBook = () => ({getSheetByName: name => name !== '期末考成績單' ? null : {
    getLastRow: () => qrows.length + 1, getLastColumn: () => 12,
    getRange: (r, c, nr, nc) => {
      if (c <= 10 && c + nc - 1 >= 10) jReads++;
      const pick = () => qrows.slice(r - 2, r - 2 + nr).map(x => x.slice(c - 1, c - 1 + nc));
      return {getValues: pick, getDisplayValues: () => pick().map(x => x.map(v => v instanceof Date ? 'D' : String(v)))};
    }}});
  const auctionBook = () => ({getSheetByName: name => {
    const data = name === '名冊_408' ? [[3, '王'], [4, '劉']] : name === '得標紀錄_408' ? [[t(5), '栗子', '王', 7], [t(6), '餅乾', '劉', 4]] : null;
    return data && {getLastRow: () => data.length + 1, getRange: (r, c, nr, nc) => ({getValues: () => data.slice(r - 2, r - 2 + nr).map(x => x.slice(c - 1, c - 1 + nc))})};
  }});
  const ctx = vm.createContext({console: {log() {}, warn() {}}, Date, JSON, Object, Array, Number, String, Math, Error,
    AUCTION_SPREADSHEET_ID: 'A', QUIZ_SPREADSHEET_ID: 'Q', SCAFFOLD_POINTS_TOKEN: 'S', U08_POINTS_TOKEN: 'U',
    SpreadsheetApp: {getActiveSpreadsheet: () => book, openById: id => id === 'Q' ? quizBook() : id === 'A' ? auctionBook() : book, flush: () => {}},
    LockService: {getScriptLock: () => ({waitLock() {}, releaseLock() {}}), getDocumentLock: () => ({waitLock() {}, releaseLock() {}})},
    PropertiesService: {getDocumentProperties: () => ({getProperty: () => null, setProperty() {}})},
    Utilities: {newBlob: v => ({getBytes: () => Buffer.from(v)})},
    CacheService: {getScriptCache: () => ({get: k => cache[k] ?? null, put: (k, v) => { cache[k] = v; }})},
    UrlFetchApp: {fetch: url => {
      if (/order-of-ops/.test(url)) return {getResponseCode: () => 200, getContentText: () => JSON.stringify({class_code: '408', stages: [], excluded: []})};
      const completions = [5, 6, 8, 9].map(s => ({id: 'scaffold408_G4A-U07_SUB-01_s' + s, seat: s, unit_no: 7, stage_name: '第12關', label: '小數減法', completed_at: t(60).toISOString()}));
      return {getResponseCode: () => 200, getContentText: () => JSON.stringify({class_code: '408', completions})};
    }},
  });
  vm.runInContext(fs.readFileSync(file, 'utf8'), ctx);
  ctx.AUCTION_IMPORT_SINCE = new Date(T0 - 864e5);
  const before = setCalls;
  const bundle = ctx.getPointBundle();
  const writes = setCalls - before;
  // 再同步一次：不可重複寫入
  for (const k in cache) delete cache[k];
  const again = ctx.getPointBundle();
  return {rows, bundle, again, writes, jReads};
}

// 比對時拿掉時間（C 欄、manifest JSON 內的 time）
const norm = rows => rows.map(r => r.map((v, i) => i === 2 ? 'T' : (typeof v === 'string' ? v.replace(/"time":"[^"]+"/g, '"time":"T"') : v)));

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; console.log('PASS ' + m); };
const oldR = run(OLD), newR = run(NEW);
ok(newR.bundle.events.length > 0 && newR.bundle.events.length === oldR.bundle.events.length,
  '新舊版匯入的事件數相同（' + newR.bundle.events.length + ' 筆）');
// 新版先寫完全部批次紀錄（_manifest）再寫事件，列的排列不同；內容逐列相同、事件先後順序相同
const key = rows => norm(rows).map(r => JSON.stringify(r)).sort();
assert.deepStrictEqual(key(newR.rows), key(oldR.rows));
ok(true, '集點表內容逐列相同（時間欄除外），共 ' + newR.rows.length + ' 列');
const evOrder = rows => norm(rows).filter(r => r[8] !== '_manifest').map(r => r[0]);
assert.deepStrictEqual(evOrder(newR.rows), evOrder(oldR.rows));
ok(true, '事件先後順序與舊版相同');
const quiz = newR.bundle.events.filter(e => e.itemId === 'quiz_award').length, tk = newR.bundle.events.filter(e => e.itemId === 'ticket:1').length;
ok(quiz === 23 && tk === 23, '23 人加點、23 張抽獎券（座號 7 不在名冊，新舊版都略過）；未達標、未滿 20 題、新題不到一半的 3 筆沒加');
ok(newR.bundle.events.filter(e => e.itemId === 'scaffold_stage').length === 4 && newR.bundle.events.filter(e => e.itemId === 'auction_win').length === 2, '關卡 4 筆、拍賣 2 筆也照常匯入');
ok(newR.again.events.length === newR.bundle.events.length && oldR.again.events.length === oldR.bundle.events.length, '再同步一次不重複寫入');
ok(newR.writes <= 8 && oldR.writes >= 100, '寫入次數：舊版 ' + oldR.writes + ' 次 → 新版 ' + newR.writes + ' 次');
ok(newR.jReads === 0 && oldR.jReads > 0, '讀測驗成績不再讀 J 欄（舊版讀 ' + oldR.jReads + ' 次）');
console.log('\n' + n + ' 項通過');
