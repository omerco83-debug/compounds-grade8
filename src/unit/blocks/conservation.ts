/**
 * שימור החומר: ספירת אטומים לפני ואחרי, השלמת האטומים החסרים באיור "אחרי" (התשובה היא פעולה),
 * "מצא את הטעות" (אטום שנעלם או נוסף), וציור חלקיקים לפני ואחרי ניסוי שהתלמיד ביצע.
 * תמיד: המגיבים מימין, התוצרים משמאל, והחץ פונה שמאלה.
 */
import type { BlockFactory } from '../ctx';
import { pickPersonal } from '../ctx';
import type { AtomCountBlock, CompleteAfterBlock, CompleteTask, FindMistakeBlock, MistakeCard, ParticleDrawBlock } from '../types';
import { atomsPhrase, feedback, h, hintLabel, joinHe, LETTERS, rt } from '../ui';
import { icon } from '../../ui/icons';
import { atomDefs, atomRadius, atomSVG, particleBox, type ParticleItem } from '../../ui/particles';
import { moleculeById } from '../../chem/graph';
import { el as elInfo } from '../../chem/elements';
import { normalizeDigits } from '../../chem/formula';
import { MAX_ATTEMPTS } from './questions';

type Counts = Record<string, number>;

/** ספירת האטומים בתיאור של איור חלקיקים */
export function countAtoms(items: ParticleItem[]): Counts {
  const c: Counts = {};
  const add = (s: string, n: number) => (c[s] = (c[s] ?? 0) + n);
  for (const it of items) {
    if ('mol' in it) moleculeById(it.mol)!.atoms.forEach((a) => add(a[0], it.n));
    else if ('atom' in it) add(it.atom, it.n);
    else { add(it.grid[0], Math.ceil(it.n / 2)); add(it.grid[1], Math.floor(it.n / 2)); }
  }
  return c;
}

const ORDER = ['C', 'H', 'O', 'N', 'S', 'Fe', 'Mg', 'Na', 'Cl', 'Cu', 'Ca', 'K', 'Zn', 'Al', 'He'];
const sortEls = (s: string[]) => [...new Set(s)].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));

/** איור תגובה: לפני (ימין) ← אחרי (שמאל) */
export function reactionFigure(seed: string, reactants: ParticleItem[], products: ParticleItem[] | string, o: { w?: number; h?: number; words?: string } = {}) {
  const w = o.w ?? 250, hh = o.h ?? 180;
  return `<figure class="illo-reaction rx-fig">
    <div class="rx-side">${particleBox(reactants, { seed: seed + 'r', width: w, height: hh, scale: 1.15, spread: 1.6, title: 'לפני התגובה' })}<div class="rx-label">לפני: מגיבים</div></div>
    <div class="rx-arrow" aria-hidden="true">${icon('arrowLeft')}</div>
    <div class="rx-side">${typeof products === 'string' ? products : particleBox(products, { seed: seed + 'p', width: w, height: hh, scale: 1.15, spread: 1.6, title: 'אחרי התגובה' })}<div class="rx-label">אחרי: תוצרים</div></div>
    ${o.words ? `<figcaption>${rt(o.words)}</figcaption>` : ''}
  </figure>`;
}

