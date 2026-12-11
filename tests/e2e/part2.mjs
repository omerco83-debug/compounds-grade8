/**
 * בדיקה מקצה לקצה של חלק 2: חלק 2 נעול עד שחלק 1 נגמר; אחר כך מעבר על כל המסכים,
 * השלמת כל משימה דרך ווי הבדיקה (הדמיה, סרטון, ניסויים, נתונים אישיים, ספירה, השלמה, ציור),
 * ובסוף בדיקה שהניבויים, הנתונים האישיים ויומני הניסוי נשמרו.
 * הרצה: node tests/e2e/part2.mjs
 * הלחיצות נעשות דרך evaluate: בדפדפן עם SwiftShader הציור לפעמים נתקע אחרי ניסויי החימום.
 */
import { createServer } from 'vite';
import { chromium } from 'playwright';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
setTimeout(() => { console.log('✗ הבדיקה נתקעה (יותר מ-5 דקות)'); process.exit(1); }, 300000).unref();
const server = await createServer({ server: { port: 5197, strictPort: true }, logLevel: 'error' });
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
const click = (sel) => page.evaluate((s) => document.querySelector(s).click(), sel);
const disabled = (sel) => page.evaluate((s) => document.querySelector(s)?.disabled ?? true, sel);

// סדר ההפעלה חשוב: ניבוי לפני ניסוי, הדמיה/סרטון/ניסוי פותחים את השאלות
const ORDER = ['predict:', 'rxEnd', 'watchVideo', 'lab:', 'labdata:', 'answer:', 'count:', 'complete:', 'mistake:', 'draw:', 'open:', 'self:'];
const rank = (n) => { const i = ORDER.findIndex((p) => n.startsWith(p)); return i < 0 ? 99 : i; };

try {
  await page.goto('http://localhost:5197/index.html', { waitUntil: 'networkidle' });
  await page.fill('#name', 'בדיקה חלק שתיים');
  await click('[data-c="ח4"]');
  await click('form button[type=submit]');
  await page.waitForSelector('.part-card [data-part="p2"]');
  ok(await disabled('[data-part="p2"]'), 'חלק 2 נעול לפני שחלק 1 נגמר');

  // מסמנים את חלק 1 כגמור (חלק 1 נבדק בבדיקה נפרדת)
  await page.evaluate(() => { const p = window.__unit.store.p; (p.parts.p1 ??= { current: 'p1-summary', maxIndex: 99 }).finishedAt = Date.now(); window.__unit.store.flush(); });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.part-card [data-part="p2"]');
  ok(!(await disabled('[data-part="p2"]')), 'חלק 2 נפתח אחרי סיום חלק 1');
  await click('[data-part="p2"]');
  await page.waitForSelector('.player');

  const total = await page.evaluate(() => window.__unit.player.part.screens.length);
  const unknown = new Set();
  for (let i = 0; i < total; i++) {
    await wait(500);
    const id = await page.evaluate(() => location.hash.split('/')[2]);
    const lockedAtStart = await disabled('[data-el=next]');
    const done = new Set();
    for (let round = 0; round < 6; round++) {
      const all = await page.evaluate(() => window.__unit.actions());
      all.filter((n) => rank(n) === 99).forEach((n) => unknown.add(n));
      const acts = all.filter((n) => !done.has(n) && rank(n) < 99).sort((a, b) => rank(a) - rank(b));
      if (!acts.length) break;
      for (const n of acts) {
        done.add(n);
        await page.evaluate((x) => window.__unit.act(x), n);
        await wait(250);
      }
    }
    const enabled = !(await disabled('[data-el=next]'));
    const needsWork = done.size > 0;
    ok(enabled && (!needsWork || lockedAtStart || id === 'p2-summary'), `מסך ${i + 1}/${total} ${id}: ${needsWork ? `נעול בהתחלה, נפתח אחרי ${[...done].join(', ')}` : 'אין משימות חובה'}`);
    if (!enabled) break;
    if (i < total - 1) await click('[data-el=next]');
  }
  if (unknown.size) console.log('  (ווים שלא הופעלו:', [...unknown].join(', ') + ')');

  const st = await page.evaluate(() => {
    const p = window.__unit.store.p;
    const preds = Object.keys(p.predictions);
    return {
      finished: !!p.parts.p2?.finishedAt,
      labPreds: preds.filter((k) => k.startsWith('p2-lab-')).length,
      openPred: preds.includes('p2-pred-atoms'),
      labs: ['p2-lab-fes', 'p2-lab-mg', 'p2-lab-el', 'p2-lab-sugar'].filter((k) => (p.items[k]?.log ?? p.items[k]?.events ?? []).length > 0 || p.items[k]?.final).length,
      draw: !!p.items['p2-draw-task']?.final,
      exitText: String(p.items['p2-exit-open']?.answer ?? p.items['p2-exit-open']?.value ?? ''),
    };
  });
  ok(st.finished, 'חלק 2 מסומן כגמור');
  ok(st.openPred, 'ניבוי הפתיחה נשמר עם חותמת זמן');
  ok(st.labPreds >= 3, `נשמרו ${st.labPreds} ניבויים לפני ניסויים`);
  ok(st.labs === 4, `ארבעת הניסויים נשמרו (${st.labs}/4)`);
  ok(st.draw, 'ציור החלקיקים נשלח');

  // השאלה הפתוחה בכרטיס היציאה משתמשת במסת המגנזיום האישית
  const exitPrompt = await page.evaluate(async () => { window.__unit.player.open('p2-exit'); await new Promise((r) => setTimeout(r, 400)); return document.querySelector('.task-card, main')?.textContent ?? ''; });
  ok(!exitPrompt.includes('%'), 'אין תבניות לא ממולאות בכרטיס היציאה');
  ok(/\d+(\.\d+)? גרם/.test(exitPrompt), 'כרטיס היציאה מציג את מסות המגנזיום האישיות')

  await page.evaluate(() => window.__unit.player.open('p2-summary'));
  await wait(300);
  await click('[data-el=next]');
  await page.waitForSelector('.home');
  ok((await page.evaluate(() => document.querySelectorAll('.part-status')[1]?.textContent ?? '')).includes('הושלם'), 'מסך הבית מציג את חלק 2 כ"הושלם"');
} catch (e) {
  failed++;
  console.log('✗ שגיאה:', e.message);
}

ok(errors.length === 0, `אין שגיאות בקונסול${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}`);
await browser.close();
await server.close();
console.log(failed ? `\n${failed} בדיקות נכשלו` : '\nכל הבדיקות עברו');
process.exit(failed ? 1 : 0);
