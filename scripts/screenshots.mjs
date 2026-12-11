/**
 * צילום מסכים אוטומטי לבקרת איכות.
 * הרצה: npm run screenshots -- [מסנן]
 * הצילומים נשמרים ב-tests/screenshots/<שלב>/
 */
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const filter = process.argv[2] ?? '';
const STAGE = process.env.STAGE ?? 'stage-a';
const OUT = `tests/screenshots/${STAGE}`;
mkdirSync(OUT, { recursive: true });

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** רשימת הצילומים: עמוד, שם, ופעולה שמביאה את העמוד למצב הרצוי */
const SHOTS = [
  // ---- מערכת עיצוב
  { url: 'demos/design.html', name: 'a01-design-system', full: true },
  // ---- בונה מולקולות
  { url: 'demos/builder.html', name: 'a10-builder-empty' },
  { url: 'demos/builder.html', name: 'a11-builder-h2o-ballstick', run: () => __demo.load('H2O', 'ball', 20) },
  { url: 'demos/builder.html', name: 'a12-builder-h2o-spacefill', run: () => __demo.load('H2O', 'fill', 20), wait: 1200 },
  { url: 'demos/builder.html', name: 'a13-builder-ch4', run: () => __demo.load('CH4', 'ball', 35) },
  { url: 'demos/builder.html', name: 'a14-builder-co2-check-ok', run: () => { __demo.load('CO2', 'ball', 15); __demo.check(); } },
  { url: 'demos/builder.html', name: 'a15-builder-nh3', run: () => __demo.load('NH3', 'ball', 30) },
  { url: 'demos/builder.html', name: 'a16-builder-h2o2', run: () => __demo.load('H2O2', 'ball', -25) },
  { url: 'demos/builder.html', name: 'a17-builder-split-feedback', run: () => { __demo.splitWater(); __demo.check(); __demo.hint(); } },
  { url: 'demos/builder.html', name: 'a18-builder-n2-o2', run: () => __demo.load('N2', 'ball', 0) },
  // ---- הדמיית תגובה
  { url: 'demos/reaction.html', name: 'a20-reaction-start' },
  { url: 'demos/reaction.html', name: 'a21-reaction-break', run: () => __demo.seekPhase('break', 0.6) },
  { url: 'demos/reaction.html', name: 'a22-reaction-rearrange', run: () => __demo.seekPhase('rearrange', 0.5) },
  { url: 'demos/reaction.html', name: 'a23-reaction-form', run: () => __demo.seekPhase('form', 0.5) },
  { url: 'demos/reaction.html', name: 'a24-reaction-end', run: () => __demo.seekPhase('end', 1) },
  { url: 'demos/reaction.html', name: 'a25-decomposition-mid', run: () => { __demo.scenario('water-decomposition'); __demo.seekPhase('rearrange', 0.5); } },
  // ---- מעבדה
  { url: 'demos/lab.html', name: 'a30-lab-fes-start' },
  { url: 'demos/lab.html', name: 'a31-lab-fes-mixed', run: () => __demo.fes('mixed') },
  { url: 'demos/lab.html', name: 'a32-lab-fes-magnet-mixture', run: () => __demo.fes('magnetMixture'), wait: 2500 },
  { url: 'demos/lab.html', name: 'a33-lab-fes-heating', run: () => __demo.fes('heating'), wait: 1800 },
  { url: 'demos/lab.html', name: 'a34-lab-fes-compound-magnet', run: () => __demo.fes('magnetCompound'), wait: 2500 },
  { url: 'demos/lab.html', name: 'a35-lab-fes-lens-mixture', run: () => __demo.fes('lensMixture'), wait: 1500 },
  { url: 'demos/lab.html', name: 'a36-lab-fes-lens-compound', run: () => __demo.fes('lensCompound'), wait: 1500 },
  { url: 'demos/lab.html', name: 'a40-lab-electrolysis-start', run: () => __demo.electro('start') },
  { url: 'demos/lab.html', name: 'a41-lab-electrolysis-running', run: () => __demo.electro('running'), wait: 2500 },
  { url: 'demos/lab.html', name: 'a42-lab-electrolysis-done', run: () => __demo.electro('done'), wait: 800 },
  { url: 'demos/lab.html', name: 'a43-lab-electrolysis-pop', run: () => __demo.electro('pop'), wait: 700 },
  { url: 'demos/lab.html', name: 'a44-lab-electrolysis-splint', run: () => __demo.electro('splint'), wait: 1500 },
  { url: 'demos/lab.html', name: 'a45-lab-electrolysis-lens', run: () => __demo.electro('lens'), wait: 5000 },
  { url: 'demos/reaction.html', name: 'a26-methane', run: async () => { await __demo.scenario('methane-burning'); await __demo.seekPhase('form', 0.7); } },
  // ---- נגן סרטונים
  { url: 'demos/video.html', name: 'a50-video-start' },
  { url: 'demos/video.html', name: 'a51-video-t20', run: () => __demo.seek(22) },
  { url: 'demos/video.html', name: 'a52-video-t45', run: () => __demo.seek(48) },
  { url: 'demos/video.html', name: 'a53-video-t70', run: () => __demo.seek(72) },
  { url: 'demos/video.html', name: 'a54-video-t95', run: () => __demo.seek(96) },
  { url: 'demos/video.html', name: 'a55-video-t115', run: () => __demo.seek(118) },
];

