/**
 * קודים אישיים מקצה לקצה: הדפדפן מדבר עם apps-script/Code.gs עצמו (רץ ב-Node מול Google מדומה).
 * המורה יוצרת רשימה וקודים, מדפיסה כרטיסים; תלמיד נכנס עם קוד שגוי ועם קוד נכון; שליחה מהטלפון עם הקוד מהקישור.
 * הרצה: node tests/e2e/codes.mjs   (צילומים ב-tests/screenshots/stage-e)
 */
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { appsScriptServer } from '../support/fakeGoogle.mjs';

const OUT = 'tests/screenshots/stage-e';
mkdirSync(OUT, { recursive: true });
const API = 'https://script.test/exec';
const BASE = 'http://localhost:5195';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
setTimeout(() => { console.log('✗ נתקע (יותר מ-4 דקות)'); process.exit(1); }, 240000).unref();

const S = appsScriptServer();
const server = await createServer({ server: { port: 5195, strictPort: true }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch();
let failed = 0;
const ok = (c, msg) => { console.log(c ? '✓' : '✗', msg); if (!c) failed++; };
const errors = [];

async function ctxWith(storage) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'he-IL' });
  await ctx.addInitScript((s) => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, storage);
  await ctx.route(API + '**', async (route) => {
    const res = S.post(JSON.parse(route.request().postData() ?? '{}'));
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(res) });
  });
  return ctx;
}
const watch = (page) => { page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text())); return page; };
const shot = async (page, name, opts = {}) => { await wait(400); await page.screenshot({ path: `${OUT}/${name}.png`, ...opts }); console.log('  📷', name); };
const rows = (name) => S.sheet(name).data.slice(1).filter((r) => r.some((x) => x !== ''));

