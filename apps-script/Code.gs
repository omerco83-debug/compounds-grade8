/**
 * שרת קטן ל"תרכובות · כיתה ח'" ב-Google Apps Script.
 * שומר את ההתקדמות של כל תלמיד כקובץ JSON בתיקייה בדרייב של המורה,
 * רשימת תלמידים ויומן אירועים בגיליון Google Sheets, והקלטות וצילומים בתיקיית media.
 *
 * הקמה (פעם אחת), ראו README.md:
 * 1. script.google.com → פרויקט חדש → מדביקים את הקובץ הזה.
 * 2. מריצים את הפונקציה setup ומאשרים הרשאות. ביומן (Execution log) מופיעים קוד המורה וכתובות הקבצים.
 * 3. Deploy → New deployment → Web app: Execute as: Me, Who has access: Anyone.
 * 4. את כתובת ה-Web app מדביקים ב-content/config.json (appsScriptUrl).
 *
 * פעולות תלמיד (עם הקוד האישי, או קוד המורה): login, load, save, events, upload, listMedia.
 * פעולות מורה (עם קוד המורה): all, review, mediaData, ping, rosterGet, rosterSet, rosterReset.
 *
 * קודים אישיים: המורה מדביקה בלוח הבקרה רשימת שמות לכל כיתה, ולכל תלמיד נוצר קוד בן 4 ספרות (לשונית roster בגיליון).
 * בכיתה שאין לה רשימה נכנסים בשם ובכיתה בלבד. אחרי 8 ניסיונות שגויים, הכניסה בשם הזה ננעלת ל-10 דקות.
 */

var VERSION = 2;
var MAX_EVENTS_PER_CALL = 500;
var MAX_FAILS = 8;
var LOCK_SEC = 600;
var TEACHER_OPS = ['all', 'review', 'mediaData', 'ping', 'rosterGet', 'rosterSet', 'rosterReset'];
var STUDENT_OPS = ['login', 'load', 'save', 'events', 'upload', 'listMedia'];

// ---------------------------------------------------------------- הקמה
function setup() {
  var props = PropertiesService.getScriptProperties();
  var root = props.getProperty('ROOT_ID') ? DriveApp.getFolderById(props.getProperty('ROOT_ID')) : DriveApp.createFolder('תרכובות כיתה ח - נתוני תלמידים');
  props.setProperty('ROOT_ID', root.getId());
  if (!props.getProperty('PROGRESS_ID')) props.setProperty('PROGRESS_ID', root.createFolder('progress').getId());
  if (!props.getProperty('MEDIA_ID')) props.setProperty('MEDIA_ID', root.createFolder('media').getId());
  if (!props.getProperty('SHEET_ID')) {
    var ss = SpreadsheetApp.create('תרכובות כיתה ח - מעקב');
    DriveApp.getFileById(ss.getId()).moveTo(root);
    var st = ss.getSheets()[0];
    st.setName('students');
    st.appendRow(['key', 'כיתה', 'שם', 'עודכן', 'fileId', 'חלק 1', 'חלק 2', 'מסכים שהושלמו']);
    ss.insertSheet('events').appendRow(['זמן', 'key', 'סוג', 'מסך', 'נתונים']);
    ss.insertSheet('media').appendRow(['id', 'key', 'כיתה', 'שם', 'משימה', 'סוג', 'mime', 'גודל', 'שניות', 'זמן', 'מקור', 'fileId']);
    ss.getSheets().forEach(function (s) { s.setFrozenRows(1); s.setRightToLeft(true); });
    props.setProperty('SHEET_ID', ss.getId());
  }
  rosterSheet();
  if (!props.getProperty('TEACHER_TOKEN')) props.setProperty('TEACHER_TOKEN', Utilities.getUuid().replace(/-/g, '').slice(0, 12));
  Logger.log('תיקייה: ' + root.getUrl());
  Logger.log('גיליון: ' + SpreadsheetApp.openById(props.getProperty('SHEET_ID')).getUrl());
  Logger.log('קוד המורה (לכניסה ללוח הבקרה): ' + props.getProperty('TEACHER_TOKEN'));
}