/**
 * שלב ב': היחידה עצמה. כל צילום בהקשר נקי, עם תלמידה מחוברת (אלא אם noSession).
 * steps: { open: מסך } | { act: [שם, ...ארגומנטים] } | { js: קוד } | { wait: מ"ש }
 */
const U = 'index.html#/p1/p1-riddle';
const SHOTS_B = [
  { url: 'index.html', name: 'b01-login', noSession: true },
  { url: 'index.html', name: 'b02-login-error', noSession: true, steps: [{ js: "document.querySelector('#name').value='נועה'; document.querySelector('[data-c=\"ח2\"]').click(); document.querySelector('form button[type=submit]').click()" }] },
  { url: 'index.html', name: 'b03-home' },
  { url: U, name: 'b04-riddle' },
  { url: U, name: 'b05-riddle-saved', steps: [{ act: ['predict:p1-pred-riddle', 'נוצר חומר חדש. הוא לא דומה לגזים, ולכן לדעתי זו תרכובת.'] }] },
  { url: U, name: 'b06-review', steps: [{ open: 'p1-review' }] },
  { url: U, name: 'b07-review-wrong-reminder', steps: [{ open: 'p1-review' }, { act: ['answer:p1-rev-q1', false] }] },
  { url: U, name: 'b08-video1-locked', steps: [{ open: 'p1-video1' }] },
  { url: U, name: 'b09-video1-open', steps: [{ open: 'p1-video1' }, { act: ['watchVideo'] }, { act: ['seekVideo', 40] }] },
  { url: U, name: 'b10-match', steps: [{ open: 'p1-match' }] },
  { url: U, name: 'b11-match-mistake', steps: [{ open: 'p1-match' }, { js: "const n=document.querySelector('.m-name'); n.click(); [...document.querySelectorAll('.m-sym')].find(s=>s.dataset.s!==n.dataset.s).click()" }, { wait: 150 }] },
  { url: U, name: 'b12-writing', steps: [{ open: 'p1-writing' }, { js: "const r=document.querySelector('.write-row'); const i=r.querySelector('input'); i.value=r.dataset.sym.toUpperCase()+(r.dataset.sym.length>1?'':'A'); r.querySelector('button').click(); const r2=document.querySelectorAll('.write-row')[1]; r2.querySelector('input').value=r2.dataset.sym; r2.querySelector('button').click()" }] },
  { url: U, name: 'b13-video2-t60', steps: [{ open: 'p1-video2' }, { act: ['seekVideo', 60] }] },
  { url: U, name: 'b14-video2-t112', steps: [{ open: 'p1-video2' }, { act: ['watchVideo'] }, { act: ['seekVideo', 112] }] },
  { url: U, name: 'b15-build-elements', steps: [{ open: 'p1-build-elements' }], wait: 1200 },
  { url: U, name: 'b16-build-elements-o2-done', steps: [{ open: 'p1-build-elements' }, { act: ['build:p1-build-el', false] }, { js: "document.querySelector('.steps li:first-child button').click()" }], wait: 1200 },
  { url: U, name: 'b17-build-compounds', steps: [{ open: 'p1-build-compounds' }], wait: 1200 },
  { url: U, name: 'b18-model-formula', steps: [{ open: 'p1-model-formula' }], wait: 1500 },
  { url: U, name: 'b19-model-formula-wrong', steps: [{ open: 'p1-model-formula' }, { js: "const i=document.querySelector('.mf-input'); i.value='2HO'; i.dispatchEvent(new Event('input')); document.querySelector('[data-k=element]').click(); document.querySelector('.mf-input').value='2HO'; document.querySelector('.mf-check').click()" }], wait: 1500 },
  { url: U, name: 'b20-compare', steps: [{ open: 'p1-compare' }], wait: 1500 },
  { url: U, name: 'b21-compare-pair2', steps: [{ open: 'p1-compare' }, { act: ['comparePair', 1] }], wait: 1500 },
  { url: U, name: 'b22-video3-t20', steps: [{ open: 'p1-video3' }, { act: ['seekVideo', 20] }] },
  { url: U, name: 'b23-video3-t62', steps: [{ open: 'p1-video3' }, { act: ['seekVideo', 62] }] },
  { url: U, name: 'b24-video3-t105', steps: [{ open: 'p1-video3' }, { act: ['seekVideo', 105] }] },
  { url: U, name: 'b25-video3-t125', steps: [{ open: 'p1-video3' }, { act: ['watchVideo'] }, { act: ['seekVideo', 125] }] },
  { url: U, name: 'b26-properties', steps: [{ open: 'p1-properties' }] },
  { url: U, name: 'b27-properties-checked', steps: [{ open: 'p1-properties' }, { act: ['table:p1-table-salt'] }, { js: "document.querySelector('.p-main').scrollTop=200" }] },
  { url: U, name: 'b28-sort', steps: [{ open: 'p1-sort' }] },
  { url: U, name: 'b29-sort-checked-wrong', steps: [{ open: 'p1-sort' }, { act: ['sort:p1-sort-game', false] }, { act: ['sortCheck'] }] },
  { url: U, name: 'b30-my-molecule', steps: [{ open: 'p1-my-molecule' }], wait: 1200 },
  { url: U, name: 'b31-my-molecules', steps: [{ open: 'p1-my-molecule' }, { act: ['build:p1-mine'] }, { js: "document.querySelector('.task-card').scrollTop=9999" }], wait: 1500 },
  { url: U, name: 'b32-riddle-return', steps: [{ act: ['predict:p1-pred-riddle', 'נוצר חומר חדש. הוא לא דומה לגזים, ולכן לדעתי זו תרכובת.'] }, { open: 'p1-riddle-return' }] },
  { url: U, name: 'b33-riddle-return-sample', steps: [{ act: ['predict:p1-pred-riddle', 'נוצר חומר חדש.'] }, { open: 'p1-riddle-return' }, { act: ['open:p1-riddle-open', 'המימן והחמצן הגיבו ונוצרו מולקולות מים. במולקולת מים יש שני אטומי מימן ואטום חמצן אחד, ולכן זה חומר חדש עם תכונות אחרות.'] }, { js: "document.querySelector('.p-main').scrollTop=520" }] },
  { url: U, name: 'b34-summary', steps: [{ open: 'p1-summary' }] },
  { url: U, name: 'b35-homework', steps: [{ open: 'p1-summary' }, { open: 'hw-detective' }] },
  { url: U, name: 'b36-homework-form', steps: [{ open: 'p1-summary' }, { open: 'hw-detective' }, { act: ['cform:hw-compounds'] }, { js: "document.querySelector('.p-main').scrollTop=9999" }] },
  { url: U, name: 'b37-map-drawer', steps: [{ open: 'p1-build-compounds' }, { js: "document.querySelector('[data-el=mapBtn]').click()" }], wait: 1000 },
  { url: 'index.html?preview=1#/p1/p1-video1', name: 'b38-preview-video1', noSession: true },
  { url: 'index.html', name: 'b39-home-progress', steps: [{ js: "location.hash='#/p1/p1-riddle'" }, { wait: 500 }, { act: ['predict:p1-pred-riddle', 'ניבוי'] }, { open: 'p1-match' }, { js: "document.querySelector('[data-el=home]').click()" }] },
  { url: 'phone.html?c=%D7%972&n=%D7%A0%D7%95%D7%A2%D7%94%20%D7%9C%D7%95%D7%99&t=p1-voice&m=audio&q=%D7%94%D7%A1%D7%91%D7%A8%20%D7%91%D7%A7%D7%95%D7%9C', name: 'b40-phone-audio', noSession: true, mobile: true },
  { url: 'phone.html?c=%D7%972&n=%D7%A0%D7%95%D7%A2%D7%94%20%D7%9C%D7%95%D7%99&t=hw-photo&m=photo&q=%D7%A6%D7%99%D7%9C%D7%95%D7%9D%20%D7%AA%D7%95%D7%95%D7%99%D7%AA', name: 'b41-phone-photo', noSession: true, mobile: true },
];

