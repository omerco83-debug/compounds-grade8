/**
 * לוח הבקרה למורה: טבלת תלמידים, מפת חום, תפיסות שגויות, בדיקת עבודות עם מחוון,
 * סימוני חשד וייצוא CSV. קורא מהשרת (Apps Script) עם קוד המורה, או מהדפדפן הזה במצב בדיקה.
 */
import '../styles/base.css';
import '../styles/layout.css';
import '../unit/unit.css';
import './teacher.css';
import config from '../../content/config.json';
import miscJson from '../../content/misconceptions.json';
import part1Json from '../../content/part1.json';
import part2Json from '../../content/part2.json';
import type { Block, PartContent, Screen } from '../unit/types';
import type { MediaRecord, Progress, Review } from '../data/adapter';
import { gradePart, gradeUnit, STATUS_LABEL, type ItemGrade, type PartGrade, type UnitGrade } from '../core/grading';
import { FLAG_LABEL, screenMedians, studentFlags, type Flag } from '../core/flags';
import { fillLab, personalLabData } from '../core/labData';
import { SCORING } from '../unit/grades';
import { rt, dateTimeHe } from '../unit/ui';
import { icon } from '../ui/icons';
import { atomDefs, atomSVG } from '../ui/particles';
import { LocalSource, RemoteSource, type TeacherSource } from './source';
import { parseNames, type RosterRow } from '../core/roster';

const PARTS = [part1Json, part2Json] as unknown as PartContent[];
const CLASSES = (config as { classes: string[] }).classes;
const MISC = (miscJson as { misconceptions: { id: string; short: string; fix: string }[] }).misconceptions;
const TOKEN = 'cmp8:teacher';
const API = 'cmp8:teacher-api';

const TYPE_LABEL: Record<string, string> = {
  mcq: 'שאלה', 'symbol-write': 'כתיבת סמלים', table: 'טבלה', sort: 'מיון', match: 'התאמה', 'builder-tasks': 'בניית מולקולות',
  'model-formula': 'נוסחה מדגם', 'compounds-form': 'טופס תרכובות', 'lab-data': 'נתוני ניסוי', 'atom-count': 'ספירת אטומים',
  'complete-after': 'השלמת איור', 'find-mistake': 'מצא את הטעות', open: 'תשובה פתוחה', voice: 'הקלטה', photo: 'צילום', 'particle-draw': 'ציור חלקיקים',
};

// ---------------------------------------------------------------- אינדקס התוכן
interface Where { part: PartContent; screen: Screen; block: Block }
const INDEX = new Map<string, Where>();
for (const part of PARTS) for (const screen of [...part.screens, ...(part.homework ?? [])]) for (const block of [...(screen.stage ? [screen.stage] : []), ...screen.blocks]) INDEX.set(block.id, { part, screen, block });
const screenTitle = (sid: string) => { for (const p of PARTS) { const s = [...p.screens, ...(p.homework ?? [])].find((x) => x.id === sid); if (s) return s.title; } return sid; };

// ---------------------------------------------------------------- מצב
let source: TeacherSource | null = null;
let students: Progress[] = [];
let roster: RosterRow[] = [];
let rosterOk = true;
let editing = '';
let freshCode = '';
let cls = 'all';
let tab = 'students';
let grades = new Map<string, UnitGrade>();
let flags = new Map<string, Flag[]>();
let heatPart = PARTS[0].id;
let loadedAt = 0;
const review = { task: '', onlyPending: true, idx: 0 };

const root = document.createElement('div');
root.className = 'teacher';
document.body.appendChild(root);
document.documentElement.lang = 'he';
document.documentElement.dir = 'rtl';
(window as any).__teacher = { get students() { return students; }, setTab: (t: string) => { tab = t; render(); }, setClass: (c: string) => { cls = c; render(); }, openStudent: (k: string) => openStudent(k), review, printArea: (c: string) => printArea(c), get roster() { return roster; } };

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const apiUrl = () => localStorage.getItem(API) || (config as { appsScriptUrl?: string }).appsScriptUrl || '';
const visible = () => students.filter((s) => cls === 'all' || s.student.cls === cls).sort((a, b) => a.student.cls.localeCompare(b.student.cls, 'he') || a.student.name.localeCompare(b.student.name, 'he'));

// ---------------------------------------------------------------- כניסה
function showLogin(err = '') {
  const url = apiUrl();
  root.innerHTML = `
    <div class="t-login">
      <div class="card t-login-card">
        <div class="brand"><span class="brand-mark">${icon('atom')}</span> לוח בקרה למורה · תרכובות</div>
        ${url ? `
          <p>הכנס את קוד המורה שקיבלת בהקמת השרת (ביומן של Apps Script).</p>
          <label class="t-field"><span>קוד מורה</span><input id="token" type="password" autocomplete="off" value="${esc(localStorage.getItem(TOKEN) ?? '')}"></label>
          <button type="button" class="btn btn-primary btn-block" data-remote>${icon('arrowLeft')} כניסה</button>` : `
          <p>עדיין לא הוגדר שרת (appsScriptUrl ב-content/config.json). בינתיים אפשר לראות את לוח הבקרה עם נתונים שנשמרו בדפדפן הזה, או להדביק כתובת שרת לבדיקה.</p>
          <label class="t-field"><span>כתובת Web app (לא חובה)</span><input id="api" dir="ltr" placeholder="https://script.google.com/macros/s/.../exec"></label>
          <label class="t-field"><span>קוד מורה</span><input id="token" type="password" autocomplete="off"></label>
          <button type="button" class="btn btn-primary btn-block" data-remote>${icon('arrowLeft')} כניסה לשרת</button>`}
        <button type="button" class="btn btn-ghost btn-block" data-local>${icon('computer')} מצב בדיקה: נתונים מהדפדפן הזה</button>
        <div class="t-err">${err ? `<div class="feedback feedback-bad">${icon('x')}<div>${esc(err)}</div></div>` : ''}</div>
      </div>
    </div>`;
  root.querySelector('[data-remote]')!.addEventListener('click', async (e) => {
    const btn = e.currentTarget as HTMLButtonElement;
    const api = (root.querySelector('#api') as HTMLInputElement | null)?.value.trim();
    if (api) localStorage.setItem(API, api);
    const token = (root.querySelector('#token') as HTMLInputElement).value.trim();
    if (!apiUrl() || !token) return showLogin('חסרים כתובת או קוד.');
    btn.disabled = true; btn.textContent = 'מתחבר…';
    const s = new RemoteSource(apiUrl(), token);
    try { await s.check(); } catch { return showLogin('לא הצלחתי להתחבר. בדוק את הקוד ואת הכתובת.'); }
    localStorage.setItem(TOKEN, token);
    source = s;
    load();
  });
  root.querySelector('[data-local]')!.addEventListener('click', () => { source = new LocalSource(); load(); });
}

