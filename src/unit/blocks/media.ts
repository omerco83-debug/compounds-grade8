/**
 * משימות עם קבצים: הקלטת הסבר בקול, צילום תווית, טופס תרכובות (בלש תרכובות), וסיכום חלק.
 * מומלץ להקליט ולצלם בטלפון: סורקים קוד QR, ודף קטן בטלפון שולח את הקובץ.
 * חלופה: הקלטה במחשב (מיקרופון) או העלאת קובץ מהמחשב.
 */
import QRCode from 'qrcode';
import type { BlockCtx, BlockFactory } from '../ctx';
import type { CompoundsFormBlock, PhotoBlock, SummaryBlock, VoiceBlock } from '../types';
import { getCode, type MediaRecord } from '../../data';
import { dateTimeHe, feedback, fill, h, rt } from '../ui';
import { icon } from '../../ui/icons';
import { gradeSummaryHTML, partGrade } from '../grades';
import { ELEMENTS, el as elInfo } from '../../chem/elements';
import { formulaHTML, normalizeDigits, parseFormula } from '../../chem/formula';

const POLL_MS = 4000;

export function phoneUrl(ctx: BlockCtx, taskId: string, kind: 'audio' | 'photo', title: string) {
  const s = ctx.store.p.student;
  const u = new URL('phone.html', location.href);
  u.search = new URLSearchParams({ c: s.cls, n: s.name, t: taskId, m: kind, q: title }).toString();
  // הקוד האישי אחרי #: הדפדפן לא שולח את החלק הזה לשום שרת
  const code = getCode();
  u.hash = code ? 'k=' + code : '';
  return u.toString();
}