/** שלב ג': חלק 2 */
const U2 = 'index.html#/p2/p2-open';
const LAB = (id) => [{ act: ['lab:' + id] }];
const SHOTS_C = [
  { url: 'index.html', name: 'c01-home-p2-locked' },
  { url: 'index.html#/p1/p1-riddle', name: 'c02-home-p2-open', steps: [{ open: 'p1-summary' }, { js: "document.querySelector('[data-el=home]').click()" }] },
  { url: U2, name: 'c03-open-prediction' },
  { url: U2, name: 'c04-reaction-start', steps: [{ open: 'p2-reaction' }], wait: 1200 },
  { url: U2, name: 'c05-reaction-break', steps: [{ open: 'p2-reaction' }, { act: ['rxPhase', 'break', 0.6] }], wait: 1200 },
  { url: U2, name: 'c06-reaction-end-questions', steps: [{ open: 'p2-reaction' }, { act: ['rxEnd'] }], wait: 1500 },
  { url: U2, name: 'c07-reaction-methane', steps: [{ open: 'p2-reaction' }, { act: ['rxEnd'] }, { wait: 600 }, { act: ['rxScenario', 'methane-burning'] }, { act: ['rxPhase', 'form', 0.7] }], wait: 1200 },
  { url: U2, name: 'c08-video4-t20', steps: [{ open: 'p2-video4' }, { act: ['seekVideo', 20] }] },
  { url: U2, name: 'c09-video4-t31', steps: [{ open: 'p2-video4' }, { act: ['seekVideo', 31] }] },
  { url: U2, name: 'c10-video4-t39', steps: [{ open: 'p2-video4' }, { act: ['seekVideo', 39] }] },
  { url: U2, name: 'c11-video4-t57', steps: [{ open: 'p2-video4' }, { act: ['seekVideo', 57] }] },
  { url: U2, name: 'c12-video4-t86', steps: [{ open: 'p2-video4' }, { act: ['seekVideo', 86] }] },
  { url: U2, name: 'c13-video4-t108', steps: [{ open: 'p2-video4' }, { act: ['seekVideo', 108] }] },
  { url: U2, name: 'c14-video4-t130', steps: [{ open: 'p2-video4' }, { act: ['watchVideo'] }, { act: ['seekVideo', 130] }] },
  { url: U2, name: 'c15-lab-fes-start', steps: [{ open: 'p2-lab-fes' }] },
  { url: U2, name: 'c16-lab-fes-predict', steps: [{ open: 'p2-lab-fes' }, { act: ['labJump', 'mixedTested'] }, { js: "document.querySelector('[data-act=heat]').click()" }] },
  { url: U2, name: 'c17-lab-fes-done', steps: [{ open: 'p2-lab-fes' }, ...LAB('p2-lab-fes')], wait: 1500 },
  { url: U2, name: 'c18-lab-fes-data', steps: [{ open: 'p2-lab-fes' }, ...LAB('p2-lab-fes'), { act: ['labLens', false] }, { act: ['labdata:p2-fes-data', false] }, { js: "document.querySelector('.task-card').scrollTop=9999" }], wait: 1000 },
  { url: U2, name: 'c19-lab-mg-start', steps: [{ open: 'p2-lab-mg' }] },
  { url: U2, name: 'c20-lab-mg-burning', steps: [{ open: 'p2-lab-mg' }, { act: ['labJump', 'burning'] }, { act: ['labLens', true] }], wait: 1800 },
  { url: U2, name: 'c21-lab-mg-done', steps: [{ open: 'p2-lab-mg' }, ...LAB('p2-lab-mg'), { act: ['labdata:p2-mg-data'] }, { js: "document.querySelector('.task-card').scrollTop=9999" }], wait: 1800 },
  { url: U2, name: 'c22-lab-el-running', steps: [{ open: 'p2-lab-el' }, { act: ['labJump', 'running'] }, { act: ['labLens', true] }], wait: 3000 },
  { url: U2, name: 'c23-lab-el-done', steps: [{ open: 'p2-lab-el' }, ...LAB('p2-lab-el'), { act: ['labLens', false] }, { act: ['labJump', 'done'] }, { js: "document.querySelector('.task-card').scrollTop=9999" }], wait: 1200 },
  { url: U2, name: 'c24-lab-sugar-heating', steps: [{ open: 'p2-lab-sugar' }, { act: ['labJump', 'heating'] }, { act: ['labLens', true] }], wait: 1800 },
  { url: U2, name: 'c25-lab-sugar-done', steps: [{ open: 'p2-lab-sugar' }, ...LAB('p2-lab-sugar')], wait: 1800 },
  { url: U2, name: 'c26-energy', steps: [{ open: 'p2-energy' }] },
  { url: U2, name: 'c27-count', steps: [{ open: 'p2-count' }] },
  { url: U2, name: 'c28-count-wrong', steps: [{ open: 'p2-count' }, { act: ['count:p2-count-task', false] }, { js: "document.querySelector('.p-main').scrollTop=9999" }] },
  { url: U2, name: 'c29-complete', steps: [{ open: 'p2-complete' }] },
  { url: U2, name: 'c30-complete-added', steps: [{ open: 'p2-complete' }, { js: "const l=document.querySelector('.ca-layer'); const r=l.getBoundingClientRect(); for (const [x,y] of [[.2,.2],[.35,.8]]) l.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:r.left+r.width*x,clientY:r.top+r.height*y}))" }, { js: "document.querySelector('.ca-check').click()" }] },
  { url: U2, name: 'c31-mistake', steps: [{ open: 'p2-mistake' }] },
  { url: U2, name: 'c32-mistake-select', steps: [{ open: 'p2-mistake' }, { js: "document.querySelector('.mk-card[data-i=\"1\"]').click()" }, { js: "document.querySelector('button.chip[data-el]').click()" }, { js: "document.querySelector('button[data-ch=missing]').click()" }, { js: "document.querySelector('.mk-what').scrollIntoView({ block: 'center' })" }] },
  { url: U2, name: 'c33-draw', steps: [{ open: 'p2-draw' }] },
  { url: U2, name: 'c34-draw-filled', steps: [{ open: 'p2-draw' }, { act: ['draw:p2-draw-task'] }] },
  { url: U2, name: 'c35-exit', steps: [{ act: ['predict:p2-pred-atoms', 'האטומים נשארים ורק מתחברים אחרת'] }, { open: 'p2-exit' }] },
  { url: U2, name: 'c36-summary', steps: [{ open: 'p2-summary' }] },
];