async function load() {
  root.innerHTML = `<div class="t-loading">${icon('clock')} טוען את נתוני התלמידים…</div>`;
  try { students = await source!.list(); }
  catch (e) { return showLogin('הטעינה נכשלה: ' + String((e as Error).message)); }
  // שרת ישן (לפני הקודים) לא מכיר את הפעולה: הלשונית תבקש לעדכן את הסקריפט
  try { roster = await source!.roster(); rosterOk = true; } catch { roster = []; rosterOk = false; }
  computeAll();
  loadedAt = Date.now();
  render();
}

function computeAll() {
  grades = new Map(students.map((p) => [p.student.key, gradeUnit(PARTS, p, SCORING)]));
  const med = screenMedians(students);
  flags = new Map(students.map((p) => [p.student.key, studentFlags(p, med)]));
}

// ---------------------------------------------------------------- מסגרת
const TABS: [string, string, string][] = [
  ['students', 'תלמידים', 'user'], ['heat', 'מפת חום', 'table'], ['misc', 'תפיסות שגויות', 'info'],
  ['review', 'בדיקת עבודות', 'check'], ['flags', 'סימוני חשד', 'eye'], ['export', 'ייצוא', 'upload'], ['codes', 'קודים לתלמידים', 'lock'],
];

function render() {
  const vis = visible();
  const pending = vis.reduce((a, p) => a + grades.get(p.student.key)!.parts.reduce((b, g) => b + g.pendingCount, 0), 0);
  const nFlags = vis.filter((p) => flags.get(p.student.key)?.length).length; // תלמידים עם סימון
  root.innerHTML = `
    <header class="app-header t-header">
      <div class="brand"><span class="brand-mark">${icon('atom')}</span> לוח בקרה · תרכובות</div>
      <div class="segmented t-classes">${['all', ...CLASSES].map((c) => `<button type="button" data-cls="${c}" aria-pressed="${cls === c}">${c === 'all' ? 'כל הכיתות' : c}</button>`).join('')}</div>
      <span class="spacer"></span>
      <span class="muted t-src">${esc(source!.label)} · עודכן ${dateTimeHe(loadedAt)}</span>
      <button type="button" class="btn btn-secondary btn-sm" data-reload>${icon('clock')} רענון</button>
      <button type="button" class="btn btn-ghost btn-sm" data-logout>${icon('logout')} יציאה</button>
    </header>
    <nav class="t-tabs">${TABS.map(([id, label]) => `<button type="button" data-tab="${id}" class="${tab === id ? 'is-on' : ''}">${label}${id === 'review' && pending ? ` <span class="t-badge">${pending}</span>` : ''}${id === 'flags' && nFlags ? ` <span class="t-badge is-warn">${nFlags}</span>` : ''}</button>`).join('')}</nav>
    <main class="t-main"></main>
    <div class="t-drawer" hidden></div>`;
  root.querySelectorAll<HTMLButtonElement>('[data-cls]').forEach((b) => b.addEventListener('click', () => { cls = b.dataset.cls!; review.idx = 0; render(); }));
  root.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.tab!; render(); }));
  root.querySelector('[data-reload]')!.addEventListener('click', () => load());
  root.querySelector('[data-logout]')!.addEventListener('click', () => { localStorage.removeItem(TOKEN); source = null; showLogin(); });
  const main = root.querySelector<HTMLElement>('.t-main')!;
  if (!vis.length && tab !== 'codes') { main.innerHTML = `<div class="t-empty">${icon('info')} אין עדיין תלמידים${cls === 'all' ? '' : ` בכיתה ${cls}`}. תלמידים מופיעים כאן אחרי שהם נכנסים ליחידה.</div>`; return; }
  ({ students: tabStudents, heat: tabHeat, misc: tabMisc, review: tabReview, flags: tabFlags, export: tabExport, codes: tabCodes } as Record<string, (m: HTMLElement, v: Progress[]) => void>)[tab](main, vis);
}

// ---------------------------------------------------------------- תלמידים
function chip(g: PartGrade | UnitGrade | null) {
  if (!g) return '<span class="muted">–</span>';
  return `<span class="grade-chip is-${g.status}"><b>${g.grade}</b> ${STATUS_LABEL[g.status]}</span>`;
}
function partCell(p: Progress, part: PartContent, g: PartGrade) {
  const pr = p.parts[part.id];
  if (!pr) return '<span class="muted">לא התחיל</span>';
  const done = part.screens.filter((s) => p.screens[s.id]?.done).length;
  return `<div class="t-part"><div class="progress"><span style="width:${(done / part.screens.length) * 100}%"></span></div><span class="muted">${done}/${part.screens.length}</span>${chip(g)}</div>`;
}

