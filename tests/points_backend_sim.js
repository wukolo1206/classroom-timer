const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const file = path.join(__dirname, '../gas/Points.gs');
assert.ok(fs.existsSync(file), 'Points.gs backend is not implemented yet');
function env(documentLockUnavailable = false, activeSpreadsheetUnavailable = false, normalizeQuotes = false, u8Token = 'U08_TEST_TOKEN') {
  const rows = [], props = {}, touched = [], opened = [], cache = {}, auction = {sheets:null, fail:false}, quiz = {sheets:null, fail:false}, scaffold = {status:200, body:null, fail:false, calls:[]}, u8 = {status:200, body:null, fail:false, calls:[]};
  let failAt = 0, writes = 0, locked = false, eventBlocks = 0, flushes = 0, flushFail = false;
  const lockTrace=[];
  function acquire() {assert.ok(!locked); locked=true; lockTrace.push('acquire');}
  function release() {assert.ok(locked); lockTrace.push('release'); locked=false;}
  const sheet = { getLastRow: () => rows.length, getLastColumn: () => Math.max(0, ...rows.map(r => r.length)),
    getRange: (r, c, nr = 1, nc = 1) => ({ getValues: () => Array.from({length:nr}, (_, i) => Array.from({length:nc}, (_, j) => (rows[r+i-1] || [])[c+j-1] ?? '')),
      setValues: values => { if (r > 1 && values[0][8] !== '_manifest') eventBlocks++; for (let i=0;i<values.length;i++) { rows[r+i-1] = values[i].map(v=>normalizeQuotes && typeof v==='string' && v.startsWith("'") ? v.slice(1) : v); writes++; if (failAt && writes === failAt) throw Error('simulated write/response loss'); } } }),
    setFrozenRows: () => {} };
  const spreadsheet={getSheetByName: name => { touched.push(name); return rows.length ? sheet : null; }, insertSheet: name => {touched.push(name); return sheet;}};
  // 外部試算表 ID 正式值在不進版控的 gas/Private.gs；模擬用固定假 ID
  const ctx = vm.createContext({console, Date, JSON, Object, Array, Number, String, Math, Error, AUCTION_SPREADSHEET_ID: 'AUCTION_TEST_ID', QUIZ_SPREADSHEET_ID: 'QUIZ_TEST_ID',
    SpreadsheetApp: { getActiveSpreadsheet: () => activeSpreadsheetUnavailable ? null : spreadsheet, openById: id => {if (id === ctx.AUCTION_SPREADSHEET_ID) return auctionBook(); if (id === ctx.QUIZ_SPREADSHEET_ID) return quizBook(); opened.push(id); return spreadsheet;}, flush: () => {assert.ok(locked,'flush must execute under held lock'); lockTrace.push('flush'); flushes++; if(flushFail) throw Error('simulated flush failure');}},
    LockService: {getDocumentLock: () => documentLockUnavailable ? null : ({waitLock: acquire, releaseLock: release}), getScriptLock: () => ({waitLock: acquire, releaseLock: release})},
    PropertiesService: {getDocumentProperties: () => ({getProperty: k => props[k] ?? null, setProperty: (k,v) => {props[k]=v;}})},
    Utilities: {newBlob: value => ({getBytes: () => Buffer.from(value)})},
    SCAFFOLD_POINTS_TOKEN: 'SCAFFOLD_TEST_TOKEN', U08_POINTS_TOKEN: u8Token,
    UrlFetchApp: {fetch: (url, opt) => { if (/\/order-of-ops\//.test(url)) { u8.calls.push([url, opt.headers.Authorization]); if (u8.fail) throw Error('simulated u8 outage');
        return {getResponseCode: () => u8.status, getContentText: () => JSON.stringify(u8.body || {class_code:'408', completions:[]})}; }
      scaffold.calls.push([url, opt.headers.Authorization]); if (scaffold.fail) throw Error('simulated center outage');
      return {getResponseCode: () => scaffold.status, getContentText: () => JSON.stringify(scaffold.body || {class_code:'408', completions:[]})}; }},
    CacheService: {getScriptCache: () => ({get: k => cache[k] ?? null, put: (k,v) => {cache[k]=v;}})}
  });
  function auctionBook() {
    if (auction.fail) throw Error('simulated auction outage');
    const table = rows => ({getLastRow: () => rows.length + 1, getRange: (r, c, nr, nc) => ({getValues: () => rows.slice(r-2, r-2+nr).map(x => x.slice(c-1, c-1+nc))})});
    return {getSheetByName: name => auction.sheets && auction.sheets[name] ? table(auction.sheets[name]) : null};
  }
  function quizBook() {
    if (quiz.fail) throw Error('simulated quiz outage');
    const pick = (rows, r, c, nr, nc) => rows.slice(r-2, r-2+nr).map(x => x.slice(c-1, c-1+nc));
    const shown = v => v instanceof Date ? (v.getMonth()+1)+'-'+v.getDate() : String(v);
    const table = rows => ({getLastRow: () => rows.length + 1, getLastColumn: () => Math.max(1, ...rows.map(r => r.length)), getRange: (r, c, nr, nc) => ({getValues: () => pick(rows, r, c, nr, nc), getDisplayValues: () => pick(rows, r, c, nr, nc).map(x => x.map(shown))})});
    return {getSheetByName: name => quiz.sheets && quiz.sheets[name] ? table(quiz.sheets[name]) : null};
  }
  vm.runInContext(fs.readFileSync(file, 'utf8'), ctx);
  return {ctx, rows, props, touched, opened, lockTrace, auction, quiz, scaffold, u8, clearCache: () => {for (const k in cache) delete cache[k];}, flushes: () => flushes, failFlush: value => {flushFail=value;}, eventBlocks: () => eventBlocks, fail: n => {writes=0; failAt=n;}};
}
function score(id, delta=1, seats=[1,2], device='A') {return {id,type:'score',seats:seats.map(seat => ({seat,name:seat===1?'游濬謙':'李晨睿'})),itemId:'focus',label:'認真上課',delta,device};}
function total(bundle, seat) {return bundle.events.filter(e=>e.seat===seat).reduce((n,e)=>n+e.delta,0);}
let count=0;
function test(name, fn) {fn(); count++; console.log('PASS '+name);}

