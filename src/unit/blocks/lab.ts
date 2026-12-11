/**
 * בלוקים של חלק 2: הדמיית תגובה, מעבדה וירטואלית, ושאלות על הנתונים האישיים מהמעבדה.
 * במעבדה: עצירה לניבוי (עם חותמת זמן) לפני פעולה מרכזית, מחברת מדידות אוטומטית, לוג של כל פעולה,
 * והמשך מאותו מצב כשהתלמיד חוזר.
 */
import type { BlockFactory } from '../ctx';
import type { ExperimentId, LabBlock, LabDataBlock, LabPrediction, ReactionSimBlock } from '../types';
import { feedback, fill, h, hintLabel, rt, timeHe } from '../ui';
import { icon } from '../../ui/icons';
import { ReactionSim, type PhaseId } from '../../engines/reaction-sim';
import { VirtualLab, IronSulfurExperiment, ElectrolysisExperiment, MagnesiumExperiment, SugarExperiment, type Experiment, type LabEvent } from '../../engines/virtual-lab';
import { personalLabData, labValue } from '../../core/labData';
import { normalizeDigits } from '../../chem/formula';
import { MAX_ATTEMPTS } from './questions';

// ---------------------------------------------------------------- הדמיית תגובה
export const reactionSimBlock: BlockFactory<ReactionSimBlock> = (b, host, ctx) => {
  const st = ctx.store;
  const seen = (): string[] => st.getData(b.id + ':seen') ?? [];
  let current = b.scenarios[0].id;
  const el = h('section', 'blk blk-rx');
  host.main.appendChild(el);
  const stage = host.stage!;
  stage.classList.add('rx-stage');
  let sim = make(current);

  function make(id: string) {
    return new ReactionSim(stage, id, {
      rtl: true,
      onEvent: (e) => {
        if (e.type === 'reached-end' && !seen().includes(id)) {
          st.setData(b.id + ':seen', [...seen(), id]);
          st.updateItem(b.id, { final: seen().includes(b.scenarios[0].id), correct: null, actions: (st.item(b.id, 'sim').actions ?? 0) + 1 }, 'sim');
          render();
          ctx.changed();
        }
        if (['play', 'step', 'restart', 'reached-end'].includes(e.type)) ctx.log('reaction', { item: b.id, ...e });
      },
    });
  }

  function render() {
    const s = seen();
    el.innerHTML = `
      <div class="prose">${rt(b.intro)}</div>
      ${b.scenarios.length > 1 ? `<div class="rx-pick"><span class="muted">בחר תגובה:</span><div class="segmented" role="tablist">${b.scenarios.map((x, i) => `
        <button type="button" data-sc="${x.id}" aria-pressed="${x.id === current}" ${i > 0 && !s.includes(b.scenarios[0].id) && !ctx.preview ? 'disabled' : ''}>${rt(x.label)}${s.includes(x.id) ? ` ${icon('check')}` : ''}</button>`).join('')}</div>
        ${!s.includes(b.scenarios[0].id) ? '<p class="muted note">התגובות האחרות ייפתחו אחרי שתצפה בתגובה הראשונה עד הסוף.</p>' : ''}</div>` : ''}
      ${s.includes(b.scenarios[0].id) ? feedback('ok', 'צפית בתגובה עד הסוף. השאלות נפתחו.') : feedback('info', 'לחץ על כפתור ההפעלה, או על "השלב הבא" כדי להתקדם שלב אחר שלב. עקוב אחרי מונה האטומים.')}`;
    el.querySelectorAll<HTMLButtonElement>('[data-sc]').forEach((btn) => btn.addEventListener('click', () => {
      if (btn.dataset.sc === current) return;
      current = btn.dataset.sc!;
      sim.destroy();
      sim = make(current);
      ctx.log('reaction-scenario', { item: b.id, scenario: current });
      render();
    }));
  }

  render();
  ctx.expose('rxEnd', async () => { await sim.whenReady(); sim.seek(1e9); });
  ctx.expose('rxPhase', async (p: PhaseId, f = 0.5) => { await sim.whenReady(); sim.seekPhase(p, f); });
  ctx.expose('rxScenario', async (id: string) => { current = id; sim.destroy(); sim = make(id); render(); await sim.whenReady(); });
  return { done: () => seen().includes(b.scenarios[0].id), required: true, todo: 'צפה בתגובה עד הסוף', destroy: () => sim.destroy() };
};