function tabStudents(main: HTMLElement, vis: Progress[]) {
  main.innerHTML = `
    <div class="t-summary">
      <div class="card t-stat"><b>${vis.length}</b><span>תלמידים</span></div>
      ${PARTS.map((part, i) => { const gs = vis.map((p) => grades.get(p.student.key)!.parts[i]); const fin = vis.filter((p) => p.parts[part.id]?.finishedAt); const avg = fin.length ? Math.round(fin.reduce((a, p) => a + grades.get(p.student.key)!.parts[i].grade, 0) / fin.length) : null;
        return `<div class="card t-stat"><b>${fin.length}</b><span>סיימו את חלק ${i + 1}</span><small class="muted">${avg === null ? '' : `ממוצע ${avg}`} · ${gs.filter((g) => g.pendingCount).length} מחכים לבדיקה</small></div>`; }).join('')}
    </div>
    <table class="t-table">
      <thead><tr><th>שם</th><th>כיתה</th>${PARTS.map((_, i) => `<th>חלק ${i + 1}</th>`).join('')}<th>ציון היחידה</th><th>לבדיקה</th><th>סימונים</th><th>פעילות אחרונה</th></tr></thead>
      <tbody>${vis.map((p) => {
        const u = grades.get(p.student.key)!;
        const pend = u.parts.reduce((a, g) => a + g.pendingCount, 0);
        const fl = flags.get(p.student.key)!.length;
        const allDone = PARTS.every((pt) => p.parts[pt.id]?.finishedAt);
        return `<tr data-key="${esc(p.student.key)}" tabindex="0">
          <td class="t-name">${esc(p.student.name)}</td><td>${esc(p.student.cls)}</td>
          ${PARTS.map((part, i) => `<td>${partCell(p, part, u.parts[i])}</td>`).join('')}
          <td>${allDone ? chip(u) : '<span class="muted">–</span>'}</td>
          <td>${pend ? `<span class="t-badge">${pend}</span>` : ''}</td>
          <td>${fl ? `<span class="t-badge is-warn">${fl}</span>` : ''}</td>
          <td class="muted">${dateTimeHe(p.updatedAt)}</td></tr>`;
      }).join('')}</tbody>
    </table>`;
  main.querySelectorAll<HTMLElement>('tr[data-key]').forEach((tr) => {
    tr.addEventListener('click', () => openStudent(tr.dataset.key!));
    tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') openStudent(tr.dataset.key!); });
  });
}

function itemLabel(i: ItemGrade) { return `${rt(screenTitle(i.screen))} · ${TYPE_LABEL[i.type] ?? i.type}`; }
const pct = (x: number | null) => (x === null ? '–' : `${Math.round(x * 100)}`);

function openStudent(key: string) {
  const p = students.find((s) => s.student.key === key);
  if (!p) return;
  const u = grades.get(key)!;
  const dr = root.querySelector<HTMLElement>('.t-drawer')!;
  const fl = flags.get(key) ?? [];
  dr.hidden = false;
  dr.innerHTML = `
    <div class="t-drawer-scrim" data-close></div>
    <aside class="t-drawer-panel" role="dialog" aria-label="פרטי תלמיד">
      <header><h2>${esc(p.student.name)} <span class="muted">· ${esc(p.student.cls)}</span></h2><button type="button" class="btn btn-ghost btn-icon" data-close aria-label="סגירה">${icon('x')}</button></header>
      ${fl.length ? `<div class="feedback feedback-hint">${icon('eye')}<div><b>סימוני חשד:</b><ul>${fl.map((f) => `<li>${FLAG_LABEL[f.kind]}: ${esc(f.text)} <span class="muted">(${rt(INDEX.get(f.ref) ? screenTitle(INDEX.get(f.ref)!.screen.id) : screenTitle(f.ref))})</span></li>`).join('')}</ul></div></div>` : ''}
      ${PARTS.map((part, i) => { const g = u.parts[i]; const ov = p.review?.parts[part.id];
        return `<section class="t-sp">
          <h3>חלק ${i + 1}: ${esc(part.title.replace(/^חלק \d+: /, ''))} ${p.parts[part.id] ? chip(g) : '<span class="muted">לא התחיל</span>'}</h3>
          ${p.parts[part.id] ? `<p class="muted">אוטומטי ${g.auto ?? '–'} · מורה ${g.teacher ?? (g.pendingCount ? 'מחכה לבדיקה' : '–')}${g.overridden ? ' · הציון נקבע ידנית' : ''}</p>
          <form class="t-override" data-part="${part.id}">
            <label>ציון ידני <input type="number" min="0" max="100" name="grade" value="${ov?.grade ?? ''}" placeholder="אוטומטי"></label>
            <label class="t-grow">הערה לתלמיד <input name="comment" value="${esc(ov?.comment ?? '')}" placeholder="מוצגת לתלמיד בסיכום החלק"></label>
            <button type="submit" class="btn btn-primary btn-sm">${icon('check')} שמירה</button>
          </form>
          <table class="t-items"><thead><tr><th>משימה</th><th>ציון</th><th>ניסיונות</th><th>רמזים</th><th>תפיסות שגויות</th></tr></thead><tbody>
          ${g.items.map((it) => { const r = p.items[it.id]; return `<tr class="${it.done ? '' : 'is-missing'}"><td>${itemLabel(it)}${it.kind === 'teacher' ? ` <button type="button" class="btn btn-ghost btn-sm" data-review="${it.id}">${it.pending ? 'לבדיקה' : 'פתח'}</button>` : ''}</td><td>${it.done ? pct(it.score) : 'לא נעשה'}${it.pending ? ' <span class="t-badge">מחכה</span>' : ''}</td><td>${r?.attempts ?? ''}</td><td>${r?.hints || ''}</td><td>${it.misconceptions.join(', ')}</td></tr>`; }).join('')}
          </tbody></table>` : ''}
        </section>`; }).join('')}
    </aside>`;
  dr.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => { dr.hidden = true; }));
  dr.querySelectorAll<HTMLButtonElement>('[data-review]').forEach((b) => b.addEventListener('click', () => {
    review.task = b.dataset.review!; review.onlyPending = false; tab = 'review';
    cls = p.student.cls; render();
    review.idx = Math.max(0, reviewQueue(visible()).findIndex((s) => s.student.key === key)); render();
  }));
  dr.querySelectorAll<HTMLFormElement>('.t-override').forEach((f) => f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(f);
    const g = String(fd.get('grade') ?? '').trim();
    const comment = String(fd.get('comment') ?? '').trim();
    const rv: Review = structuredClone(p.review ?? { items: {}, parts: {} });
    if (!g && !comment) delete rv.parts[f.dataset.part!];
    else rv.parts[f.dataset.part!] = { ...(g ? { grade: Math.max(0, Math.min(100, Number(g))) } : {}), ...(comment ? { comment } : {}), at: Date.now() };
    await saveReview(p, rv);
    openStudent(key);
  }));
}

