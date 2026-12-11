/**
 * שרת קטן ל"תרכובות · כיתה ח'" ב-Google Apps Script.
 * שומר את ההתקדמות של כל תלמיד כקובץ JSON בתיקייה בדרייב של המורה,
 * רשימת תלמידים ובדיקות המורה בגיליון Google Sheets, יומן אירועים לכל תלמיד בתיקיית events, וצילומים בתיקיית media.
 *
 * הקמה (פעם אחת), ראו README.md:
 * 1. script.google.com → פרויקט חדש → מדביקים את הקובץ הזה.
 * 2. מריצים את הפונקציה setup ומאשרים הרשאות. ביומן (Execution log) מופיעים קוד המורה וכתובות הקבצים.
 * 3. Deploy → New deployment → Web app: Execute as: Me, Who has access: Anyone.
 * 4. את כתובת ה-Web app מדביקים ב-content/config.json (appsScriptUrl).
 *
 * פעולות תלמיד (עם הקוד האישי, או קוד המורה): login, load, sync, upload, listMedia (וגם save, events מגרסאות קודמות).
 * פעולות מורה (עם קוד המורה): all, review, mediaData, ping, rosterGet, rosterSet, rosterReset.
 *
 * קודים אישיים: המורה מדביקה בלוח הבקרה רשימת שמות לכל כיתה, ולכל תלמיד נוצר קוד בן 4 ספרות (לשונית roster בגיליון).
 * בכיתה שאין לה רשימה נכנסים בשם ובכיתה בלבד. אחרי 8 ניסיונות שגויים, הכניסה בשם הזה ננעלת ל-10 דקות.
 *
 * עומס (גרסה 3): כמה כיתות עובדות במקביל. לכן כל תלמיד כותב לקבצים משלו (התקדמות, יומן אירועים) בלי נעילה משותפת,
 * בדיקות המורה נשמרות בלשונית reviews (ולא בקובץ של התלמיד, כדי ששמירה של תלמיד לא תדרוס אותן),
 * ורשימת הקודים ומיקומי הקבצים נשמרים במטמון כדי לא לקרוא את הגיליון בכל בקשה.
 */

var VERSION = 5;
var MAX_EVENTS_PER_CALL = 500;
var MAX_FAILS = 8;
var LOCK_SEC = 600;
var CACHE_SEC = 21600; // 6 שעות, המקסימום של CacheService
var MAX_EVENTS_FILE = 3000000; // יומן האירועים של תלמיד אחד לא גדל מעבר לזה
var TEACHER_OPS = ['all', 'review', 'mediaData', 'ping', 'rosterGet', 'rosterSet', 'rosterReset'];
var STUDENT_OPS = ['login', 'load', 'sync', 'save', 'events', 'upload', 'listMedia'];