// ---------------------------------------------------------------- מעבדה
interface LabSaved { state: string; reached: string[]; notebook: { t: number; text: string }[]; lens: boolean; results: Record<string, unknown>; actions: number }

const READING_LABEL: Record<string, string> = {
  feMass: 'מסת הברזל', sMass: 'מסת הגופרית', productMass: 'מסת התוצר השחור',
  mgMass: 'מסת סרט המגנזיום', oxideMass: 'מסת האבקה הלבנה',
  sugarMass: 'מסת הסוכר', carbonMass: 'מסת השארית השחורה',
};
const DIGITS2 = new Set(['mgMass', 'oxideMass']);

/** מה נרשם במחברת המעבדה על כל אירוע */
function notebookLine(exp: ExperimentId, e: LabEvent): string | null {
  if (e.type === 'reading') {
    const v = Number(e.value);
    return `${READING_LABEL[String(e.what)] ?? e.what}: <bdi dir="ltr">${DIGITS2.has(String(e.what)) ? v.toFixed(2) : v.toFixed(1)} g</bdi>`;
  }
  if (e.type !== 'observation') return null;
  if (exp === 'iron-sulfur' && e.magnet) return e.magnet === 'mixture' ? 'מגנט ליד הברזל והגופרית לפני החימום: גרגרי הברזל נמשכו.' : 'מגנט ליד החומר השחור: לא נמשך דבר.';
  if (exp === 'iron-sulfur' && e.heated) return 'בחימום: החומר זהר, והפך לשחור.';
  if (exp === 'electrolysis' && e.minutes) return `הזרם פעל ${e.minutes} דקות. עכשיו קרא את נפח הגז בכל מבחנה.`;
  if (exp === 'electrolysis' && e.test) {
    const tube = e.tube === 'A' ? 'א' : 'ב';
    const r: Record<string, string> = { pop: 'נשמע "פופ"', brighter: 'הלהבה התחזקה', relit: 'הקיסם התלקח', out: 'הקיסם כבה' };
    return `${e.test === 'match' ? 'גפרור בוער' : 'קיסם לוחש'} ליד מבחנה ${tube}: ${r[String(e.result)]}.`;
  }
  if (exp === 'magnesium' && e.light) return 'הסרט בער באור לבן בוהק, ונשארה אבקה לבנה.';
  if (exp === 'sugar' && e.color) return 'הסוכר נמס, הזהיב והשחיר. על הדופן העליונה הופיעו טיפות.';
  if (exp === 'sugar' && e.test === 'cobalt') return 'נייר קובלט כלורי ליד הטיפות: הפך מכחול לוורוד.';
  return null;
}

function labDone(exp: Experiment): boolean {
  const r = exp.results() as any;
  switch (exp.id) {
    case 'iron-sulfur': return exp.state === 'weighedAfterTest';
    case 'electrolysis': return !!r.ran && ['A', 'B'].every((t) => r.tests?.some((x: any) => x.tube === t));
    default: return exp.state === 'done';
  }
}

/** מצבים שאפשר לחזור אליהם בכניסה חוזרת (מצבי ביניים מונפשים מתמפים למצב יציב) */
const STABLE: Record<string, string> = { magnetMixture: 'mixedTested', heating: 'heated', burning: 'burned' };