async function saveReview(p: Progress, rv: Review) {
  await source!.saveReview(p.student.key, rv);
  p.review = rv;
  computeAll();
  const keepDrawer = !root.querySelector<HTMLElement>('.t-drawer')!.hidden;
  if (!keepDrawer) render();
  else { const main = root.querySelector<HTMLElement>('.t-main')!; if (tab === 'students') tabStudents(main, visible()); }
}

// ---------------------------------------------------------------- מפת חום
function tabHeat(main: HTMLElement, vis: Progress[]) {
  const pi = PARTS.findIndex((p) => p.id === heatPart);
  const cols = grades.get(vis[0].student.key)!.parts[pi].items;
  const avg = (j: number) => { const xs = vis.map((p) => grades.get(p.student.key)!.parts[pi].items[j]).filter((x) => x.done && x.score !== null); return xs.length ? xs.reduce((a, x) => a + x.score!, 0) / xs.length : null; };
  const color = (x: ItemGrade) => (!x.done ? 'is-none' : x.score === null ? 'is-pending' : `lv-${Math.min(4, Math.floor(x.score * 5))}`);
  main.innerHTML = `
    <div class="t-toolbar"><div class="segmented">${PARTS.map((p, i) => `<button type="button" data-hp="${p.id}" aria-pressed="${p.id === heatPart}">חלק ${i + 1}</button>`).join('')}</div>
      <div class="t-legend"><span class="cell lv-0"></span> 0–19 <span class="cell lv-2"></span> 40–59 <span class="cell lv-4"></span> 80–100 <span class="cell is-pending"></span> מחכה לבדיקה <span class="cell is-none"></span> לא נעשה</div></div>
    <div class="t-heat-wrap"><table class="t-heat">
      <thead><tr><th>תלמיד</th>${cols.map((c, j) => `<th title="${esc(screenTitle(c.screen))} · ${TYPE_LABEL[c.type] ?? c.type}${c.kind === 'teacher' ? ' (מורה)' : ''}"><span>${j + 1}</span></th>`).join('')}<th>ציון</th></tr></thead>
      <tbody>${vis.map((p) => { const g = grades.get(p.student.key)!.parts[pi];
        return `<tr><td class="t-name" data-key="${esc(p.student.key)}">${esc(p.student.name)}</td>${g.items.map((x) => `<td class="cell ${color(x)}" title="${esc(screenTitle(x.screen))}: ${x.done ? pct(x.score) : 'לא נעשה'}"></td>`).join('')}<td>${p.parts[heatPart] ? g.grade : ''}</td></tr>`; }).join('')}
      <tr class="t-avg"><td>ממוצע הכיתה</td>${cols.map((_, j) => { const a = avg(j); return `<td class="cell ${a === null ? 'is-none' : `lv-${Math.min(4, Math.floor(a * 5))}`}">${a === null ? '' : Math.round(a * 100)}</td>`; }).join('')}<td></td></tr>
      </tbody></table></div>
    <ol class="t-heat-key">${cols.map((c) => `<li>${rt(screenTitle(c.screen))} · ${TYPE_LABEL[c.type] ?? c.type}</li>`).join('')}</ol>`;
  main.querySelectorAll<HTMLButtonElement>('[data-hp]').forEach((b) => b.addEventListener('click', () => { heatPart = b.dataset.hp!; render(); }));
  main.querySelectorAll<HTMLElement>('[data-key]').forEach((td) => td.addEventListener('click', () => openStudent(td.dataset.key!)));
}

// ---------------------------------------------------------------- תפיסות שגויות
function tabMisc(main: HTMLElement, vis: Progress[]) {
  const rows = MISC.map((m) => {
    const who = vis.filter((p) => Object.values(p.items).some((it) => it.misconceptions?.includes(m.id)));
    const where = new Map<string, number>();
    for (const p of vis) for (const [id, it] of Object.entries(p.items)) if (it.misconceptions?.includes(m.id)) { const w = INDEX.get(id.split(':')[0]); const t = w ? screenTitle(w.screen.id) : id; where.set(t, (where.get(t) ?? 0) + 1); }
    return { m, who, where };
  }).sort((a, b) => b.who.length - a.who.length);
  main.innerHTML = `<p class="muted">כמה תלמידים בחרו לפחות פעם אחת מסיח או פעולה שמצביעים על כל תפיסה שגויה.</p>
    <div class="t-misc">${rows.map(({ m, who, where }) => `
      <article class="card t-misc-row">
        <div class="t-misc-head"><b>${m.id} · ${rt(m.short)}</b><span>${who.length} מתוך ${vis.length} (${Math.round((who.length / vis.length) * 100)}%)</span></div>
        <div class="t-bar"><span style="width:${(who.length / vis.length) * 100}%"></span></div>
        ${where.size ? `<p class="muted">איפה: ${[...where.entries()].sort((a, b) => b[1] - a[1]).map(([t, n]) => `${rt(t)} (${n})`).join(' · ')}</p>` : ''}
        ${who.length ? `<p class="t-who">${who.map((p) => `<button type="button" class="chip" data-key="${esc(p.student.key)}">${esc(p.student.name)}</button>`).join('')}</p>` : ''}
        <details><summary>איך לטפל</summary><p>${rt(m.fix)}</p></details>
      </article>`).join('')}</div>`;
  main.querySelectorAll<HTMLElement>('[data-key]').forEach((b) => b.addEventListener('click', () => openStudent(b.dataset.key!)));
}

