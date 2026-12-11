/**
 * היחידה "תרכובות": כניסה (שם + כיתה), מסך בית, ונגן החלקים.
 * ניתוב פשוט בכתובת: #/home, #/p1/<מסך>.
 * תצוגת מורה: ?preview=1 (בלי נעילות, רואים משבצות ריקות לסרטונים חיצוניים).
 */
import '../styles/base.css';
import '../styles/layout.css';
import './unit.css';
import { Store } from './store';
import { PartPlayer } from './player';
import { gradeChipHTML, partGrade, statusPill, unitGrade } from './grades';
import type { PartContent } from './types';
import { h } from './ui';
import { icon } from '../ui/icons';
import part1Json from '../../content/part1.json';
import part2Json from '../../content/part2.json';
import { getAdapter, setCode, studentKey, RemoteAdapter, LocalAdapter } from '../data';

const PARTS: PartContent[] = [part1Json as unknown as PartContent, part2Json as unknown as PartContent];
// לבדיקות ולצילומים: סדר המסכים בכל חלק (בלי מסך הסיכום), ואחריהם שיעורי הבית
(window as any).__parts = Object.fromEntries(PARTS.map((p) => [p.id, [...p.screens.filter((s) => !s.blocks.some((b) => b.type === 'summary')).map((s) => s.id), ...(p.homework ?? []).map((s) => s.id)]]));
export const CLASSES = ['ח1', 'ח2', 'ח3', 'ח4'];
const SESSION = 'cmp8:session';
const params = new URLSearchParams(location.search);
const preview = params.get('preview') === '1';

document.documentElement.lang = 'he';
document.documentElement.dir = 'rtl';
const root = h('div', 'unit-root');
document.body.appendChild(root);

let store: Store | null = null;
let player: PartPlayer | null = null;

async function boot() {
  const s = preview ? { name: 'תצוגת מורה', cls: 'מורה' } : readSession();
  if (s) { await signIn(s.name, s.cls); route(); }
  else showLogin();
}

function readSession(): { name: string; cls: string } | null {
  try { return JSON.parse(sessionStorage.getItem(SESSION) ?? 'null'); } catch { return null; }
}

async function signIn(name: string, cls: string) {
  // תצוגת מורה לא נשמרת בשרת, כדי שלא תופיע כתלמיד בלוח הבקרה
  const r = await Store.open(name, cls, preview ? new LocalAdapter() : getAdapter());
  store = r.store;
  if (!preview) sessionStorage.setItem(SESSION, JSON.stringify({ name: store.p.student.name, cls }));
  (window as any).__unit = Object.assign((window as any).__unit ?? {}, { store });
  return r.returning;
}

