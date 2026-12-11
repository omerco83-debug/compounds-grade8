/**
 * בדיקת עומס מול השרת האמיתי (Apps Script): 120 תלמידים מדומים שעובדים במקביל.
 *
 * כל תלמיד מתנהג כמו הדפדפן (src/data/remoteAdapter.ts):
 * - כולם נכנסים כמעט יחד (תחילת שיעור): login ואז load, עם ניסיון חוזר אחד.
 * - אחר כך בקשת sync אחת בכל 25 עד 40 שניות, עם ההתקדמות ועם האירועים החדשים.
 * - בקשה שנכשלה נשלחת שוב אחרי 3, 8, 20, 45 שניות (עם תוספת אקראית), כמו בתור של הדפדפן.
 * בסוף: טוענים כל תלמיד מהשרת ובודקים שהגרסה האחרונה שלו נשמרה.
 *
 * הנתונים נכתבים לכיתה "בדיקת עומס" (בלי רשימת קודים). אחרי הבדיקה מריצים בעורך הסקריפט את cleanupLoadTest.
 * הרצה: node scripts/load-test.mjs [תלמידים=120] [דקות=4]
 */
import { readFileSync } from 'node:fs';

const URL = JSON.parse(readFileSync('content/config.json', 'utf8')).appsScriptUrl;
const N = Number(process.argv[2] ?? 120);
const MINUTES = Number(process.argv[3] ?? 4);
const CLS = 'בדיקת עומס';
// שמות חדשים בכל ריצה: כל התלמידים "חדשים", כמו בשיעור הראשון (המקרה הכבד ביותר לשרת)
const RUN = Date.now().toString(36).slice(-4);
const RETRY = [3000, 8000, 20000, 45000];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (a, b) => a + Math.random() * (b - a);

const stats = { req: 0, ok: 0, fail: 0, errors: {}, lat: { login: [], load: [], sync: [] }, inflight: 0, maxInflight: 0, retries: 0, maxPendingMs: 0 };

async function post(body, timeout = 30000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeout);
  const t0 = Date.now();
  stats.req++; stats.inflight++; stats.maxInflight = Math.max(stats.maxInflight, stats.inflight);
  try {
    const res = await fetch(URL, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: ctl.signal, redirect: 'follow' });
    if (!res.ok) throw new Error('http ' + res.status);
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch { throw new Error('not-json'); }
    if (!data.ok) throw new Error(data.error ?? 'server');
    stats.ok++;
    stats.lat[body.op]?.push(Date.now() - t0);
    return data;
  } catch (e) {
    stats.fail++;
    const k = e.name === 'AbortError' ? 'timeout' : String(e.message).slice(0, 60);
    stats.errors[k] = (stats.errors[k] ?? 0) + 1;
    throw e;
  } finally { clearTimeout(t); stats.inflight--; }
}

/** התקדמות בגודל דומה לאמיתי (כ-20KB): מסכים, משימות, נתוני רכיבים */
function progressFor(name, createdAt, step) {
  const screens = {}, items = {}, data = {};
  for (let i = 0; i < Math.min(30, 3 + step * 2); i++) screens['s' + i] = { timeMs: 30000 + i * 1000, visits: 1, firstAt: createdAt, lastAt: Date.now(), done: i < step * 2 };
  for (let i = 0; i < Math.min(40, step * 3); i++) items['q' + i] = { kind: 'mcq', attempts: 1, hints: 0, correct: true, final: true, answers: ['a'], misconceptions: [], firstAt: createdAt, finishedAt: Date.now() };
  for (let i = 0; i < Math.min(25, step * 2); i++) data['d' + i] = { snap: 'x'.repeat(300), list: Array.from({ length: 8 }, (_, j) => j) };
  return {
    v: 1, student: { key: `${CLS}|${name}`, name, cls: CLS }, createdAt, updatedAt: Date.now(),
    parts: { p1: { current: 's' + step, maxIndex: step, startedAt: createdAt } }, screens, items, data,
    predictions: { p: { at: createdAt, text: 'ניבוי של בדיקת עומס' } }, videos: {}, media: {}, self: {}, personal: { mine: ['C2H6', 'C3H8', 'N2H4'] },
  };
}

/** שליחה עם ניסיונות חוזרים, כמו התור בדפדפן. מחזיר כמה זמן הנתונים חיכו */
async function sendWithRetry(body) {
  const t0 = Date.now();
  for (let i = 0; ; i++) {
    try { await post(body); break; }
    catch (e) {
      if (['bad-code', 'not-in-roster', 'locked', 'key-mismatch'].includes(e.message)) throw e;
      stats.retries++;
      await sleep(RETRY[Math.min(i, RETRY.length - 1)] * rnd(0.7, 1.3));
    }
  }
  stats.maxPendingMs = Math.max(stats.maxPendingMs, Date.now() - t0);
}

