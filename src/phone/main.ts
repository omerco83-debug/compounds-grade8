/**
 * דף הטלפון: נפתח מסריקת קוד ה-QR במחשב.
 * הכתובת נושאת את שם התלמיד, הכיתה והמשימה (c, n, t, m, q), כך שאין צורך להתחבר שוב.
 * m=audio: הקלטת הסבר. m=photo: צילום במצלמה האחורית.
 */
import '../styles/base.css';
import './phone.css';
import { getAdapter, setCode, studentKey } from '../data';
import { Recorder, shrinkImage } from '../unit/blocks/media';
import { feedback } from '../unit/ui';
import { icon } from '../ui/icons';

const q = new URLSearchParams(location.search);
const cls = q.get('c') ?? '';
const name = q.get('n') ?? '';
const task = q.get('t') ?? '';
const mode = q.get('m') === 'photo' ? 'photo' : 'audio';
const title = q.get('q') ?? (mode === 'photo' ? 'צילום' : 'הקלטה');
const MIN = 30, MAX = 60;
// הקוד האישי מגיע אחרי # בקישור. מעבירים אותו לזיכרון של הלשונית ומוחקים מהכתובת
const k = new URLSearchParams(location.hash.slice(1)).get('k');
if (k) { setCode(k); history.replaceState(null, '', location.pathname + location.search); }

document.documentElement.lang = 'he';
document.documentElement.dir = 'rtl';
const root = document.createElement('div');
root.className = 'phone';
document.body.appendChild(root);

const adapter = getAdapter();

if (!cls || !name || !task) {
  root.innerHTML = `<div class="ph-card">${feedback('bad', 'הקישור חסר. סרוק שוב את הקוד שמופיע במחשב.', 'משהו השתבש')}</div>`;
} else {
  root.innerHTML = `
    <header class="ph-head">
      <span class="brand-mark">${icon('atom')}</span>
      <div><div class="ph-brand">תרכובות · שליחה מהטלפון</div><div class="ph-who">${icon('user')} ${esc(name)} · ${esc(cls)}</div></div>
    </header>
    <main class="ph-card">
      <div class="eyebrow">${mode === 'photo' ? 'צילום' : 'הקלטת הסבר'}</div>
      <h1>${esc(title)}</h1>
      <div class="ph-body"></div>
      ${adapter.remote ? '' : `<p class="ph-note">${icon('info')} גרסת בדיקה: הקובץ נשמר בדפדפן של המכשיר הזה בלבד.</p>`}
    </main>`;
  const body = root.querySelector<HTMLElement>('.ph-body')!;
  if (mode === 'audio') audio(body); else photo(body);
}

function audio(body: HTMLElement) {
  body.innerHTML = `<p>הקלט הסבר של ${MIN}–${MAX} שניות. דבר ברור, בקצב רגיל. אפשר להקליט שוב לפני השליחה.</p><div class="ph-rec"></div>`;
  const pane = body.querySelector<HTMLElement>('.ph-rec')!;
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    pane.innerHTML = feedback('bad', 'הדפדפן הזה לא מאפשר הקלטה. נסה לפתוח את הקישור ב-Chrome או ב-Safari, או הקלט במחשב.');
    return;
  }
  new Recorder(pane, MIN, MAX, async (blob, sec) => {
    await send(body, { blob, kind: 'audio', durationSec: sec });
  });
}

function photo(body: HTMLElement) {
  body.innerHTML = `
    <p>צלם את התווית כך שרשימת הרכיבים תהיה חדה וקריאה. צלם באור טוב, בלי השתקפויות.</p>
    <label class="btn btn-primary btn-block ph-big">${icon('camera')} צלם עכשיו<input type="file" accept="image/*" capture="environment" hidden></label>
    <div class="ph-preview"></div>`;
  const input = body.querySelector<HTMLInputElement>('input')!;
  const prev = body.querySelector<HTMLElement>('.ph-preview')!;
  input.addEventListener('change', async () => {
    const f = input.files?.[0];
    if (!f) return;
    const blob = await shrinkImage(f);
    const url = URL.createObjectURL(blob);
    prev.innerHTML = `
      <img src="${url}" alt="התמונה שצילמת">
      <p class="muted">רואים את רשימת הרכיבים בבירור?</p>
      <div class="ph-actions">
        <button type="button" class="btn btn-primary ph-send">${icon('upload')} שלח תמונה</button>
        <button type="button" class="btn btn-secondary ph-again">${icon('camera')} צלם שוב</button>
      </div>`;
    prev.querySelector('.ph-again')!.addEventListener('click', () => { input.value = ''; input.click(); });
    prev.querySelector<HTMLButtonElement>('.ph-send')!.addEventListener('click', async (e) => {
      (e.currentTarget as HTMLButtonElement).disabled = true;
      await send(body, { blob, kind: 'photo' });
    });
  });
}

async function send(body: HTMLElement, m: { blob: Blob; kind: 'audio' | 'photo'; durationSec?: number }) {
  try {
    await adapter.uploadMedia({ studentKey: studentKey(cls, name), studentName: name, cls, taskId: task, kind: m.kind, blob: m.blob, durationSec: m.durationSec, source: 'phone' });
    body.innerHTML = `
      <div class="ph-done">
        <div class="ph-done-ico">${icon('check')}</div>
        <h2>${m.kind === 'photo' ? 'התמונה נשלחה' : 'ההקלטה נשלחה'}</h2>
        <p>אפשר לחזור למחשב: בתוך כמה שניות יופיע שם אישור.</p>
        <button type="button" class="btn btn-secondary ph-more">${m.kind === 'photo' ? 'צלם שוב' : 'הקלט שוב'}</button>
      </div>`;
    body.querySelector('.ph-more')!.addEventListener('click', () => (m.kind === 'audio' ? audio(body) : photo(body)));
  } catch (e) {
    const msg = String((e as Error)?.message ?? e);
    body.querySelector('.ph-send-err')?.remove();
    body.insertAdjacentHTML('beforeend', `<div class="ph-send-err">${feedback('bad', ['bad-code', 'not-in-roster', 'locked'].includes(msg)
      ? 'הקישור לא תקף (אולי הקוד האישי הוחלף). סרוק שוב את הקוד שמופיע עכשיו במחשב.'
      : 'השליחה נכשלה. בדוק שיש אינטרנט ונסה שוב.')}</div>`);
    body.querySelectorAll<HTMLButtonElement>('.ph-send').forEach((b) => { b.disabled = false; });
    body.querySelector('.ph-send-err')?.scrollIntoView({ block: 'center' });
  }
}

function esc(s: string) { return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!); }