try {
  // ------------------------------------------------ מורה: רשימה וקודים
  const tctx = await ctxWith({ 'cmp8:teacher-api': API });
  const t = watch(await tctx.newPage());
  await t.goto(`${BASE}/teacher.html`, { waitUntil: 'networkidle' });
  await t.fill('#token', 'wrong');
  await t.click('[data-remote]');
  await t.waitForSelector('.t-err .feedback');
  ok(true, 'קוד מורה שגוי: לא נכנסים');
  await t.fill('#token', S.token());
  await t.click('[data-remote]');
  await t.waitForSelector('.t-tabs');
  await t.click('[data-tab="codes"]');
  await t.click('[data-edit="ח1"]');
  await t.fill('#names', '1. דנה כהן\n2. יוסי לוי\n3. מאיה  פרץ\n4. אורי שושן\n5. תמר גולן\n6. רון אברהם');
  await shot(t, 'f01-codes-edit');
  await t.click('[data-save-roster]');
  await t.waitForSelector('.t-codes-table');
  const n = await t.locator('[data-cls-sec="ח1"] .t-codes-table tbody tr').count();
  ok(n === 6 && rows('roster').length === 6, `נוצרה רשימה עם קודים: ${n} תלמידים בדף, ${rows('roster').length} בגיליון`);
  const codes = Object.fromEntries(rows('roster').map((r) => [r[1], String(r[2])]));
  ok(Object.values(codes).every((c) => /^\d{4}$/.test(c)), 'כל הקודים בני 4 ספרות');
  await t.evaluate(() => window.__teacher.printArea('ח1'));
  await t.emulateMedia({ media: 'print' });
  await shot(t, 'f02-print-cards');
  await t.emulateMedia({ media: 'screen' });
  await t.evaluate(() => { document.querySelector('.t-print')?.remove(); document.body.classList.remove('is-printing'); });

  // ------------------------------------------------ תלמיד: כניסה עם קוד
  const sctx = await ctxWith({ 'cmp8:api': API });
  const s = watch(await sctx.newPage());
  await s.goto(`${BASE}/index.html`, { waitUntil: 'networkidle' });
  ok(await s.locator('#code').isVisible(), 'במסך הכניסה יש שדה לקוד אישי');
  const login = async (name, cls, code) => {
    await s.fill('#name', name);
    await s.click(`[data-c="${cls}"]`);
    await s.fill('#code', code);
    await s.click('form [type=submit]');
    await wait(700);
  };
  const wrong = codes['דנה כהן'] === '1111' ? '2222' : '1111';
  await login('דנה כהן', 'ח1', wrong);
  ok((await s.locator('.login-err').textContent()).includes('הקוד לא נכון'), 'קוד שגוי: "הקוד לא נכון"');
  await shot(s, 'f03-login-bad-code');
  await login('דנה כהנ', 'ח1', codes['דנה כהן']);
  ok((await s.locator('.login-err').textContent()).includes('לא מצאנו את השם'), 'שם שלא ברשימה: הודעה לבדוק את האיות');
  await login('דנה כהן', 'ח1', codes['דנה כהן']);
  await s.waitForSelector('.home-main', { timeout: 10000 });
  ok(true, 'קוד נכון: נכנסים למסך הבית');
  // השליחה לא מיידית: בקשה אחת מאוחדת אחרי 25 עד 40 שניות
  const t0 = Date.now();
  while (Date.now() - t0 < 45000 && !rows('students').some((r) => r[0] === 'ח1|דנה כהן')) await wait(500);
  ok(rows('students').some((r) => r[0] === 'ח1|דנה כהן'), `ההתקדמות נשמרה בשרת בשליחה המתוזמנת (אחרי ${Math.round((Date.now() - t0) / 1000)} שניות)`);
  const before = rows('students').length;

  // כיתה בלי רשימה: נכנסים בלי קוד
  const s2 = watch(await (await ctxWith({ 'cmp8:api': API })).newPage());
  await s2.goto(`${BASE}/index.html`, { waitUntil: 'networkidle' });
  await s2.fill('#name', 'נועה ביטון'); await s2.click('[data-c="ח2"]'); await s2.click('form [type=submit]');
  await s2.waitForSelector('.home-main', { timeout: 10000 });
  ok(true, 'כיתה בלי רשימה: נכנסים בלי קוד');

  // ------------------------------------------------ טלפון: הקוד מגיע בקישור
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8CAFTEMLQkAuyQ/wRpNYq0AAAAASUVORK5CYII=', 'base64');
  const phone = async (code) => {
    const p = watch(await sctx.newPage());
    await p.goto(`${BASE}/phone.html?c=ח1&n=${encodeURIComponent('דנה כהן')}&t=hw-detective-photo&m=photo#k=${code}`, { waitUntil: 'networkidle' });
    const cleanUrl = !p.url().includes('#k=');
    await p.setInputFiles('input[type=file]', { name: 'label.png', mimeType: 'image/png', buffer: png });
    await p.click('.ph-send');
    await wait(1500);
    return { p, cleanUrl, done: await p.locator('.ph-done').count() };
  };
  const good = await phone(codes['דנה כהן']);
  ok(good.cleanUrl, 'בטלפון: הקוד נמחק מהכתובת אחרי הטעינה');
  ok(good.done === 1 && rows('media').length === 1, 'שליחה מהטלפון עם הקוד מהקישור הגיעה לשרת');
  await shot(good.p, 'f04-phone-sent');
  const bad = await phone(wrong);
  ok(bad.done === 0 && rows('media').length === 1, 'טלפון עם קוד שגוי: הקובץ לא נשמר בשרת');
  ok((await bad.p.locator('.ph-send-err').textContent()).includes('הקישור לא תקף'), 'טלפון עם קוד שגוי: הודעה לסרוק שוב');
  await shot(bad.p, 'f06-phone-bad-code');

  // ------------------------------------------------ מורה: מי נכנס, קוד חדש
  await t.click('[data-reload]');
  await t.waitForSelector('.t-tabs');
  await t.click('[data-tab="codes"]');
  const danaRow = t.locator('[data-cls-sec="ח1"] tr', { hasText: 'דנה כהן' });
  ok((await danaRow.textContent()).includes('נכנס ליחידה'), 'בלוח: דנה מסומנת "נכנס ליחידה"');
  await t.locator('[data-cls-sec="ח1"] tr', { hasText: 'יוסי לוי' }).locator('[data-reset]').click();
  await t.waitForSelector('tr.is-fresh');
  const newCode = rows('roster').find((r) => r[1] === 'יוסי לוי')[2];
  ok(String(newCode) !== codes['יוסי לוי'], 'קוד חדש ליוסי');
  await shot(t, 'f05-codes-table', { fullPage: true });
  const t1 = Date.now();
  while (Date.now() - t1 < 45000 && rows('students').length < before + 1) await wait(500);
  ok(rows('students').length === before + 1, 'שני תלמידים בגיליון');
} catch (e) {
  failed++;
  console.log('✗ שגיאה:', e.message);
}
// שגיאות צפויות: כניסה שנדחתה בכוונה (קוד שגוי) לא אמורה להדפיס שגיאות; השליחה השגויה מהטלפון כן
const real = errors.filter((e) => !/Failed to load resource/.test(e));
ok(real.length === 0, `אין שגיאות בקונסול${real.length ? ': ' + real.slice(0, 3).join(' | ') : ''}`);
await browser.close();
await server.close();
console.log(failed ? `\n${failed} בדיקות נכשלו` : '\nכל הבדיקות עברו');
process.exit(failed ? 1 : 0);