export const labBlock: BlockFactory<LabBlock> = (b, host, ctx) => {
  const st = ctx.store;
  const data = personalLabData(st.key);
  st.p.personal.lab = data;
  const saved = (): LabSaved => st.getData<LabSaved>(b.id) ?? { state: 'start', reached: [], notebook: [], lens: false, results: {}, actions: 0 };
  const save = (patch: Partial<LabSaved>) => st.setData(b.id, { ...saved(), ...patch });
  const predKey = (p: LabPrediction) => `${b.id}:${p.action}`;
  let autoPredict = false;

  const el = h('section', 'blk blk-lab');
  el.innerHTML = `
    <div class="prose">${rt(b.intro)}</div>
    <ol class="lab-steps">${b.steps.map((s) => `<li>${rt(s)}</li>`).join('')}</ol>
    <div class="lab-pred"></div>
    <div class="lab-controls"></div>
    <div class="lab-notebook"></div>
    <div class="lab-status" aria-live="polite"></div>`;
  host.main.appendChild(el);
  const $pred = el.querySelector<HTMLElement>('.lab-pred')!;
  const $nb = el.querySelector<HTMLElement>('.lab-notebook')!;
  const $status = el.querySelector<HTMLElement>('.lab-status')!;

  const factories: Record<ExperimentId, (l: VirtualLab) => Experiment> = {
    'iron-sulfur': (l) => new IronSulfurExperiment(l, data.ironSulfur),
    magnesium: (l) => new MagnesiumExperiment(l, data.magnesium),
    electrolysis: (l) => new ElectrolysisExperiment(l, data.electrolysis),
    sugar: (l) => new SugarExperiment(l, data.sugar),
  };

  const lab = new VirtualLab(host.stage!, factories[b.experiment], {
    controls: el.querySelector<HTMLElement>('.lab-controls'),
    hooks: {
      onEvent: (e) => {
        ctx.log('lab', { item: b.id, lab: b.experiment, ...e });
        const line = notebookLine(b.experiment, e);
        if (line) { save({ notebook: [...saved().notebook, { t: e.t, text: line }] }); renderNotebook(); }
        if (e.type === 'lens-open' && !saved().lens) { save({ lens: true }); update(); }
      },
      beforeAction: (actionId) => askPrediction(actionId),
      onStateChange: (state, exp) => {
        const s = saved();
        save({ state, reached: s.reached.includes(state) ? s.reached : [...s.reached, state], results: exp.results(), actions: s.actions + 1 });
        update();
      },
    },
  });

  // כניסה חוזרת: חוזרים למצב האחרון ולתוצאות שנמדדו
  const s0 = saved();
  if (s0.state !== 'start') {
    lab.jump(STABLE[s0.state] ?? s0.state);
    Object.assign(lab.exp, pickMutable(s0.results));
    lab.renderControls();
  }

  function askPrediction(actionId: string): Promise<boolean> | boolean {
    const p = b.predictions.find((x) => x.action === actionId);
    if (!p || st.p.predictions[predKey(p)]) return true;
    return new Promise<boolean>((resolve) => {
      let choice: string | undefined;
      const finish = (ch: string | undefined, text: string) => {
        const c = p.choices.find((x) => x.id === ch);
        st.p.predictions[predKey(p)] = { at: Date.now(), choice: ch, choiceText: c?.text, text };
        st.updateItem(predKey(p), { attempts: 1, answers: [{ choice: ch, text }], final: true, correct: null }, 'prediction');
        ctx.log('prediction', { item: predKey(p), lab: b.id, action: actionId, choice: ch, chars: text.length });
        renderPredictions();
        resolve(true);
      };
      if (autoPredict) { finish(p.choices[0]?.id, 'ניבוי לבדיקה אוטומטית'); return; }
      $pred.innerHTML = `
        <div class="lab-ask">
          <div class="q-head"><span class="tag tag-predict">ניבוי לפני הניסוי</span></div>
          <div class="q-prompt">${rt(p.prompt)}</div>
          <div class="chips" role="radiogroup">${p.choices.map((c) => `<button type="button" class="chip" role="radio" aria-checked="false" data-id="${c.id}">${rt(c.text)}</button>`).join('')}</div>
          <div class="q-prompt q-sub">${rt(p.explainPrompt)}</div>
          <textarea class="textarea" rows="2" placeholder="כתוב בקצרה..."></textarea>
          <div class="open-bar"><span class="muted open-count"></span><button type="button" class="btn btn-primary btn-sm" disabled>${icon('lock')} שמור ניבוי והמשך</button></div>
        </div>`;
      $pred.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      const ta = $pred.querySelector('textarea')!;
      const btn = $pred.querySelector<HTMLButtonElement>('.open-bar .btn')!;
      const count = $pred.querySelector<HTMLElement>('.open-count')!;
      const upd = () => {
        const n = ta.value.trim().length;
        btn.disabled = !choice || n < 8;
        count.textContent = !choice ? 'בחר ניבוי' : n < 8 ? `עוד ${8 - n} תווים לפחות` : '';
      };
      $pred.querySelectorAll<HTMLButtonElement>('.chip').forEach((c) => c.addEventListener('click', () => {
        choice = c.dataset.id;
        $pred.querySelectorAll('.chip').forEach((x) => x.setAttribute('aria-checked', String(x === c)));
        upd();
      }));
      ta.addEventListener('input', upd);
      upd();
      btn.addEventListener('click', () => finish(choice, ta.value.trim()));
    });
  }

  function renderPredictions() {
    const done = b.predictions.filter((p) => st.p.predictions[predKey(p)]);
    $pred.innerHTML = done.map((p) => {
      const s = st.p.predictions[predKey(p)]!;
      return `<div class="lab-pred-saved">${icon('clock')}<div><strong>הניבוי שלך</strong> <span class="muted">(נשמר ב-${timeHe(s.at)})</span>: ${rt(s.choiceText ?? '')}${s.text ? `<span class="muted"> · ${escapeHtml(s.text)}</span>` : ''}</div></div>`;
    }).join('');
  }

  function renderNotebook() {
    const nb = saved().notebook;
    $nb.innerHTML = `<h4>${icon('book')} מחברת המעבדה שלי</h4>
      ${nb.length ? `<ol>${nb.map((n) => `<li><time>${timeHe(n.t)}</time> ${n.text}</li>`).join('')}</ol>` : '<p class="muted">המדידות והתצפיות שלך יירשמו כאן.</p>'}`;
  }

  const isDone = () => labDone(lab.exp) && saved().lens;
  let ready = false;

  function update() {
    const finished = labDone(lab.exp);
    const lens = saved().lens;
    st.updateItem(b.id, { final: finished && lens, correct: null, actions: saved().actions }, 'lab');
    $status.innerHTML = finished && lens ? feedback('ok', rt(b.doneText), 'הניסוי הושלם.')
      : finished ? feedback('hint', 'עוד צעד אחד: לחץ על "זכוכית מגדלת" בפינת המעבדה, והתבונן במה שקורה לחלקיקים.')
      : '';
    if (ready) ctx.changed();
  }

  renderPredictions();
  renderNotebook();
  update();
  ready = true;

  ctx.expose('lab:' + b.id, async () => {
    autoPredict = true;
    for (let i = 0; i < 20 && !labDone(lab.exp); i++) {
      const acts = lab.exp.actions();
      if (!acts.length) break;
      await lab.perform((acts.find((a) => a.primary) ?? acts[0]).id);
    }
    lab.toggleLens(true);
    autoPredict = false;
  });
  ctx.expose('labJump', (state: string) => { lab.jump(state); });
  ctx.expose('labLens', (open = true) => lab.toggleLens(open));
  ctx.expose('labRun', (id: string) => lab.exp.run(id));
  ctx.expose('labPerform', (id: string) => lab.perform(id));
  return {
    done: isDone,
    required: true,
    get todo() { return labDone(lab.exp) ? 'פתח את הזכוכית המגדלת' : 'בצע את הניסוי עד הסוף'; },
    reached: (key) => saved().reached.includes(key),
    destroy: () => lab.destroy(),
  };
};