function route() {
  if (!store) return showLogin();
  const [partId, screenId] = location.hash.replace(/^#\/?/, '').split('/');
  const part = PARTS.find((p) => p.id === partId);
  if (part) openPart(part, screenId);
  else showHome();
}

window.addEventListener('hashchange', () => {
  // ניווט בכתובת בתוך אותו חלק: הנגן מחליט אם מותר
  const [partId, screenId] = location.hash.replace(/^#\/?/, '').split('/');
  if (player && player.part.id === partId && screenId) player.open(screenId);
  else if (location.hash === '#/home') showHome();
  else if (store) route();
});

// ---------------------------------------------------------------- כניסה
function showLogin() {
  player?.destroy(); player = null;
  // קוד אישי נדרש רק כשהנתונים נשמרים בשרת של המורה
  const adapter = getAdapter();
  const withCode = adapter instanceof RemoteAdapter;
  root.innerHTML = `
    <div class="login">
      <div class="login-art" aria-hidden="true">${loginArt()}</div>
      <form class="card login-card" novalidate>
        <div class="brand-row"><span class="brand-mark">${icon('atom')}</span><span>מדעי החומר · כיתה ח'</span></div>
        <h1>תרכובות</h1>
        <p class="muted">יחידת לימוד עצמאית: מהשפה הכימית ועד יצירה ופירוק של תרכובות.</p>
        <div class="field">
          <label for="name">שם פרטי ושם משפחה</label>
          <input class="input" id="name" autocomplete="off" required>
        </div>
        <div class="field">
          <span id="cls-label">כיתה</span>
          <div class="segmented cls-pick" role="radiogroup" aria-labelledby="cls-label">${CLASSES.map((c) => `<button type="button" role="radio" data-c="${c}" aria-pressed="false">${c}</button>`).join('')}</div>
        </div>
        ${withCode ? `<div class="field">
          <label for="code">קוד אישי</label>
          <input class="input login-code" id="code" inputmode="numeric" autocomplete="off" maxlength="8" dir="ltr" aria-describedby="code-hint">
          <span class="field-hint" id="code-hint">4 ספרות, מהכרטיס שקיבלת מהמורה.</span>
        </div>` : ''}
        <div class="login-err" aria-live="polite"></div>
        <button class="btn btn-primary btn-block" type="submit">כניסה ${icon('arrowLeft')}</button>
        <p class="login-note">${icon('info')} חשוב לכתוב את השם בדיוק באותה צורה בכל פעם, כדי להמשיך מהמקום שבו עצרת.</p>
      </form>
    </div>`;
  let cls = '';
  root.querySelectorAll<HTMLButtonElement>('[data-c]').forEach((b) => b.addEventListener('click', () => {
    cls = b.dataset.c!;
    root.querySelectorAll('[data-c]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  }));
  const form = root.querySelector('form')!;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = (root.querySelector('#name') as HTMLInputElement).value.trim().replace(/\s+/g, ' ');
    const err = root.querySelector<HTMLElement>('.login-err')!;
    if (name.length < 2) { err.innerHTML = `<div class="feedback feedback-bad">${icon('x')}<div>כתוב את השם שלך.</div></div>`; return; }
    if (!name.includes(' ')) { err.innerHTML = `<div class="feedback feedback-bad">${icon('x')}<div>כתוב שם פרטי <strong>ושם משפחה</strong>.</div></div>`; return; }
    if (!cls) { err.innerHTML = `<div class="feedback feedback-bad">${icon('x')}<div>בחר כיתה.</div></div>`; return; }
    let finalName = name;
    if (adapter instanceof RemoteAdapter) {
      const code = ((root.querySelector('#code') as HTMLInputElement | null)?.value ?? '').replace(/\D/g, '');
      const btn = form.querySelector<HTMLButtonElement>('[type=submit]')!;
      btn.disabled = true;
      err.innerHTML = '';
      const r = await adapter.login(studentKey(cls, name), code);
      btn.disabled = false;
      if (!r.ok && r.error !== 'offline') {
        const msg = {
          'bad-code': code ? 'הקוד לא נכון. בדוק את הכרטיס שקיבלת מהמורה.' : 'כתוב את הקוד האישי שקיבלת מהמורה.',
          'not-in-roster': `לא מצאנו את השם הזה ברשימה של כיתה ${cls}. בדוק את האיות ואת הכיתה. אם זה לא עוזר, פנה למורה.`,
          locked: 'היו יותר מדי ניסיונות. חכה 10 דקות, או פנה למורה.',
        }[r.error];
        err.innerHTML = `<div class="feedback feedback-bad">${icon('x')}<div>${msg}</div></div>`;
        (root.querySelector(r.error === 'not-in-roster' ? '#name' : '#code') as HTMLInputElement | null)?.focus();
        return;
      }
      // אין חיבור: אי אפשר לבדוק את הקוד עכשיו. ממשיכים עם מה שיש במחשב, והשרת יבדוק כשהרשת תחזור
      if (r.ok && r.student) finalName = r.student.name;
      setCode(code);
    }
    const returning = await signIn(finalName, cls);
    sessionStorage.setItem('cmp8:welcome', returning ? 'back' : 'new');
    showHome();
  });
  (root.querySelector('#name') as HTMLInputElement).focus();
}

// ---------------------------------------------------------------- מסך בית
function showHome() {
  if (!store) return showLogin();
  player?.destroy(); player = null;
  if (location.hash !== '#/home') history.replaceState(null, '', '#/home');
  const st = store;
  const s = st.p.student;
  const welcome = sessionStorage.getItem('cmp8:welcome');
  sessionStorage.removeItem('cmp8:welcome');
  const first = s.name.split(' ')[0];
  const cards = PARTS.map((p, idx) => {
    const pr = st.p.parts[p.id];
    // חלק נפתח אחרי שהחלק הקודם הסתיים (בתצוגת מורה הכול פתוח)
    const prev = PARTS[idx - 1];
    const locked = !!prev && !st.p.parts[prev.id]?.finishedAt && !pr && !preview;
    const done = p.screens.filter((x) => st.p.screens[x.id]?.done).length;
    const cur = pr ? p.screens.find((x) => x.id === pr.current) : null;
    const g = pr?.finishedAt ? partGrade(p, st.p) : null;
    const status = pr?.finishedAt ? 'הושלם' : pr ? `בתהליך: ${done} מתוך ${p.screens.length} מסכים` : 'עוד לא התחלת';
    return `
      <article class="card part-card ${locked ? 'is-soon' : ''}">
        <div class="part-num">חלק ${p.id.slice(1)}</div>
        <h2>${p.title.replace(/^חלק \d+: /, '')}</h2>
        <p class="muted">${p.subtitle}</p>
        <div class="part-meta">${icon('clock')} כ-${p.minutes} דקות · ${p.screens.length} מסכים</div>
        <div class="progress"><span style="width:${(done / p.screens.length) * 100}%"></span></div>
        <div class="part-status ${pr?.finishedAt ? 'is-done' : ''}">${locked ? `${icon('lock')} נפתח אחרי שתסיים את חלק ${prev!.id.slice(1)}` : status}${cur && !pr?.finishedAt ? ` · המסך הבא: ${cur.title}` : ''}</div>
        ${g ? `<div class="part-grade">${gradeChipHTML(g)}${g.comment ? '<span class="muted">יש הערה מהמורה</span>' : ''}</div>` : ''}
        <button type="button" class="btn btn-primary" data-part="${p.id}" ${locked ? 'disabled' : ''}>${pr ? (pr.finishedAt ? 'חזרה לחלק' : 'המשך מאיפה שעצרתי') : 'התחל'} ${icon('arrowLeft')}</button>
      </article>`;
  }).join('');
  const allDone = PARTS.every((p) => st.p.parts[p.id]?.finishedAt);
  const ug = allDone ? unitGrade(PARTS, st.p) : null;
  const p1 = PARTS[0];
  const hw = p1.homework?.[0];
  const hwOpen = !!st.p.parts[p1.id]?.finishedAt || preview;
  const hwDone = hw ? !!st.p.screens[hw.id]?.done : false;
  root.innerHTML = `
    <div class="home">
      <header class="app-header">
        <div class="brand"><span class="brand-mark">${icon('atom')}</span> תרכובות · כיתה ח'</div>
        <span class="spacer"></span>
        <span class="student-chip">${icon('user')} ${s.name} · ${s.cls}</span>
        <button type="button" class="btn btn-ghost btn-sm" data-logout>${icon('logout')} יציאה</button>
      </header>
      <main class="home-main">
        <section class="home-hero">
          <h1>${welcome === 'back' ? `שמחים שחזרת, ${first}!` : `שלום ${first}!`}</h1>
          <p>${welcome === 'back' ? 'כל מה שעשית נשמר. אפשר להמשיך בדיוק מהמקום שבו עצרת.' : 'ביחידה הזאת תלמד לבד, בקצב שלך: סרטונים, הדמיות, ניסויים וירטואליים ושאלות. כל מה שתעשה נשמר אוטומטית.'}</p>
        </section>
        <section class="part-grid">
          ${cards}
        </section>
        ${ug ? `<section class="card unit-grade"><div><h3>ציון היחידה</h3><p class="muted">ממוצע הציונים של שני החלקים</p></div><div class="unit-grade-num"><span class="grade-big">${ug.grade}</span>${statusPill(ug)}</div></section>` : ''}
        ${hw ? `<section class="card hw-home ${hwOpen ? '' : 'is-locked'}">
          <div class="hw-ico">${icon(hwOpen ? 'camera' : 'lock')}</div>
          <div><h3>${hw.title}</h3><p class="muted">${hwOpen ? (hwDone ? 'הוגש. אפשר לפתוח ולעדכן.' : 'משימה לבית: צילום תווית בטלפון וזיהוי שתי תרכובות.') : 'נפתח אחרי שתסיים את חלק 1.'}</p></div>
          <button type="button" class="btn ${hwDone ? 'btn-secondary' : 'btn-primary'}" data-hw ${hwOpen ? '' : 'disabled'}>${hwDone ? 'פתח' : 'למשימה'} ${icon('arrowLeft')}</button>
        </section>` : ''}
      </main>
    </div>`;
  root.querySelectorAll<HTMLButtonElement>('[data-part]').forEach((b) => b.addEventListener('click', () => openPart(PARTS.find((p) => p.id === b.dataset.part)!)));
  root.querySelector('[data-hw]')?.addEventListener('click', () => openPart(p1, hw!.id));
  root.querySelector('[data-logout]')!.addEventListener('click', async () => {
    // שולחים לשרת לפני היציאה, אבל לא מחכים יותר מכמה שניות (מה שלא נשלח נשאר בתור ויישלח בהמשך)
    await Promise.race([store?.flush(), new Promise((r) => setTimeout(r, 6000))]);
    sessionStorage.removeItem(SESSION);
    setCode('');
    store = null;
    history.replaceState(null, '', location.pathname + location.search);
    showLogin();
  });
}

function openPart(part: PartContent, screenId?: string) {
  if (!store) return showLogin();
  player?.destroy();
  root.innerHTML = '';
  player = new PartPlayer(root, part, store, { preview, onHome: () => showHome() });
  player.open(screenId);
}

function loginArt() {
  // איור מופשט: שלוש מולקולות מוכרות, בצבעים המוסכמים
  const atom = (x: number, y: number, r: number, c: string, t: string, tc = '#fff') =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="rgba(0,0,0,.25)" stroke-width="1.5"/><text x="${x}" y="${y + r * 0.33}" text-anchor="middle" font-family="Rubik, Arial" font-weight="600" font-size="${r * 0.9}" fill="${tc}">${t}</text>`;
  return `<svg viewBox="0 0 520 520">
    <g opacity=".95">
      ${atom(140, 150, 46, '#E0322B', 'O')}${atom(92, 206, 30, '#F4F6F8', 'H', '#1B2433')}${atom(194, 206, 30, '#F4F6F8', 'H', '#1B2433')}
      ${atom(360, 290, 44, '#3B4048', 'C')}${atom(268, 290, 40, '#E0322B', 'O')}${atom(452, 290, 40, '#E0322B', 'O')}
      ${atom(180, 410, 42, '#3060D8', 'N')}${atom(116, 444, 28, '#F4F6F8', 'H', '#1B2433')}${atom(244, 444, 28, '#F4F6F8', 'H', '#1B2433')}${atom(180, 344, 28, '#F4F6F8', 'H', '#1B2433')}
    </g></svg>`;
}

boot();