// שלב ד: ציונים. כל צילום עובר על החלק כולו ואז משנה מצב (טעויות, בדיקת מורה) ופותח סיכום או בית
const U1 = 'index.html#/p1/p1-riddle';
const REVIEW = (pts, partComment) => ({ js: `(() => { const p = window.__unit.store.p; p.review = { items: {}, parts: {} };
  for (const [id, it] of Object.entries(p.items)) if (['open', 'voice', 'photo', 'drawing'].includes(it.kind)) p.review.items[id] = { points: ${pts}, comment: id === 'p1-voice' ? 'הסבר ברור, וחסר רק להזכיר שהקשרים נשברים.' : undefined, at: Date.now() };
  ${partComment ? `p.review.parts.p1 = { comment: '${partComment}', at: Date.now() };` : ''} })()` });
const WEAK = { js: `(() => { const it = window.__unit.store.p.items;
  Object.assign(it['p1-rev-q1'], { attempts: 2, correct: false, misconceptions: ['M6'] });
  Object.assign(it['p1-v2-q1'], { attempts: 2, hints: 2, misconceptions: ['M5'] });
  Object.assign(it['p1-sort-game'], { attempts: 2, correct: false, score: 0.5, misconceptions: ['M1'] });
  Object.assign(it['p1-v3-q2'], { attempts: 2, correct: false }); })()` };