/** שדות של תוצאות הניסוי שמשתנים בזמן הניסוי (ולא נתוני התלמיד) */
function pickMutable(r: Record<string, unknown>) {
  const keys = ['magnetTests', 'heated', 'tests', 'ran', 'burned', 'weighedPowder', 'paperTested', 'weighedResidue'];
  return Object.fromEntries(Object.entries(r).filter(([k]) => keys.includes(k)));
}

function escapeHtml(s: string) { return s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!); }

// ---------------------------------------------------------------- שאלה על הנתונים האישיים
export const labDataBlock: BlockFactory<LabDataBlock> = (b, host, ctx) => {
  const st = ctx.store;
  const data = personalLabData(st.key);
  const expected = Object.fromEntries(b.fields.map((f) => [f.id, labValue(data, f.expect)]));
  const el = h('section', 'blk blk-q blk-labdata');
  host.main.appendChild(el);
  const item = () => st.item(b.id, 'lab-data');
  const values = (): Record<string, string> => st.getData(b.id + ':v') ?? {};

  const parse = (s: string) => Number(normalizeDigits(s).replace(',', '.').replace(/[^\d.\-]/g, ''));
  const okField = (id: string, v: string) => {
    const f = b.fields.find((x) => x.id === id)!;
    return v.trim() !== '' && Math.abs(parse(v) - expected[id]) <= f.tol + 1e-9;
  };

  function render() {
    const it = item();
    const v = values();
    const last = it.answers[it.answers.length - 1] as Record<string, string> | undefined;
    let fb = '';
    for (let i = 0; i < it.hints; i++) fb += feedback('hint', rt(b.hints[i]), `רמז ${i + 1}:`);
    if (last) {
      if (it.correct) fb = feedback('ok', rt(b.feedback.ok), it.attempts === 1 ? 'נכון!' : 'נכון, בניסיון השני.') + fb;
      else if (!it.final) fb = feedback('bad', rt(b.feedback.wrong), 'לא בדיוק.') + fb;
      else fb = feedback('bad', rt(b.feedback.wrong), 'לא בדיוק.') + feedback('info', rt(fill(b.feedback.reveal, Object.fromEntries(Object.entries(expected).map(([k, x]) => [k, String(x)])))), 'לפי הניסוי שלך:') + fb;
    }
    el.innerHTML = `
      <div class="q-head"><span class="tag tag-auto">הנתונים שלך</span><span class="q-attempts">${it.final ? '' : `ניסיון ${Math.min(it.attempts + 1, MAX_ATTEMPTS)} מתוך ${MAX_ATTEMPTS}`}</span></div>
      <div class="q-prompt">${rt(b.prompt)}</div>
      <div class="ld-fields">${b.fields.map((f) => {
        const mark = last && last[f.id] !== undefined ? (okField(f.id, last[f.id]) ? 'is-ok' : 'is-bad') : '';
        return `<label class="ld-field ${mark}"><span>${rt(f.label)}</span><span class="ld-input"><input class="input" inputmode="decimal" dir="ltr" data-f="${f.id}" value="${(v[f.id] ?? '').replace(/"/g, '')}" ${it.final ? 'readonly' : ''}><span class="ld-unit">${f.unit}</span></span></label>`;
      }).join('')}</div>
      <div class="q-feedback" aria-live="polite">${fb}</div>
      ${it.final ? '' : `<div class="q-tools">
        <button type="button" class="btn btn-primary ld-check">${icon('check')} בדוק</button>
        ${b.hints.length ? `<button type="button" class="btn btn-hint btn-sm ld-hint" ${it.hints >= b.hints.length ? 'disabled' : ''}>${hintLabel(it.hints, b.hints.length)}</button>` : ''}
      </div>`}`;
    el.querySelectorAll<HTMLInputElement>('[data-f]').forEach((inp) => inp.addEventListener('input', () => st.setData(b.id + ':v', { ...values(), [inp.dataset.f!]: inp.value })));
    el.querySelector('.ld-check')?.addEventListener('click', check);
    el.querySelector('.ld-hint')?.addEventListener('click', () => {
      if (item().hints >= b.hints.length) return;
      st.updateItem(b.id, { hints: item().hints + 1 }, 'lab-data');
      ctx.log('hint', { item: b.id });
      render();
    });
  }

  function check() {
    const v = values();
    if (b.fields.some((f) => !(v[f.id] ?? '').trim())) {
      el.querySelector('.q-feedback')!.innerHTML = feedback('hint', 'מלא את כל השדות.');
      return;
    }
    const it = item();
    const okN = b.fields.filter((f) => okField(f.id, v[f.id])).length;
    const all = okN === b.fields.length;
    const attempts = it.attempts + 1;
    const final = all || attempts >= MAX_ATTEMPTS;
    st.updateItem(b.id, { attempts, answers: [...it.answers, { ...v }], correct: all ? true : final ? false : null, final, score: okN / b.fields.length }, 'lab-data');
    if (!all) st.addMisconception(b.id, undefined);
    ctx.log('lab-data', { item: b.id, ok: okN, total: b.fields.length, attempt: attempts, values: v, expected });
    render();
    ctx.changed();
  }

  render();
  ctx.expose('labdata:' + b.id, (correct = true) => {
    st.setData(b.id + ':v', Object.fromEntries(b.fields.map((f) => [f.id, String(correct ? expected[f.id] : expected[f.id] + 5)])));
    check();
  });
  return { done: () => item().final, required: true, todo: 'ענה על השאלה על הנתונים שלך' };
};