/** החלפת קוד המורה (למשל אם דלף): מריצים ומעתיקים את הקוד החדש מהיומן */
function newTeacherCode() {
  var code = Utilities.getUuid().replace(/-/g, '').slice(0, 12);
  PropertiesService.getScriptProperties().setProperty('TEACHER_TOKEN', code);
  Logger.log('קוד מורה חדש: ' + code);
}

// ---------------------------------------------------------------- כניסה
function doGet() {
  return json({ ok: true, app: 'compounds-grade8', version: VERSION });
}

function doPost(e) {
  var req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return json({ ok: false, error: 'bad-json' }); }
  var op = req.op;
  try {
    var isTeacher = !!req.token && req.token === prop('TEACHER_TOKEN');
    if (TEACHER_OPS.indexOf(op) >= 0 && !isTeacher) return json({ ok: false, error: 'unauthorized' });
    if (STUDENT_OPS.indexOf(op) >= 0 && !isTeacher) {
      var key = op === 'save' ? (req.progress && req.progress.student && req.progress.student.key) : req.key;
      var denied = checkStudent(String(key || ''), req.code);
      if (denied) return json({ ok: false, error: denied });
    }
    var lock = LockService.getScriptLock();
    var needsLock = ['save', 'events', 'upload', 'review', 'rosterSet', 'rosterReset'].indexOf(op) >= 0;
    if (needsLock) lock.waitLock(20000);
    try {
      switch (op) {
        case 'login': return json({ ok: true, student: rosterEntry(req.key) });
        case 'load': return json({ ok: true, progress: loadProgress(req.key) });
        case 'save': return json({ ok: true, review: saveProgress(req.progress) });
        case 'events': appendEvents(req.key, req.events || []); return json({ ok: true });
        case 'upload': return json({ ok: true, record: upload(req) });
        case 'listMedia': return json({ ok: true, records: listMedia(req.key, req.taskId) });
        case 'all': return json({ ok: true, students: allProgress() });
        case 'review': return json({ ok: true, review: saveReview(req.key, req.review) });
        case 'mediaData': return json({ ok: true, data: mediaData(req.id) });
        case 'ping': return json({ ok: true, version: VERSION });
        case 'rosterGet': return json({ ok: true, roster: rosterRows() });
        case 'rosterSet': return json({ ok: true, roster: rosterSet(req.cls, req.names || []) });
        case 'rosterReset': return json({ ok: true, roster: rosterReset(req.key) });
        default: return json({ ok: false, error: 'unknown-op' });
      }
    } finally { if (needsLock) lock.releaseLock(); }
  } catch (err) {
    return json({ ok: false, error: String(err && err.message || err) });
  }
}

// ---------------------------------------------------------------- התקדמות
function loadProgress(key) {
  var row = findStudent(key);
  if (!row) return null;
  return JSON.parse(DriveApp.getFileById(row.fileId).getBlob().getDataAsString('UTF-8'));
}

/** שמירה מהתלמיד. בדיקת המורה (review) נשמרת בשרת בלבד ולא נדרסת; מוחזרת לתלמיד */
function saveProgress(p) {
  if (!p || !p.student || !p.student.key) throw new Error('missing progress');
  var key = p.student.key;
  var row = findStudent(key);
  var review = null;
  if (row) {
    var file = DriveApp.getFileById(row.fileId);
    var old = JSON.parse(file.getBlob().getDataAsString('UTF-8'));
    // הגנה מפני גרסה ישנה (למשל מחשב שהיה במצב לא מקוון): לא דורסים גרסה חדשה יותר
    if (old.updatedAt && p.updatedAt && old.updatedAt > p.updatedAt) return old.review || null;
    review = old.review || null;
    if (review) p.review = review; else delete p.review;
    file.setContent(JSON.stringify(p));
  } else {
    delete p.review;
    var f = DriveApp.getFolderById(prop('PROGRESS_ID')).createFile(safeName(key) + '.json', JSON.stringify(p), 'application/json');
    sheet('students').appendRow([key, p.student.cls, p.student.name, new Date(), f.getId(), '', '', 0]);
    row = findStudent(key, true);
  }
  var parts = p.parts || {};
  var status = function (id) { var x = parts[id]; return !x ? '' : x.finishedAt ? 'הושלם' : 'בתהליך'; };
  var screensDone = Object.keys(p.screens || {}).filter(function (k) { return p.screens[k].done; }).length;
  sheet('students').getRange(row.row, 4, 1, 5).setValues([[new Date(p.updatedAt || Date.now()), row.fileId, status('p1'), status('p2'), screensDone]]);
  return review;
}