const HOME = { js: "location.hash = '#/home'" };
const SHOTS_D = [
  { url: U1, name: 'd01-p1-summary-provisional', steps: [{ solve: 'p1' }, { open: 'p1-summary' }], tall: 1700 },
  { url: U1, name: 'd02-p1-summary-weak', steps: [{ solve: 'p1' }, WEAK, { open: 'p1-summary' }], tall: 1700 },
  { url: U1, name: 'd03-p1-summary-final', steps: [{ solve: 'p1' }, WEAK, REVIEW(2, 'עבודה יפה! שים לב להבדל בין יסוד לתרכובת.'), { open: 'p1-summary' }], tall: 1700 },
  { url: U1, name: 'd04-p1-summary-no-hw', steps: [{ solve: 'p1' }, { js: "for (const k of ['hw-photo', 'hw-compounds']) delete window.__unit.store.p.items[k]" }, { open: 'p1-summary' }], tall: 1700 },
  { url: U1, name: 'd05-home-p1-graded', steps: [{ solve: 'p1' }, REVIEW(3), { open: 'p1-summary' }, HOME] },
  { url: U1, name: 'd06-home-unit-grade', plain: true, steps: [{ solve: 'p1' }, { open: 'p1-summary' }, { solve: 'p2' }, { open: 'p2-summary' }, REVIEW(3), HOME] },
];
async function runStep(page, s) {
  if (s.wait) return wait(s.wait);
  if (s.open) {
    await page.evaluate((id) => {
      const u = window.__unit;
      const part = id.startsWith('p2') ? 'p2' : 'p1';
      const p = (u.store.p.parts[part] ??= { current: id, maxIndex: 0 });
      p.maxIndex = 99;
      if (id === 'hw-detective' || id === 'p1-summary') p.finishedAt ??= Date.now();
      u.player.open(id);
    }, s.open);
  } else if (s.act) {
    await page.evaluate(([n, ...a]) => window.__unit.act(n, ...a), s.act);
  } else if (s.js) {
    await page.evaluate(s.js);
  } else if (s.solve) {
    await solvePart(page, s.solve);
  }
  await wait(350);
}

