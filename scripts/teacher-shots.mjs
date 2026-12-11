/**
 * צילומי לוח הבקרה (שלב ה) ובדיקה שלו: תלמיד אחד עובר את שני החלקים דרך ווי הבדיקה,
 * ממנו נוצרת כיתה מדומה של 12 תלמידים במצבים שונים, ואז נפתח לוח הבקרה במצב בדיקה (נתונים מהדפדפן).
 * הרצה: node scripts/teacher-shots.mjs   (צילומים ב-tests/screenshots/stage-e)
 */
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const OUT = 'tests/screenshots/stage-e';
mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
setTimeout(() => { console.log('✗ נתקע (יותר מ-8 דקות)'); process.exit(1); }, 480000).unref();

const server = await createServer({ server: { port: 5196, strictPort: true }, logLevel: 'error' });
await server.listen();
// בלי SwiftShader: בדפדפן הזה הציור נתקע אחרי ניסויי החימום
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'he-IL' });
await ctx.addInitScript(() => { if (!localStorage.getItem('cmp8:api')) localStorage.setItem('cmp8:api', 'local'); }); // בדיקות לא נוגעות בשרת האמיתי
await ctx.addInitScript(() => { if (!sessionStorage.getItem('cmp8:session')) sessionStorage.setItem('cmp8:session', JSON.stringify({ name: 'נועה לוי', cls: 'ח2' })); });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
let failed = 0;
const ok = (c, msg) => { console.log(c ? '✓' : '✗', msg); if (!c) failed++; };
const shot = async (name, opts = {}) => { await wait(500); await page.screenshot({ path: `${OUT}/${name}.png`, ...opts }); console.log('  📷', name); };

const ORDER = ['predict:', 'rxEnd', 'watchVideo', 'lab:', 'labdata:', 'answer:', 'match:', 'write:', 'build:', 'mf:', 'table:', 'sort:', 'sortCheck', 'count:', 'complete:', 'mistake:', 'draw:', 'fakeMedia:', 'open:', 'self:', 'cform:'];
const rank = (n) => { const i = ORDER.findIndex((p) => n.startsWith(p)); return i < 0 ? 99 : i; };
async function solve(pid) {
  const ids = await page.evaluate(async (pid) => {
    const ids = window.__parts[pid];
    location.hash = '#/' + pid + '/' + ids[0];
    await new Promise((r) => setTimeout(r, 900));
    (window.__unit.store.p.parts[pid] ??= { current: ids[0], maxIndex: 0 }).maxIndex = 99;
    return ids;
  }, pid);
  for (const id of ids) {
    await page.evaluate(([x, pid]) => { const u = window.__unit; if (x.startsWith('hw')) u.store.p.parts[pid].finishedAt ??= Date.now(); u.player.open(x); }, [id, pid]);
    await wait(300);
    const done = new Set();
    for (let r = 0; r < 6; r++) {
      const acts = (await page.evaluate(() => window.__unit?.player ? window.__unit.actions() : [])).filter((n) => !done.has(n) && rank(n) < 99).sort((a, b) => rank(a) - rank(b));
      if (!acts.length) break;
      for (const n of acts) { done.add(n); await page.evaluate((x) => window.__unit.act(x), n); await wait(120); }
    }
  }
  await page.evaluate((pid) => window.__unit.player.open(pid + '-summary'), pid);
  await wait(400);
}