function balance(id='import-dojo', totals={1:46,2:26}) {
  return {id,type:'balance',seats:score('x').seats,totals,device:'A'};
}
test('balance sets absolute totals from existing awards and keeps all history', () => {
  const e=env(); e.ctx.commitPointBatch(score('before',3));
  const before=JSON.stringify(e.rows);
  const out=e.ctx.commitPointBatch(balance());
  assert.equal(total(out,1),46); assert.equal(total(out,2),26);
  assert.equal(out.events.length,4);
  assert.ok(out.events.slice(2).every(x=>x.type==='balance'&&x.itemId==='balance'&&x.label==='點數設定'));
  assert.equal(JSON.stringify(e.rows.slice(0,4)),before);
  assert.ok(e.rows.every(r=>r.length===11));
  assert.ok(e.touched.every(x=>x==='班級集點紀錄'));
  assert.throws(()=>e.ctx.commitPointBatch({type:'undo',originalBatchId:'import-dojo',device:'A'}),/復原/);
});
test('balance retry preserves subsequent scores and rejects changed targets', () => {
  const e=env(), b=balance(); e.ctx.commitPointBatch(b);
  e.ctx.commitPointBatch(score('after',2));
  const out=e.ctx.commitPointBatch({...b,seats:b.seats.slice().reverse(),totals:{2:26,1:46}});
  assert.equal(total(out,1),48); assert.equal(total(out,2),28);
  assert.equal(out.events.length,4);
  assert.throws(()=>e.ctx.commitPointBatch(balance('import-dojo',{1:47,2:26})),/衝突/);
});
test('partial balance recovers before another device awards points', () => {
  const e=env(); e.ctx.commitPointBatch(score('before',3)); e.fail(2);
  assert.throws(()=>e.ctx.commitPointBatch(balance()),/simulated/); e.fail(0);
  let out=e.ctx.commitPointBatch(score('after',2,[1],'B'));
  assert.equal(total(out,1),48); assert.equal(total(out,2),26);
  out=e.ctx.commitPointBatch(balance());
  assert.equal(total(out,1),48); assert.equal(out.events.filter(x=>x.type==='balance').length,2);
});
test('balance includes immutable zero marker and validates matching bounded integer totals', () => {
  const e=env(); e.ctx.commitPointBatch(score('before',46,[1]));
  const b=balance('zero-delta');
  const out=e.ctx.commitPointBatch(b);
  assert.equal(out.events.find(x=>x.type==='balance'&&x.seat===1).delta,0);
  e.ctx.commitPointBatch(score('after',1,[1]));
  assert.equal(total(e.ctx.commitPointBatch(b),1),47);
  [null,[],{1:46},{1:46,2:26,3:0},{1:46.5,2:26},{1:'46',2:26},{1:1000001,2:26},{1:46,2:NaN}].forEach(totals=>assert.throws(()=>e.ctx.commitPointBatch(balance('bad',totals)),/總分/));
  const negative=e.ctx.commitPointBatch(balance('negative',{1:-1000000,2:1000000}));
  assert.equal(total(negative,1),-1000000); assert.equal(total(negative,2),1000000);
});
test('sound defaults for legacy saves and allows four choices with CAS', () => {
  const e=env(); let b=e.ctx.getPointBundle(); assert.equal(b.settings.sound,'chime');
  const settings=JSON.parse(JSON.stringify(b.settings)); delete settings.sound;
  settings.avatars['1']=23; settings.groups=[{id:'g1',name:'一組',seats:[1,2]}];
  let out=e.ctx.savePointSettings(settings,0); assert.equal(out.settings.sound,'chime');
  ['chime','dingdong','levelup','sparkle'].forEach(sound=>{
    const previous=out; out=e.ctx.savePointSettings({...out.settings,sound},out.revision);
    assert.equal(out.settings.sound,sound); assert.deepEqual(out.settings.items,settings.items);
    assert.equal(out.settings.avatars['1'],23); assert.deepEqual(out.settings.groups,settings.groups);
    assert.throws(()=>e.ctx.savePointSettings({...previous.settings,sound},previous.revision),/衝突/);
  });
  ['unknown','',null,1].forEach(sound=>assert.throws(()=>e.ctx.savePointSettings({...out.settings,sound},out.revision),/音效/));
});
test('reading legacy settings does not rewrite the stored property', () => {
  const e=env(), settings=JSON.parse(JSON.stringify(e.ctx.getPointBundle().settings)); delete settings.sound;
  const raw=JSON.stringify({settings,revision:8}); e.props.pointSettings=raw;
  assert.equal(e.ctx.getPointBundle().revision,8);
  assert.equal(e.props.pointSettings,raw);
});

test('avatar settings allow index 73 (park series) and reject 74', () => {
  const e=env(), settings=JSON.parse(JSON.stringify(e.ctx.getPointBundle().settings));
  settings.avatars['1']=73;
  assert.equal(e.ctx.savePointSettings(settings,0).settings.avatars['1'],73);
  settings.avatars['1']=74;
  assert.throws(()=>e.ctx.savePointSettings(settings,1),/角色/);
});

