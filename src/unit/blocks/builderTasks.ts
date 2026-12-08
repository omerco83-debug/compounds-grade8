/**
 * משימות בבונה המולקולות:
 * builder-tasks: בנה מולקולה לפי נוסחה (התשובה היא פעולה; נספרות הפעולות בדרך).
 * model-formula: מוצג מודל, כותבים נוסחה וקובעים יסוד/תרכובת.
 */
import type { BlockFactory } from '../ctx';
import { pickPersonal } from '../ctx';
import type { BuilderTasksBlock, ModelFormulaBlock } from '../types';
import { atomsPhrase, feedback, fill, h, hintLabel, joinHe, rt } from '../ui';
import { MoleculeBuilder } from '../../engines/molecule-builder';
import { diagnose, moleculeById } from '../../chem/graph';
import { countsOf, formulaHTML, normalizeDigits, parseFormula, sameCounts, type Counts } from '../../chem/formula';
import { el as elInfo, isKnownSymbol, WRITE_ORDER } from '../../chem/elements';
import { icon } from '../../ui/icons';
import { evaluateFormula } from '../../chem/evaluate';
import { MAX_ATTEMPTS } from './questions';
import fb from '../../../content/builder-feedback.json';

const GENERIC_HINTS = ['ספור כמה אטומים מכל יסוד מופיעים בנוסחה.', 'ספרת האינדקס נכתבת אחרי הסמל. כשאין ספרה, יש אטום אחד.'];
const DIAG_MISCONCEPTION: Record<string, string> = { split: 'M4' };

type Part = { attempts: number; hints: number; correct: boolean | null; final: boolean; actions?: number };