// מעבר מלא על חלק דרך ווי הבדיקה (כמו בבדיקות מקצה לקצה), כדי לצלם סיכום עם ציון אמיתי
const SOLVE_ORDER = ['predict:', 'rxEnd', 'watchVideo', 'lab:', 'labdata:', 'answer:', 'match:', 'write:', 'build:', 'mf:', 'table:', 'sort:', 'sortCheck', 'count:', 'complete:', 'mistake:', 'draw:', 'fakeMedia:', 'open:', 'self:', 'cform:'];
async function solvePart(page, partId) {
  const rank = (n) => { const i = SOLVE_ORDER.findIndex((p) => n.startsWith(p)); return i < 0 ? 99 : i; };
  const ids = await page.evaluate(async (pid) => {
    const ids = window.__parts[pid];
    if (!location.hash.startsWith('#/' + pid + '/')) { location.hash = '#/' + pid + '/' + ids[0]; await new Promise((r) => setTimeout(r, 800)); }
    const u = window.__unit;
    (u.store.p.parts[pid] ??= { current: ids[0], maxIndex: 0 }).maxIndex = 99;
    return ids;
  }, partId);
  for (const id of ids) {
    await page.evaluate(([x, pid]) => { const u = window.__unit; if (x.startsWith('hw')) u.store.p.parts[pid].finishedAt ??= Date.now(); u.player.open(x); }, [id, partId]);
    await wait(300);
    const done = new Set();
    for (let round = 0; round < 6; round++) {
      const acts = (await page.evaluate(() => window.__unit?.player ? window.__unit.actions() : [])).filter((n) => !done.has(n) && rank(n) < 99).sort((a, b) => rank(a) - rank(b));
      if (!acts.length) break;
      for (const n of acts) { done.add(n); await page.evaluate((x) => window.__unit.act(x), n); await wait(120); }
    }
  }
}