// ---------------------------------------------------------------- ספירת אטומים
export const atomCountBlock: BlockFactory<AtomCountBlock> = (b, host, ctx) => {
  const st = ctx.store;
  const rx = ctx.rng(b.id).pick(b.pool);
  st.p.personal[b.id] = rx.id;
  const before = countAtoms(rx.reactants), after = countAtoms(rx.products);
  const els = sortEls([...Object.keys(before), ...Object.keys(after)]);
  const el = h('section', 'blk blk-q blk-count');
  host.main.appendChild(el);
  const item = () => st.item(b.id, 'count');
  const vals = (): Record<string, string> => st.getData(b.id + ':v') ?? {};
  const key = (s: string, side: 'b' | 'a') => `${s}.${side}`;
  const ok = (s: string, side: 'b' | 'a', v: string) => Number(normalizeDigits(v)) === (side === 'b' ? before[s] ?? 0 : after[s] ?? 0) && v.trim() !== '';

  function render() {
    const it = item();
    const v = vals();
    const last = it.answers[it.answers.length - 1] as Record<string, string> | undefined;
    let fb = '';
    for (let i = 0; i < it.hints; i++) fb += feedback('hint', rt(b.hints[i]), `רמז ${i + 1}:`);
    if (last) {
      const bad = els.flatMap((s) => (['b', 'a'] as const).filter((sd) => !ok(s, sd, last[key(s, sd)] ?? '')).map((sd) => `${elInfo(s).nameHe} ${sd === 'b' ? 'לפני' : 'אחרי'}`));
      if (it.correct) fb = feedback('ok', 'ספרת נכון. מכל סוג יש אותו מספר אטומים לפני התגובה ואחריה: האטומים רק סודרו מחדש.', it.attempts === 1 ? 'נכון!' : 'נכון, בניסיון השני.') + fb;
      else fb = feedback('bad', `בדוק שוב: ${joinHe(bad)}. ${it.final ? '' : 'ספור כל סוג אטום בנפרד, בכל המולקולות.'}`, 'יש טעות בספירה.') + (it.final ? feedback('info', rt(b.explanation) + `<br>${els.map((s) => `${elInfo(s).nameHe}: ${before[s] ?? 0} לפני, ${after[s] ?? 0} אחרי`).join(' · ')}`, 'הסבר מלא:') : '') + fb;
    }
    el.innerHTML = `
      <div class="q-head"><span class="tag tag-auto">ספירת אטומים</span><span class="q-attempts">${it.final ? '' : `ניסיון ${Math.min(it.attempts + 1, MAX_ATTEMPTS)} מתוך ${MAX_ATTEMPTS}`}</span></div>
      <div class="q-prompt">${rt(b.prompt)}</div>
      ${reactionFigure(b.id + rx.id, rx.reactants, rx.products, { words: rx.words })}
      <table class="count-table">
        <thead><tr><th>סוג האטום</th><th>לפני (מגיבים)</th><th>אחרי (תוצרים)</th></tr></thead>
        <tbody>${els.map((s) => `<tr><td><span class="rx-dot" style="--c:${elInfo(s).color}"></span>${elInfo(s).nameHe} <bdi dir="ltr">(${s})</bdi></td>
          ${(['b', 'a'] as const).map((sd) => {
            const k = key(s, sd);
            const mark = last ? (ok(s, sd, last[k] ?? '') ? 'is-ok' : 'is-bad') : '';
            return `<td><input class="input count-in ${mark}" inputmode="numeric" dir="ltr" maxlength="2" data-k="${k}" value="${v[k] ?? ''}" ${it.final ? 'readonly' : ''} aria-label="${elInfo(s).nameHe} ${sd === 'b' ? 'לפני' : 'אחרי'}"></td>`;
          }).join('')}</tr>`).join('')}</tbody>
      </table>
      <div class="q-feedback" aria-live="polite">${fb}</div>
      ${it.final ? '' : `<div class="q-tools"><button type="button" class="btn btn-primary ac-check">${icon('check')} בדוק</button>
        <button type="button" class="btn btn-hint btn-sm ac-hint" ${it.hints >= b.hints.length ? 'disabled' : ''}>${hintLabel(it.hints, b.hints.length)}</button></div>`}`;
    el.querySelectorAll<HTMLInputElement>('[data-k]').forEach((inp) => inp.addEventListener('input', () => st.setData(b.id + ':v', { ...vals(), [inp.dataset.k!]: inp.value })));
    el.querySelector('.ac-check')?.addEventListener('click', check);
    el.querySelector('.ac-hint')?.addEventListener('click', () => {
      if (item().hints >= b.hints.length) return;
      st.updateItem(b.id, { hints: item().hints + 1 }, 'count');
      ctx.log('hint', { item: b.id });
      render();
    });
  }

  function check() {
    const v = vals();
    if (els.some((s) => !(v[key(s, 'b')] ?? '').trim() || !(v[key(s, 'a')] ?? '').trim())) {
      el.querySelector('.q-feedback')!.innerHTML = feedback('hint', 'מלא את כל התאים בטבלה.');
      return;
    }
    const it = item();
    const cells = els.length * 2;
    const okN = els.reduce((n, s) => n + (ok(s, 'b', v[key(s, 'b')]) ? 1 : 0) + (ok(s, 'a', v[key(s, 'a')]) ? 1 : 0), 0);
    const all = okN === cells;
    // תלמיד שרשם מספרים שונים לפני ואחרי: ייתכן שהוא חושב שאטומים נעלמים או נוצרים
    if (els.some((s) => v[key(s, 'b')] !== v[key(s, 'a')])) st.addMisconception(b.id, 'M3');
    const attempts = it.attempts + 1;
    const final = all || attempts >= MAX_ATTEMPTS;
    st.updateItem(b.id, { attempts, answers: [...it.answers, { ...v }], correct: all ? true : final ? false : null, final, score: okN / cells }, 'count');
    ctx.log('atom-count', { item: b.id, reaction: rx.id, ok: okN, total: cells, attempt: attempts });
    render();
    ctx.changed();
  }

  render();
  ctx.expose('count:' + b.id, (correct = true) => {
    const v: Record<string, string> = {};
    els.forEach((s) => { v[key(s, 'b')] = String(before[s] ?? 0); v[key(s, 'a')] = String(correct ? after[s] ?? 0 : (after[s] ?? 0) + 1); });
    st.setData(b.id + ':v', v);
    check();
  });
  return { done: () => item().final, required: true, todo: 'מלא את טבלת הספירה ובדוק' };
};

