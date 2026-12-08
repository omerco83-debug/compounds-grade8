/**
 * שאלות: סגורה (שני ניסיונות, משוב לכל מסיח, עד 2 רמזים, הסבר מלא בסוף),
 * פתוחה (תשובה לדוגמה ורשימת בדיקה עצמית), ניבוי עם חותמת זמן, הערכה עצמית.
 */
import type { BlockCtx, BlockFactory } from '../ctx';
import type { McqBlock, OpenBlock, PredictionBlock, PredictionRecallBlock, Reminder, SelfAssessBlock } from '../types';
import { feedback, h, hintLabel, LETTERS, rt, dateTimeHe } from '../ui';
import { particleBox } from '../../ui/particles';
import { icon } from '../../ui/icons';
import { paragraphs } from './basic';
import { fillLab, personalLabData } from '../../core/labData';

export const MAX_ATTEMPTS = 2;

// ---------------------------------------------------------------- שאלה סגורה
export const mcqBlock: BlockFactory<McqBlock> = (b, host, ctx) => {
  const st = ctx.store;
  const illos = b.layout === 'illos';
  // סדר המסיחים אישי לכל תלמיד (באיורים הסדר קבוע, כי ההסבר מתייחס אליהם לפי אות)
  const options = illos || b.shuffle === false ? b.options : ctx.rng('mcq:' + b.id).shuffle(b.options);
  const el = h('section', 'blk blk-q');
  el.innerHTML = `
    <div class="q-head"><span class="tag tag-auto">שאלה</span><span class="q-attempts"></span></div>
    <div class="q-prompt">${rt(b.prompt)}</div>
    ${b.illo?.particles ? `<figure class="illo">${particleBox(b.illo.particles, { seed: b.illo.seed ?? b.id, width: 280, height: 170 })}</figure>` : ''}
    <div class="options ${illos ? 'options-illos' : ''}" role="group"></div>
    <div class="q-feedback" aria-live="polite"></div>
    <div class="q-tools"><button type="button" class="btn btn-hint btn-sm q-hint"></button></div>
    <div class="q-reminder"></div>`;
  host.main.appendChild(el);
  const $opts = el.querySelector<HTMLElement>('.options')!;
  const $fb = el.querySelector<HTMLElement>('.q-feedback')!;
  const $hint = el.querySelector<HTMLButtonElement>('.q-hint')!;
  const $att = el.querySelector<HTMLElement>('.q-attempts')!;
  const $rem = el.querySelector<HTMLElement>('.q-reminder')!;
  const hintsHtml: string[] = [];

  options.forEach((o, i) => {
    const btn = h('button', 'option');
    btn.type = 'button';
    btn.dataset.id = o.id;
    btn.innerHTML = `<span class="bullet">${LETTERS[i]}</span>${o.illo?.particles ? `<span class="opt-illo">${particleBox(o.illo.particles, { seed: o.illo.seed ?? b.id + o.id, width: 200, height: 140, title: `איור ${LETTERS[i]}` })}<span class="opt-cap">איור ${LETTERS[i]}</span></span>` : ''}${o.text ? `<span class="opt-text">${rt(o.text)}</span>` : ''}`;
    btn.addEventListener('click', () => answer(o.id));
    $opts.appendChild(btn);
  });

  const item = () => st.item(b.id, 'mcq');

  function answer(optId: string) {
    const it = item();
    if (it.final) return;
    const o = b.options.find((x) => x.id === optId)!;
    const attempts = it.attempts + 1;
    const correct = !!o.correct;
    st.addMisconception(b.id, o.misconception);
    st.updateItem(b.id, { attempts, answers: [...it.answers, optId], correct: correct ? true : it.correct, final: correct || attempts >= MAX_ATTEMPTS }, 'mcq');
    if (!correct && attempts >= MAX_ATTEMPTS) st.updateItem(b.id, { correct: false });
    ctx.log('answer', { item: b.id, option: optId, correct, attempt: attempts, misconception: o.misconception });
    render();
    ctx.changed();
  }

  function render() {
    const it = item();
    const last = it.answers[it.answers.length - 1] as string | undefined;
    $att.textContent = it.final ? '' : `ניסיון ${Math.min(it.attempts + 1, MAX_ATTEMPTS)} מתוך ${MAX_ATTEMPTS}`;
    $opts.querySelectorAll<HTMLButtonElement>('.option').forEach((btn) => {
      const o = b.options.find((x) => x.id === btn.dataset.id)!;
      const chosen = it.answers.includes(o.id);
      btn.classList.toggle('is-wrong', chosen && !o.correct);
      btn.classList.toggle('is-correct', !!o.correct && (it.correct === true || it.final));
      btn.disabled = it.final || (chosen && !o.correct);
    });
    let html = '';
    if (last) {
      const o = b.options.find((x) => x.id === last)!;
      if (o.correct) html = feedback('ok', rt(o.feedback), it.attempts === 1 ? 'נכון!' : 'נכון, בניסיון השני.');
      else if (!it.final) html = feedback('bad', rt(o.feedback), 'לא בדיוק.') + `<p class="q-retry">נסה שוב. ${b.hints.length > it.hints ? 'אפשר גם להיעזר ברמז.' : ''}</p>`;
      else html = feedback('bad', rt(o.feedback), 'לא בדיוק.') + feedback('info', rt(b.explanation), 'הסבר מלא:');
    }
    $fb.innerHTML = html + hintsHtml.join('');
    $hint.innerHTML = hintLabel(it.hints, b.hints.length);
    $hint.hidden = it.final || !b.hints.length;
    $hint.disabled = it.hints >= b.hints.length;
    // כרטיס תזכורת אחרי טעות ראשונה
    const wrongOnce = it.answers.some((a) => !b.options.find((x) => x.id === a)?.correct);
    if (b.reminder && wrongOnce && !$rem.innerHTML) $rem.innerHTML = reminderCard(ctx.part.reminders?.[b.reminder]);
  }

  $hint.addEventListener('click', () => {
    const it = item();
    if (it.hints >= b.hints.length || it.final) return;
    st.updateItem(b.id, { hints: it.hints + 1 }, 'mcq');
    ctx.log('hint', { item: b.id, n: it.hints });
    renderHints();
    render();
  });

  function renderHints() {
    hintsHtml.length = 0;
    for (let i = 0; i < item().hints; i++) hintsHtml.push(feedback('hint', rt(b.hints[i]), `רמז ${i + 1}:`));
  }

  renderHints();
  render();
  ctx.expose('answer:' + b.id, (correct = true) => answer((b.options.find((o) => !!o.correct === correct) ?? b.options[0]).id));
  return { done: () => item().final, required: true, todo: 'ענה על השאלות' };
};