const server = await createServer({ server: { port: 5199, strictPort: true }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
// בדפדפן עם SwiftShader הציור נתקע אחרי ניסויי החימום, לכן צילומי מעבדה רצים בדפדפן רגיל (בלי WebGL).
const plain = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'he-IL' });

let errors = 0;
const LIST = STAGE === 'stage-b' ? SHOTS_B : STAGE === 'stage-c' ? SHOTS_C : STAGE === 'stage-d' ? SHOTS_D : SHOTS;
for (const shot of LIST.filter((s) => s.name.includes(filter) || s.url.includes(filter))) {
  if (STAGE === 'stage-b' || STAGE === 'stage-c' || STAGE === 'stage-d') {
    const ctx = await (shot.plain || shot.name.includes('-lab-') ? plain : browser).newContext({ viewport: shot.mobile ? { width: 390, height: 844 } : { width: 1440, height: shot.tall ?? 900 }, deviceScaleFactor: 1, locale: 'he-IL', isMobile: !!shot.mobile });
    if (!shot.noSession) await ctx.addInitScript(() => sessionStorage.setItem('cmp8:session', JSON.stringify({ name: 'נועה לוי', cls: 'ח2' })));
    await ctx.addInitScript(() => { if (!localStorage.getItem('cmp8:api')) localStorage.setItem('cmp8:api', 'local'); });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => { errors++; console.log(`  [${shot.name}] page error: ${e.message}`); });
    page.on('console', (m) => { if (m.type() === 'error') { errors++; console.log(`  [${shot.name}] console: ${m.text()}`); } });
    await page.goto(`http://localhost:5199/${shot.url}`, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await wait(800);
    try {
      for (const s of shot.steps ?? []) await runStep(page, s);
    } catch (e) { errors++; console.log(`  [${shot.name}] step failed: ${e.message}`); }
    await wait(shot.wait ?? 700);
    await snap(page, { path: `${OUT}/${shot.name}.png` });
    console.log('✓', shot.name);
    await ctx.close();
    continue;
  }
  await context.addInitScript(() => { if (!localStorage.getItem('cmp8:api')) localStorage.setItem('cmp8:api', 'local'); });
  const page = await context.newPage();
  page.on('pageerror', (e) => { errors++; console.log(`  [${shot.name}] page error: ${e.message}`); });
  page.on('console', (m) => { if (m.type() === 'error') { errors++; console.log(`  [${shot.name}] console: ${m.text()}`); } });
  await page.goto(`http://localhost:5199/${shot.url}`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await wait(900);
  if (shot.run) {
    await page.evaluate(shot.run);
  }
  await wait(shot.wait ?? 700);
  await snap(page, { path: `${OUT}/${shot.name}.png`, fullPage: !!shot.full });
  console.log('✓', shot.name);
  await page.close();
}

// SwiftShader לפעמים מפסיק לצייר אחרי אנימציות SVG ארוכות; שינוי DOM קטן מעיר אותו.
async function snap(page, opts) {
  for (let i = 0; i < 4; i++) {
    try { return await page.screenshot({ ...opts, timeout: 8000 }); }
    catch {
      await page.evaluate(() => { const d = document.createElement('div'); document.body.appendChild(d); requestAnimationFrame(() => d.remove()); });
      await new Promise((r) => setTimeout(r, 300));
    }
  }
  return page.screenshot(opts);
}

await browser.close();
await plain.close();
await server.close();
console.log(errors ? `\n${errors} שגיאות בקונסול` : '\nללא שגיאות');