// ---------------------------------------------------------------- בדיקת עבודות
const TEACHER_TASKS = [...INDEX.values()].filter((w) => SCORING.teacherTypes.includes(w.block.type));

function reviewQueue(vis: Progress[]) {
  return vis.filter((p) => p.items[review.task]?.final && (!review.onlyPending || !p.review?.items[review.task]));
}

function tabReview(main: HTMLElement, vis: Progress[]) {
  if (!review.task) review.task = TEACHER_TASKS[0].block.id;
  const w = INDEX.get(review.task)!;
  const q = reviewQueue(vis);
  const submitted = vis.filter((p) => p.items[review.task]?.final);
  const checked = submitted.filter((p) => p.review?.items[review.task]).length;
  review.idx = Math.min(review.idx, Math.max(0, q.length - 1));
  const p = q[review.idx];
  main.innerHTML = `
    <div class="t-toolbar">
      <label class="t-field-inline">משימה <select id="task">${TEACHER_TASKS.map((t) => { const n = vis.filter((s) => s.items[t.block.id]?.final && !s.review?.items[t.block.id]).length;
        return `<option value="${t.block.id}" ${t.block.id === review.task ? 'selected' : ''}>חלק ${t.part.id.slice(1)} · ${esc(screenTitle(t.screen.id))} · ${TYPE_LABEL[t.block.type]}${n ? ` (${n} לבדיקה)` : ''}</option>`; }).join('')}</select></label>
      <label class="t-check"><input type="checkbox" id="only" ${review.onlyPending ? 'checked' : ''}> רק עבודות שלא נבדקו</label>
      <span class="spacer"></span>
      <span class="muted">נבדקו ${checked} מתוך ${submitted.length} שהוגשו${vis.length > submitted.length ? ` · ${vis.length - submitted.length} לא הגישו` : ''}</span>
    </div>
    ${!p ? `<div class="t-empty">${icon('check')} ${submitted.length ? 'כל העבודות במשימה הזאת נבדקו.' : 'אף תלמיד עוד לא הגיש את המשימה הזאת.'}</div>` : `
    <div class="t-review">
      <section class="card t-work">
        <header><h2>${esc(p.student.name)} <span class="muted">· ${esc(p.student.cls)}</span></h2><span class="muted">${review.idx + 1} מתוך ${q.length}</span></header>
        <div class="t-prompt">${rt(fillLab(String((w.block as { prompt?: string }).prompt ?? ''), personalLabData(p.student.key)))}</div>
        <div class="t-answer">${icon('clock')} טוען…</div>
        ${(flags.get(p.student.key) ?? []).filter((f) => f.ref === review.task).map((f) => `<div class="feedback feedback-hint">${icon('eye')}<div><b>${FLAG_LABEL[f.kind]}:</b> ${esc(f.text)}</div></div>`).join('')}
      </section>
      <section class="card t-rubric">
        <h3>מחוון</h3>
        <div class="t-points">${Object.entries((w.block as { rubric?: Record<string, string> }).rubric ?? {}).sort((a, b) => Number(b[0]) - Number(a[0])).map(([pts, txt]) => `
          <button type="button" class="t-pt" data-pts="${pts}" aria-pressed="${p.review?.items[review.task]?.points === Number(pts)}"><b>${pts}</b><span>${rt(txt)}</span></button>`).join('')}</div>
        <label class="t-field"><span>הערה לתלמיד (לא חובה)</span><textarea id="comment" rows="3">${esc(p.review?.items[review.task]?.comment ?? '')}</textarea></label>
        <div class="t-nav">
          <button type="button" class="btn btn-primary" data-save disabled>${icon('check')} שמור והבא</button>
          <button type="button" class="btn btn-secondary" data-prev ${review.idx ? '' : 'disabled'}>${icon('arrowRight')} הקודם</button>
          <button type="button" class="btn btn-ghost" data-next ${review.idx < q.length - 1 ? '' : 'disabled'}>דלג ${icon('arrowLeft')}</button>
        </div>
      </section>
    </div>`}`;
  main.querySelector<HTMLSelectElement>('#task')!.addEventListener('change', (e) => { review.task = (e.target as HTMLSelectElement).value; review.idx = 0; render(); });
  main.querySelector<HTMLInputElement>('#only')!.addEventListener('change', (e) => { review.onlyPending = (e.target as HTMLInputElement).checked; review.idx = 0; render(); });
  if (!p) return;
  renderWork(main.querySelector<HTMLElement>('.t-answer')!, p, w);
  let pts: number | null = p.review?.items[review.task]?.points ?? null;
  const save = main.querySelector<HTMLButtonElement>('[data-save]')!;
  save.disabled = pts === null;
  main.querySelectorAll<HTMLButtonElement>('.t-pt').forEach((b) => b.addEventListener('click', () => {
    pts = Number(b.dataset.pts);
    main.querySelectorAll('.t-pt').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    save.disabled = false;
  }));
  save.addEventListener('click', async () => {
    save.disabled = true;
    const rv: Review = structuredClone(p.review ?? { items: {}, parts: {} });
    const comment = main.querySelector<HTMLTextAreaElement>('#comment')!.value.trim();
    rv.items[review.task] = { points: pts!, ...(comment ? { comment } : {}), at: Date.now() };
    await saveReview(p, rv);
    if (!review.onlyPending) review.idx++;
    render();
  });
  main.querySelector('[data-prev]')!.addEventListener('click', () => { review.idx--; render(); });
  main.querySelector('[data-next]')!.addEventListener('click', () => { review.idx++; render(); });
}