async function qrSvg(text: string) {
  return QRCode.toString(text, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#142032', light: '#FFFFFF' } });
}

/** מעקב אחרי קבצים שהגיעו למשימה (מהטלפון או מהמחשב) */
function mediaWatcher(ctx: BlockCtx, taskId: string, onChange: (list: MediaRecord[]) => void) {
  const st = ctx.store;
  let alive = true;
  let known = -1;
  const tick = async () => {
    if (!alive) return;
    try {
      const list = await st.adapterRef.listMedia(st.key, taskId);
      // מעדכנים רק כשהגיע קובץ חדש (או בפעם הראשונה, כדי לקבל קישורים להאזנה)
      if (list.length !== known) {
        known = list.length;
        st.p.media[taskId] = list.map(({ url: _u, ...r }) => r);
        st.save();
        onChange(list);
      }
    } catch { /* אין חיבור: ננסה שוב */ }
  };
  tick();
  const timer = window.setInterval(tick, POLL_MS);
  return { stop: () => { alive = false; clearInterval(timer); }, refresh: tick };
}

// ---------------------------------------------------------------- הקלטת קול
export const voiceBlock: BlockFactory<VoiceBlock> = (b, host, ctx) => {
  const st = ctx.store;
  const el = h('section', 'blk blk-media');
  host.main.appendChild(el);
  let tab: 'phone' | 'computer' = 'phone';
  let list: MediaRecord[] = [];
  let rec: Recorder | null = null;
  const url = phoneUrl(ctx, b.id, 'audio', b.title.replace(/\*\*/g, ''));

  function render() {
    const has = list.length > 0 || (st.p.media[b.id]?.length ?? 0) > 0;
    const latest = list[list.length - 1];
    el.innerHTML = `
      <div class="q-head"><span class="tag tag-teacher">בדיקת מורה</span><span class="tag">${icon('mic')} ${b.minSec}–${b.maxSec} שניות</span></div>
      <h3 class="blk-title">${rt(b.title)}</h3>
      <div class="q-prompt">${rt(b.prompt)}</div>
      <div class="include"><span class="muted">מה להגיד בהקלטה:</span><ul>${b.include.map((x) => `<li>${rt(x)}</li>`).join('')}</ul></div>
      ${has ? `<div class="media-ok">${feedback('ok', `ההקלטה התקבלה${latest ? ` (${Math.round(latest.durationSec ?? 0)} שניות, ${dateTimeHe(latest.at)}, ${latest.source === 'phone' ? 'מהטלפון' : 'מהמחשב'})` : ''}. המורה ישמע אותה ויבדוק.`)}
        ${latest?.url ? `<audio controls src="${latest.url}" preload="none"></audio>` : ''}
        <p class="muted" style="font-size:var(--fs-xs)">רוצה להקליט שוב? אפשר: ההקלטה האחרונה היא זו שתיבדק.</p></div>` : ''}
      <div class="segmented media-tabs" role="tablist">
        <button type="button" data-tab="phone" aria-pressed="${tab === 'phone'}">${icon('phone')} הקלטה בטלפון</button>
        <button type="button" data-tab="computer" aria-pressed="${tab === 'computer'}">${icon('computer')} הקלטה במחשב</button>
      </div>
      <div class="media-pane"></div>`;
    el.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => btn.addEventListener('click', () => { tab = btn.dataset.tab as typeof tab; render(); }));
    const pane = el.querySelector<HTMLElement>('.media-pane')!;
    if (tab === 'phone') phonePane(pane, url, 'סרוק את הקוד במצלמת הטלפון. בטלפון ייפתח דף הקלטה עם השם שלך. הקלט ולחץ "שלח".', has);
    else recorderPane(pane);
  }

  function recorderPane(pane: HTMLElement) {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      pane.innerHTML = feedback('info', 'הדפדפן הזה לא מאפשר הקלטה. השתמש בטלפון.');
      return;
    }
    rec?.dispose();
    rec = new Recorder(pane, b.minSec, b.maxSec, async (blob, sec) => {
      const r = await st.adapterRef.uploadMedia({ studentKey: st.key, studentName: st.p.student.name, cls: st.p.student.cls, taskId: b.id, kind: 'audio', blob, durationSec: sec, source: 'computer' });
      complete(r);
    });
  }

  function complete(r: MediaRecord) {
    list = [...list, r];
    st.p.media[b.id] = list.map(({ url: _u, ...x }) => x);
    st.updateItem(b.id, { attempts: list.length, final: true, correct: null, answers: [...st.item(b.id, 'voice').answers, { media: r.id, sec: r.durationSec }] }, 'voice');
    ctx.log('media', { item: b.id, kind: 'audio', sec: r.durationSec, source: r.source });
    render();
    ctx.changed();
  }

  const w = mediaWatcher(ctx, b.id, (l) => {
    const had = list.length;
    list = l;
    if (l.length > had && !st.item(b.id, 'voice').final) {
      st.updateItem(b.id, { attempts: l.length, final: true, correct: null }, 'voice');
      ctx.changed();
    }
    if (!rec?.busy) render();
  });
  render();
  ctx.expose('fakeMedia:' + b.id, async () => {
    const blob = new Blob([new Uint8Array(2000)], { type: 'audio/webm' });
    complete(await st.adapterRef.uploadMedia({ studentKey: st.key, studentName: st.p.student.name, cls: st.p.student.cls, taskId: b.id, kind: 'audio', blob, durationSec: 42, source: 'phone' }));
  });
  return { done: () => (st.p.media[b.id]?.length ?? 0) > 0, required: true, todo: 'הקלט את ההסבר', destroy: () => { w.stop(); rec?.dispose(); } };
};

function phonePane(pane: HTMLElement, url: string, text: string, has: boolean) {
  pane.innerHTML = `
    <div class="qr-box">
      <div class="qr" aria-label="קוד QR לטלפון"></div>
      <div class="qr-text">
        <p>${text}</p>
        <p class="muted qr-wait">${has ? '' : `<span class="pulse"></span> ממתין לקובץ מהטלפון...`}</p>
        <details><summary>אין לי מצלמה שסורקת קוד</summary><p class="muted">אפשר לפתוח בטלפון את הכתובת הזאת:</p><input class="input" dir="ltr" readonly value="${url}" onclick="this.select()"></details>
      </div>
    </div>`;
  qrSvg(url).then((svg) => { const q = pane.querySelector('.qr'); if (q) q.innerHTML = svg; });
}

/** מקליט פשוט במחשב: התחל/עצור, שעון, מד עוצמה, האזנה ושליחה */
export class Recorder {
  busy = false;
  private stream: MediaStream | null = null;
  private mr: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private t0 = 0;
  private timer = 0;
  private raf = 0;
  private audioCtx: AudioContext | null = null;
  private blob: Blob | null = null;
  private sec = 0;

