import { demoShell } from './shell';
import { MoleculeBuilder, type BuilderState } from '../engines/molecule-builder';
import { diagnose, moleculeById } from '../chem/graph';
import { formulaHTML, richText } from '../chem/formula';
import { el } from '../chem/elements';
import { icon } from '../ui/icons';
import fb from '../../content/builder-feedback.json';

const TASKS = ['O2', 'H2', 'N2', 'H2O', 'CO2', 'NH3', 'CH4', 'CO', 'H2O2'];

const main = demoShell('builder.html', 'שלב א · מנוע: בונה המולקולות');
main.innerHTML = `
  <div class="sim-screen">
    <section class="card task-card" aria-labelledby="task-title">
      <div class="eyebrow">משימת בנייה <span class="tag tag-action" style="margin-inline-start:6px">פעולה בהדמיה</span></div>
      <h2 class="card-title" id="task-title">בנה מולקולה לפי נוסחה</h2>
      <p>בנה מולקולה של <span id="target" style="font-size:1.4em"></span></p>
      <p class="muted" style="font-size:var(--fs-sm)">גרור אטומים מהמגש אל הבמה. כדי לחבר שני אטומים, קרב אחד לשני עד שמופיעה טבעת צהובה, ואז שחרר.</p>
      <div id="feedback"></div>
      <div class="task-footer">
        <button class="btn btn-primary" id="check">${icon('check')} בדוק</button>
        <button class="btn btn-hint" id="hint">${icon('hint')} רמז</button>
      </div>
    </section>
    <section class="stage" id="stage" aria-label="בונה המולקולות"></section>
    <aside class="controls">
      <div class="control-group">
        <h4>בחירת משימה (הדגמה)</h4>
        <div id="tasks" style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px"></div>
      </div>
      <div class="control-group">
        <h4>מצבי תצוגה</h4>
        <button class="btn btn-secondary btn-sm" id="model">${icon('rotate')} מודל מוכן (כתוב נוסחה)</button>
        <button class="btn btn-secondary btn-sm" id="free">${icon('atom')} בנייה חופשית</button>
      </div>
      <div class="control-group">
        <h4>לוג פעולות</h4>
        <ol id="log" style="margin:0;padding-inline-start:18px;font-size:var(--fs-xs);color:var(--ink-700);max-height:220px;overflow:auto"></ol>
      </div>
    </aside>
  </div>`;

const $ = (id: string) => document.getElementById(id)!;
let target = 'H2O';
let hintsUsed = 0;
let state: BuilderState | null = null;

const builder = new MoleculeBuilder($('stage'), {
  palette: ['H', 'O', 'C', 'N'],
  onChange: (s) => { state = s; },
  onEvent: (e) => {
    const li = document.createElement('li');
    li.textContent = `${new Date(e.t).toLocaleTimeString('he-IL')} · ${e.type} ${[e.symbol, e.a, e.b, e.style].filter(Boolean).join(' ')}`;
    $('log').prepend(li);
  },
});

function setTarget(id: string) {
  target = id; hintsUsed = 0;
  $('target').innerHTML = formulaHTML(id);
  $('feedback').innerHTML = '';
  builder.clear();
}

$('tasks').innerHTML = TASKS.map((t) => `<button class="btn btn-secondary btn-sm" data-t="${t}" style="width:auto">${formulaHTML(t)}</button>`).join('');
$('tasks').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button');
  if (b) setTarget(b.dataset.t!);
});

function fill(msg: string, vars: Record<string, string>) {
  return richText(msg).replace(/%(\w+)%/g, (_, k) => vars[k] ?? '');
}

$('check').addEventListener('click', () => {
  const t = moleculeById(target)!;
  const d = diagnose(builder.getGraph(), t);
  const vars = { target: formulaHTML(target), el: d.element ? `${el(d.element).nameHe} (${d.element})` : '', built: d.built ?? '' };
  const ok = d.code === 'ok';
  $('feedback').innerHTML = `<div class="feedback ${ok ? 'feedback-ok' : 'feedback-bad'}">${icon(ok ? 'check' : 'x')}<div>${fill((fb as any)[d.code], vars)}</div></div>`;
});

$('hint').addEventListener('click', () => {
  const list: string[] = (fb.hints as any)[target] ?? ['ספור כמה אטומים מכל יסוד מופיעים בנוסחה.', 'ספרת האינדקס נכתבת אחרי הסמל. כשאין ספרה, יש אטום אחד.'];
  if (hintsUsed >= list.length) return;
  const h = list[hintsUsed++];
  $('feedback').insertAdjacentHTML('beforeend', `<div class="feedback feedback-hint">${icon('hint')}<div><strong>רמז ${hintsUsed}:</strong> ${richText(h)}</div></div>`);
});

$('model').addEventListener('click', () => builder.loadTemplate(target));
$('free').addEventListener('click', () => builder.clear());

setTarget('H2O');

// ממשק לצילומי מסך אוטומטיים
(window as any).__demo = {
  builder,
  load(id: string, style: 'ball' | 'fill' = 'ball', az = 25) {
    setTarget(id);
    builder.loadTemplate(id);
    builder.setStyle(style);
    builder.setView(az, 12);
    builder.settle();
  },
  check() { ($('check') as HTMLButtonElement).click(); },
  hint() { ($('hint') as HTMLButtonElement).click(); },
  splitWater() {
    setTarget('H2O');
    builder.restore({ atoms: [{ s: 'H', p: [-4, 1, 0] }, { s: 'H', p: [-1.8, 1, 0] }, { s: 'O', p: [3, -1, 0] }], bonds: [[0, 1]] });
    builder.setView(0, 8); builder.settle(100);
  },
  get state() { return state; },
};