try {
  await page.goto('http://localhost:5196/index.html#/p1/p1-riddle', { waitUntil: 'networkidle' });
  await wait(800);
  await solve('p1');
  await solve('p2');
  await page.evaluate(() => window.__unit.store.flush());

  // כיתה מדומה
  const n = await page.evaluate(() => {
    const base = window.__unit.store.p;
    const names = [['ח1', 'אורי כהן'], ['ח1', 'מאיה פרץ'], ['ח1', 'יונתן לוי'], ['ח2', 'נועה לוי'], ['ח2', 'עומר ביטון'], ['ח2', 'שירה אזולאי'],
      ['ח3', 'דניאל מזרחי'], ['ח3', 'תמר גולן'], ['ח3', 'איתי שושן'], ['ח4', 'רוני אברהם'], ['ח4', 'הילה דהן'], ['ח4', 'אלון פרידמן']];
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const teacherIds = Object.entries(base.items).filter(([, it]) => ['open', 'voice', 'photo', 'drawing'].includes(it.kind)).map(([id]) => id);
    const mcqs = Object.entries(base.items).filter(([, it]) => it.kind === 'mcq').map(([id]) => id);
    const MS = ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7'];
    names.forEach(([cls, name], i) => {
      const key = `${cls}|${name}`;
      if (key === base.student.key) return;
      const p = structuredClone(base);
      p.student = { key, name, cls };
      p.updatedAt = Date.now() - i * 3.7e6;
      for (const s of Object.values(p.screens)) s.timeMs = Math.round((100 + rnd() * 300) * 1000);
      const v = i % 6;
      if (v !== 0) {
        // טעויות, רמזים ותפיסות שגויות
        const k = 2 + Math.floor(rnd() * (v === 1 ? 7 : 3));
        for (let j = 0; j < k; j++) {
          const id = mcqs[Math.floor(rnd() * mcqs.length)];
          Object.assign(p.items[id], { attempts: 2, correct: rnd() < 0.5 ? false : true, hints: Math.floor(rnd() * 3), misconceptions: [MS[Math.floor(rnd() * 7)]] });
        }
        if (p.items['p1-sort-game']) Object.assign(p.items['p1-sort-game'], { attempts: 2, correct: false, score: 0.6, misconceptions: ['M1'] });
      }
      if (v === 2) { // לא סיים את חלק 2
        delete p.parts.p2.finishedAt;
        for (const id of ['p2-count', 'p2-complete', 'p2-mistake', 'p2-draw', 'p2-exit', 'p2-summary']) { if (p.screens[id]) p.screens[id].done = false; }
        for (const id of Object.keys(p.items)) if (/^p2-(count|complete|mistake|draw|exit|self)/.test(id)) delete p.items[id];
        p.parts.p2.current = 'p2-count';
      }
      if (v === 3) { // רק באמצע חלק 1
        delete p.parts.p2; delete p.parts.p1.finishedAt; p.parts.p1.current = 'p1-compare';
        for (const id of Object.keys(p.items)) if (id.startsWith('p2-') || id.startsWith('hw-') || /^p1-(cmp|v3|prop|sort|mine|voice|riddle-open|self)/.test(id)) delete p.items[id];
        for (const id of Object.keys(p.screens)) if (id.startsWith('p2-') || ['p1-compare', 'p1-video3', 'p1-properties', 'p1-sort', 'p1-my-molecule', 'p1-riddle-return', 'p1-summary', 'hw-detective'].includes(id)) delete p.screens[id];
      }
      if (v === 4) { // סימוני חשד
        p.data['p1-riddle-open:writing'] = { startAt: Date.now() - 4000, pasted: 160 };
        p.items['p1-riddle-open'].answers = ['מימן הוא גז דליק שבוער בנוכחות חמצן ויוצר מים. מים הם תרכובת בעלת תכונות שונות לחלוטין מתכונות היסודות שמהם נוצרה, ולכן הם מכבים אש.'];
        if (p.screens['p2-lab-mg']) p.screens['p2-lab-mg'].timeMs = 9000;
        if (p.items['p1-sort-game']) Object.assign(p.items['p1-sort-game'], { correct: true, attempts: 1, score: 1, actions: 0, misconceptions: [] });
      }
      if (v === 0 || v === 5) { // נבדק בידי המורה
        p.review = { items: {}, parts: {} };
        teacherIds.forEach((id, j) => { if (v === 0 || j % 2 === 0) p.review.items[id] = { points: v === 0 ? 3 : 2, comment: j === 0 ? 'הסבר טוב. כדאי להוסיף שהקשרים נשברים ונוצרים.' : undefined, at: Date.now() }; });
        if (v === 5) p.review.parts.p1 = { grade: 88, comment: 'שיפור יפה מהשיעור הקודם!', at: Date.now() };
      }
      if (i % 3 === 1 && p.items['p1-riddle-open']) p.items['p1-riddle-open'].answers = ['לדעתי נוצר חומר חדש. המימן והחמצן התחברו, והאטומים שלהם סודרו מחדש למולקולות מים. לכן התכונות שונות: מים לא בוערים.'];
      localStorage.setItem('cmp8:progress:' + key, JSON.stringify(p));
    });
    return Object.keys(localStorage).filter((k) => k.startsWith('cmp8:progress:')).length;
  });
  ok(n === 12, `נוצרה כיתה מדומה: ${n} תלמידים`);

  // לוח הבקרה
  await page.goto('http://localhost:5196/teacher.html', { waitUntil: 'networkidle' });
  await wait(600);
  await shot('e01-login');
  await page.click('[data-local]');
  await page.waitForSelector('.t-table');
  const rows = await page.locator('.t-table tbody tr').count();
  ok(rows === 12, `טבלת התלמידים: ${rows} שורות`);
  await shot('e02-students', { fullPage: true });
  await page.click('[data-cls="ח2"]');
  ok((await page.locator('.t-table tbody tr').count()) === 3, 'סינון לפי כיתה ח2');
  await page.click('[data-cls="all"]');
  await page.evaluate(() => window.__teacher.openStudent('ח1|מאיה פרץ'));
  await shot('e03-student');
  await page.click('.t-drawer-panel [data-close]');
  await page.click('[data-tab="heat"]');
  await shot('e04-heatmap');
  await page.click('[data-tab="misc"]');
  await shot('e05-misconceptions', { fullPage: true });
  await page.click('[data-tab="review"]');
  await page.selectOption('#task', 'p1-riddle-open');
  await wait(300);
  await shot('e06-review-open');
  const before = await page.locator('#task option[value="p1-riddle-open"]').textContent();
  await page.click('.t-pt[data-pts="2"]');
  await page.fill('#comment', 'כיוון נכון. חסר: מה קורה לאטומים.');
  await page.click('[data-save]');
  await wait(500);
  const after = await page.locator('#task option[value="p1-riddle-open"]').textContent();
  ok(before !== after, `בדיקה נשמרה ומספר העבודות לבדיקה ירד (${before.match(/\((\d+)/)?.[1]} ← ${after.match(/\((\d+)/)?.[1] ?? 0})`);
  await page.selectOption('#task', 'p2-draw-task');
  await wait(400);
  await shot('e07-review-drawing');
  await page.selectOption('#task', 'p2-exit-open');
  await page.uncheck('#only');
  await wait(800);
  await shot('e08-review-exit');
  await page.click('[data-tab="flags"]');
  const nf = await page.locator('.t-flag-row').count();
  ok(nf >= 3, `סימוני חשד: ${nf} תלמידים`);
  await page.locator('.t-flag-row summary').nth(1).click();
  await shot('e09-flags');
  await page.click('[data-tab="export"]');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-x=grades]')]);
  const csvPath = `${OUT}/grades.csv`;
  await dl.saveAs(csvPath);
  const { readFileSync } = await import('node:fs');
  const csvText = readFileSync(csvPath, 'utf8');
  ok(csvText.startsWith('﻿') && csvText.split('\r\n').length === 13, 'קובץ הציונים: כותרת ו-12 שורות, עם BOM לעברית ב-Excel');
  await shot('e10-export');

  // התלמיד שנבדק (הראשון בתור) רואה את בדיקת המורה: ההערה מופיעה בסיכום החלק
  const reviewed = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('cmp8:progress:'))
    .map((k) => JSON.parse(localStorage.getItem(k))).find((p) => p.review?.items?.['p1-riddle-open']?.comment?.includes('כיוון נכון'))?.student);
  ok(!!reviewed, `הבדיקה נשמרה אצל ${reviewed?.name ?? '?'}`);
  await page.evaluate((s) => sessionStorage.setItem('cmp8:session', JSON.stringify({ name: s.name, cls: s.cls })), reviewed);
  await page.goto('http://localhost:5196/index.html#/p1/p1-summary', { waitUntil: 'networkidle' });
  await wait(1200);
  const txt = await page.locator('.blk-summary').textContent();
  ok(txt.includes('כיוון נכון'), 'הערת המורה מוצגת לתלמיד בסיכום');
  await shot('e11-student-sees-review', { fullPage: false });

  // מצב לא מקוון: כתובת שרת שלא עונה
  await page.evaluate(() => localStorage.setItem('cmp8:api', 'http://127.0.0.1:9/none'));
  await page.goto('http://localhost:5196/index.html?offline#/p1/p1-review', { waitUntil: 'networkidle' }); // טעינה מחדש (לא רק שינוי #)
  await wait(2500);
  await page.evaluate(() => { window.__unit.store.setData('x', 1); window.__unit.store.flush(); });
  await wait(2500);
  const chip = await page.locator('.sync-chip').textContent();
  ok(chip.includes('אין חיבור'), 'בלי שרת: מוצג "אין חיבור", והנתונים נשמרים במחשב');
  const q = await page.evaluate(() => JSON.parse(localStorage.getItem('cmp8:queue') ?? '[]').length);
  ok(q > 0, `תור לשליחה: ${q} משימות ממתינות`);
  await shot('e12-offline');
} catch (e) {
  failed++;
  console.log('✗ שגיאה:', e.message);
}
const real = errors.filter((e) => !/127\.0\.0\.1:9|Failed to fetch|ERR_CONNECTION_REFUSED|net::ERR/.test(e));
ok(real.length === 0, `אין שגיאות בקונסול${real.length ? ': ' + real.slice(0, 3).join(' | ') : ''}`);
await browser.close();
await server.close();
console.log(failed ? `\n${failed} בדיקות נכשלו` : '\nכל הבדיקות עברו');
process.exit(failed ? 1 : 0);