export function reminderCard(r?: Reminder) {
  if (!r) return '';
  return `<aside class="reminder">
    <div class="reminder-title">${icon('book')} ${rt(r.title)}</div>
    <div class="reminder-items">${r.items.map((it) => `
      <div class="reminder-item">
        ${it.illo?.particles ? particleBox(it.illo.particles, { seed: it.illo.seed, width: 150, height: 100 }) : ''}
        <div><strong>${rt(it.term)}</strong><p>${rt(it.def)}</p></div>
      </div>`).join('')}</div>
  </aside>`;
}

// ---------------------------------------------------------------- שאלה פתוחה
export const openBlock: BlockFactory<OpenBlock> = (b, host, ctx) => {
  const st = ctx.store;
  const min = b.minChars ?? 40;
  // שאלה שמתייחסת לתוצאות האישיות של התלמיד: %electrolysis.vA% וכדומה
  const prompt = b.prompt.includes('%') ? fillLab(b.prompt, personalLabData(st.key)) : b.prompt;
  const el = h('section', 'blk blk-q blk-open');
  host.main.appendChild(el);
  const checks = () => st.getData<boolean[]>(b.id + ':checks') ?? [];

  function render() {
    const it = st.item(b.id, 'open');
    const text = (it.answers[it.answers.length - 1] as string) ?? '';
    el.innerHTML = `
      <div class="q-head"><span class="tag tag-teacher">בדיקת מורה</span></div>
      <div class="q-prompt">${rt(prompt)}</div>
      <textarea class="textarea" rows="5" placeholder="${b.placeholder ?? 'כתוב כאן...'}" ${it.final ? 'readonly' : ''}>${escapeHtml(text)}</textarea>
      <div class="open-bar">
        <span class="muted open-count"></span>
        ${it.final ? `<span class="tag tag-action">${icon('check')} נשלח</span><button type="button" class="btn btn-ghost btn-sm open-edit">ערוך תשובה</button>` : `<button type="button" class="btn btn-primary btn-sm open-send" disabled>${icon('check')} שלח תשובה</button>`}
      </div>
      ${it.final ? `
        <div class="sample">
          <div class="sample-title">${icon('eye')} תשובה לדוגמה</div>
          <div class="prose">${paragraphs(b.sample)}</div>
          <div class="sample-title">בדוק את התשובה שלך: מה מתוך הרשימה כתבת?</div>
          <div class="checklist">${b.checklist.map((c, i) => `<label><input type="checkbox" data-i="${i}" ${checks()[i] ? 'checked' : ''}> <span>${rt(c)}</span></label>`).join('')}</div>
          <p class="muted" style="font-size:var(--fs-xs)">המורה יבדוק את התשובה ויוסיף ציון והערה.</p>
        </div>` : ''}`;
    const ta = el.querySelector('textarea')!;
    const count = el.querySelector<HTMLElement>('.open-count')!;
    const send = el.querySelector<HTMLButtonElement>('.open-send');
    const upd = () => {
      const n = ta.value.trim().length;
      count.textContent = n < min ? `עוד ${min - n} תווים לפחות` : `${n} תווים`;
      if (send) send.disabled = n < min;
    };
    ta.addEventListener('input', () => {
      upd();
      // לזיהוי חשד בלוח הבקרה: מתי התחילו לכתוב, וכמה טקסט הודבק
      const w = st.getData<{ startAt?: number; pasted?: number }>(b.id + ':writing') ?? {};
      if (!w.startAt) st.setData(b.id + ':writing', { ...w, startAt: Date.now() });
    });
    ta.addEventListener('paste', (e) => {
      const n = e.clipboardData?.getData('text')?.length ?? 0;
      const w = st.getData<{ startAt?: number; pasted?: number }>(b.id + ':writing') ?? {};
      st.setData(b.id + ':writing', { ...w, startAt: w.startAt ?? Date.now(), pasted: (w.pasted ?? 0) + n });
      ctx.log('paste', { item: b.id, chars: n });
    });
    upd();
    send?.addEventListener('click', () => submit(ta.value.trim()));
    el.querySelector('.open-edit')?.addEventListener('click', () => {
      st.updateItem(b.id, { final: false }, 'open');
      ctx.log('open-edit', { item: b.id });
      render();
      ctx.changed();
    });
    el.querySelectorAll<HTMLInputElement>('.checklist input').forEach((cb) => cb.addEventListener('change', () => {
      const c = [...checks()];
      c[Number(cb.dataset.i)] = cb.checked;
      st.setData(b.id + ':checks', c);
      ctx.log('self-check', { item: b.id, i: Number(cb.dataset.i), on: cb.checked });
    }));
  }

  function submit(text: string) {
    const it = st.item(b.id, 'open');
    st.updateItem(b.id, { attempts: it.attempts + 1, answers: [...it.answers, text], final: true, correct: null }, 'open');
    ctx.log('open-submit', { item: b.id, chars: text.length });
    render();
    ctx.changed();
  }

  render();
  ctx.expose('open:' + b.id, (text = 'תשובה לבדיקה: המימן והחמצן הגיבו ונוצרה תרכובת חדשה, מים, עם תכונות אחרות.') => submit(text));
  return { done: () => st.item(b.id, 'open').final, required: true, todo: 'כתוב ושלח את התשובה' };
};