// ---------------------------------------------------------------- הקמה
function setup() {
  var props = PropertiesService.getScriptProperties();
  var root = props.getProperty('ROOT_ID') ? DriveApp.getFolderById(props.getProperty('ROOT_ID')) : DriveApp.createFolder('תרכובות כיתה ח - נתוני תלמידים');
  props.setProperty('ROOT_ID', root.getId());
  if (!props.getProperty('PROGRESS_ID')) props.setProperty('PROGRESS_ID', root.createFolder('progress').getId());
  if (!props.getProperty('MEDIA_ID')) props.setProperty('MEDIA_ID', root.createFolder('media').getId());
  if (!props.getProperty('EVENTS_ID')) props.setProperty('EVENTS_ID', root.createFolder('events').getId());
  if (!props.getProperty('SHEET_ID')) {
    var ss = SpreadsheetApp.create('תרכובות כיתה ח - מעקב');
    DriveApp.getFileById(ss.getId()).moveTo(root);
    var st = ss.getSheets()[0];
    st.setName('students');
    st.appendRow(['key', 'כיתה', 'שם', 'עודכן', 'fileId', 'חלק 1', 'חלק 2', 'מסכים שהושלמו']);
    ss.insertSheet('media').appendRow(['id', 'key', 'כיתה', 'שם', 'משימה', 'סוג', 'mime', 'גודל', 'שניות', 'זמן', 'מקור', 'fileId']);
    ss.getSheets().forEach(function (s) { s.setFrozenRows(1); s.setRightToLeft(true); });
    props.setProperty('SHEET_ID', ss.getId());
  }
  _props = null; _ss = null;
  rosterSheet();
  reviewSheet();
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
  _props = null; _ss = null; _students = null; // בכל בקשה קוראים מחדש (חשוב בבדיקות, שבהן הסביבה לא מתאפסת)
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
    // נעילה משותפת רק לפעולות נדירות שכותבות למקום משותף. שמירות של תלמידים לא ממתינות זו לזו
    var lock = LockService.getScriptLock();
    var needsLock = ['upload', 'review', 'rosterSet', 'rosterReset'].indexOf(op) >= 0;
    if (needsLock) lock.waitLock(25000);
    try {
      switch (op) {
        case 'login': return json({ ok: true, student: rosterEntry(req.key) });
        case 'load': return json({ ok: true, progress: loadProgress(req.key) });
        case 'sync': return json(sync(req));
        case 'save': return json({ ok: true, review: saveProgress(req.progress).review });
        case 'events': appendEvents(req.key, req.events || []); return json({ ok: true });
        case 'upload': return json({ ok: true, record: upload(req) });
        case 'listMedia': return json({ ok: true, records: listMedia(req.key, req.taskId) });
        case 'all': return json(allProgress(req.offset, req.limit));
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
function readJson(fileId) { return JSON.parse(DriveApp.getFileById(fileId).getBlob().getDataAsString('UTF-8')); }

function loadProgress(key) {
  var fileId = studentFile(key);
  if (!fileId) return null;
  var p = readJson(fileId);
  var review = getReview(key) || p.review || null;
  if (review) p.review = review; else delete p.review;
  return p;
}

/**
 * בקשה אחת מהתלמיד: אירועים חדשים, ההתקדמות (אם השתנתה), ובחזרה בדיקת המורה.
 * conflict: בשרת יש התקדמות אחרת של התלמיד הזה (התחיל מחדש במחשב שלא הצליח לטעון). לא דורסים; מחזירים את מה שבשרת
 */
function sync(req) {
  var key = String(req.key || '');
  if (req.progress && (!req.progress.student || req.progress.student.key !== key)) throw new Error('key-mismatch');
  if (req.events && req.events.length) appendEvents(key, req.events);
  var out = { ok: true };
  if (req.progress) {
    var r = saveProgress(req.progress);
    out.review = r.review;
    if (r.conflict) out.conflict = r.conflict;
  }
  return out;
}

/** שמירה מהתלמיד. לא דורסים גרסה חדשה יותר, וגם לא התקדמות שהתחילה במחשב אחר (createdAt שונה) */
function saveProgress(p) {
  if (!p || !p.student || !p.student.key) throw new Error('missing progress');
  var key = p.student.key;
  var fileId = studentFile(key);
  var review = getReview(key);
  delete p.review;
  if (fileId) {
    var file = DriveApp.getFileById(fileId);
    var old = JSON.parse(file.getBlob().getDataAsString('UTF-8'));
    review = review || old.review || null; // גרסה 2 שמרה את הבדיקה בתוך הקובץ
    if (old.createdAt && p.createdAt && old.createdAt !== p.createdAt) {
      if (review) old.review = review; else delete old.review;
      return { review: review, conflict: old };
    }
    if (old.updatedAt && p.updatedAt && old.updatedAt > p.updatedAt) return { review: review };
    if (old.review) p.review = old.review; // נשאר בקובץ רק כגיבוי של גרסה 2
    var text = JSON.stringify(p);
    file.setContent(text);
    keepCopy(key, text);
  } else {
    var first = JSON.stringify(p);
    var f = DriveApp.getFolderById(prop('PROGRESS_ID')).createFile(safeName(key) + '.json', first, 'application/json');
    fileId = f.getId();
    keepCopy(key, first);
    // תלמיד חדש: שורה אחת עם הסיכום, בפעולה אחת על הגיליון.
    // appendRow מוסיף שורה בלי לדרוס שורה שנוספה באותו רגע בבקשה אחרת
    var s = summaryOf(p);
    sheet('students').appendRow([key, p.student.cls, p.student.name, new Date(p.updatedAt || Date.now()), fileId, s.p1, s.p2, s.screens]);
    cache().put('f:' + key, fileId, CACHE_SEC);
    cache().putAll(sumCache(key, s));
    return { review: review };
  }
  updateSummary(key, fileId, p);
  return { review: review };
}

function summaryOf(p) {
  var parts = p.parts || {};
  var status = function (id) { var x = parts[id]; return !x ? '' : x.finishedAt ? 'הושלם' : 'בתהליך'; };
  var screens = Object.keys(p.screens || {}).filter(function (k) { return p.screens[k].done; }).length;
  return { p1: status('p1'), p2: status('p2'), screens: screens };
}
function sumCache(key, s) {
  var o = {};
  o['sum:' + key] = [s.p1, s.p2, s.screens].join('|');
  o['sumt:' + key] = String(Date.now());
  return o;
}

/**
 * עדכון השורה של התלמיד בלשונית students (סיכום לעין בלבד; לוח הבקרה קורא את הקבצים).
 * כדי לא להעמיס על הגיליון: מיד כשחלק מתחיל או מסתיים, ומספר המסכים לכל היותר פעם בשתי דקות
 */
function updateSummary(key, fileId, p) {
  var s = summaryOf(p);
  var sum = [s.p1, s.p2, s.screens].join('|');
  var got = cache().getAll(['sum:' + key, 'sumt:' + key]);
  var old = got['sum:' + key];
  if (old === sum) return;
  var partsChanged = !old || old.split('|').slice(0, 2).join('|') !== [s.p1, s.p2].join('|');
  if (!partsChanged && Date.now() - Number(got['sumt:' + key] || 0) < 120000) return;
  var row = findStudent(key, true);
  if (!row) { sheet('students').appendRow([key, p.student.cls, p.student.name, new Date(p.updatedAt || Date.now()), fileId, s.p1, s.p2, s.screens]); }
  else sheet('students').getRange(row.row, 4, 1, 5).setValues([[new Date(p.updatedAt || Date.now()), fileId, s.p1, s.p2, s.screens]]);
  cache().putAll(sumCache(key, s));
}

/**
 * מזהה קובץ ההתקדמות של התלמיד (או null), דרך המטמון ואם צריך דרך הגיליון.
 * תלמיד שאין לו עדיין קובץ נזכר לשתי דקות ('-'), כדי שהכניסה והשמירה הראשונה לא יקראו את הגיליון שוב ושוב
 */
function studentFile(key) {
  var c = cache().get('f:' + key);
  if (c) return c === '-' ? null : c;
  var row = findStudent(key, true);
  if (!row || !row.fileId) { cache().put('f:' + key, '-', 120); return null; }
  cache().put('f:' + key, row.fileId, CACHE_SEC);
  return row.fileId;
}

// ---------------------------------------------------------------- בדיקות המורה
function reviewSheet() {
  var ss = spreadsheet();
  var sh = ss.getSheetByName('reviews');
  if (!sh) {
    sh = ss.insertSheet('reviews');
    sh.appendRow(['key', 'בדיקה', 'עודכן']);
    sh.setFrozenRows(1);
    sh.setRightToLeft(true);
  }
  return sh;
}

/** { key: review } מכל הבדיקות */
function allReviews() {
  var out = {};
  reviewSheet().getDataRange().getValues().slice(1).forEach(function (r) {
    if (r[0] && r[1]) { try { out[String(r[0])] = JSON.parse(r[1]); } catch (e) { /* תא פגום: מדלגים */ } }
  });
  return out;
}

/**
 * בדיקת המורה של תלמיד. הלשונית reviews נקראת פעם אחת לכולם (rv*), ולא פעם לכל תלמיד חדש.
 * saveReview מעדכן את המטמון של התלמיד מיד
 */
function getReview(key) {
  var got = cache().getAll(['rv:' + key, 'rv*']);
  var c = got['rv:' + key];
  if (c) return c === '-' ? null : JSON.parse(c);
  if (got['rv*']) return null; // כל הבדיקות כבר במטמון, ולתלמיד הזה אין בדיקה
  var all = allReviews();
  var put = { 'rv*': '1' };
  Object.keys(all).forEach(function (k) { put['rv:' + k] = JSON.stringify(all[k]); });
  if (!all[key]) put['rv:' + key] = '-';
  try { cache().putAll(put, CACHE_SEC); } catch (e) { /* גדול מדי למטמון: נקרא שוב בפעם הבאה */ }
  return all[key] || null;
}

function saveReview(key, review) {
  if (!studentFile(key)) throw new Error('no student');
  var sh = reviewSheet();
  var rows = sh.getDataRange().getValues();
  var text = JSON.stringify(review);
  var at = -1;
  for (var i = 1; i < rows.length; i++) if (rows[i][0] === key) { at = i + 1; break; }
  if (at > 0) sh.getRange(at, 2, 1, 2).setValues([[text, new Date()]]);
  else sh.appendRow([key, text, new Date()]);
  cache().put('rv:' + key, text, CACHE_SEC);
  return review;
}

/** עותק של ההתקדמות במטמון, כדי שלוח הבקרה לא יקרא 120 קבצים מהדרייב אחד אחרי השני */
function keepCopy(key, text) {
  if (text.length < 95000) { try { cache().put('p:' + key, text, CACHE_SEC); } catch (e) { /* מטמון מלא: לוח הבקרה יקרא מהדרייב */ } }
}

/**
 * כל התלמידים ללוח הבקרה. offset/limit: עמוד אחד (הדפדפן מבקש כמה עמודים במקביל).
 * קודם מהמטמון בקריאה אחת, ורק מה שחסר בו נקרא מהדרייב
 */
function allProgress(offset, limit) {
  var reviews = allReviews();
  var seen = {};
  var rows = sheet('students').getDataRange().getValues().slice(1).filter(function (r) {
    if (!r[4] || seen[r[0]]) return false;
    seen[r[0]] = true;
    return true;
  });
  var total = rows.length;
  if (offset !== undefined && offset !== null) rows = rows.slice(Number(offset) || 0, (Number(offset) || 0) + (Number(limit) || total));
  var cached = rows.length ? cache().getAll(rows.map(function (r) { return 'p:' + r[0]; })) : {};
  var students = rows.map(function (r) {
    try {
      var text = cached['p:' + r[0]];
      var p;
      if (text) p = JSON.parse(text);
      else { text = DriveApp.getFileById(r[4]).getBlob().getDataAsString('UTF-8'); p = JSON.parse(text); keepCopy(String(r[0]), text); }
      var rv = reviews[r[0]] || p.review;
      if (rv) p.review = rv; else delete p.review;
      return p;
    } catch (e) { return null; }
  }).filter(function (x) { return x; });
  return { ok: true, students: students, total: total };
}

// ---------------------------------------------------------------- אירועים
/** יומן האירועים של כל תלמיד: קובץ משלו בתיקייה events, שורת JSON לכל אירוע */
function appendEvents(key, events) {
  if (!events.length) return;
  var lines = events.slice(0, MAX_EVENTS_PER_CALL).map(function (ev) { return JSON.stringify(ev).slice(0, 4000); }).join('\n') + '\n';
  var c = cache();
  var fileId = c.get('ev:' + key);
  var file = null;
  if (fileId) { try { file = DriveApp.getFileById(fileId); } catch (e) { file = null; } }
  if (!file) {
    var folder = eventsFolder();
    var name = safeName(key) + '.jsonl';
    var it = folder.getFilesByName(name);
    file = it.hasNext() ? it.next() : folder.createFile(name, '', 'text/plain');
    c.put('ev:' + key, file.getId(), CACHE_SEC);
  }
  var old = file.getBlob().getDataAsString('UTF-8');
  if (old.length > MAX_EVENTS_FILE) return;
  file.setContent(old + lines);
}

/** תיקיית events נוספה בגרסה 3: נוצרת בפעם הראשונה שצריך אותה */
function eventsFolder() {
  var id = prop('EVENTS_ID');
  if (id) return DriveApp.getFolderById(id);
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var props = PropertiesService.getScriptProperties();
    id = props.getProperty('EVENTS_ID');
    if (!id) { id = DriveApp.getFolderById(prop('ROOT_ID')).createFolder('events').getId(); props.setProperty('EVENTS_ID', id); }
    if (_props) _props.EVENTS_ID = id;
    return DriveApp.getFolderById(id);
  } finally { lock.releaseLock(); }
}

// ---------------------------------------------------------------- צילומים (והקלטות מגרסאות קודמות)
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

/** למורה: תוכן הקובץ כ-base64 כדי להציג בלוח הבקרה */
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
  var ss = spreadsheet();
  var sh = ss.getSheetByName('roster');
  if (!sh) {
    sh = ss.insertSheet('roster');
    sh.appendRow(['כיתה', 'שם', 'קוד', 'key']);
    sh.setFrozenRows(1);
    sh.setRightToLeft(true);
  }
  return sh;
}

/** [{cls, name, code, key}], מהמטמון אם אפשר */
function rosterRows() {
  var c = cache().get('roster');
  if (c) return JSON.parse(c);
  var rows = rosterSheet().getDataRange().getValues().slice(1).filter(function (r) { return r[3]; })
    .map(function (r) { return { cls: String(r[0]), name: String(r[1]), code: String(r[2]), key: String(r[3]) }; });
  var text = JSON.stringify(rows);
  if (text.length < 90000) cache().put('roster', text, CACHE_SEC);
  return rows;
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
  var ck = 'fail:' + key;
  var fails = Number(cache().get(ck) || 0);
  if (fails >= MAX_FAILS) return 'locked';
  if (String(code || '').trim() !== hit.code) {
    cache().put(ck, String(fails + 1), LOCK_SEC);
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
  cache().remove('roster');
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
  cache().remove('roster');
  var rows = rosterRows();
  var used = {};
  rows.forEach(function (r) { used[r.code] = true; });
  var hit = rows.filter(function (r) { return r.key === key; })[0];
  if (!hit) throw new Error('no student');
  hit.code = newCode(used);
  writeRoster(rows);
  cache().remove('fail:' + key);
  return rosterRows();
}

function writeRoster(rows) {
  var sh = rosterSheet();
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 4).clearContent();
  if (rows.length) {
    // הקוד נשמר כטקסט, כדי שהגיליון לא יהפוך אותו למספר
    sh.getRange(2, 1, rows.length, 4).setNumberFormat('@').setValues(rows.map(function (r) { return [r.cls, r.name, r.code, r.key]; }));
  }
  cache().remove('roster');
}

// ---------------------------------------------------------------- עזר
// בכל בקשה: קריאה אחת של המאפיינים ופתיחה אחת של הגיליון (יש מכסה יומית לקריאת מאפיינים)
var _props = null, _ss = null, _cache = null;
function prop(k) {
  if (!_props) _props = PropertiesService.getScriptProperties().getProperties();
  return _props[k] || null;
}
function cache() { return _cache || (_cache = CacheService.getScriptCache()); }
function spreadsheet() { return _ss || (_ss = SpreadsheetApp.openById(prop('SHEET_ID'))); }
function sheet(name) { return spreadsheet().getSheetByName(name); }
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

/**
 * ניקוי אחרי בדיקת עומס: מעביר לאשפה את כל מה ששייך לכיתה "בדיקת עומס" (קבצי התקדמות ויומנים, שורות בגיליון).
 * מריצים מהעורך: בוחרים cleanupLoadTest ולוחצים הפעלה. ביומן מופיע גם כמה זמן לקחה טעינת לוח הבקרה.
 */
function cleanupLoadTest() {
  var CLS = 'בדיקת עומס';
  _props = null; _ss = null;
  var t0 = Date.now();
  var n = allProgress().students.length;
  Logger.log('טעינת לוח הבקרה (' + n + ' תלמידים): ' + ((Date.now() - t0) / 1000).toFixed(1) + ' שניות');
  var sh = sheet('students');
  var rows = sh.getDataRange().getValues();
  var removed = 0;
  for (var i = rows.length - 1; i >= 1; i--) {
    if (String(rows[i][1]) !== CLS) continue;
    var key = String(rows[i][0]);
    try { DriveApp.getFileById(rows[i][4]).setTrashed(true); } catch (e) { /* כבר נמחק */ }
    var it = eventsFolder().getFilesByName(safeName(key) + '.jsonl');
    while (it.hasNext()) it.next().setTrashed(true);
    ['f:', 'sum:', 'sumt:', 'rv:', 'ev:', 'fail:', 'p:'].forEach(function (p) { cache().remove(p + key); });
    sh.deleteRow(i + 1);
    removed++;
  }
  Logger.log('הוסרו ' + removed + ' תלמידי בדיקה (הקבצים עברו לאשפה בדרייב).');
}