// ---------------------------------------------------------------- השלם את ה"אחרי"
const BOX = { w: 340, h: 250 };
export const completeAfterBlock: BlockFactory<CompleteAfterBlock> = (b, host, ctx) => {
  const st = ctx.store;
  const rng = ctx.rng(b.id);
  const tasks: CompleteTask[] = pickPersonal(rng, b.pool, b.count);
  st.p.personal[b.id] = tasks.map((t) => t.id);
  const tid = (t: CompleteTask) => `${b.id}:${t.id}`;
  const added = (t: CompleteTask): { el: string; x: number; y: number }[] => st.getData(tid(t) + ':added') ?? [];
  let cur = Math.max(0, tasks.findIndex((t) => !st.item(tid(t), 'complete').final));
  if (tasks.every((t) => st.item(tid(t), 'complete').final)) cur = tasks.length - 1;
  let tool = b.palette[0];

  const stage = host.stage!;
  stage.classList.add('ca-stage');
  const side = h('div', 'ca-side');
  host.main.appendChild(side);

  const expected = (t: CompleteTask) => countAtoms(t.reactants);
  const have = (t: CompleteTask) => {
    const c = countAtoms(t.given);
    for (const a of added(t)) c[a.el] = (c[a.el] ?? 0) + 1;
    return c;
  };

  function renderStage() {
    const t = tasks[cur];
    const it = st.item(tid(t), 'complete');
    const showFinal = it.correct === true || it.final;
    const after = showFinal
      ? particleBox([...t.given, ...t.missing], { seed: tid(t) + 'final', width: BOX.w, height: BOX.h, title: 'אחרי התגובה' })
      : `<div class="ca-board" role="application" aria-label="איור אחרי התגובה: לחץ כדי להוסיף אטום">
          ${particleBox(t.given, { seed: tid(t) + 'g', width: BOX.w, height: BOX.h, title: 'אחרי התגובה' })}
          <svg class="ca-layer" viewBox="0 0 ${BOX.w} ${BOX.h}">${atomDefs(b.palette)}${added(t).map((a, i) => `<g class="ca-atom" data-i="${i}">${atomSVG(a.el, a.x, a.y, atomRadius(a.el))}</g>`).join('')}</svg>
        </div>`;
    stage.innerHTML = `
      <div class="ca-head">${tasks.length > 1 ? `<span class="tag">משימה ${cur + 1} מתוך ${tasks.length}</span>` : ''}<strong>${rt(t.words)}</strong></div>
      ${reactionFigure(tid(t), t.reactants, after, { w: BOX.w, h: BOX.h })}
      ${showFinal ? '' : `<div class="ca-palette" role="toolbar" aria-label="בחר אטום להוספה">
        <span class="muted">בחר אטום, ולחץ על האיור "אחרי" כדי להוסיף אותו:</span>
        ${b.palette.map((s) => `<button type="button" class="ca-tool" data-el="${s}" aria-pressed="${s === tool}"><svg viewBox="-16 -16 32 32" width="30" height="30">${atomDefs([s])}${atomSVG(s, 0, 0, 13)}</svg>${elInfo(s).nameHe}</button>`).join('')}
        <span class="muted ca-tip">לחיצה על אטום שהוספת מוחקת אותו.</span>
      </div>`}`;
    stage.querySelectorAll<HTMLButtonElement>('.ca-tool').forEach((btn) => btn.addEventListener('click', () => { tool = btn.dataset.el!; renderStage(); }));
    const layer = stage.querySelector<SVGSVGElement>('.ca-layer');
    layer?.addEventListener('click', (ev) => {
      const g = (ev.target as Element).closest('.ca-atom') as SVGGElement | null;
      if (g) { removeAtom(Number(g.dataset.i)); return; }
      const r = layer.getBoundingClientRect();
      const x = ((ev.clientX - r.left) / r.width) * BOX.w, y = ((ev.clientY - r.top) / r.height) * BOX.h;
      addAtom(tool, x, y);
    });
  }

  function addAtom(s: string, x: number, y: number) {
    const t = tasks[cur];
    const rr = atomRadius(s);
    const a = { el: s, x: Math.min(BOX.w - rr - 4, Math.max(rr + 4, x)), y: Math.min(BOX.h - rr - 4, Math.max(rr + 4, y)) };
    st.setData(tid(t) + ':added', [...added(t), a]);
    const it = st.item(tid(t), 'complete');
    st.updateItem(tid(t), { actions: (it.actions ?? 0) + 1 }, 'complete');
    ctx.log('atom-add', { item: tid(t), el: s });
    renderStage(); renderSide();
  }
  function removeAtom(i: number) {
    const t = tasks[cur];
    const list = added(t).filter((_, k) => k !== i);
    st.setData(tid(t) + ':added', list);
    const it = st.item(tid(t), 'complete');
    st.updateItem(tid(t), { actions: (it.actions ?? 0) + 1 }, 'complete');
    ctx.log('atom-remove', { item: tid(t) });
    renderStage(); renderSide();
  }

  function diffText(t: CompleteTask) {
    const e = expected(t), hv = have(t);
    const out: string[] = [];
    for (const s of sortEls([...Object.keys(e), ...Object.keys(hv)])) {
      const d = (e[s] ?? 0) - (hv[s] ?? 0);
      if (d > 0) out.push(`חסרים עוד ${d === 1 ? 'אטום ' + elInfo(s).nameHe + ' אחד' : atomsPhrase(d, elInfo(s).nameHe)}`);
      if (d < 0) out.push(`יש ${-d === 1 ? 'אטום ' + elInfo(s).nameHe + ' מיותר' : atomsPhrase(-d, elInfo(s).nameHe) + ' מיותרים'}`);
    }
    return out;
  }

  function renderSide() {
    const t = tasks[cur];
    const it = st.item(tid(t), 'complete');
    const last = it.answers[it.answers.length - 1] as { diff: string[] } | undefined;
    let fb = '';
    for (let i = 0; i < it.hints; i++) fb += feedback('hint', rt(b.hints[i]), `רמז ${i + 1}:`);
    if (last) {
      if (it.correct) fb = feedback('ok', 'מכל סוג יש עכשיו אותו מספר אטומים לפני ואחרי. כך האטומים מסתדרים במולקולות של התוצרים.', 'נכון!') + fb;
      else if (!it.final) fb = feedback('bad', `<ul class="fb-list">${last.diff.map((d) => `<li>${d}</li>`).join('')}</ul>`, 'עוד לא.') + fb;
      else fb = feedback('bad', `<ul class="fb-list">${last.diff.map((d) => `<li>${d}</li>`).join('')}</ul>`, 'עוד לא.') + feedback('info', 'האיור "אחרי" מציג עכשיו את התשובה: אותם אטומים, באותו מספר, מסודרים במולקולות חדשות.', 'הסבר:') + fb;
    }
    const allDone = tasks.every((x) => st.item(tid(x), 'complete').final);
    side.innerHTML = `
      <p class="bt-intro">${rt(b.intro)}</p>
      <p class="muted">הוספת ${added(t).length} אטומים.</p>
      <div class="q-feedback" aria-live="polite">${fb}</div>
      <div class="q-tools">${it.final ? (cur < tasks.length - 1 ? `<button type="button" class="btn btn-primary ca-next">המשימה הבאה ${icon('arrowLeft')}</button>` : allDone ? '' : '') : `
        <button type="button" class="btn btn-primary ca-check" ${added(t).length ? '' : 'disabled'}>${icon('check')} בדוק</button>
        <button type="button" class="btn btn-secondary btn-sm ca-clear" ${added(t).length ? '' : 'disabled'}>${icon('trash')} נקה</button>
        <button type="button" class="btn btn-hint btn-sm ca-hint" ${it.hints >= b.hints.length ? 'disabled' : ''}>${hintLabel(it.hints, b.hints.length)}</button>
        <span class="q-attempts">ניסיון ${Math.min(it.attempts + 1, MAX_ATTEMPTS)} מתוך ${MAX_ATTEMPTS}</span>`}</div>`;
    side.querySelector('.ca-check')?.addEventListener('click', check);
    side.querySelector('.ca-clear')?.addEventListener('click', () => { st.setData(tid(t) + ':added', []); ctx.log('atom-clear', { item: tid(t) }); renderStage(); renderSide(); });
    side.querySelector('.ca-next')?.addEventListener('click', () => { cur++; renderStage(); renderSide(); });
    side.querySelector('.ca-hint')?.addEventListener('click', () => {
      if (it.hints >= b.hints.length) return;
      st.updateItem(tid(t), { hints: it.hints + 1 }, 'complete');
      ctx.log('hint', { item: tid(t) });
      renderSide();
    });
  }

  function check() {
    const t = tasks[cur];
    const it = st.item(tid(t), 'complete');
    const diff = diffText(t);
    const ok = diff.length === 0;
    const attempts = it.attempts + 1;
    const final = ok || attempts >= MAX_ATTEMPTS;
    if (!ok && diff.some((d) => d.includes('מיותר'))) st.addMisconception(tid(t), 'M3');
    st.updateItem(tid(t), { attempts, answers: [...it.answers, { added: added(t).map((a) => a.el), diff }], correct: ok ? true : final ? false : null, final, score: ok ? 1 : 0 }, 'complete');
    ctx.log('complete-check', { item: tid(t), ok, attempt: attempts });
    renderStage(); renderSide();
    ctx.changed();
  }

  renderStage();
  renderSide();
  ctx.expose('complete:' + b.id, (correct = true) => {
    for (const [i, t] of tasks.entries()) {
      cur = i;
      const need = countAtoms(t.missing);
      const list = Object.entries(need).flatMap(([s, n]) => Array.from({ length: correct ? n : Math.max(0, n - 1) }, (_, k) => ({ el: s, x: 40 + k * 30, y: 40 + (ORDER.indexOf(s) % 5) * 40 })));
      st.setData(tid(t) + ':added', list);
      check();
    }
  });
  return { done: () => tasks.every((t) => st.item(tid(t), 'complete').final), required: true, todo: 'השלם את האטומים החסרים' };
};

