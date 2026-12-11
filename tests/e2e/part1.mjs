/**
 * בדיקה מקצה לקצה של חלק 1: כניסה דרך הטופס, מעבר על כל המסכים בכפתור "המשך"
 * (רק כשהוא נפתח), השלמת כל משימה דרך ווי הבדיקה, ובסוף שיעורי הבית וחזרה למסך הבית.
 * הרצה: node scripts/e2e-part1.mjs
 */
import { createServer } from 'vite';
import { chromium } from 'playwright';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const server = await createServer({ server: { port: 5198, strictPort: true }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const ctx0 = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'he-IL' });
await ctx0.addInitScript(() => { if (!localStorage.getItem('cmp8:api')) localStorage.setItem('cmp8:api', 'local'); }); // בדיקות לא נוגעות בשרת האמיתי
const page = await ctx0.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

let failed = 0;
const ok = (cond, msg) => { console.log(cond ? '✓' : '✗', msg); if (!cond) failed++; };

// סדר ההפעלה חשוב: סרטון פותח שאלות, ניבוי פותח את ההמשך
const ORDER = ['predict:', 'watchVideo', 'answer:', 'match:', 'write:', 'build:', 'mf:', 'table:', 'sort:', 'sortCheck', 'fakeMedia:', 'open:', 'self:', 'cform:'];
const rank = (n) => { const i = ORDER.findIndex((p) => n.startsWith(p)); return i < 0 ? 99 : i; };

try {
  await page.goto('http://localhost:5198/index.html', { waitUntil: 'networkidle' });
  await page.fill('#name', 'בדיקה מקצה לקצה');
  await page.click('[data-c="ח3"]');
  await page.click('form button[type=submit]');
  await page.waitForSelector('.part-card [data-part="p1"]');
  ok(true, 'כניסה ומסך בית');
  ok(await page.isDisabled('[data-hw]'), 'שיעורי הבית נעולים לפני סיום החלק');
  await page.click('[data-part="p1"]');
  await page.waitForSelector('.player');

  const total = await page.evaluate(() => window.__unit.player.part.screens.length);
  for (let i = 0; i < total; i++) {
    await wait(400);
    const id = await page.evaluate(() => location.hash.split('/')[2]);
    const lockedAtStart = await page.isDisabled('[data-el=next]');
    const done = new Set();
    for (let round = 0; round < 5; round++) {
      const acts = (await page.evaluate(() => window.__unit.actions()))
        .filter((n) => !done.has(n) && rank(n) < 99)
        .sort((a, b) => rank(a) - rank(b));
      if (!acts.length) break;
      for (const n of acts) {
        done.add(n);
        await page.evaluate((x) => window.__unit.act(x), n);
        await wait(250);
      }
    }
    const enabled = !(await page.isDisabled('[data-el=next]'));
    const needsWork = done.size > 0;
    ok(enabled && (!needsWork || lockedAtStart || id === 'p1-summary'), `מסך ${i + 1}/${total} ${id}: ${needsWork ? `נעול בהתחלה, נפתח אחרי ${[...done].join(', ')}` : 'אין משימות חובה'}`);
    if (!enabled) break;
    if (i < total - 1) await page.click('[data-el=next]');
  }

  // סיכום → שיעורי בית
  await page.click('.hw-card [data-go]');
  await wait(500);
  ok(await page.evaluate(() => location.hash.endsWith('/hw-detective')), 'שיעורי הבית נפתחים מהסיכום');
  for (const n of ['fakeMedia:hw-photo', 'cform:hw-compounds']) { await page.evaluate((x) => window.__unit.act(x), n); await wait(300); }
  const st = await page.evaluate(() => { const p = window.__unit.store.p; return { photo: p.items['hw-photo']?.final, form: p.items['hw-compounds']?.correct, finished: !!p.parts.p1.finishedAt, preds: Object.keys(p.predictions).length, personal: Object.keys(p.personal).length, mine: p.personal['p1-mine'], mineItem: p.items['p1-mine'] }; });
  ok(st.photo && st.form === true, 'צילום וטופס התרכובות נשמרו');
  ok(st.finished, 'החלק מסומן כגמור');
  ok(st.preds >= 1, 'הניבוי נשמר עם חותמת זמן');
  ok(Array.isArray(st.mine) && st.mine.length === 3, `שלוש מולקולות אישיות: ${(st.mine ?? []).join(', ')}`);
  ok(st.mineItem?.final && st.mineItem?.correct === true, 'המולקולות האישיות נבנו ונבדקו אוטומטית');
  ok(st.personal >= 5, `נשמרו ${st.personal} סטים אישיים`);
  await page.click('[data-el=next]');
  await page.waitForSelector('.home');
  ok((await page.textContent('.part-status')).includes('הושלם'), 'מסך הבית מציג "הושלם"');

  // חזרה אחרי יציאה: אותה התקדמות
  await page.evaluate(() => window.__unit.store.flush());
  await page.click('[data-logout]');
  await page.fill('#name', 'בדיקה  מקצה לקצה ');
  await page.click('[data-c="ח3"]');
  await page.click('form button[type=submit]');
  await page.waitForSelector('.home');
  ok((await page.textContent('.home-hero h1')).includes('שמחים שחזרת'), 'כניסה חוזרת (גם עם רווחים מיותרים) ממשיכה את אותו תלמיד');
  ok(!(await page.isDisabled('[data-hw]')), 'שיעורי הבית פתוחים אחרי הכניסה החוזרת');
} catch (e) {
  failed++;
  console.log('✗ שגיאה:', e.message);
}

ok(errors.length === 0, `אין שגיאות בקונסול${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}`);
await browser.close();
await server.close();
console.log(failed ? `\n${failed} בדיקות נכשלו` : '\nכל הבדיקות עברו');
process.exit(failed ? 1 : 0);