function saveReview(key, review) {
  var row = findStudent(key);
  if (!row) throw new Error('no student');
  var file = DriveApp.getFileById(row.fileId);
  var p = JSON.parse(file.getBlob().getDataAsString('UTF-8'));
  p.review = review;
  file.setContent(JSON.stringify(p));
  return review;
}

function allProgress() {
  var rows = sheet('students').getDataRange().getValues().slice(1);
  return rows.filter(function (r) { return r[4]; }).map(function (r) {
    try { return JSON.parse(DriveApp.getFileById(r[4]).getBlob().getDataAsString('UTF-8')); } catch (e) { return null; }
  }).filter(function (x) { return x; });
}

// ---------------------------------------------------------------- אירועים
function appendEvents(key, events) {
  if (!events.length) return;
  var rows = events.slice(0, MAX_EVENTS_PER_CALL).map(function (ev) {
    var rest = {};
    Object.keys(ev).forEach(function (k) { if (k !== 't' && k !== 'type' && k !== 'screen') rest[k] = ev[k]; });
    return [new Date(ev.t || Date.now()), key, ev.type || '', ev.screen || '', JSON.stringify(rest).slice(0, 4000)];
  });
  var sh = sheet('events');
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, 5).setValues(rows);
}

// ---------------------------------------------------------------- הקלטות וצילומים
function upload(req) {
  var media = DriveApp.getFolderById(prop('MEDIA_ID'));
  var clsFolder = subFolder(media, req.cls || 'ללא כיתה');
  var studentFolder = subFolder(clsFolder, req.name || req.key);
  var ext = req.kind === 'photo' ? 'jpg' : (String(req.mime).indexOf('mp4') >= 0 ? 'm4a' : 'webm');
  var blob = Utilities.newBlob(Utilities.base64Decode(req.data), req.mime || 'application/octet-stream', req.taskId + '-' + Utilities.formatDate(new Date(), 'Asia/Jerusalem', 'yyyyMMdd-HHmmss') + '.' + ext);
  var file = studentFolder.createFile(blob);
  var rec = { id: req.id || file.getId(), taskId: req.taskId, kind: req.kind, mime: req.mime, size: file.getSize(), durationSec: req.durationSec || null, at: req.at || Date.now(), source: req.source || '', driveId: file.getId() };
  sheet('media').appendRow([rec.id, req.key, req.cls, req.name, rec.taskId, rec.kind, rec.mime, rec.size, rec.durationSec, new Date(rec.at), rec.source, file.getId()]);
  return rec;
}

function listMedia(key, taskId) {
  return sheet('media').getDataRange().getValues().slice(1)
    .filter(function (r) { return r[1] === key && (!taskId || r[4] === taskId); })
    .map(function (r) { return { id: String(r[0]), taskId: r[4], kind: r[5], mime: r[6], size: r[7], durationSec: r[8] || undefined, at: new Date(r[9]).getTime(), source: r[10], driveId: r[11] }; });
}

/** למורה: תוכן הקובץ כ-base64 כדי לנגן או להציג בלוח הבקרה */
function mediaData(id) {
  var rows = sheet('media').getDataRange().getValues().slice(1);
  var r = rows.filter(function (x) { return String(x[0]) === String(id) || x[11] === id; })[0];
  if (!r) throw new Error('no media');
  var blob = DriveApp.getFileById(r[11]).getBlob();
  return { mime: blob.getContentType(), base64: Utilities.base64Encode(blob.getBytes()) };
}

// ---------------------------------------------------------------- קודים אישיים
/** אותו מפתח כמו בדפדפן (src/data/adapter.ts): "כיתה|שם" אחרי ניקוי רווחים */
function studentKey(cls, name) { return String(cls).trim() + '|' + String(name).trim().replace(/\s+/g, ' '); }

function rosterSheet() {
  var ss = SpreadsheetApp.openById(prop('SHEET_ID'));
  var sh = ss.getSheetByName('roster');
  if (!sh) {
    sh = ss.insertSheet('roster');
    sh.appendRow(['כיתה', 'שם', 'קוד', 'key']);
    sh.setFrozenRows(1);
    sh.setRightToLeft(true);
  }
  return sh;
}