function escapeHtml(s: string) { return s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!); }

// ---------------------------------------------------------------- ניבוי
export const predictionBlock: BlockFactory<PredictionBlock> = (b, host, ctx) => {
  const st = ctx.store;
  const min = b.minChars ?? 10;
  const el = h('section', 'blk blk-q blk-predict');
  host.main.appendChild(el);
  let choice: string | undefined;

  function render() {
    const saved = st.p.predictions[b.id];
    if (saved) {
      el.innerHTML = `
        <div class="q-head"><span class="tag tag-predict">ניבוי</span><span class="muted stamp">${icon('clock')} נשמר ב-${dateTimeHe(saved.at)}</span></div>
        <div class="q-prompt">${rt(b.prompt)}</div>
        ${saved.choiceText ? `<p class="pred-choice"><strong>הניבוי שלך:</strong> ${rt(saved.choiceText)}</p>` : ''}
        <blockquote class="pred-text">${escapeHtml(saved.text)}</blockquote>
        ${feedback('info', 'הניבוי נשמר. נחזור אליו בסוף החלק.')}`;
      return;
    }
    el.innerHTML = `
      <div class="q-head"><span class="tag tag-predict">ניבוי</span></div>
      <div class="q-prompt">${rt(b.prompt)}</div>
      ${b.choices ? `<div class="chips" role="radiogroup">${b.choices.map((c) => `<button type="button" class="chip" role="radio" aria-checked="${choice === c.id}" data-id="${c.id}">${rt(c.text)}</button>`).join('')}</div>` : ''}
      <div class="q-prompt q-sub">${rt(b.explainPrompt)}</div>
      <textarea class="textarea" rows="3" placeholder="כתוב את מה שאתה חושב..."></textarea>
      ${b.note ? `<p class="muted note">${rt(b.note)}</p>` : ''}
      <div class="open-bar"><span class="muted open-count"></span><button type="button" class="btn btn-primary btn-sm" disabled>${icon('lock')} שמור ניבוי</button></div>`;
    const ta = el.querySelector('textarea')!;
    const btn = el.querySelector<HTMLButtonElement>('.open-bar .btn')!;
    const count = el.querySelector<HTMLElement>('.open-count')!;
    const upd = () => {
      const n = ta.value.trim().length;
      const okChoice = !b.choices || !!choice;
      btn.disabled = n < min || !okChoice;
      count.textContent = !okChoice ? 'בחר תשובה' : n < min ? `עוד ${min - n} תווים לפחות` : '';
    };
    el.querySelectorAll<HTMLButtonElement>('.chip').forEach((c) => c.addEventListener('click', () => {
      choice = c.dataset.id;
      el.querySelectorAll('.chip').forEach((x) => x.setAttribute('aria-checked', String(x === c)));
      upd();
    }));
    ta.addEventListener('input', upd);
    upd();
    btn.addEventListener('click', () => save(choice, ta.value.trim()));
  }

  function save(ch: string | undefined, text: string) {
    const c = b.choices?.find((x) => x.id === ch);
    st.p.predictions[b.id] = { at: Date.now(), choice: ch, choiceText: c?.text, text };
    st.updateItem(b.id, { attempts: 1, answers: [{ choice: ch, text }], final: true, correct: null }, 'prediction');
    ctx.log('prediction', { item: b.id, choice: ch, chars: text.length });
    render();
    ctx.changed();
  }

  render();
  ctx.expose('predict:' + b.id, (text = 'ניבוי לבדיקה: אולי נוצר משהו חדש') => save(b.choices?.[0]?.id, text));
  return { done: () => !!st.p.predictions[b.id], required: true, todo: 'שמור את הניבוי' };
};