async function renderWork(el: HTMLElement, p: Progress, w: Where) {
  const it = p.items[w.block.id];
  const type = w.block.type;
  if (type === 'open') {
    const text = String(it.answers[it.answers.length - 1] ?? '');
    const checks = (p.data[w.block.id + ':checks'] ?? []) as boolean[];
    const list = (w.block as { checklist: string[] }).checklist;
    el.innerHTML = `<blockquote class="t-text">${esc(text).replace(/\n/g, '<br>')}</blockquote>
      <p class="muted">${text.length} תווים · נשלח ${it.finishedAt ? dateTimeHe(it.finishedAt) : ''}</p>
      ${list.length ? `<details><summary>הבדיקה העצמית של התלמיד (${checks.filter(Boolean).length}/${list.length})</summary><ul class="t-checks">${list.map((c, i) => `<li class="${checks[i] ? 'is-on' : ''}">${checks[i] ? '✓' : '–'} ${rt(c)}</li>`).join('')}</ul></details>` : ''}
      <details><summary>תשובה לדוגמה</summary><div>${rt(String((w.block as { sample: string }).sample))}</div></details>`;
    return;
  }
  if (type === 'particle-draw') {
    const d = it.answers[it.answers.length - 1] as { exp: string; before: Board; after: Board } | undefined;
    if (!d) { el.textContent = 'אין ציור.'; return; }
    const exp = (w.block as { experiments: { id: string; label: string }[] }).experiments.find((x) => x.id === d.exp);
    el.innerHTML = `<p><b>הניסוי:</b> ${rt(exp?.label ?? d.exp)}</p><div class="t-draw">${boardSVG(d.before, 'לפני')}<span class="t-draw-arrow">${icon('arrowLeft')}</span>${boardSVG(d.after, 'אחרי')}</div>`;
    return;
  }
  // הקלטה או צילום
  try {
    const recs = await source!.media(p.student.key, w.block.id);
    const last = recs[recs.length - 1];
    if (!last) { el.innerHTML = `<p class="muted">הקובץ עוד לא הגיע לשרת.</p>`; return; }
    const url = await source!.mediaUrl(last);
    el.innerHTML = `${type === 'voice' ? `<audio controls src="${url ?? ''}"></audio>` : `<img class="t-photo" src="${url ?? ''}" alt="הצילום של התלמיד">`}
      <p class="muted">${last.durationSec ? `${Math.round(last.durationSec)} שניות · ` : ''}${last.source === 'phone' ? 'מהטלפון' : 'מהמחשב'} · ${dateTimeHe(last.at)}${recs.length > 1 ? ` · ${recs.length} גרסאות` : ''}</p>`;
  } catch {
    el.innerHTML = `<div class="feedback feedback-bad">${icon('x')}<div>לא הצלחתי לטעון את הקובץ.</div></div>`;
  }
}

interface Board { atoms: { el: string; x: number; y: number }[]; bonds: [number, number][] }
function boardSVG(b: Board, title: string) {
  const W = Math.max(300, ...b.atoms.map((a) => a.x + 30)), H = Math.max(220, ...b.atoms.map((a) => a.y + 30));
  return `<figure><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="t-board">${atomDefs([...new Set(b.atoms.map((a) => a.el))])}
    <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="10" fill="#FBFCFE" stroke="#C3CEDB"/>
    ${b.bonds.map(([i, j]) => `<line x1="${b.atoms[i].x}" y1="${b.atoms[i].y}" x2="${b.atoms[j].x}" y2="${b.atoms[j].y}" stroke="#7C8796" stroke-width="6" stroke-linecap="round"/>`).join('')}
    ${b.atoms.map((a) => atomSVG(a.el, a.x, a.y, a.el === 'H' ? 11 : 15)).join('')}</svg><figcaption>${title} · ${b.atoms.length} אטומים</figcaption></figure>`;
}