async function student(i, endAt) {
  const name = `תלמיד ${RUN}-${String(i + 1).padStart(3, '0')}`;
  const key = `${CLS}|${name}`;
  await sleep(rnd(0, 10000)); // כולם נכנסים בתוך 10 שניות
  for (let a = 0; a < 2; a++) { try { await post({ op: 'login', key, code: '' }, 15000); break; } catch { await sleep(rnd(1500, 3000)); } }
  let createdAt = Date.now();
  for (let a = 0; a < 2; a++) {
    try { const r = await post({ op: 'load', key, code: '' }, 15000); if (r.progress) createdAt = r.progress.createdAt; break; }
    catch { await sleep(rnd(1500, 3000)); }
  }
  let step = 0, last = null;
  while (Date.now() < endAt) {
    await sleep(rnd(25000, 40000));
    step++;
    last = progressFor(name, createdAt, step);
    const events = Array.from({ length: 8 }, (_, j) => ({ t: Date.now(), type: 'load-test', screen: 's' + step, n: j }));
    await sendWithRetry({ op: 'sync', key, code: '', progress: last, events });
  }
  return { key, last };
}

const pct = (arr, p) => { if (!arr.length) return 0; const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const sec = (ms) => (ms / 1000).toFixed(1);

console.log(`בדיקת עומס: ${N} תלמידים, ${MINUTES} דקות, מול ${URL.slice(0, 60)}...`);
const ping = await (await fetch(URL)).json();
console.log(`גרסת השרת: ${ping.version}`);
if (ping.version < 5) { console.log('השרת עדיין בגרסה ישנה. צריך לפרסם קודם את Code.gs החדש.'); process.exit(1); }
const t0 = Date.now();
const endAt = t0 + MINUTES * 60000;
const timer = setInterval(() => console.log(`  ${sec(Date.now() - t0)} ש׳: ${stats.req} בקשות, ${stats.fail} נכשלו, ${stats.inflight} באוויר`), 30000);
const results = await Promise.all(Array.from({ length: N }, (_, i) => student(i, endAt)));
clearInterval(timer);

// אימות: הגרסה האחרונה של כל תלמיד נמצאת בשרת
let verified = 0, missing = [];
for (let i = 0; i < results.length; i += 10) {
  await Promise.all(results.slice(i, i + 10).map(async ({ key, last }) => {
    for (let a = 0; a < 3; a++) {
      try {
        const r = await post({ op: 'load', key, code: '' }, 30000);
        if (r.progress && last && r.progress.updatedAt === last.updatedAt) verified++; else missing.push(key);
        return;
      } catch { await sleep(3000); }
    }
    missing.push(key + ' (לא נטען)');
  }));
}

const syncs = stats.lat.sync.length;
console.log('\n================ תוצאות ================');
console.log(`בקשות: ${stats.req}. הצליחו: ${stats.ok}. נכשלו בניסיון הראשון ונשלחו שוב: ${stats.fail}.`);
console.log(`הכי הרבה בקשות באוויר באותו רגע: ${stats.maxInflight}`);
console.log(`זמן תגובה, כניסה: חציון ${sec(pct(stats.lat.login, 0.5))} ש׳, 95% עד ${sec(pct(stats.lat.login, 0.95))} ש׳`);
console.log(`זמן תגובה, טעינה: חציון ${sec(pct(stats.lat.load, 0.5))} ש׳, 95% עד ${sec(pct(stats.lat.load, 0.95))} ש׳`);
console.log(`זמן תגובה, שמירה (${syncs}): חציון ${sec(pct(stats.lat.sync, 0.5))} ש׳, 95% עד ${sec(pct(stats.lat.sync, 0.95))} ש׳, הכי איטי ${sec(Math.max(0, ...stats.lat.sync))} ש׳`);
console.log(`הכי הרבה זמן שנתונים של תלמיד חיכו לשליחה (כולל ניסיונות חוזרים): ${sec(stats.maxPendingMs)} ש׳`);
console.log(`שגיאות לפי סוג: ${JSON.stringify(stats.errors)}`);
console.log(`אימות בסוף: ${verified} מתוך ${N} תלמידים, הגרסה האחרונה נמצאת בשרת.${missing.length ? ' חסרים: ' + missing.slice(0, 5).join(', ') : ''}`);
console.log('לניקוי: בעורך הסקריפט מריצים את cleanupLoadTest.');
process.exit(missing.length ? 1 : 0);
