/**
 * בדיקת קצה-לקצה: תלמיד גורר אטומים בעכבר ובונה H2O, ואחר כך שובר קשר במתיחה.
 * הרצה: node tests/e2e/builder-drag.mjs
 */
import { createServer } from 'vite';
import { chromium } from 'playwright';

const server = await createServer({ server: { port: 5198, strictPort: true }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://localhost:5198/demos/builder.html', { waitUntil: 'networkidle' });
await page.waitForTimeout(800);

const wait = (ms) => page.waitForTimeout(ms);
const chip = (s) => page.locator(`.mb-chip[data-symbol="${s}"]`);
const stage = await page.locator('#stage').boundingBox();
const atoms = () => page.evaluate(() => __demo.builder.atomScreenPositions());
const formula = () => page.evaluate(() => __demo.builder.getState().fragments.map((f) => f.formula).join(' + '));

async function dragFromTray(symbol, x, y) {
  const b = await chip(symbol).boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, y, { steps: 12 });
  await page.mouse.up();
  await wait(500);
}
async function dragAtom(i, x, y) {
  const a = (await atoms())[i];
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(x, y, { steps: 14 });
  await page.mouse.up();
  await wait(900);
}

const cx = stage.x + stage.width / 2, cy = stage.y + stage.height / 2;
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? '✓' : '✗'} ${msg}`); if (!cond) ok = false; };

await dragFromTray('O', cx, cy);
await dragFromTray('H', cx - 220, cy - 120);
await dragFromTray('H', cx - 220, cy + 120);
check((await atoms()).length === 3, 'שלושה אטומים נוספו בגרירה מהמגש');
if (process.env.DEBUG) console.log(await atoms(), cx, cy, await page.evaluate(() => JSON.stringify(__demo.builder.snapshot())));
check((await formula()) === 'O + H + H' || (await formula()).split(' + ').length === 3, `לפני חיבור: ${await formula()}`);

// חיבור: גוררים כל H אל ליד ה-O
let a = await atoms();
let o = a.find((p) => p.symbol === 'O');
await dragAtom(1, o.x - 70, o.y - 20);
a = await atoms(); o = a.find((p) => p.symbol === 'O');
await dragAtom(2, o.x + 70, o.y - 20);
const f = await formula();
check(f === 'H2O', `אחרי חיבור בגרירה: ${f}`);
await page.evaluate(() => __demo.check());
const fb = await page.locator('#feedback').innerText();
check(fb.includes('מצוין'), 'הבדיקה מזהה H₂O נכון');

// שבירת קשר במתיחה: גוררים H רחוק
a = await atoms();
const hi = a.findIndex((p) => p.symbol === 'H');
await dragAtom(hi, cx + 300, cy + 200);
const f2 = await formula();
check(f2.includes('+'), `אחרי מתיחה הקשר נשבר: ${f2}`);

// הסרה לפח
a = await atoms();
const trash = await page.locator('.mb-trash').boundingBox();
const one = a[hi];
await page.mouse.move(one.x, one.y);
await page.mouse.down();
await page.mouse.move(trash.x + trash.width / 2, trash.y + trash.height / 2, { steps: 10 });
await page.mouse.up();
await wait(400);
check((await atoms()).length === 2, 'גרירה לפח מסירה את האטום');

await page.screenshot({ path: 'tests/screenshots/stage-a/a19-builder-after-drag-test.png' });
check(errors.length === 0, `אין שגיאות בדף${errors.length ? ': ' + errors.join('; ') : ''}`);
await browser.close();
await server.close();
process.exit(ok ? 0 : 1);