// ---------------------------------------------------------------- בנה לפי נוסחה
export const builderTasksBlock: BlockFactory<BuilderTasksBlock> = (b, host, ctx) => {
  const st = ctx.store;
  const targets = b.targets ?? pickPersonal(ctx.rng(b.id), b.pool ?? [], b.count ?? 1);
  if (b.pool) st.p.personal[b.id] = targets;
  const item = () => st.item(b.id, 'build');
  const parts = (): Record<string, Part> => (item().parts ??= {});
  const part = (t: string) => (parts()[t] ??= { attempts: 0, hints: 0, correct: null, final: false, actions: 0 });
  let idx = Math.max(0, targets.findIndex((t) => !part(t).final));
  if (targets.every((t) => part(t).final)) idx = targets.length - 1;
  let actions = 0;
  let msg = '';

  const builder = new MoleculeBuilder(host.stage!, {
    palette: b.palette,
    onEvent: (e) => {
      if (e.type === 'style' || e.type === 'view') return;
      actions++;
      ctx.log('builder', { block: b.id, target: targets[idx], ev: e.type, sym: e.symbol });
    },
  });
  // משימה שהושלמה בעבר: מציגים את מה שהתלמיד בנה
  const snap = st.getData<any>(`${b.id}:${targets[idx]}:snap`);
  if (snap) builder.restore(snap);

  const side = h('div', 'bt-side');
  host.main.appendChild(side);

  function render() {
    const t = targets[idx];
    const tpl = moleculeById(t)!;
    const p = part(t);
    const hints = b.hints?.[t] ?? (fb.hints as Record<string, string[]>)[t] ?? GENERIC_HINTS;
    const allDone = targets.every((x) => part(x).final);
    side.innerHTML = `
      <p class="bt-intro">${rt(b.intro)}</p>
      ${targets.length > 1 ? `<ol class="steps">${targets.map((x, i) => {
        const px = part(x);
        const cls = px.final ? (px.correct ? 'is-ok' : 'is-bad') : i === idx ? 'is-current' : '';
        return `<li class="${cls}"><button type="button" data-i="${i}" ${px.final || i === idx ? '' : 'disabled'}>${formulaHTML(x)}</button></li>`;
      }).join('')}</ol>` : ''}
      <div class="bt-target">
        <span class="muted">בנה מולקולה של</span>
        <span class="bt-formula">${formulaHTML(t)}</span>
        <span class="muted">(${tpl.nameHe})</span>
      </div>
      <div class="q-feedback">${msg || doneNote(p)}${Array.from({ length: p.hints }, (_, i) => feedback('hint', rt(hints[i]), `רמז ${i + 1}:`)).join('')}</div>
      <div class="q-tools">
        ${p.final ? '' : `
          <button type="button" class="btn btn-primary bt-check">${icon('check')} בדוק</button>
          <button type="button" class="btn btn-hint bt-hint" ${p.hints >= hints.length ? 'disabled' : ''}>${hintLabel(p.hints, hints.length)}</button>
          <span class="q-attempts">ניסיון ${Math.min(p.attempts + 1, MAX_ATTEMPTS)} מתוך ${MAX_ATTEMPTS}</span>`}
        ${p.final && !p.correct && b.showModelAfterFail ? `<button type="button" class="btn btn-secondary bt-model">${icon('eye')} הצג את המודל הנכון</button>` : ''}
        ${p.final && idx < targets.length - 1 ? `<button type="button" class="btn btn-primary bt-next">למולקולה הבאה ${icon('arrowLeft')}</button>` : ''}
      </div>
      ${allDone ? feedback('ok', targets.length > 1 ? 'סיימת את כל המולקולות במסך הזה.' : 'סיימת את המשימה.') : ''}`;
    side.querySelector('.bt-check')?.addEventListener('click', check);
    side.querySelector('.bt-hint')?.addEventListener('click', () => {
      if (p.hints >= hints.length) return;
      p.hints++;
      sync();
      ctx.log('hint', { item: b.id, target: t });
      render();
    });
    side.querySelector('.bt-model')?.addEventListener('click', () => {
      builder.loadTemplate(t);
      ctx.log('show-model', { item: b.id, target: t });
    });
    side.querySelector('.bt-next')?.addEventListener('click', () => go(idx + 1));
    side.querySelectorAll<HTMLButtonElement>('.steps button').forEach((btn) => btn.addEventListener('click', () => go(Number(btn.dataset.i))));
  }

  function go(i: number) {
    if (i === idx) return;
    idx = i;
    msg = '';
    actions = 0;
    const s = st.getData<any>(`${b.id}:${targets[idx]}:snap`);
    if (s) builder.restore(s); else builder.clear(true);
    render();
  }

  function check() {
    const t = targets[idx];
    const tpl = moleculeById(t)!;
    const p = part(t);
    const d = diagnose(builder.getGraph(), tpl);
    const vars = { target: formulaHTML(t), el: d.element ? `${elInfo(d.element).nameHe} (${d.element})` : '', built: d.built ?? '' };
    const text = richFill((fb as any)[d.code], vars);
    if (d.code === 'empty') { msg = feedback('hint', text); render(); return; }
    p.attempts++;
    p.actions = (p.actions ?? 0) + actions;
    actions = 0;
    const ok = d.code === 'ok';
    if (ok) { p.correct = true; p.final = true; }
    else if (p.attempts >= MAX_ATTEMPTS) { p.correct = false; p.final = true; }
    if (!ok) st.addMisconception(b.id, DIAG_MISCONCEPTION[d.code]);
    st.setData(`${b.id}:${t}:snap`, builder.snapshot());
    msg = ok ? feedback('ok', text, p.attempts === 1 ? 'נכון!' : 'נכון, בניסיון השני.')
      : feedback('bad', text) + (p.final ? feedback('info', `הנוסחה ${formulaHTML(t)} אומרת: ${describe(countsOf(t)!)}. ${b.showModelAfterFail ? 'לחץ על "הצג את המודל הנכון" כדי לראות אותה.' : ''}`, 'הסבר מלא:') : '');
    ctx.log('build-check', { item: b.id, target: t, code: d.code, attempt: p.attempts, actions: p.actions });
    sync([...item().answers, { target: t, code: d.code, built: d.built }]);
    render();
    ctx.changed();
  }

  function sync(answers = item().answers) {
    const all = targets.map(part);
    st.updateItem(b.id, {
      answers,
      attempts: Math.max(...all.map((x) => x.attempts)),
      hints: all.reduce((s, x) => s + x.hints, 0),
      actions: all.reduce((s, x) => s + (x.actions ?? 0), 0),
      final: all.every((x) => x.final),
      correct: all.every((x) => x.final) ? all.every((x) => x.correct) : null,
      score: all.filter((x) => x.correct).length / all.length,
    }, 'build');
  }

  render();
  ctx.expose('build:' + b.id, (all = true) => {
    // לבדיקות: בונה (טוען מודל) ובודק את המולקולה הנוכחית, או את כל מה שנשאר
    do {
      builder.loadTemplate(targets[idx]);
      builder.setStyle('ball');
      actions += 3;
      check();
      if (idx < targets.length - 1) go(idx + 1); else break;
    } while (all);
  });
  ctx.expose('builder', () => builder);
  return { done: () => targets.every((t) => part(t).final), required: true, todo: 'בנה את כל המולקולות', destroy: () => builder.destroy() };
};