// ---------------------------------------------------------------- מצא את הטעות
export const findMistakeBlock: BlockFactory<FindMistakeBlock> = (b, host, ctx) => {
  const st = ctx.store;
  const rng = ctx.rng(b.id);
  const wrongPool = b.pool.filter((c) => c.wrong), okPool = b.pool.filter((c) => !c.wrong);
  const cards: MistakeCard[] = rng.shuffle([rng.pick(wrongPool), ...pickPersonal(rng, okPool, 2)]);
  st.p.personal[b.id] = cards.map((c) => c.id);
  const wrongIdx = cards.findIndex((c) => c.wrong);
  const el = h('section', 'blk blk-q blk-mistake');
  host.main.appendChild(el);
  const item = () => st.item(b.id, 'mistake');
  const sel = (): { card?: number; el?: string; change?: 'missing' | 'extra' } => st.getData(b.id + ':sel') ?? {};
  const setSel = (p: Partial<ReturnType<typeof sel>>) => { st.setData(b.id + ':sel', { ...sel(), ...p }); render(); };

  function render() {
    const it = item();
    const s = sel();
    const last = it.answers[it.answers.length - 1] as { card: number; el: string; change: string } | undefined;
    const card = s.card !== undefined ? cards[s.card] : undefined;
    const els = card ? sortEls([...Object.keys(countAtoms(card.reactants)), ...Object.keys(countAtoms(card.products))]) : [];
    let fb = '';
    for (let i = 0; i < it.hints; i++) fb += feedback('hint', rt(b.hints[i]), `רמז ${i + 1}:`);
    if (last) {
      const w = cards[wrongIdx].wrong!;
      const changeHe = (c: string, e: string) => (c === 'missing' ? `אטום ${elInfo(e).nameHe} נעלם` : `נוסף אטום ${elInfo(e).nameHe}`);
      if (it.correct) fb = feedback('ok', `באיור ${LETTERS[wrongIdx]}: ${changeHe(w.change, w.el)}. זה לא יכול לקרות בתגובה כימית: אטומים לא נעלמים ולא נוצרים.`, 'מצאת!') + fb;
      else {
        const msg = last.card !== wrongIdx
          ? `באיור ${LETTERS[last.card]} מספר האטומים מכל סוג זהה לפני ואחרי. ספור באיורים האחרים.`
          : `נכון, באיור ${LETTERS[wrongIdx]} יש טעות. אבל ספור שוב: איזה סוג אטום השתנה, והאם הוא נעלם או נוסף?`;
        fb = feedback('bad', msg, 'לא בדיוק.') + (it.final ? feedback('info', `${rt(b.explanation)}<br>הטעות הייתה באיור ${LETTERS[wrongIdx]}: ${changeHe(w.change, w.el)}.`, 'הסבר מלא:') : '') + fb;
      }
    }
    el.innerHTML = `
      <div class="q-head"><span class="tag tag-auto">מצא את הטעות</span><span class="q-attempts">${it.final ? '' : `ניסיון ${Math.min(it.attempts + 1, MAX_ATTEMPTS)} מתוך ${MAX_ATTEMPTS}`}</span></div>
      <div class="q-prompt">${rt(b.prompt)}</div>
      <div class="mk-cards">${cards.map((c, i) => `
        <button type="button" class="mk-card ${s.card === i ? 'is-selected' : ''} ${it.final && i === wrongIdx ? 'is-answer' : ''}" data-i="${i}" ${it.final ? 'disabled' : ''} aria-pressed="${s.card === i}">
          <span class="mk-letter">איור ${LETTERS[i]}</span>
          ${reactionFigure(b.id + c.id, c.reactants, c.products, { w: 200, h: 140, words: c.words })}
        </button>`).join('')}</div>
      ${card && !it.final ? `<div class="mk-what">
        <div class="q-prompt q-sub">מה הטעות באיור ${LETTERS[s.card!]}?</div>
        <div class="mk-row"><span class="muted">סוג האטום:</span><div class="chips">${els.map((e) => `<button type="button" class="chip" data-el="${e}" aria-pressed="${s.el === e}">${elInfo(e).nameHe} <bdi dir="ltr">${e}</bdi></button>`).join('')}</div></div>
        <div class="mk-row"><span class="muted">מה קרה לו:</span><div class="segmented"><button type="button" data-ch="missing" aria-pressed="${s.change === 'missing'}">נעלם אטום</button><button type="button" data-ch="extra" aria-pressed="${s.change === 'extra'}">נוסף אטום</button></div></div>
      </div>` : ''}
      <div class="q-feedback" aria-live="polite">${fb}</div>
      ${it.final ? '' : `<div class="q-tools"><button type="button" class="btn btn-primary mk-check" ${s.card !== undefined && s.el && s.change ? '' : 'disabled'}>${icon('check')} בדוק</button>
        <button type="button" class="btn btn-hint btn-sm mk-hint" ${it.hints >= b.hints.length ? 'disabled' : ''}>${hintLabel(it.hints, b.hints.length)}</button></div>`}`;
    el.querySelectorAll<HTMLButtonElement>('.mk-card').forEach((btn) => btn.addEventListener('click', () => setSel({ card: Number(btn.dataset.i), el: undefined })));
    el.querySelectorAll<HTMLButtonElement>('[data-el]').forEach((btn) => btn.addEventListener('click', () => setSel({ el: btn.dataset.el })));
    el.querySelectorAll<HTMLButtonElement>('[data-ch]').forEach((btn) => btn.addEventListener('click', () => setSel({ change: btn.dataset.ch as 'missing' | 'extra' })));
    el.querySelector('.mk-check')?.addEventListener('click', check);
    el.querySelector('.mk-hint')?.addEventListener('click', () => {
      if (item().hints >= b.hints.length) return;
      st.updateItem(b.id, { hints: item().hints + 1 }, 'mistake');
      ctx.log('hint', { item: b.id });
      render();
    });
  }

  function check() {
    const s = sel();
    if (s.card === undefined || !s.el || !s.change) return;
    const it = item();
    const w = cards[wrongIdx].wrong!;
    const ok = s.card === wrongIdx && s.el === w.el && s.change === w.change;
    const attempts = it.attempts + 1;
    const final = ok || attempts >= MAX_ATTEMPTS;
    if (!ok && s.card !== wrongIdx) st.addMisconception(b.id, 'M3');
    st.updateItem(b.id, { attempts, answers: [...it.answers, { card: s.card, el: s.el, change: s.change }], correct: ok ? true : final ? false : null, final, score: ok ? 1 : s.card === wrongIdx ? 0.5 : 0 }, 'mistake');
    ctx.log('find-mistake', { item: b.id, ok, attempt: attempts, card: cards[s.card].id });
    render();
    ctx.changed();
  }

  render();
  ctx.expose('mistake:' + b.id, (correct = true) => {
    const w = cards[wrongIdx].wrong!;
    st.setData(b.id + ':sel', correct ? { card: wrongIdx, el: w.el, change: w.change } : { card: (wrongIdx + 1) % 3, el: 'H', change: 'missing' });
    check();
  });
  return { done: () => item().final, required: true, todo: 'מצא את האיור עם הטעות' };
};