test('auction charges 120 once, rejects positive or fractional amount, undo restores', () => {
  const e=env(), b={...score('auction120',-120,[1]),itemId:'auction',label:'拍賣扣點'};
  let out=e.ctx.commitPointBatch(b);assert.equal(total(out,1),-120);
  out=e.ctx.commitPointBatch(b);assert.equal(total(out,1),-120);
  assert.throws(()=>e.ctx.commitPointBatch({...b,id:'bad1',delta:120}));
  assert.throws(()=>e.ctx.commitPointBatch({...b,id:'bad2',delta:-1.2}));
  out=e.ctx.commitPointBatch({type:'undo',originalBatchId:b.id,device:'A'});assert.equal(total(out,1),0);
});
test('sheet RPCs flush while held before release, including partial exceptions', () => {
  const e=env(); e.ctx.getPointBundle();
  assert.deepEqual(e.lockTrace,['acquire','flush','release']);
  e.lockTrace.length=0; e.fail(2);
  assert.throws(()=>e.ctx.commitPointBatch(score('flush-partial')),/simulated/);
  assert.deepEqual(e.lockTrace,['acquire','flush','release']);
  e.fail(0); e.lockTrace.length=0;
  e.ctx.commitPointBatch(score('flush-partial'));
  assert.deepEqual(e.lockTrace,['acquire','flush','release']);
  e.failFlush(true); e.lockTrace.length=0;
  assert.throws(()=>e.ctx.commitPointBatch(score('flush-partial')),/flush failure/);
  assert.deepEqual(e.lockTrace,['acquire','flush','release']);
  e.failFlush(false); assert.equal(e.ctx.getPointBundle().events.length,2);
});
test('literal quotes and zero width prefixes survive Sheets quote normalization', () => {
  const e=env(false,false,true);
  const labels=["'=1+1","'plain","''",'\u200B=1+1','\u200B\u200Bplain','=1+1','  +2','@client','-1'];
  labels.forEach((label,i)=>{
    const b={...score('quoted'+i,1,[1]),label};
    const expected=label.trim(); // The public API intentionally normalizes surrounding whitespace.
    assert.equal(e.ctx.commitPointBatch(b).events[i].label,expected);
    assert.equal(e.ctx.getPointBundle().events[i].label,expected);
    assert.equal(e.ctx.commitPointBatch(b).events[i].label,expected);
    assert.equal(e.ctx.pointUnescape_(e.ctx.pointEscape_(label)),label);
  });
  assert.equal(e.ctx.getPointBundle().events.length,labels.length);
});
test('webapp works when document lock is unavailable', () => {
  const e=env(true);
  assert.equal(e.ctx.getPointBundle().revision,0);
  assert.equal(e.ctx.commitPointBatch(score('webapp')).events.length,2);
  const s=e.ctx.getPointBundle().settings;
  assert.equal(e.ctx.savePointSettings(s,0).revision,1);
});
test('whole roster score writes one event block', () => {
  const e=env(); const seats=Array.from(e.ctx.POINT_ROSTER, r=>({seat:r[0],name:r[1]}));
  assert.equal(e.ctx.commitPointBatch({...score('all'),seats}).events.length,31);
  assert.equal(e.eventBlocks(),1);
});
test('webapp opens existing bound spreadsheet when active spreadsheet is null', () => {
  const e=env(true,true);
  assert.equal(e.ctx.commitPointBatch(score('bound')).events.length,2);
  assert.ok(e.opened.length);
  const boundId=JSON.parse(fs.readFileSync(path.join(__dirname,'../gas/.clasp.json'),'utf8')).parentId;
  assert.ok(e.opened.every(id=>id===boundId));
  assert.ok(e.touched.every(name=>name==='班級集點紀錄'));
});
test('score, negative totals, duplicate response, same ID conflict, only new sheet', () => {
  const e=env(), b=score('s1',-3); let out=e.ctx.commitPointBatch(b);
  assert.equal(out.events.length,2); assert.equal(total(out,1),-3);
  out=e.ctx.commitPointBatch(b); assert.equal(out.events.length,2);
  assert.throws(()=>e.ctx.commitPointBatch(score('s1',2)),/衝突/);
  assert.ok(e.touched.every(n=>n==='班級集點紀錄'));
});
test('partial write retry fills missing and durable manifest rejects changed seats', () => {
  const e=env(); e.ctx.getPointBundle(); e.fail(2);
  assert.throws(()=>e.ctx.commitPointBatch(score('partial')),/simulated/);
  e.fail(0); assert.throws(()=>e.ctx.commitPointBatch(score('partial',1,[1])),/衝突/);
  assert.equal(e.ctx.commitPointBatch(score('partial')).events.length,2);
});
test('two device interleaving and double undo canonical server reversal', () => {
  const e=env(); e.ctx.commitPointBatch(score('a',3)); e.ctx.commitPointBatch(score('b',-1,[1],'B'));
  const undo={id:'client-undo',type:'undo',originalBatchId:'a',device:'A'};
  let out=e.ctx.commitPointBatch(undo); assert.equal(total(out,1),-1); assert.equal(total(out,2),0);
  out=e.ctx.commitPointBatch({...undo,id:'different',device:'B'}); assert.equal(out.events.length,5);
  assert.ok(out.events.filter(x=>x.type==='undo').every(x=>x.batchId==='undo:a'));
});
test('response lost after complete batch does not double apply on repeat', () => {
  const e=env(); e.ctx.getPointBundle(); e.fail(3);
  assert.throws(()=>e.ctx.commitPointBatch(score('lost',5)),/simulated/);
  e.fail(0); const out=e.ctx.commitPointBatch(score('lost',5));
  assert.equal(out.events.length,2); assert.equal(total(out,1),5);
});
test('reset repeat after new score does not remove new points', () => {
  const e=env(); e.ctx.commitPointBatch(score('a',4));
  const reset={id:'r1',type:'reset',seats:score('x').seats,device:'A'};
  let out=e.ctx.commitPointBatch(reset); assert.equal(total(out,1),0);
  e.ctx.commitPointBatch(score('b',2)); out=e.ctx.commitPointBatch(reset); assert.equal(total(out,1),2);
});
test('partial reset recovers before another device scores', () => {
  const e=env(); e.ctx.commitPointBatch(score('a',4)); e.fail(2);
  const reset={id:'r1',type:'reset',seats:score('x').seats,device:'A'};
  assert.throws(()=>e.ctx.commitPointBatch(reset)); e.fail(0);
  let out=e.ctx.commitPointBatch(score('b',2,[1],'B')); assert.equal(total(out,1),2); assert.equal(total(out,2),0);
  out=e.ctx.commitPointBatch(reset); assert.equal(total(out,1),2);
});
test('header refusal preserves existing data', () => {
  const e=env(); e.rows.push(['unrelated']); const before=JSON.stringify(e.rows);
  assert.throws(()=>e.ctx.commitPointBatch(score('a')), /表頭/); assert.equal(JSON.stringify(e.rows),before);
});
test('malformed inputs reject without events', () => {
  const e=env();
  [null,score('x',0),score('x',101),score('x',1.5),score('undo:bad'),{...score('x'),type:'bad'},score('x',1,[7]),{...score('x'),seats:[{seat:1,name:'wrong'}]},score('x',1,[1,1])].forEach(b=>assert.throws(()=>e.ctx.commitPointBatch(b)));
  assert.equal(e.ctx.getPointBundle().events.length,0);
  assert.throws(()=>e.ctx.commitPointBatch({id:'u',type:'undo',originalBatchId:'unknown',device:'A'}));
});
test('settings default, CAS, both signs, avatars, groups and bounded size', () => {
  const e=env(), b=e.ctx.getPointBundle(); assert.equal(b.revision,0);
  const s={items:[{id:'plus',label:'認真',delta:1},{id:'minus',label:'秩序',delta:-1}],avatars:{1:7},groups:[{id:'g1',name:'一組',seats:[1,2]}],muted:false};
  assert.equal(e.ctx.savePointSettings(s,0).revision,1);
  assert.throws(()=>e.ctx.savePointSettings(s,0),/衝突/);
  [{...s,items:[s.items[0]]},{...s,avatars:{1:74}},{...s,groups:[...s.groups,{id:'g2',name:'二組',seats:[1]}]},{...s,muted:'yes'}].forEach(x=>assert.throws(()=>e.ctx.savePointSettings(x,1)));
  assert.equal(e.ctx.getPointBundle().revision,1);
});
test('formula text is escaped in sheet and round trips', () => {
  const e=env(); const b={...score('safe',1,[1]),label:'=1+1',device:'@client'}; const out=e.ctx.commitPointBatch(b);
  assert.equal(out.events[0].label,'=1+1'); assert.equal(out.events[0].device,'@client');
  assert.ok(e.rows.slice(1).every(r=>r.every(v=>typeof v!=='string'||!/^\s*[=+@-]/.test(v))));
});
test('zero total reset records immutable zero marker and retry survives later scoring', () => {
  const e=env(), reset={id:'zero',type:'reset',seats:score('x',1,[1]).seats,device:'A'};
  assert.equal(e.ctx.commitPointBatch(reset).events[0].delta,0);
  e.ctx.commitPointBatch(score('later',1,[1]));
  assert.equal(total(e.ctx.commitPointBatch(reset),1),1);
});
test('settings byte budget refuses oversized Chinese data without replacing config', () => {
  const e=env(); const s={items:Array.from({length:40},(_,i)=>({id:'i'+i,label:'課'.repeat(80),delta:i%2?1:-1})),avatars:{},groups:[],muted:false};
  assert.throws(()=>e.ctx.savePointSettings(s,0),/太大/); assert.equal(e.ctx.getPointBundle().revision,0);
});
test('server roster exactly matches authoritative index.html seatRoster', () => {
  const e=env(), code=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
  const list=code.match(/var seatRoster = (\{[\s\S]*?\});/)[1];
  const roster=vm.runInNewContext('('+list+')');
  const expected=Object.keys(roster).map(seat=>[Number(seat),roster[seat][0]]).sort((a,b)=>a[0]-b[0]);
  assert.equal(JSON.stringify(e.ctx.POINT_ROSTER),JSON.stringify(expected));
});
test('paid avatar change is retired: new avatar: events are refused', () => {
  const e=env(), buy=(id,idx)=>({id,type:'score',seats:score('x',1,[1]).seats,itemId:'avatar:'+idx,label:'任意',delta:-5,device:'A'});
  e.ctx.commitPointBatch(score('earn',9,[1]));
  assert.throws(()=>e.ctx.commitPointBatch(buy('a1',3)),/換角色已改為抽頭貼/);
  assert.equal(total(e.ctx.getPointBundle(),1),9,'points untouched');
});
const draw=(id,seat=1)=>({id,type:'score',seats:score('x',1,[seat]).seats,itemId:'draw',label:'x',delta:0,device:'A'});
const grant=(id,n,seats=[1])=>({id,type:'score',seats:score('x',1,seats).seats,itemId:'ticket:'+n,label:'x',delta:0,device:'A'});
const equip=(id,idx,seat=1)=>({id,type:'score',seats:score('x',1,[seat]).seats,itemId:'equip:'+idx,label:'x',delta:0,device:'A'});
const collection=(e,seat=1)=>{const b=e.ctx.getPointBundle();return e.ctx.pointCollection_(b.events,b.settings,seat);};
test('draw needs a ticket, picks server-side from the open series, costs no points, retry is idempotent', () => {
  const e=env();
  assert.throws(()=>e.ctx.commitPointBatch(draw('d0')),/沒有抽獎券/);
  e.ctx.commitPointBatch(grant('g1',2));
  assert.equal(collection(e).tickets,2);
  let out=e.ctx.commitPointBatch(draw('d1'));
  const ev=out.events.find(x=>x.batchId==='d1');
  assert.match(ev.itemId,/^draw:(2[4-9]|3\d|4\d)$/,'default open series is snack+festival 24-49'); assert.equal(ev.delta,0);
  assert.equal(total(out,1),0);
  const again=e.ctx.commitPointBatch(draw('d1'));
  assert.equal(again.events.filter(x=>x.batchId==='d1').length,1,'retry does not draw again');
  assert.equal(again.events.find(x=>x.batchId==='d1').itemId,ev.itemId);
  assert.equal(collection(e).tickets,1);
  assert.equal(collection(e).owned[Number(ev.itemId.slice(5))],true);
  e.ctx.commitPointBatch(draw('d2')); assert.equal(collection(e).tickets,0);
  assert.throws(()=>e.ctx.commitPointBatch(draw('d3')),/沒有抽獎券/);
  assert.throws(()=>e.ctx.commitPointBatch({...draw('d4'),delta:1}),/分值須為 0/);
  assert.throws(()=>e.ctx.commitPointBatch({...draw('d5'),seats:score('x',1,[1,2]).seats}),/一位學生/);
});
test('undoing a draw returns the ticket and removes the avatar; equip needs ownership and is free', () => {
  const e=env();
  e.ctx.commitPointBatch(grant('g1',1));
  const drawn=Number(e.ctx.commitPointBatch(draw('d1')).events.find(x=>x.batchId==='d1').itemId.slice(5));
  assert.throws(()=>e.ctx.commitPointBatch(equip('q0',5)),/尚未擁有/);
  e.ctx.commitPointBatch(equip('q1',drawn)); assert.equal(collection(e).current,drawn);
  e.ctx.commitPointBatch(equip('q2',1)); assert.equal(collection(e).current,1,'switching back to the starting avatar is free');
  e.ctx.commitPointBatch(equip('q3',drawn));
  const out=e.ctx.commitPointBatch({type:'undo',originalBatchId:'d1',device:'A'});
  assert.equal(collection(e).tickets,1); assert.equal(!!collection(e).owned[drawn],false);
  assert.equal(collection(e).current,1,'current falls back when its avatar is no longer owned');
  assert.equal(total(out,1),0);
});
test('teacher can take back a mistaken ticket; cannot take more than held; undo restores it', () => {
  const e=env();
  const off=(id,n,seats=[1])=>({...grant(id,n,seats),itemId:'ticketoff:'+n});
  assert.throws(()=>e.ctx.commitPointBatch(off('o0',1)),/抽獎券不足/);
  e.ctx.commitPointBatch(grant('g1',2,[1,2]));
  e.ctx.commitPointBatch(off('o1',1,[1]));
  assert.equal(collection(e,1).tickets,1); assert.equal(collection(e,2).tickets,2);
  assert.throws(()=>e.ctx.commitPointBatch(off('o2',2,[1])),/1 號的抽獎券不足/);
  assert.throws(()=>e.ctx.commitPointBatch({...off('o3',1),delta:-1}),/分值須為 0/);
  e.ctx.commitPointBatch({type:'undo',originalBatchId:'o1',device:'A'});
  assert.equal(collection(e,1).tickets,2);
  assert.equal(total(e.ctx.getPointBundle(),1),0,'points untouched');
});
test('quiz tickets only after the cutoff (points still imported); teacher grants work for many seats', () => {
  const e=env(), since=e.ctx.AVATAR_TICKET_SINCE.getTime(), t=n=>new Date(since+n*1000);
  e.ctx.commitPointBatch(grant('g0',1,[1,2]));
  assert.equal(collection(e,1).tickets,1); assert.equal(collection(e,2).tickets,1);
  assert.throws(()=>e.ctx.commitPointBatch(grant('g9',21)),/1 到 20/);
  e.quiz.sheets={'綜合練習成績單':[[new Date(since-5000),'408','01','游濬謙','general','國語','L1',20,95],[t(10),'408','01','游濬謙','general','國語','L2',20,95],[t(11),'408','01','游濬謙','general','國語','L3',20,50]]};
  e.clearCache(); const out=e.ctx.getPointBundle();
  assert.equal(out.events.filter(x=>x.itemId==='quiz_award').length,2,'points still imported for both qualifying quizzes');
  assert.equal(collection(e,1).tickets,2,'1 teacher grant + 1 quiz after the cutoff (the older quiz gives points only)');
  assert.equal(total(out,1),4);
});
test('after the ticket-rule cutoff a quiz ticket needs plus2+5 (default 95, per-student, max 100) and is its own ticket:1 event', () => {
  const e=env(), since=e.ctx.QUIZ_TICKET_RULE_SINCE.getTime(), t=n=>new Date(since+n*1000);
  e.quiz.sheets={
    '集點加點標準':[['02','李晨睿',60,70,'x'],['03','王柏勛','',98,'x']],
    '綜合練習成績單':[[new Date(since-1000),'408','01','游濬謙','general','國語','L1',20,90],
      [t(1),'408','01','游濬謙','general','國語','L2',20,94],
      [t(2),'408','01','游濬謙','general','國語','L3',20,95],
      [t(3),'408','02','李晨睿','general','國語','L3',20,75],
      [t(4),'408','02','李晨睿','general','國語','L3',20,74],
      [t(5),'408','03','王柏勛','general','國語','L3',20,99],
      [t(6),'408','03','王柏勛','general','國語','L3',20,100],
      [t(7),'408','01','游濬謙','general','國語','L4',19,100]]};
  let out=e.ctx.getPointBundle();
  assert.deepEqual(out.events.filter(x=>x.itemId==='quiz_award').map(x=>[x.seat,x.delta]),[[1,2],[1,2],[1,2],[2,2],[2,2],[3,2],[3,2]],'points unchanged');
  const tk=out.events.filter(x=>x.itemId==='ticket:1');
  assert.deepEqual(tk.map(x=>[x.seat,x.batchId,x.delta]),[[1,'quizticket408_general_'+t(2).getTime()+'_1',0],[2,'quizticket408_general_'+t(3).getTime()+'_2',0],[3,'quizticket408_general_'+t(6).getTime()+'_3',0]]);
  assert.equal(tk[0].label,'測驗抽獎券：綜合練習 L3 95分');
  assert.equal(collection(e,1).tickets,2,'90 before the rule cutoff keeps its old-rule ticket + 95 after it');
  assert.equal(collection(e,2).tickets,1); assert.equal(collection(e,3).tickets,1,'plus2 98 -> needs 100');
  e.clearCache(); out=e.ctx.getPointBundle();
  assert.equal(out.events.filter(x=>x.itemId==='ticket:1').length,3,'idempotent');
  assert.equal(total(out,1),6);
  assert.throws(()=>e.ctx.commitPointBatch({...score('x'),id:'quizticket408_a_1_1'}),/保留字/);
  assert.equal(e.ctx.pointQuizTicket_(20,95),true); assert.equal(e.ctx.pointQuizTicket_(20,94.9),false); assert.equal(e.ctx.pointQuizTicket_(19,100),false);
  assert.equal(e.ctx.pointQuizTicket_(20,100,{plus1:90,plus2:100}),true); assert.equal(e.ctx.pointQuizTicket_(20,99,{plus1:90,plus2:97}),false);
});
test('teacher-set ticket bonus from 抽獎券標準 B2 changes the ticket score; bad values fall back to 5', () => {
  const e=env(), since=e.ctx.QUIZ_TICKET_RULE_SINCE.getTime(), t=n=>new Date(since+n*1000);
  e.quiz.sheets={
    '抽獎券標準':[['+2 分數再加幾分',2,'x']],
    '集點加點標準':[['02','李晨睿',60,70,'x']],
    '綜合練習成績單':[[t(1),'408','01','游濬謙','general','國語','L1',20,92],[t(2),'408','01','游濬謙','general','國語','L1',20,91.9],
      [t(3),'408','02','李晨睿','general','國語','L1',20,72]]};
  const out=e.ctx.getPointBundle();
  assert.deepEqual(out.events.filter(x=>x.itemId==='ticket:1').map(x=>[x.seat,x.batchId]),
    [[1,'quizticket408_general_'+t(1).getTime()+'_1'],[2,'quizticket408_general_'+t(3).getTime()+'_2']],'bonus 2: default needs 92, plus2 70 needs 72');
  const sheetWith=v=>({getSheetByName:n=>n==='抽獎券標準'?{getLastRow:()=>2,getRange:()=>({getValues:()=>[[v]]})}:null});
  assert.equal(e.ctx.pointQuizTicketBonus_(sheetWith(0)),0);
  assert.equal(e.ctx.pointQuizTicketBonus_(sheetWith(10)),10);
  ['',-1,101,2.5,'abc',null].forEach(v=>assert.equal(e.ctx.pointQuizTicketBonus_(sheetWith(v)),5,'fallback for '+v));
  assert.equal(e.ctx.pointQuizTicketBonus_({getSheetByName:()=>null}),5);
  assert.equal(e.ctx.pointQuizTicket_(20,90,undefined,0),true); assert.equal(e.ctx.pointQuizTicket_(20,99,{plus1:80,plus2:90},10),false);
});
test('after QUIZ_TICKET_ANY_SINCE any +1/+2 quiz gives a ticket; earlier quizzes keep the old rule (no back-fill)', () => {
  const e=env(), any=e.ctx.QUIZ_TICKET_ANY_SINCE.getTime(), t=n=>new Date(any+n*1000);
  e.quiz.sheets={
    '集點加點標準':[['02','李晨睿',60,70,'x']],
    '綜合練習成績單':[[new Date(any-1000),'408','01','游濬謙','general','國語','L1',20,85],
      [t(1),'408','01','游濬謙','general','國語','L2',20,80],
      [t(2),'408','01','游濬謙','general','國語','L3',20,79.9],
      [t(3),'408','02','李晨睿','general','國語','L3',20,60],
      [t(4),'408','01','游濬謙','general','國語','L4',19,100]]};
  const out=e.ctx.getPointBundle();
  assert.deepEqual(out.events.filter(x=>x.itemId==='quiz_award').map(x=>[x.seat,x.delta]),[[1,1],[1,1],[2,1]]);
  assert.deepEqual(out.events.filter(x=>x.itemId==='ticket:1').map(x=>[x.seat,x.batchId]),
    [[1,'quizticket408_general_'+t(1).getTime()+'_1'],[2,'quizticket408_general_'+t(3).getTime()+'_2']],'85 before cutoff: no ticket; 80 (+1) after: ticket; plus1 60 -> 60 ticket');
});
test('anti-grinding: after QUIZ_NEW_RULE_SINCE a quiz whose 新題數 (col L) is under half gives no points and no ticket; blank L passes', () => {
  const e=env(), s=e.ctx.QUIZ_NEW_RULE_SINCE.getTime(), any=e.ctx.QUIZ_TICKET_ANY_SINCE.getTime(), t=n=>new Date(Math.max(s,any)+n*1000);
  const row=(n,seat,score,newCount)=>{const r=[t(n),'408',seat,'x','exam','社會','3-1',20,score,'[]','[]']; if(newCount!==undefined) r.push(newCount); return r;};
  e.quiz.sheets={'期末考成績單':[row(1,'01',95,10),row(2,'01',95,9),row(3,'02',85),row(4,'03',90,''),row(5,'04',100,0),row(6,'05',80,20)]};
  const out=e.ctx.getPointBundle();
  assert.deepEqual(out.events.filter(x=>x.itemId==='quiz_award').map(x=>[x.seat,x.delta]),[[1,2],[2,1],[3,2],[5,1]],'9/20 and 0/20 new are skipped; 10/20 passes; blank passes');
  assert.deepEqual(out.events.filter(x=>x.itemId==='ticket:1').map(x=>x.seat),[1,2,3,5]);
  assert.equal(e.ctx.pointQuizEnoughNew_(10,20),true); assert.equal(e.ctx.pointQuizEnoughNew_(9,20),false); assert.equal(e.ctx.pointQuizEnoughNew_('',20),true);
});
test('student picks the series to draw; closed or unknown series refused; ticket kept; retry does not redraw', () => {
  const e=env(); e.ctx.commitPointBatch(grant('g1',20));
  for(const [series,lo,hi] of [['snack',24,37],['festival',38,49]]) for(let i=0;i<8;i++){
    const b={...draw('d-'+series+i),series}, pick=o=>o.events.find(x=>x.batchId===b.id).itemId, first=pick(e.ctx.commitPointBatch(b)), n=Number(first.slice(5));
    assert.ok(n>=lo&&n<=hi,series+' gave '+n); assert.equal(pick(e.ctx.commitPointBatch(b)),first,'retry keeps result');
  }
  assert.equal(collection(e).tickets,4);
  assert.throws(()=>e.ctx.commitPointBatch({...draw('x1'),series:'classic'}),/尚未開放這個主題/);
  assert.throws(()=>e.ctx.commitPointBatch({...draw('x2'),series:'nope'}),/主題不正確/);
  assert.throws(()=>e.ctx.commitPointBatch({...draw('d-snack0'),series:'festival'}),/衝突/);
  assert.equal(collection(e).tickets,4);
});
test('instant draw: screen-picked draw:N needs a ticket and an open series, idempotent, cannot carry points', () => {
  const e=env(), pick=(id,n,extra={})=>({...draw(id),itemId:'draw:'+n,...extra});
  assert.throws(()=>e.ctx.commitPointBatch(pick('i0',40)),/沒有抽獎券/);
  e.ctx.commitPointBatch({...draw('tk'),itemId:'ticket:2'});
  assert.throws(()=>e.ctx.commitPointBatch(pick('i1',3)),/尚未開放/);
  assert.throws(()=>e.ctx.commitPointBatch(pick('i2',74)),/不正確/);
  assert.throws(()=>e.ctx.commitPointBatch(pick('i3',40,{delta:5})),/分值須為 0/);
  assert.throws(()=>e.ctx.commitPointBatch(pick('i4',40,{seats:score('x',1,[1,2]).seats})),/不正確/);
  e.ctx.commitPointBatch(pick('i5',40));
  const out=e.ctx.commitPointBatch(pick('i5',40));
  assert.equal(out.events.filter(x=>x.batchId==='i5').map(x=>x.itemId).join(),'draw:40');
  assert.throws(()=>e.ctx.commitPointBatch(pick('i5',41)),/衝突/);
  e.ctx.commitPointBatch(pick('i6',41));
  assert.throws(()=>e.ctx.commitPointBatch(pick('i7',42)),/沒有抽獎券/);
  assert.equal(total(e.ctx.getPointBundle(),1),0);
});
test('fast draw: same ledger rows as normal commit, returns only its event, retry keeps result, ticket enforced', () => {
  const e=env(); e.ctx.commitPointBatch(grant('g1',2)); e.ctx.commitPointBatch(score('s1',3));
  const b={...draw('f1'),series:'festival'}, out=e.ctx.drawPointAvatar(b);
  assert.equal(out.events.length,1); assert.match(out.events[0].itemId,/^draw:(3[89]|4\d)$/);
  assert.deepEqual(JSON.stringify(e.ctx.drawPointAvatar(b).events),JSON.stringify(out.events));
  assert.throws(()=>e.ctx.drawPointAvatar({...b,series:'snack'}),/衝突/);
  const full=e.ctx.getPointBundle(); assert.equal(full.events.filter(x=>x.batchId==='f1').length,1);
  assert.equal(JSON.stringify(full.events.find(x=>x.batchId==='f1')),JSON.stringify(out.events[0]));
  assert.equal(total(full,1),3); assert.equal(collection(e).tickets,1);
  e.ctx.drawPointAvatar(draw('f2')); assert.throws(()=>e.ctx.drawPointAvatar(draw('f3')),/沒有抽獎券/);
  e.ctx.commitPointBatch({type:'undo',originalBatchId:'f2',device:'A'}); assert.equal(collection(e).tickets,1);
  assert.throws(()=>e.ctx.drawPointAvatar(score('zz',1)),/不正確/);
});
test('read-only sync takes no lock; a partial batch falls back to locked recovery', () => {
  const e=env(); e.ctx.commitPointBatch(score('a')); e.ctx.getPointBundle(); e.lockTrace.length=0;
  const out=e.ctx.getPointBundle(); assert.equal(total(out,1),1); assert.deepEqual(e.lockTrace,[]);
  e.fail(1); assert.throws(()=>e.ctx.commitPointBatch(score('b'))); e.fail(0); e.lockTrace.length=0;
  assert.equal(total(e.ctx.getPointBundle(),1),2); assert.ok(e.lockTrace.includes('acquire'));
});
test('open series controls the pool; empty pool refuses; reserved ids and bad series are rejected', () => {
  const e=env(); e.ctx.commitPointBatch(grant('g1',3));
  let st=e.ctx.getPointBundle().settings;
  e.ctx.savePointSettings({...st,openSeries:['classic']},0);
  const n=Number(e.ctx.commitPointBatch(draw('d1')).events.find(x=>x.batchId==='d1').itemId.slice(5));
  assert.ok(n>=0&&n<=23,'classic pool only');
  st=e.ctx.getPointBundle().settings; e.ctx.savePointSettings({...st,openSeries:[]},1);
  assert.throws(()=>e.ctx.commitPointBatch(draw('d2')),/尚未開放/);
  st=e.ctx.getPointBundle().settings;
  assert.throws(()=>e.ctx.savePointSettings({...st,openSeries:['nope']},2),/開放系列/);
  assert.throws(()=>e.ctx.savePointSettings({...st,openSeries:['snack','snack']},2),/開放系列/);
  assert.throws(()=>e.ctx.savePointSettings({...st,items:[...st.items,{id:'draw',label:'x',delta:1}]},2),/保留字/);
  assert.throws(()=>e.ctx.savePointSettings({...st,items:[...st.items,{id:'ticket:1',label:'x',delta:1}]},2),/保留字/);
});
test('study and park series are hidden by default and drawable once enabled in openSeries', () => {
  const e=env(); e.ctx.commitPointBatch(grant('g1',6));
  assert.throws(()=>e.ctx.commitPointBatch({...draw('closed-study'),series:'study'}),/尚未開放/);
  assert.throws(()=>e.ctx.commitPointBatch({...draw('closed-park'),series:'park'}),/尚未開放/);
  assert.throws(()=>e.ctx.commitPointBatch({...draw('closed-study-pick'),itemId:'draw:50'}),/尚未開放/);
  assert.throws(()=>e.ctx.commitPointBatch({...draw('closed-park-pick'),itemId:'draw:62'}),/尚未開放/);
  const st=e.ctx.getPointBundle().settings;
  e.ctx.savePointSettings({...st,openSeries:['snack','festival','study','park']},0);
  const studyEv=e.ctx.commitPointBatch({...draw('open-study'),series:'study'}).events.find(x=>x.batchId==='open-study');
  const studyIdx=Number(studyEv.itemId.slice(5));
  assert.ok(studyIdx>=50&&studyIdx<=61,'study range 50..61, got '+studyIdx);
  const parkEv=e.ctx.commitPointBatch({...draw('open-park'),series:'park'}).events.find(x=>x.batchId==='open-park');
  const parkIdx=Number(parkEv.itemId.slice(5));
  assert.ok(parkIdx>=62&&parkIdx<=73,'park range 62..73, got '+parkIdx);
});
test('auction wins after cutoff import once as deductions; old, unknown, ambiguous and outage are skipped', () => {
  const e=env(), since=e.ctx.AUCTION_IMPORT_SINCE.getTime(), t=n=>new Date(since+n*1000);
  e.ctx.commitPointBatch(score('earn',50,[1,2]));
  e.auction.sheets={'名冊_408':[['01','游O謙'],['02','李O睿'],['03','重O名'],['04','重O名']],
    '得標紀錄_408':[[new Date(since-1000),'舊商品','游O謙',30],[t(5),'POCKY\n一盒','游O謙',16],[t(6),'貼紙','（無人出價）',0],[t(7),'筆','路O人',5],[t(8),'橡皮擦','重O名',3],[t(9),'大獎','李O睿',120]]};
  e.auction.fail=true; let out=e.ctx.getPointBundle(); assert.equal(total(out,1),50,'outage does not block sync');
  e.auction.fail=false; out=e.ctx.getPointBundle();
  const imported=out.events.filter(x=>x.itemId==='auction_win');
  assert.deepEqual(imported.map(x=>[x.seat,x.delta,x.label,x.batchId]),[[1,-16,'拍賣得標：POCKY 一盒','auction408_'+t(5).getTime()+'_1'],[2,-120,'拍賣得標：大獎','auction408_'+t(9).getTime()+'_2']]);
  assert.equal(total(out,1),34); assert.equal(total(out,2),-70);
  e.clearCache(); out=e.ctx.getPointBundle(); assert.equal(out.events.filter(x=>x.itemId==='auction_win').length,2,'repeat import is idempotent');
  e.auction.sheets['得標紀錄_408'].push([t(20),'第二件','游O謙',4]);
  out=e.ctx.getPointBundle(); assert.equal(total(out,1),34,'cache throttles reads');
  e.clearCache(); out=e.ctx.getPointBundle(); assert.equal(total(out,1),30);
  assert.throws(()=>e.ctx.commitPointBatch({...score('x'),id:'auction408_1_1'}),/保留字/);
  assert.equal(out.events.filter(x=>x.itemId==='auction_win').length,3);
});
test('quiz scores import per submission: >=20 questions, 90+ gives 2, 80+ gives 1, once each, 408 only', () => {
  const e=env(), since=e.ctx.QUIZ_IMPORT_SINCE.getTime(), t=n=>new Date(since+n*1000);
  const fmt=d=>{const p=x=>String(x).padStart(2,'0'), l=new Date(d.getTime()+8*3600e3);return l.getUTCFullYear()+'/'+p(l.getUTCMonth()+1)+'/'+p(l.getUTCDate())+' '+p(l.getUTCHours())+':'+p(l.getUTCMinutes())+':'+p(l.getUTCSeconds());};
  e.quiz.sheets={
    '綜合練習成績單':[[new Date(since-1000),'408','01','游濬謙','general','國語','L1',20,100],
      [t(1),'408','01','游濬謙','general','國語','第1課＋第2課',20,95],
      [fmt(t(2)),'408','02','李晨睿','general','國語','第3課',25,85],
      [t(3),'408','02','李晨睿','general','國語','第3課',19,100],
      [t(4),'408','01','游濬謙','general','國語','第3課',20,79.5],
      [t(5),'402','01','別班','general','國語','第3課',20,100],
      [t(6),'408','07','空號','general','國語','第3課',20,100]],
    '期末考成績單':[[t(7),'408','01','游濬謙','exam','社會',new Date(2026,0,2),30,90]]};
  e.quiz.fail=true; let out=e.ctx.getPointBundle(); assert.equal(out.events.length,0,'outage does not block');
  e.quiz.fail=false; out=e.ctx.getPointBundle();
  const got=out.events.filter(x=>x.itemId==='quiz_award').map(x=>[x.seat,x.delta,x.label,x.batchId]);
  assert.deepEqual(got,[[1,2,'測驗加點：綜合練習 第1課＋第2課 95分','quiz408_general_'+t(1).getTime()+'_1'],
    [2,1,'測驗加點：綜合練習 第3課 85分','quiz408_general_'+t(2).getTime()+'_2'],
    [1,2,'測驗加點：測驗 1-2 90分','quiz408_exam_'+t(7).getTime()+'_1']]);
  e.clearCache(); out=e.ctx.getPointBundle(); assert.equal(out.events.filter(x=>x.itemId==='quiz_award').length,3,'idempotent');
  e.quiz.sheets['綜合練習成績單'].push([t(20),'408','01','游濬謙','general','國語','第1課＋第2課',20,95]);
  e.clearCache(); out=e.ctx.getPointBundle(); assert.equal(total(out,1),6,'each submission counts');
  assert.throws(()=>e.ctx.commitPointBatch({...score('x'),id:'quiz408_a_1_1'}),/保留字/);
  assert.equal(e.ctx.pointQuizDelta_(20,90),2); assert.equal(e.ctx.pointQuizDelta_(20,89.9),1); assert.equal(e.ctx.pointQuizDelta_(19,100),0); assert.equal(e.ctx.pointQuizDelta_(40,79),0);
});
test('per-student quiz thresholds from 集點加點標準 lower the bar only for that student', () => {
  const e=env(), since=e.ctx.QUIZ_IMPORT_SINCE.getTime(), t=n=>new Date(since+n*1000);
  e.quiz.sheets={
    '集點加點標準':[['02','李晨睿',60,70,'2026/10/14 10:00:00'],['03','王柏勛','',75,'x']],
    '期末考成績單':[[t(1),'408','02','李晨睿','exam','國語','L1',20,65],[t(2),'408','02','李晨睿','exam','國語','L1',20,72],
      [t(3),'408','03','王柏勛','exam','國語','L1',20,78],[t(4),'408','03','王柏勛','exam','國語','L1',20,79],[t(5),'408','01','游濬謙','exam','國語','L1',20,72],
      [t(6),'408','02','李晨睿','exam','國語','L1',19,100]]};
  const out=e.ctx.getPointBundle();
  assert.deepEqual(out.events.filter(x=>x.itemId==='quiz_award').map(x=>[x.seat,x.delta]),[[2,1],[2,2],[3,2],[3,2]]);
  assert.equal(e.ctx.pointQuizDelta_(20,79,{plus1:80,plus2:90}),0);
});
test('scaffold stage completions after cutoff add 1 point once each; old, unknown seat, bad id and outage are skipped', () => {
  const e=env(), since=e.ctx.SCAFFOLD_IMPORT_SINCE.getTime(), t=n=>new Date(since+n*1000).toISOString();
  const c=(seat,route,at,extra={})=>({id:'scaffold408_G4A-U05_'+route+'_s'+seat,seat,unit_id:'G4A-U05',unit_no:5,route,stage_name:'第2關',label:'公里和公尺',outcome:'passed',completed_at:at,...extra});
  e.scaffold.body={class_code:'408',completions:[c(1,'CONV-01',new Date(since-1000).toISOString()), c(1,'ADD-01',t(1),{stage_name:'第9關',label:'公尺滿1000要進位',outcome:'needs_practice'}),
    c(2,'CONV-01',t(2)), c(7,'CONV-01',t(3)), {...c(2,'ADD-01',t(4)),id:'scaffold408_G4A-U05_ADD-01_s1'}, {...c(2,'SUB-01',t(5)),id:'evil'}]};
  e.scaffold.fail=true; let out=e.ctx.getPointBundle(); assert.equal(out.events.length,0,'outage does not block');
  e.scaffold.fail=false; out=e.ctx.getPointBundle();
  assert.equal(e.scaffold.calls[1][1],'Bearer SCAFFOLD_TEST_TOKEN');
  assert.ok(/^https:\/\/teacherwu\.xdai\.tw\/scaffold\/api\/points\/class\/408\/stage-completions$/.test(e.scaffold.calls[1][0]));
  const got=out.events.filter(x=>x.itemId==='scaffold_stage').map(x=>[x.seat,x.delta,x.label,x.batchId]);
  assert.deepEqual(got,[[1,1,'關卡完成：第5單元 第9關 公尺滿1000要進位','scaffold408_G4A-U05_ADD-01_s1'],[2,1,'關卡完成：第5單元 第2關 公里和公尺','scaffold408_G4A-U05_CONV-01_s2']]);
  e.clearCache(); out=e.ctx.getPointBundle(); assert.equal(out.events.filter(x=>x.itemId==='scaffold_stage').length,2,'idempotent');
  e.scaffold.status=401; e.clearCache(); out=e.ctx.getPointBundle(); assert.equal(out.events.filter(x=>x.itemId==='scaffold_stage').length,2,'refused list changes nothing');
  assert.throws(()=>e.ctx.commitPointBatch({...score('x'),id:'scaffold408_G4A-U05_X_s1'}),/保留字/);
});
test('u8 order-of-ops: first clear per stage +1, ticket once when all 3 stages qualify, exclusions and pre-launch give no points', () => {
  const e=env(), since=e.ctx.U08_IMPORT_SINCE.getTime(), t=n=>new Date(since+n*1000).toISOString();
  const c=(seat,act,stage,at)=>({id:'u8stage408_'+act+'_g'+stage+'_s'+seat,seat,activity:act,stage,completed_at:at});
  e.u8.body={class_code:'408',completions:[
    c(1,'addmul',3,new Date(since-1000).toISOString()), c(1,'addmul',1,t(1)), c(1,'addmul',2,t(2)),
    c(2,'addsub',1,t(3)), c(2,'muldiv',1,t(4)), c(2,'muldiv',2,t(5)), c(7,'addsub',1,t(6)),
    {...c(2,'adddiv',1,t(7)),id:'u8stage408_adddiv_g1_s1'}, {...c(2,'evil',1,t(8)),id:'u8stage408_evil_g1_s2'}, c(1,'addmul',1,t(9))],
    excluded_completions:[{seat:2,activity:'addsub',stage:1},{seat:2,activity:'addsub',stage:2},{seat:2,activity:'addsub',stage:3},{seat:2,activity:'x',stage:1}]};
  e.u8.fail=true; let out=e.ctx.getPointBundle(); assert.equal(out.events.length,0,'outage does not block');
  e.u8.fail=false; e.clearCache(); out=e.ctx.getPointBundle();
  assert.equal(e.u8.calls[1][1],'Bearer U08_TEST_TOKEN');
  assert.ok(/^https:\/\/teacherwu\.xdai\.tw\/order-of-ops\/api\/points\/class\/408\/stage-completions$/.test(e.u8.calls[1][0]));
  const got=()=>e.ctx.getPointBundle().events.filter(x=>/^u8/.test(x.batchId)).map(x=>[x.seat,x.itemId,x.delta,x.label,x.batchId]);
  assert.deepEqual(got(),[
    [1,'u8_stage',1,'四則計算｜加減與乘 第 1 關','u8stage408_addmul_g1_s1'],[1,'u8_stage',1,'四則計算｜加減與乘 第 2 關','u8stage408_addmul_g2_s1'],
    [2,'u8_stage',1,'四則計算｜乘除兩步驟 第 1 關','u8stage408_muldiv_g1_s2'],[2,'u8_stage',1,'四則計算｜乘除兩步驟 第 2 關','u8stage408_muldiv_g2_s2'],
    [1,'ticket:1',0,'四則計算｜加減與乘 三關全過','u8ticket408_addmul_s1']]);
  assert.equal(collection(e,1).tickets,1); assert.equal(collection(e,2).tickets,0,'all-excluded activity gives no ticket');
  e.clearCache(); assert.equal(got().length,5,'idempotent');
  // 第 3 關補上：點數與券同一次寫入
  e.u8.body.completions.push(c(2,'muldiv',3,t(20))); e.clearCache();
  assert.deepEqual(got().slice(5).map(x=>x[4]),['u8stage408_muldiv_g3_s2','u8ticket408_muldiv_s2']);
  // 老師復原券與點數：不會再發
  e.ctx.commitPointBatch({type:'undo',originalBatchId:'u8ticket408_muldiv_s2',device:'A'});
  e.ctx.commitPointBatch({type:'undo',originalBatchId:'u8stage408_muldiv_g3_s2',device:'A'});
  e.clearCache(); assert.equal(e.ctx.getPointBundle().events.filter(x=>/^u8/.test(x.batchId)).length,7,'undone awards are not reissued');
  assert.equal(collection(e,2).tickets,0);
  // 沒有新東西時走不上鎖的快讀
  e.clearCache(); const before=e.lockTrace.length; e.ctx.getPointBundle(); assert.equal(e.lockTrace.length,before,'nothing pending: no lock');
  e.u8.status=401; e.clearCache(); assert.equal(got().length,7,'refused list changes nothing');
  assert.throws(()=>e.ctx.commitPointBatch({...score('x'),id:'u8stage408_addsub_g1_s1'}),/保留字/);
  assert.throws(()=>e.ctx.commitPointBatch({...score('x'),id:'u8ticket408_addsub_s1'}),/保留字/);
});
test('u8 import is off when no token is set (no request to the center)', () => {
  const e=env(false,false,false,'');
  e.ctx.getPointBundle(); e.clearCache(); e.ctx.getPointBundle();
  assert.equal(e.u8.calls.length,0);
});
console.log(count+' backend scenarios passed');