/** כשחוזרים למשימה שכבר הסתיימה: תזכורת קצרה למה שקרה בה */
function doneNote(p: Part, typed?: string) {
  if (!p.final) return '';
  return p.correct
    ? feedback('ok', typed ? `כתבת ${formulaHTML(normalizeDigits(typed))}, וזה נכון.` : 'בנית את המולקולה הזאת נכון.', 'הושלם')
    : feedback('bad', 'כאן לא הצלחת בשני הניסיונות. כדאי לעבור שוב על ההסבר.', 'הושלם');
}

function richFill(tpl: string, vars: Record<string, string>) {
  return rt(tpl).replace(/%(\w+)%/g, (_, k) => vars[k] ?? '');
}

/** תיאור מילולי של ספירת אטומים: "שני אטומי מימן ואטום חמצן אחד" */
export function describe(c: Counts) {
  const keys = Object.keys(c).sort((a, b) => WRITE_ORDER.indexOf(a) - WRITE_ORDER.indexOf(b));
  return joinHe(keys.map((k) => atomsPhrase(c[k], elInfo(k).nameHe)));
}

// ---------------------------------------------------------------- מהמודל לנוסחה
export const modelFormulaBlock: BlockFactory<ModelFormulaBlock> = (b, host, ctx) => {
  const st = ctx.store;
  const rng = ctx.rng(b.id);
  const models = rng.shuffle([...pickPersonal(rng, b.compounds, b.compoundsCount), ...pickPersonal(rng, b.elements, b.elementsCount)]);
  st.p.personal[b.id] = models;
  const item = () => st.item(b.id, 'model-formula');
  const parts = (): Record<string, Part> => (item().parts ??= {});
  const part = (t: string) => (parts()[t] ??= { attempts: 0, hints: 0, correct: null, final: false });
  let idx = Math.max(0, models.findIndex((t) => !part(t).final));
  if (models.every((t) => part(t).final)) idx = models.length - 1;
  let kind: 'element' | 'compound' | '' = '';
  let msg = '';
  let rotated = 0;

  const builder = new MoleculeBuilder(host.stage!, { readonly: true, showFormula: false, showNames: false, autoRotate: true, onEvent: (e) => { if (e.type === 'view') rotated++; } });
  builder.loadTemplate(models[idx], { readonly: true });
  builder.setView(25, 12);

  const side = h('div', 'mf-side');
  host.main.appendChild(side);

  function render() {
    const t = models[idx];
    const p = part(t);
    const ans = (item().answers as { t: string; typed: string; kind: string }[]).filter((a) => a.t === t).pop();
    side.innerHTML = `
      <p class="bt-intro">${rt(b.intro)}</p>
      <ol class="steps">${models.map((x, i) => {
        const px = part(x);
        const cls = px.final ? (px.correct ? 'is-ok' : 'is-bad') : i === idx ? 'is-current' : '';
        return `<li class="${cls}"><button type="button" data-i="${i}" ${px.final || i === idx ? '' : 'disabled'}>מודל ${i + 1}</button></li>`;
      }).join('')}</ol>
      <label class="field"><span>הנוסחה של המודל</span>
        <input class="input input-formula mf-input" dir="ltr" autocomplete="off" spellcheck="false" placeholder="למשל: H2O" value="${ans?.typed ?? ''}" ${p.final ? 'readonly' : ''}>
      </label>
      <div class="mf-preview" aria-live="polite"></div>
      <div class="field"><span>המולקולה הזאת היא מולקולה של:</span>
        <div class="segmented mf-kind" role="radiogroup">
          <button type="button" data-k="element" aria-pressed="${kind === 'element'}" ${p.final ? 'disabled' : ''}>יסוד</button>
          <button type="button" data-k="compound" aria-pressed="${kind === 'compound'}" ${p.final ? 'disabled' : ''}>תרכובת</button>
        </div>
      </div>
      <div class="q-feedback">${msg || doneNote(p, ans?.typed)}${Array.from({ length: p.hints }, (_, i) => feedback('hint', rt(b.hints[i]), `רמז ${i + 1}:`)).join('')}</div>
      <div class="q-tools">
        ${p.final ? '' : `<button type="button" class="btn btn-primary mf-check">${icon('check')} בדוק</button>
          <button type="button" class="btn btn-hint mf-hint" ${p.hints >= b.hints.length ? 'disabled' : ''}>${hintLabel(p.hints, b.hints.length)}</button>
          <span class="q-attempts">ניסיון ${Math.min(p.attempts + 1, MAX_ATTEMPTS)} מתוך ${MAX_ATTEMPTS}</span>`}
        ${p.final && idx < models.length - 1 ? `<button type="button" class="btn btn-primary mf-next">למודל הבא ${icon('arrowLeft')}</button>` : ''}
      </div>
      ${models.every((x) => part(x).final) ? feedback('ok', 'סיימת את כל המודלים.') : ''}`;
    const input = side.querySelector<HTMLInputElement>('.mf-input')!;
    const prev = side.querySelector<HTMLElement>('.mf-preview')!;
    const upd = () => { const v = normalizeDigits(input.value); prev.innerHTML = v ? `<span class="muted">כך זה נראה:</span> <span class="mf-big">${formulaHTML(v)}</span>` : ''; };
    input.addEventListener('input', upd);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') check(); });
    upd();
    side.querySelectorAll<HTMLButtonElement>('.mf-kind button').forEach((btn) => btn.addEventListener('click', () => { kind = btn.dataset.k as typeof kind; render(); side.querySelector<HTMLInputElement>('.mf-input')!.value = input.value; upd(); }));
    side.querySelector('.mf-check')?.addEventListener('click', check);
    side.querySelector('.mf-hint')?.addEventListener('click', () => {
      if (p.hints >= b.hints.length) return;
      p.hints++; sync(); ctx.log('hint', { item: b.id, target: t });
      const v = input.value; render(); side.querySelector<HTMLInputElement>('.mf-input')!.value = v;
    });
    side.querySelector('.mf-next')?.addEventListener('click', () => go(idx + 1));
    side.querySelectorAll<HTMLButtonElement>('.steps button').forEach((btn) => btn.addEventListener('click', () => go(Number(btn.dataset.i))));
  }

  function go(i: number) {
    idx = i; kind = ''; msg = '';
    builder.loadTemplate(models[idx], { readonly: true });
    builder.setView(25, 12);
    render();
  }

  function check() {
    const t = models[idx];
    const p = part(t);
    const typed = (side.querySelector<HTMLInputElement>('.mf-input')!.value ?? '').trim();
    if (!typed) { msg = feedback('hint', 'כתוב נוסחה.'); render(); return; }
    if (!kind) { msg = feedback('hint', 'בחר: יסוד או תרכובת.'); render(); keep(typed); return; }
    const tpl = moleculeById(t)!;
    const code = evaluateFormula(typed, t);
    const kindOk = kind === tpl.kind;
    const ok = (code === 'ok' || code === 'order') && kindOk;
    p.attempts++;
    if (ok) { p.correct = true; p.final = true; }
    else if (p.attempts >= MAX_ATTEMPTS) { p.correct = false; p.final = true; }
    if (code === 'index') st.addMisconception(b.id, 'M5');
    if (!kindOk && (code === 'ok' || code === 'order') && tpl.kind === 'element') st.addMisconception(b.id, 'M6');
    const key = code === 'ok' || code === 'order' ? (kindOk ? (code === 'order' ? 'order' : 'ok') : 'kindWrong') : code;
    const text = rt(fill(b.feedback[key] ?? b.feedback.counts, { f: t }));
    msg = ok ? feedback('ok', text, p.attempts === 1 ? 'נכון!' : 'נכון, בניסיון השני.')
      : feedback('bad', text) + (p.final ? feedback('info', rt(fill(b.feedback.reveal, { f: t, desc: `${describe(countsOf(t)!)}. זו מולקולה של ${tpl.kind === 'element' ? 'יסוד' : 'תרכובת'}.` })), 'הסבר מלא:') : '');
    ctx.log('model-formula', { item: b.id, target: t, typed, kind, code, attempt: p.attempts, rotated });
    sync([...item().answers, { t, typed, kind, code }]);
    render();
    keep(typed);
    ctx.changed();
  }

  function keep(v: string) { const i = side.querySelector<HTMLInputElement>('.mf-input'); if (i) i.value = v; }

  function sync(answers = item().answers) {
    const all = models.map(part);
    st.updateItem(b.id, {
      answers,
      attempts: Math.max(...all.map((x) => x.attempts)),
      hints: all.reduce((s, x) => s + x.hints, 0),
      final: all.every((x) => x.final),
      correct: all.every((x) => x.final) ? all.every((x) => x.correct) : null,
      score: all.filter((x) => x.correct).length / all.length,
    }, 'model-formula');
  }

  render();
  ctx.expose('mf:' + b.id, () => {
    for (let i = idx; i < models.length; i++) {
      go(i);
      kind = moleculeById(models[i])!.kind as typeof kind;
      keep(models[i]);
      check();
    }
  });
  return { done: () => models.every((t) => part(t).final), required: true, todo: 'כתוב נוסחה לכל המודלים', destroy: () => builder.destroy() };
};

export { evaluateFormula };