  constructor(private pane: HTMLElement, private minSec: number, private maxSec: number, private send: (b: Blob, sec: number) => Promise<void>) {
    this.idle();
  }

  private idle(msg = '') {
    this.pane.innerHTML = `
      <div class="rec">
        <button type="button" class="btn btn-primary rec-start">${icon('mic')} התחל הקלטה</button>
        <span class="muted">ההקלטה נעצרת לבד אחרי ${this.maxSec} שניות.</span>
      </div>${msg}`;
    this.pane.querySelector('.rec-start')!.addEventListener('click', () => this.start());
  }

  private async start() {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      this.idle(feedback('bad', 'לא התקבלה גישה למיקרופון. אפשר לאשר גישה בדפדפן, או להקליט בטלפון.'));
      return;
    }
    this.busy = true;
    this.chunks = [];
    this.mr = new MediaRecorder(this.stream);
    this.mr.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    this.mr.onstop = () => this.stopped();
    this.mr.start();
    this.t0 = performance.now();
    this.pane.innerHTML = `
      <div class="rec is-live">
        <span class="rec-dot"></span><span class="rec-time" dir="ltr">0:00</span>
        <div class="rec-level"><span></span></div>
        <button type="button" class="btn btn-secondary rec-stop">${icon('stop')} עצור</button>
      </div>
      <p class="muted rec-min">צריך לפחות ${this.minSec} שניות.</p>`;
    this.pane.querySelector('.rec-stop')!.addEventListener('click', () => this.mr?.state === 'recording' && this.mr.stop());
    this.timer = window.setInterval(() => {
      const s = (performance.now() - this.t0) / 1000;
      const t = this.pane.querySelector('.rec-time');
      if (t) t.textContent = `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
      const m = this.pane.querySelector<HTMLElement>('.rec-min');
      if (m) m.textContent = s < this.minSec ? `צריך לפחות ${this.minSec} שניות (עוד ${Math.ceil(this.minSec - s)}).` : 'אפשר לעצור כשסיימת.';
      if (s >= this.maxSec && this.mr?.state === 'recording') this.mr.stop();
    }, 250);
    this.meter();
  }

  private meter() {
    try {
      this.audioCtx = new AudioContext();
      const an = this.audioCtx.createAnalyser();
      an.fftSize = 512;
      this.audioCtx.createMediaStreamSource(this.stream!).connect(an);
      const data = new Uint8Array(an.fftSize);
      const loop = () => {
        an.getByteTimeDomainData(data);
        let peak = 0;
        for (const v of data) peak = Math.max(peak, Math.abs(v - 128));
        const bar = this.pane.querySelector<HTMLElement>('.rec-level span');
        if (bar) bar.style.width = Math.min(100, (peak / 64) * 100) + '%';
        this.raf = requestAnimationFrame(loop);
      };
      loop();
    } catch { /* מד עוצמה לא חובה */ }
  }

  private stopped() {
    clearInterval(this.timer);
    cancelAnimationFrame(this.raf);
    this.audioCtx?.close();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.sec = (performance.now() - this.t0) / 1000;
    this.blob = new Blob(this.chunks, { type: this.mr?.mimeType || 'audio/webm' });
    const short = this.sec < this.minSec;
    const u = URL.createObjectURL(this.blob);
    this.pane.innerHTML = `
      <div class="rec-review">
        <audio controls src="${u}"></audio>
        ${short ? feedback('bad', `ההקלטה קצרה מדי (${Math.round(this.sec)} שניות). צריך לפחות ${this.minSec} שניות.`) : ''}
        <div class="q-tools">
          ${short ? '' : `<button type="button" class="btn btn-primary rec-send">${icon('upload')} שלח הקלטה</button>`}
          <button type="button" class="btn btn-secondary rec-again">${icon('replay')} הקלט שוב</button>
        </div>
      </div>`;
    this.pane.querySelector('.rec-again')!.addEventListener('click', () => { this.busy = false; this.idle(); });
    this.pane.querySelector('.rec-send')?.addEventListener('click', async (e) => {
      (e.currentTarget as HTMLButtonElement).disabled = true;
      await this.send(this.blob!, Math.round(this.sec));
      this.busy = false;
    });
  }

  dispose() {
    clearInterval(this.timer);
    cancelAnimationFrame(this.raf);
    if (this.mr?.state === 'recording') this.mr.stop();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.audioCtx?.close().catch(() => {});
  }
}

// ---------------------------------------------------------------- צילום
export const photoBlock: BlockFactory<PhotoBlock> = (b, host, ctx) => {
  const st = ctx.store;
  const el = h('section', 'blk blk-media');
  host.main.appendChild(el);
  let tab: 'phone' | 'computer' = 'phone';
  let list: MediaRecord[] = [];
  const url = phoneUrl(ctx, b.id, 'photo', b.title.replace(/\*\*/g, ''));

  function render() {
    const has = list.length > 0 || (st.p.media[b.id]?.length ?? 0) > 0;
    const latest = list[list.length - 1];
    el.innerHTML = `
      <div class="q-head"><span class="tag tag-teacher">בדיקת מורה</span><span class="tag">${icon('camera')} צילום</span></div>
      <h3 class="blk-title">${rt(b.title)}</h3>
      <div class="q-prompt">${rt(b.prompt)}</div>
      ${has ? `<div class="media-ok">${feedback('ok', `התמונה התקבלה${latest ? ` (${dateTimeHe(latest.at)}, ${latest.source === 'phone' ? 'מהטלפון' : 'מהמחשב'})` : ''}.`)}
        ${latest?.url ? `<img class="media-thumb" src="${latest.url}" alt="התמונה שהועלתה">` : ''}</div>` : ''}
      <div class="segmented media-tabs" role="tablist">
        <button type="button" data-tab="phone" aria-pressed="${tab === 'phone'}">${icon('phone')} צילום בטלפון</button>
        <button type="button" data-tab="computer" aria-pressed="${tab === 'computer'}">${icon('upload')} העלאה מהמחשב</button>
      </div>
      <div class="media-pane"></div>`;
    el.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => btn.addEventListener('click', () => { tab = btn.dataset.tab as typeof tab; render(); }));
    const pane = el.querySelector<HTMLElement>('.media-pane')!;
    if (tab === 'phone') phonePane(pane, url, 'סרוק את הקוד במצלמת הטלפון. בטלפון ייפתח דף צילום עם השם שלך. צלם את התווית ולחץ "שלח".', has);
    else {
      pane.innerHTML = `<label class="btn btn-secondary file-btn">${icon('upload')} בחר תמונה מהמחשב<input type="file" accept="image/*" hidden></label>`;
      pane.querySelector('input')!.addEventListener('change', async (e) => {
        const f = (e.target as HTMLInputElement).files?.[0];
        if (!f) return;
        const blob = await shrinkImage(f);
        const r = await st.adapterRef.uploadMedia({ studentKey: st.key, studentName: st.p.student.name, cls: st.p.student.cls, taskId: b.id, kind: 'photo', blob, source: 'computer' });
        complete(r);
      });
    }
  }

  function complete(r: MediaRecord) {
    list = [...list, r];
    st.p.media[b.id] = list.map(({ url: _u, ...x }) => x);
    st.updateItem(b.id, { attempts: list.length, final: true, correct: null }, 'photo');
    ctx.log('media', { item: b.id, kind: 'photo', source: r.source });
    render();
    ctx.changed();
  }

  const w = mediaWatcher(ctx, b.id, (l) => {
    list = l;
    if (l.length && !st.item(b.id, 'photo').final) { st.updateItem(b.id, { attempts: l.length, final: true, correct: null }, 'photo'); ctx.changed(); }
    render();
  });
  render();
  ctx.expose('fakeMedia:' + b.id, async () => {
    const c = document.createElement('canvas'); c.width = 40; c.height = 30;
    const blob = await new Promise<Blob>((res) => c.toBlob((x) => res(x!), 'image/jpeg'));
    complete(await st.adapterRef.uploadMedia({ studentKey: st.key, studentName: st.p.student.name, cls: st.p.student.cls, taskId: b.id, kind: 'photo', blob, source: 'phone' }));
  });
  return { done: () => (st.p.media[b.id]?.length ?? 0) > 0, required: true, todo: 'צלם את התווית', destroy: () => w.stop() };
};

/** הקטנת תמונה לפני שליחה (תמונות טלפון גדולות מאוד) */
export async function shrinkImage(file: Blob, max = 1600): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    if (k === 1 && file.size < 1.5e6) return file;
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise<Blob>((res) => c.toBlob((x) => res(x ?? file), 'image/jpeg', 0.85));
  } catch { return file; }
}

// ---------------------------------------------------------------- טופס תרכובות
interface Row { name: string; formula: string; els: string[]; other: boolean }
export const compoundsFormBlock: BlockFactory<CompoundsFormBlock> = (b, host, ctx) => {
  const st = ctx.store;
  const el = h('section', 'blk blk-q blk-cform');
  host.main.appendChild(el);
  const rows = (): Row[] => st.getData(b.id + ':rows') ?? Array.from({ length: b.count }, () => ({ name: '', formula: '', els: [], other: false }));
  let results: string[] = [];

  function evaluate(r: Row): { code: string; list?: string } {
    const f = normalizeDigits(r.formula);
    const parts = parseFormula(f);
    if (!parts || /^\d/.test(f)) return { code: 'badFormula' };
    const syms = [...new Set(parts.map((p) => p.symbol))];
    if (syms.length < 2) return { code: 'notCompound' };
    const known = syms.filter((s) => ELEMENTS.some((e) => e.symbol === s));
    const unknown = syms.length - known.length;
    const okEls = known.length === r.els.length && known.every((s) => r.els.includes(s)) && (unknown > 0) === r.other;
    const list = syms.map((s) => (ELEMENTS.some((e) => e.symbol === s) ? `${elInfo(s).nameHe} (${s})` : s)).join(', ');
    return okEls ? { code: 'ok' } : { code: 'elementsMismatch', list };
  }

  function render() {
    const rs = rows();
    el.innerHTML = `
      <div class="q-head"><span class="tag tag-auto">בדיקה אוטומטית + מורה</span></div>
      <div class="q-prompt">${rt(b.prompt)}</div>
      ${rs.map((r, i) => `
        <fieldset class="cf-row" data-i="${i}">
          <legend>תרכובת ${i + 1}</legend>
          <div class="cf-grid">
            <label class="field"><span>שם התרכובת</span><input class="input cf-name" value="${r.name.replace(/"/g, '&quot;')}" placeholder="למשל: סודה לשתייה"></label>
            <label class="field"><span>נוסחה</span><input class="input input-formula cf-formula" dir="ltr" value="${r.formula}" placeholder="NaHCO3" autocomplete="off" spellcheck="false"></label>
            <div class="cf-preview">${r.formula ? formulaHTML(normalizeDigits(r.formula)) : ''}</div>
          </div>
          <div class="field"><span>מאילו יסודות היא בנויה? (סמן את כולם)</span>
            <div class="chips cf-els">${ELEMENTS.map((e) => `<button type="button" class="chip" data-s="${e.symbol}" aria-pressed="${r.els.includes(e.symbol)}">${e.nameHe} <bdi dir="ltr">${e.symbol}</bdi></button>`).join('')}
              <button type="button" class="chip" data-s="__other" aria-pressed="${r.other}">יסוד אחר שלא ברשימה</button></div>
          </div>
          <div class="cf-fb">${results[i] ?? ''}</div>
        </fieldset>`).join('')}
      <div class="q-tools"><button type="button" class="btn btn-primary cf-save">${icon('check')} שמור ובדוק</button></div>`;
    el.querySelectorAll<HTMLFieldSetElement>('.cf-row').forEach((fs) => {
      const i = Number(fs.dataset.i);
      const upd = (patch: Partial<Row>) => { const all = rows(); all[i] = { ...all[i], ...patch }; st.setData(b.id + ':rows', all); };
      fs.querySelector<HTMLInputElement>('.cf-name')!.addEventListener('input', (e) => upd({ name: (e.target as HTMLInputElement).value }));
      fs.querySelector<HTMLInputElement>('.cf-formula')!.addEventListener('input', (e) => {
        const v = (e.target as HTMLInputElement).value;
        upd({ formula: v });
        fs.querySelector('.cf-preview')!.innerHTML = v ? formulaHTML(normalizeDigits(v)) : '';
      });
      fs.querySelectorAll<HTMLButtonElement>('.cf-els .chip').forEach((c) => c.addEventListener('click', () => {
        const r = rows()[i];
        if (c.dataset.s === '__other') upd({ other: !r.other });
        else upd({ els: r.els.includes(c.dataset.s!) ? r.els.filter((x) => x !== c.dataset.s) : [...r.els, c.dataset.s!] });
        c.setAttribute('aria-pressed', String(c.getAttribute('aria-pressed') !== 'true'));
      }));
    });
    el.querySelector('.cf-save')!.addEventListener('click', save);
  }

  function save() {
    const rs = rows();
    const ev = rs.map(evaluate);
    results = ev.map((e) => (e.code === 'ok' ? feedback('ok', rt(b.feedback.ok)) : feedback('bad', rt(fill(b.feedback[e.code], { list: e.list ?? '' })))));
    const okN = ev.filter((e) => e.code === 'ok').length;
    const named = rs.every((r) => r.name.trim());
    const it = st.item(b.id, 'compounds');
    const attempts = it.attempts + 1;
    st.updateItem(b.id, { attempts, answers: [...it.answers, rs], score: okN / rs.length, correct: okN === rs.length ? true : null, final: named && (okN === rs.length || attempts >= 2) }, 'compounds');
    ctx.log('compounds-form', { item: b.id, ok: okN, attempt: attempts });
    render();
    if (!named) el.querySelector('.q-tools')!.insertAdjacentHTML('beforebegin', feedback('hint', 'כתוב שם לכל תרכובת.'));
    ctx.changed();
  }

  render();
  ctx.expose('cform:' + b.id, () => {
    st.setData(b.id + ':rows', [
      { name: 'סודה לשתייה', formula: 'NaHCO3', els: ['Na', 'H', 'C', 'O'], other: false },
      { name: 'מלח בישול', formula: 'NaCl', els: ['Na', 'Cl'], other: false },
    ]);
    save();
  });
  return { done: () => st.item(b.id, 'compounds').final, required: true, todo: 'מלא את שתי התרכובות' };
};

// ---------------------------------------------------------------- סיכום חלק: ציון, מה הצלחתי, מה לחזור עליו
export const summaryBlock: BlockFactory<SummaryBlock> = (b, host, ctx) => {
  const st = ctx.store;
  const part = ctx.part;
  const el = h('section', 'blk blk-summary');
  const rows = part.sections.map((s) => {
    const screens = part.screens.filter((x) => x.section === s.id);
    const done = screens.filter((x) => st.p.screens[x.id]?.done || x.id === ctx.screenId).length;
    return `<li><span class="sum-sec">${s.title}</span><span class="muted">${done} מתוך ${screens.length} מסכים</span><button type="button" class="btn btn-ghost btn-sm" data-go="${screens[0].id}">${icon('eye')} חזרה</button></li>`;
  }).join('');
  const p = (st.p.parts[part.id] ??= { current: ctx.screenId, maxIndex: 0 });
  if (!p.finishedAt) { p.finishedAt = Date.now(); st.log('part-finished', { part: part.id }); st.save(); }
  const g = partGrade(part, st.p);
  st.log('grade', { part: part.id, grade: g.grade, status: g.status, auto: g.auto, teacher: g.teacher });
  el.innerHTML = `
    <h2>${rt(b.title)}</h2>
    <p>כל התשובות שלך נשמרו. התשובות הפתוחות, הציורים והצילומים יגיעו למורה לבדיקה.</p>
    ${gradeSummaryHTML(part, g)}
    <h3 class="sum-head">המסכים בחלק</h3>
    <ul class="sum-list">${rows}</ul>
    ${b.homework ? `<div class="hw-card">
      <div>${icon('camera')}</div>
      <div><h3>${rt(b.homework.title)}</h3><p>${rt(b.homework.text)}</p></div>
      <button type="button" class="btn btn-primary" data-go="${b.homework.screen}">לשיעורי הבית ${icon('arrowLeft')}</button>
    </div>` : ''}`;
  host.main.appendChild(el);
  el.querySelectorAll<HTMLButtonElement>('[data-go]').forEach((btn) => btn.addEventListener('click', () => ctx.goTo(btn.dataset.go!)));
  return { done: () => true, required: false };
};