// ---------------------------------------------------------------- סימוני חשד
function tabFlags(main: HTMLElement, vis: Progress[]) {
  // שורה אחת לכל תלמיד: כמה סימונים מכל סוג, והפירוט בלחיצה. הכי הרבה סימונים למעלה.
  const rows = vis.map((p) => ({ p, fl: flags.get(p.student.key) ?? [] })).filter((r) => r.fl.length).sort((a, b) => b.fl.length - a.fl.length);
  const where = (f: Flag) => rt(INDEX.get(f.ref) ? screenTitle(INDEX.get(f.ref)!.screen.id) : screenTitle(f.ref));
  main.innerHTML = `<p class="muted">סימון הוא רמז לבדוק, לא הוכחה. כדאי לשוחח עם התלמיד לפני שמסיקים מסקנות.</p>
    ${!rows.length ? `<div class="t-empty">${icon('check')} אין סימונים.</div>` : `<div class="t-flags">${rows.map(({ p, fl }) => {
      const kinds = (Object.keys(FLAG_LABEL) as Flag['kind'][]).map((k) => [k, fl.filter((f) => f.kind === k).length] as const).filter(([, n]) => n);
      return `<details class="card t-flag-row"><summary>
        <span class="t-name">${esc(p.student.name)}</span><span class="muted">${esc(p.student.cls)}</span>
        <span class="t-flag-kinds">${kinds.map(([k, n]) => `<span class="t-badge is-warn">${FLAG_LABEL[k]}${n > 1 ? ` × ${n}` : ''}</span>`).join('')}</span>
        <button type="button" class="btn btn-ghost btn-sm" data-key="${esc(p.student.key)}">${icon('user')} לכרטיס התלמיד</button></summary>
        <table class="t-items"><thead><tr><th>סוג</th><th>איפה</th><th>פרטים</th></tr></thead><tbody>
        ${fl.map((f) => `<tr><td>${FLAG_LABEL[f.kind]}</td><td>${where(f)}</td><td>${esc(f.text)}</td></tr>`).join('')}</tbody></table></details>`;
    }).join('')}</div>`}`;
  main.querySelectorAll<HTMLElement>('[data-key]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); openStudent(b.dataset.key!); }));
}

// ---------------------------------------------------------------- קודים לתלמידים
function tabCodes(main: HTMLElement) {
  if (!rosterOk) {
    main.innerHTML = `<div class="feedback feedback-hint">${icon('info')}<div>הסקריפט בשרת ישן ולא מכיר קודים אישיים. מדביקים שוב את <b>apps-script/Code.gs</b> ומפרסמים גרסה חדשה (README, סעיף 3).</div></div>`;
    return;
  }
  const started = new Set(students.map((p) => p.student.key));
  const classes = cls === 'all' ? CLASSES : [cls];
  main.innerHTML = `
    <p class="muted t-codes-intro">לכל תלמיד ברשימה יש קוד בן 4 ספרות, שהוא מקליד בכניסה ליחידה יחד עם השם והכיתה. בכיתה בלי רשימה נכנסים בשם ובכיתה בלבד.
      תלמיד ששכח את הקוד: מוצאים אותו כאן. תלמיד שהקוד שלו דלף: לוחצים "קוד חדש".</p>
    ${classes.map((c) => {
      const rows = roster.filter((r) => r.cls === c).sort((a, b) => a.name.localeCompare(b.name, 'he'));
      const strays = students.filter((p) => p.student.cls === c && rows.length && !rows.some((r) => r.key === p.student.key));
      const inCount = rows.filter((r) => started.has(r.key)).length;
      return `<section class="card t-codes" data-cls-sec="${esc(c)}">
        <header><h2>כיתה ${esc(c)}</h2>
          <span class="muted">${rows.length ? `${rows.length} תלמידים ברשימה · ${inCount} נכנסו` : 'אין רשימה: נכנסים בלי קוד'}</span>
          <span class="spacer"></span>
          ${rows.length ? `<button type="button" class="btn btn-secondary btn-sm" data-print="${esc(c)}">${icon('download')} הדפסת כרטיסים</button>` : ''}
          <button type="button" class="btn ${rows.length ? 'btn-ghost' : 'btn-primary'} btn-sm" data-edit="${esc(c)}">${icon('user')} ${rows.length ? 'עריכת הרשימה' : 'הוספת רשימה'}</button>
        </header>
        ${editing === c ? `<div class="t-roster-edit">
          <label class="t-field"><span>שם פרטי ושם משפחה בכל שורה (אפשר להדביק עמודה מ-Excel)</span>
            <textarea rows="12" id="names">${esc(rows.map((r) => r.name).join('\n'))}</textarea></label>
          <p class="muted">מי שכבר ברשימה שומר על הקוד שלו. מי שתמחקי יוצא מהרשימה, וההתקדמות שלו נשארת שמורה. כדאי לכתוב את השם בדיוק כמו שהתלמיד כתב אותו, כדי שימשיך מאותו מקום.</p>
          <div class="t-nav"><button type="button" class="btn btn-primary" data-save-roster="${esc(c)}">${icon('check')} שמירה ויצירת קודים</button>
            <button type="button" class="btn btn-ghost" data-cancel>ביטול</button></div>
        </div>` : ''}
        ${rows.length ? `<table class="t-items t-codes-table"><thead><tr><th>שם</th><th>קוד</th><th>מצב</th><th></th></tr></thead><tbody>
          ${rows.map((r) => `<tr class="${freshCode === r.key ? 'is-fresh' : ''}"><td class="t-name">${esc(r.name)}</td><td class="t-code" dir="ltr">${esc(r.code)}</td>
            <td>${started.has(r.key) ? '<span class="muted">נכנס ליחידה</span>' : '<span class="t-badge is-warn">עוד לא נכנס</span>'}</td>
            <td><button type="button" class="btn btn-ghost btn-sm" data-reset="${esc(r.key)}">${icon('rotate')} קוד חדש</button></td></tr>`).join('')}
        </tbody></table>` : ''}
        ${strays.length ? `<div class="feedback feedback-hint">${icon('info')}<div><b>נכנסו ליחידה אבל לא מופיעים ברשימה:</b> ${strays.map((p) => esc(p.student.name)).join(', ')}.
          אולי השם נכתב אחרת. כדי שהם ימשיכו מאותו מקום, כדאי להוסיף לרשימה את השם בדיוק כפי שהוא כתוב כאן.</div></div>` : ''}
      </section>`;
    }).join('')}`;
  main.querySelectorAll<HTMLElement>('[data-edit]').forEach((b) => b.addEventListener('click', () => { editing = b.dataset.edit!; render(); main.ownerDocument.querySelector<HTMLTextAreaElement>('#names')?.focus(); }));
  main.querySelector('[data-cancel]')?.addEventListener('click', () => { editing = ''; render(); });
  main.querySelector<HTMLButtonElement>('[data-save-roster]')?.addEventListener('click', async (e) => {
    const b = e.currentTarget as HTMLButtonElement;
    b.disabled = true;
    try { roster = await source!.setRoster(b.dataset.saveRoster!, parseNames((main.querySelector('#names') as HTMLTextAreaElement).value)); editing = ''; render(); }
    catch (err) { b.disabled = false; b.insertAdjacentHTML('afterend', `<span class="feedback feedback-bad">${icon('x')} השמירה נכשלה: ${esc((err as Error).message)}</span>`); }
  });
  main.querySelectorAll<HTMLButtonElement>('[data-reset]').forEach((b) => b.addEventListener('click', async () => {
    b.disabled = true;
    try { roster = await source!.resetCode(b.dataset.reset!); freshCode = b.dataset.reset!; render(); }
    catch { b.disabled = false; }
  }));
  main.querySelectorAll<HTMLElement>('[data-print]').forEach((b) => b.addEventListener('click', () => printCards(b.dataset.print!)));
}

/** כרטיסים להדפסה: שם, כיתה, קוד וכתובת היחידה. נגזרים לאורך הקווים */
function printCards(c: string) {
  const area = printArea(c);
  const done = () => { area.remove(); document.body.classList.remove('is-printing'); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  window.print();
}

function printArea(c: string) {
  document.querySelector('.t-print')?.remove();
  const rows = roster.filter((r) => r.cls === c).sort((a, b) => a.name.localeCompare(b.name, 'he'));
  const site = new URL('index.html', location.href).toString().replace(/index\.html$/, '');
  const area = document.createElement('div');
  area.className = 't-print';
  area.innerHTML = `<div class="t-cards">${rows.map((r) => `<div class="t-card">
      <div class="t-card-brand">${icon('atom')} תרכובות · כיתה ח'</div>
      <div class="t-card-name">${esc(r.name)} · ${esc(r.cls)}</div>
      <div class="t-card-code"><span>הקוד האישי שלי</span><b dir="ltr">${esc(r.code)}</b></div>
      <div class="t-card-url" dir="ltr">${esc(site)}</div>
      <div class="t-card-note">לא מגלים את הקוד לאף אחד.</div>
    </div>`).join('')}</div>`;
  document.body.appendChild(area);
  document.body.classList.add('is-printing');
  return area;
}

// ---------------------------------------------------------------- ייצוא
function csv(rows: unknown[][]) {
  const cell = (v: unknown) => { const s = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return '﻿' + rows.map((r) => r.map(cell).join(',')).join('\r\n');
}
function download(name: string, text: string, type = 'text/csv;charset=utf-8') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
}
const stamp = () => new Date().toISOString().slice(0, 10);

export function gradesCsv(vis: Progress[]) {
  const head = ['כיתה', 'שם', ...PARTS.flatMap((_, i) => [`חלק ${i + 1} ציון`, `חלק ${i + 1} סטטוס`, `חלק ${i + 1} אוטומטי`, `חלק ${i + 1} מורה`, `חלק ${i + 1} הערה`]), 'ציון היחידה', 'סטטוס היחידה', 'סימוני חשד'];
  return csv([head, ...vis.map((p) => { const u = gradeUnit(PARTS, p, SCORING);
    return [p.student.cls, p.student.name, ...u.parts.flatMap((g) => [p.parts[g.part] ? g.grade : '', p.parts[g.part] ? STATUS_LABEL[g.status] : 'לא התחיל', g.auto, g.teacher, g.comment ?? '']), u.grade, STATUS_LABEL[u.status], (flags.get(p.student.key) ?? []).map((f) => FLAG_LABEL[f.kind]).join('; ')]; })]);
}
export function itemsCsv(vis: Progress[]) {
  const head = ['כיתה', 'שם', 'משימה', 'מסך', 'סוג', 'ניסיונות', 'רמזים', 'נכון', 'ציון חלקי', 'הסתיים', 'תפיסות שגויות', 'פעולות', 'התחלה', 'סיום', 'ניקוד מורה', 'הערת מורה', 'תשובות'];
  const rows: unknown[][] = [head];
  for (const p of vis) for (const [id, it] of Object.entries(p.items)) {
    const w = INDEX.get(id.split(':')[0]);
    const rv = p.review?.items[id];
    rows.push([p.student.cls, p.student.name, id, w ? screenTitle(w.screen.id) : '', it.kind, it.attempts, it.hints, it.correct, it.score, it.final, (it.misconceptions ?? []).join(' '), it.actions, it.firstAt ? new Date(it.firstAt).toISOString() : '', it.finishedAt ? new Date(it.finishedAt).toISOString() : '', rv?.points, rv?.comment, it.answers]);
  }
  return csv(rows);
}
function tabExport(main: HTMLElement, vis: Progress[]) {
  const who = cls === 'all' ? 'all' : cls;
  main.innerHTML = `<div class="t-export">
    <article class="card"><h3>${icon('table')} ציונים</h3><p class="muted">שורה לכל תלמיד: ציון וסטטוס לכל חלק, ציון היחידה והערות. נפתח ישירות ב-Excel וב-Google Sheets.</p><button type="button" class="btn btn-primary" data-x="grades">${icon('download')} הורדת ציונים (CSV)</button></article>
    <article class="card"><h3>${icon('book')} כל הנתונים</h3><p class="muted">שורה לכל תלמיד ומשימה: ניסיונות, רמזים, תשובות, תפיסות שגויות, זמנים ובדיקת המורה.</p><button type="button" class="btn btn-secondary" data-x="items">${icon('download')} הורדת כל הנתונים (CSV)</button></article>
    <article class="card"><h3>${icon('computer')} גיבוי מלא</h3><p class="muted">קובץ JSON עם כל ההתקדמות של כל תלמיד, כפי שנשמרה.</p><button type="button" class="btn btn-ghost" data-x="json">${icon('download')} הורדת גיבוי (JSON)</button></article>
  </div><p class="muted">${vis.length} תלמידים${cls === 'all' ? ' מכל הכיתות' : ` מכיתה ${cls}`}. יומן האירועים המלא נמצא בגיליון Google Sheets, בלשונית events.</p>`;
  main.querySelector('[data-x=grades]')!.addEventListener('click', () => download(`ציונים-${who}-${stamp()}.csv`, gradesCsv(vis)));
  main.querySelector('[data-x=items]')!.addEventListener('click', () => download(`נתונים-${who}-${stamp()}.csv`, itemsCsv(vis)));
  main.querySelector('[data-x=json]')!.addEventListener('click', () => download(`גיבוי-${who}-${stamp()}.json`, JSON.stringify(vis, null, 1), 'application/json'));
}

// ---------------------------------------------------------------- התחלה
showLogin();