export const predictionRecallBlock: BlockFactory<PredictionRecallBlock> = (b, host, ctx) => {
  const saved = ctx.store.p.predictions[b.prediction];
  const el = h('section', 'blk blk-recall');
  el.innerHTML = `
    <h3 class="blk-title">${icon('clock')} ${rt(b.title)}</h3>
    ${saved ? `
      <p class="muted stamp">נכתב ב-${dateTimeHe(saved.at)}</p>
      ${saved.choiceText ? `<p class="pred-choice"><strong>ניחשת:</strong> ${rt(saved.choiceText)}</p>` : ''}
      <blockquote class="pred-text">${escapeHtml(saved.text)}</blockquote>` : '<p class="muted">לא נמצא ניבוי שמור.</p>'}
    <div class="reveal">${paragraphs(b.reveal)}</div>`;
  host.main.appendChild(el);
  return { done: () => true, required: false };
};

// ---------------------------------------------------------------- הערכה עצמית
export const selfAssessBlock: BlockFactory<SelfAssessBlock> = (b, host, ctx) => {
  const st = ctx.store;
  const el = h('section', 'blk blk-self');
  host.main.appendChild(el);
  const key = (s: string) => `${b.id}.${s}`;
  function render() {
    el.innerHTML = `
      <div class="q-head"><span class="tag">הערכה עצמית</span></div>
      <div class="q-prompt">${rt(b.prompt)}</div>
      <div class="self-rows">${b.statements.map((s) => `
        <div class="self-row">
          <div class="self-text">${rt(s.text)}</div>
          <div class="segmented" role="radiogroup">${b.scale.map((lbl, i) => `<button type="button" role="radio" data-s="${s.id}" data-v="${i + 1}" aria-pressed="${st.p.self[key(s.id)] === i + 1}">${lbl}</button>`).join('')}</div>
        </div>`).join('')}</div>`;
    el.querySelectorAll<HTMLButtonElement>('[data-s]').forEach((btn) => btn.addEventListener('click', () => {
      st.p.self[key(btn.dataset.s!)] = Number(btn.dataset.v);
      st.save();
      ctx.log('self-assess', { stmt: btn.dataset.s, v: Number(btn.dataset.v) });
      render();
      ctx.changed();
    }));
  }
  render();
  ctx.expose('self:' + b.id, () => { b.statements.forEach((s) => (st.p.self[key(s.id)] = 3)); st.save(); render(); ctx.changed(); });
  return { done: () => b.statements.every((s) => !!st.p.self[key(s.id)]), required: true, todo: 'מלא את ההערכה העצמית' };
};

export type { BlockCtx };