/** [{cls, name, code, key}] */
function rosterRows() {
  return rosterSheet().getDataRange().getValues().slice(1).filter(function (r) { return r[3]; })
    .map(function (r) { return { cls: String(r[0]), name: String(r[1]), code: String(r[2]), key: String(r[3]) }; });
}

function rosterEntry(key) {
  var rows = rosterRows();
  var hit = rows.filter(function (r) { return r.key === key; })[0];
  return hit ? { name: hit.name, cls: hit.cls } : null;
}

/** null = מותר. אחרת קוד שגיאה: not-in-roster, bad-code, locked */
function checkStudent(key, code) {
  var cls = key.split('|')[0];
  var rows = rosterRows().filter(function (r) { return r.cls === cls; });
  if (!rows.length) return null; // לכיתה הזו אין רשימה: כניסה בשם ובכיתה בלבד
  var hit = rows.filter(function (r) { return r.key === key; })[0];
  if (!hit) return 'not-in-roster';
  var cache = CacheService.getScriptCache();
  var ck = 'fail:' + key;
  var fails = Number(cache.get(ck) || 0);
  if (fails >= MAX_FAILS) return 'locked';
  if (String(code || '').trim() !== hit.code) {
    cache.put(ck, String(fails + 1), LOCK_SEC);
    return fails + 1 >= MAX_FAILS ? 'locked' : 'bad-code';
  }
  return null;
}

function newCode(used) {
  for (var i = 0; i < 50; i++) {
    var c = String(1000 + Math.floor(Math.random() * 9000));
    if (!used[c]) { used[c] = true; return c; }
  }
  return String(1000 + Math.floor(Math.random() * 9000));
}

/** מחליף את רשימת הכיתה. מי שכבר היה ברשימה שומר על הקוד שלו; מי שהוסר יוצא מהרשימה (ההתקדמות שלו נשארת בדרייב) */
function rosterSet(cls, names) {
  cls = String(cls || '').trim();
  if (!cls) throw new Error('missing class');
  var rows = rosterRows();
  var old = {};
  rows.forEach(function (r) { if (r.cls === cls) old[r.key] = r.code; });
  var used = {};
  rows.forEach(function (r) { if (r.cls === cls) used[r.code] = true; });
  var seen = {};
  var mine = [];
  names.forEach(function (n) {
    var name = String(n).trim().replace(/\s+/g, ' ');
    if (name.length < 2) return;
    var key = studentKey(cls, name);
    if (seen[key]) return;
    seen[key] = true;
    mine.push({ cls: cls, name: name, code: old[key] || '', key: key });
  });
  mine.forEach(function (r) { if (!r.code) r.code = newCode(used); });
  writeRoster(rows.filter(function (r) { return r.cls !== cls; }).concat(mine));
  return rosterRows();
}

function rosterReset(key) {
  var rows = rosterRows();
  var used = {};
  rows.forEach(function (r) { used[r.code] = true; });
  var hit = rows.filter(function (r) { return r.key === key; })[0];
  if (!hit) throw new Error('no student');
  hit.code = newCode(used);
  writeRoster(rows);
  CacheService.getScriptCache().remove('fail:' + key);
  return rosterRows();
}

function writeRoster(rows) {
  var sh = rosterSheet();
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 4).clearContent();
  if (rows.length) {
    // הקוד נשמר כטקסט, כדי שהגיליון לא יהפוך אותו למספר
    sh.getRange(2, 1, rows.length, 4).setNumberFormat('@').setValues(rows.map(function (r) { return [r.cls, r.name, r.code, r.key]; }));
  }
}

// ---------------------------------------------------------------- עזר
function prop(k) { return PropertiesService.getScriptProperties().getProperty(k); }
function sheet(name) { return SpreadsheetApp.openById(prop('SHEET_ID')).getSheetByName(name); }
function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function safeName(s) { return String(s).replace(/[\\\/:*?"<>|]/g, '_'); }
function subFolder(parent, name) {
  var it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}
var _students = null;
function findStudent(key, fresh) {
  if (!_students || fresh) _students = sheet('students').getDataRange().getValues();
  for (var i = 1; i < _students.length; i++) if (_students[i][0] === key) return { row: i + 1, fileId: _students[i][4] };
  return null;
}