// ---------------------------------------------------------------- ציור חלקיקים
interface Board { atoms: { el: string; x: number; y: number }[]; bonds: [number, number][] }
interface Drawing { exp: string; before: Board; after: Board }
const DW = 300, DH = 230;

export const particleDrawBlock: BlockFactory<ParticleDrawBlock> = (b, host, ctx) => {
  const st = ctx.store;
  const el = h('section', 'blk blk-draw');
  host.main.appendChild(el);
  const empty = (): Board => ({ atoms: [], bonds: [] });
  const drawing = (): Drawing => st.getData(b.id + ':drawing') ?? { exp: b.experiments[0].id, before: empty(), after: empty() };
  const setDrawing = (d: Drawing) => st.setData(b.id + ':drawing', d);
  const undo: Drawing[] = [];
  let tool = 'atom:' + b.experiments[0].palette[0];
  let bondFrom: { side: 'before' | 'after'; i: number } | null = null;
  let warned = false;
  const item = () => st.item(b.id, 'drawing');
  const checks = (): boolean[] => st.getData(b.id + ':checks') ?? [];

  function change(fn: (d: Drawing) => void, log: Record<string, unknown>) {
    const d = structuredClone(drawing());
    undo.push(structuredClone(d));
    fn(d);
    setDrawing(d);
    const it = item();
    st.updateItem(b.id, { actions: (it.actions ?? 0) + 1 }, 'drawing');
    ctx.log('draw', { item: b.id, ...log });
    warned = false;
    render();
  }

  function boardSVG(side: 'before' | 'after', bd: Board, palette: string[]) {
    const syms = [...new Set([...palette, ...bd.atoms.map((a) => a.el)])];
    const bonds = bd.bonds.map(([i, j]) => {
      const a = bd.atoms[i], c = bd.atoms[j];
      return a && c ? `<line x1="${a.x}" y1="${a.y}" x2="${c.x}" y2="${c.y}" stroke="#55697F" stroke-width="5" stroke-linecap="round"/>` : '';
    }).join('');
    const atoms = bd.atoms.map((a, i) => `<g class="dr-atom ${bondFrom && bondFrom.side === side && bondFrom.i === i ? 'is-from' : ''}" data-i="${i}">${atomSVG(a.el, a.x, a.y, atomRadius(a.el, 1.15))}</g>`).join('');
    return `<svg class="dr-board" data-side="${side}" viewBox="0 0 ${DW} ${DH}" role="img" aria-label="${side === 'before' ? 'לפני' : 'אחרי'}">
      ${atomDefs(syms)}<rect x="1" y="1" width="${DW - 2}" height="${DH - 2}" rx="12" fill="#FBFCFE" stroke="#C3CEDB" stroke-width="1.5"/>
      <g>${bonds}</g><g>${atoms}</g></svg>`;
  }

  function counts(bd: Board) { const c: Counts = {}; bd.atoms.forEach((a) => (c[a.el] = (c[a.el] ?? 0) + 1)); return c; }

  function render() {
    const d = drawing();
    const exp = b.experiments.find((x) => x.id === d.exp) ?? b.experiments[0];
    const it = item();
    const cb = counts(d.before), ca = counts(d.after);
    const els = sortEls([...Object.keys(cb), ...Object.keys(ca)]);
    const same = els.every((s) => (cb[s] ?? 0) === (ca[s] ?? 0));
    el.innerHTML = `
      <div class="q-head"><span class="tag tag-teacher">בדיקת מורה</span><span class="tag tag-action">${icon('atom')} ציור</span></div>
      <h3 class="blk-title">${rt(b.title)}</h3>
      <div class="q-prompt">${rt(b.prompt)}</div>
      <div class="dr-exp"><span class="muted">איזה ניסוי אתה מצייר?</span><div class="segmented">${b.experiments.map((x) => `<button type="button" data-exp="${x.id}" aria-pressed="${x.id === d.exp}" ${it.final ? 'disabled' : ''}>${rt(x.label)}</button>`).join('')}</div></div>
      ${it.final ? '' : `<div class="dr-tools" role="toolbar" aria-label="כלי ציור">
        ${exp.palette.map((s) => `<button type="button" class="ca-tool" data-tool="atom:${s}" aria-pressed="${tool === 'atom:' + s}"><svg viewBox="-16 -16 32 32" width="28" height="28">${atomDefs([s])}${atomSVG(s, 0, 0, 13)}</svg>${elInfo(s).nameHe}</button>`).join('')}
        <span class="dr-sep"></span>
        <button type="button" class="ca-tool" data-tool="bond" aria-pressed="${tool === 'bond'}"><svg viewBox="0 0 32 32" width="28" height="28"><circle cx="7" cy="16" r="5" fill="#9AA6B5"/><circle cx="25" cy="16" r="5" fill="#9AA6B5"/><line x1="10" y1="16" x2="22" y2="16" stroke="#55697F" stroke-width="4"/></svg>קשר</button>
        <button type="button" class="ca-tool" data-tool="erase" aria-pressed="${tool === 'erase'}">${icon('trash')}מחק</button>
        <button type="button" class="btn btn-ghost btn-sm dr-undo" ${undo.length ? '' : 'disabled'}>${icon('replay')} בטל</button>
      </div>
      <p class="muted dr-tip">${tool === 'bond' ? 'קשר: לחץ על אטום, ואז על אטום שני. לחיצה על שני אטומים קשורים מוחקת את הקשר.' : tool === 'erase' ? 'מחיקה: לחץ על אטום כדי למחוק אותו.' : 'לחץ על הלוח כדי להוסיף אטום. גרור אטום כדי להזיז אותו.'}</p>`}
      <div class="dr-boards">
        <figure><figcaption>לפני הניסוי</figcaption>${boardSVG('before', d.before, exp.palette)}<div class="dr-count muted">${countLine(cb)}</div></figure>
        <div class="rx-arrow" aria-hidden="true">${icon('arrowLeft')}</div>
        <figure><figcaption>אחרי הניסוי</figcaption>${boardSVG('after', d.after, exp.palette)}<div class="dr-count muted">${countLine(ca)}</div></figure>
      </div>
      <div class="q-feedback">${warned && !same ? feedback('hint', 'מספר האטומים בציור "לפני" שונה ממספר האטומים בציור "אחרי". האם אטומים נעלמו או נוצרו בניסוי? אפשר לתקן, או לשלוח בכל זאת.') : ''}</div>
      <div class="open-bar">${it.final
        ? `<span class="tag tag-action">${icon('check')} הציור נשלח</span><button type="button" class="btn btn-ghost btn-sm dr-edit">ערוך ציור</button>`
        : `<span class="muted">${d.before.atoms.length < 2 || d.after.atoms.length < 2 ? 'צייר לפחות שני אטומים בכל לוח.' : ''}</span><button type="button" class="btn btn-primary btn-sm dr-send" ${d.before.atoms.length < 2 || d.after.atoms.length < 2 ? 'disabled' : ''}>${icon('check')} ${warned && !same ? 'שלח בכל זאת' : 'שלח ציור'}</button>`}</div>
      ${it.final ? `<div class="sample"><div class="sample-title">בדוק את הציור שלך: מה מתוך הרשימה מופיע בו?</div>
        <div class="checklist">${b.checklist.map((c, i) => `<label><input type="checkbox" data-i="${i}" ${checks()[i] ? 'checked' : ''}> <span>${rt(c)}</span></label>`).join('')}</div>
        <p class="muted" style="font-size:var(--fs-xs)">המורה יבדוק את הציור ויוסיף ציון והערה.</p></div>` : ''}`;

    el.querySelectorAll<HTMLButtonElement>('[data-exp]').forEach((btn) => btn.addEventListener('click', () => {
      if (btn.dataset.exp === d.exp) return;
      const nx = b.experiments.find((x) => x.id === btn.dataset.exp)!;
      tool = 'atom:' + nx.palette[0];
      change((dd) => { dd.exp = nx.id; }, { exp: nx.id });
    }));
    el.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach((btn) => btn.addEventListener('click', () => { tool = btn.dataset.tool!; bondFrom = null; render(); }));
    el.querySelector('.dr-undo')?.addEventListener('click', () => { const prev = undo.pop(); if (prev) { setDrawing(prev); ctx.log('draw', { item: b.id, undo: true }); render(); } });
    el.querySelector('.dr-send')?.addEventListener('click', () => {
      if (!same && !warned) { warned = true; render(); return; }
      submit();
    });
    el.querySelector('.dr-edit')?.addEventListener('click', () => { st.updateItem(b.id, { final: false }, 'drawing'); ctx.log('draw-edit', { item: b.id }); render(); ctx.changed(); });
    el.querySelectorAll<HTMLInputElement>('.checklist input').forEach((c) => c.addEventListener('change', () => {
      const a = [...checks()]; a[Number(c.dataset.i)] = c.checked; st.setData(b.id + ':checks', a);
      ctx.log('self-check', { item: b.id, i: Number(c.dataset.i), on: c.checked });
    }));
    if (!it.final) el.querySelectorAll<SVGSVGElement>('.dr-board').forEach(bindBoard);
  }

  function bindBoard(svg: SVGSVGElement) {
    const side = svg.dataset.side as 'before' | 'after';
    const pt = (ev: PointerEvent) => { const r = svg.getBoundingClientRect(); return { x: ((ev.clientX - r.left) / r.width) * DW, y: ((ev.clientY - r.top) / r.height) * DH }; };
    let drag: { i: number; moved: boolean; g: SVGGElement; start: { x: number; y: number } } | null = null;
    svg.addEventListener('pointerdown', (ev) => {
      const g = (ev.target as Element).closest('.dr-atom') as SVGGElement | null;
      const p = pt(ev);
      if (g) {
        const i = Number(g.dataset.i);
        if (tool === 'erase') {
          change((d) => {
            const bd = d[side];
            bd.atoms.splice(i, 1);
            bd.bonds = bd.bonds.filter(([a, c]) => a !== i && c !== i).map(([a, c]) => [a > i ? a - 1 : a, c > i ? c - 1 : c]);
          }, { side, erase: true });
          return;
        }
        if (tool === 'bond') {
          if (!bondFrom || bondFrom.side !== side) { bondFrom = { side, i }; render(); return; }
          if (bondFrom.i === i) { bondFrom = null; render(); return; }
          const a = bondFrom.i;
          bondFrom = null;
          change((d) => {
            const bd = d[side];
            const k = bd.bonds.findIndex(([x, y]) => (x === a && y === i) || (x === i && y === a));
            if (k >= 0) bd.bonds.splice(k, 1); else bd.bonds.push([a, i]);
          }, { side, bond: true });
          return;
        }
        drag = { i, moved: false, g, start: p };
        svg.setPointerCapture(ev.pointerId);
        return;
      }
      if (tool.startsWith('atom:')) {
        const s = tool.slice(5);
        const rr = atomRadius(s, 1.15);
        change((d) => { d[side].atoms.push({ el: s, x: Math.min(DW - rr - 3, Math.max(rr + 3, p.x)), y: Math.min(DH - rr - 3, Math.max(rr + 3, p.y)) }); }, { side, add: s });
      }
    });
    svg.addEventListener('pointermove', (ev) => {
      if (!drag) return;
      const p = pt(ev);
      if (!drag.moved && Math.hypot(p.x - drag.start.x, p.y - drag.start.y) < 3) return;
      drag.moved = true;
      drag.g.setAttribute('transform', `translate(${p.x - drag.start.x} ${p.y - drag.start.y})`);
    });
    svg.addEventListener('pointerup', (ev) => {
      if (!drag) return;
      const p = pt(ev);
      const dd = drag;
      drag = null;
      if (!dd.moved) return;
      change((d) => {
        const a = d[side].atoms[dd.i];
        a.x = Math.min(DW - 12, Math.max(12, a.x + p.x - dd.start.x));
        a.y = Math.min(DH - 12, Math.max(12, a.y + p.y - dd.start.y));
      }, { side, move: true });
    });
  }

  function submit() {
    const d = drawing();
    const it = item();
    st.updateItem(b.id, { attempts: it.attempts + 1, answers: [...it.answers, structuredClone(d)], final: true, correct: null }, 'drawing');
    const cb = counts(d.before), ca = counts(d.after);
    ctx.log('draw-submit', { item: b.id, exp: d.exp, before: cb, after: ca, bondsBefore: d.before.bonds.length, bondsAfter: d.after.bonds.length });
    render();
    ctx.changed();
  }

  render();
  ctx.expose('draw:' + b.id, () => {
    // ציור לדוגמה: 2 מולקולות מים לפני, 2 מימן ו-1 חמצן אחרי
    const W = (x: number, y: number) => [{ el: 'O', x, y }, { el: 'H', x: x - 22, y: y + 16 }, { el: 'H', x: x + 22, y: y + 16 }];
    setDrawing({
      exp: b.experiments.find((x) => x.id === 'electrolysis')?.id ?? b.experiments[0].id,
      before: { atoms: [...W(90, 90), ...W(200, 150)], bonds: [[0, 1], [0, 2], [3, 4], [3, 5]] },
      after: { atoms: [{ el: 'H', x: 60, y: 70 }, { el: 'H', x: 88, y: 70 }, { el: 'H', x: 60, y: 160 }, { el: 'H', x: 88, y: 160 }, { el: 'O', x: 200, y: 110 }, { el: 'O', x: 232, y: 110 }], bonds: [[0, 1], [2, 3], [4, 5]] },
    });
    submit();
  });
  return { done: () => item().final, required: true, todo: 'צייר ושלח את הציור' };
};

function countLine(c: Counts) {
  const e = sortEls(Object.keys(c));
  return e.length ? e.map((s) => `${elInfo(s).nameHe}: ${c[s]}`).join(' · ') : 'הלוח ריק';
}
