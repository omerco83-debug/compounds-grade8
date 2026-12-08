import { demoShell } from './shell';
import { VirtualLab, IronSulfurExperiment, ElectrolysisExperiment } from '../engines/virtual-lab';
import { personalLabData } from '../core/labData';
import { icon } from '../ui/icons';
import { formulaHTML } from '../chem/formula';

const main = demoShell('lab.html', 'שלב א · מנוע: מעבדה וירטואלית');
main.innerHTML = `
  <div class="sim-screen">
    <section class="card task-card">
      <div class="eyebrow">מעבדה וירטואלית</div>
      <h2 class="card-title" id="title"></h2>
      <div id="desc"></div>
      <div class="segmented" role="group" aria-label="בחירת ניסוי" style="margin:12px 0">
        <button type="button" data-exp="fes" aria-pressed="true">ברזל וגופרית</button>
        <button type="button" data-exp="el" aria-pressed="false">אלקטרוליזה</button>
      </div>
      <div class="field">
        <label for="student">תלמיד לדוגמה (משנה את הנתונים האישיים)</label>
        <input class="input" id="student" value="ח2|נועה לוי">
      </div>
      <div id="personal" class="feedback feedback-info"></div>
      <div id="predict"></div>
    </section>
    <section class="stage" id="stage" aria-label="מעבדה"></section>
    <aside class="controls" id="controls"></aside>
  </div>`;

const $ = (id: string) => document.getElementById(id)!;
let lab: VirtualLab | null = null;
let current: 'fes' | 'el' = 'fes';

const DESC = {
  fes: `<p>מערבבים אבקת ברזל ואבקת גופרית, ובודקים עם מגנט. אחר כך מחממים ובודקים שוב.</p>`,
  el: `<p>מעבירים זרם חשמלי במים ואוספים את הגזים שנוצרים בשתי המבחנות. אחר כך בודקים כל גז.</p>`,
};

function mount(which: 'fes' | 'el') {
  current = which;
  lab?.destroy();
  const data = personalLabData(($('student') as HTMLInputElement).value);
  document.querySelectorAll<HTMLButtonElement>('[data-exp]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.exp === which)));
  $('desc').innerHTML = DESC[which];
  if (which === 'fes') {
    $('personal').innerHTML = `${icon('info')}<div>הנתונים האישיים (גלויים רק בהדגמה): ברזל ${data.ironSulfur.feMass} גרם, גופרית ${data.ironSulfur.sMass} גרם. מסת התוצר הצפויה: ${data.ironSulfur.productMass} גרם (${formulaHTML('FeS')}).</div>`;
    lab = new VirtualLab($('stage'), (l) => new IronSulfurExperiment(l, data.ironSulfur), { controls: $('controls'), hooks: hooks() });
  } else {
    $('personal').innerHTML = `${icon('info')}<div>הנתונים האישיים (גלויים רק בהדגמה): ${data.electrolysis.minutes} דקות. מבחנה א: ${data.electrolysis.vA} מ"ל, מבחנה ב: ${data.electrolysis.vB} מ"ל.</div>`;
    lab = new VirtualLab($('stage'), (l) => new ElectrolysisExperiment(l, data.electrolysis), { controls: $('controls'), hooks: hooks() });
  }
  $('title').textContent = lab.exp.title;
}

/** הדגמה של עצירה לניבוי לפני פעולה מרכזית */
function hooks() {
  return {
    onEvent: (e: any) => console.debug('[lab]', e),
    beforeAction: (id: string) => {
      if (id !== 'heat' && id !== 'run') return true;
      return new Promise<boolean>((resolve) => {
        const q = id === 'heat' ? 'מה יקרה כשנקרב מגנט לחומר אחרי החימום?' : 'באיזו מבחנה ייאסף יותר גז?';
        $('predict').innerHTML = `
          <div class="feedback feedback-hint">${icon('hint')}<div><strong>ניבוי לפני הניסוי:</strong> ${q}
            <textarea class="textarea" id="pred" style="margin-top:8px;min-height:70px" placeholder="כתוב את הניבוי שלך..."></textarea>
            <button class="btn btn-primary btn-sm" id="predOk" style="margin-top:8px">שמור ניבוי והמשך</button></div></div>`;
        $('predOk').addEventListener('click', () => {
          console.debug('[prediction]', { at: Date.now(), text: ($('pred') as HTMLTextAreaElement).value });
          $('predict').innerHTML = `<div class="feedback feedback-ok">${icon('check')}<div>הניבוי נשמר עם חותמת זמן.</div></div>`;
          resolve(true);
        });
      });
    },
  };
}

document.querySelectorAll<HTMLButtonElement>('[data-exp]').forEach((b) => b.addEventListener('click', () => mount(b.dataset.exp as 'fes' | 'el')));
$('student').addEventListener('change', () => mount(current));
mount('fes');

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
(window as any).__demo = {
  get lab() { return lab; },
  async fes(state: string) {
    if (current !== 'fes') mount('fes');
    const L = lab!;
    const map: Record<string, () => Promise<void> | void> = {
      mixed: () => L.jump('mixed'),
      magnetMixture: async () => { L.jump('mixed'); await L.exp.run('magnetMixture'); L.renderControls(); },
      heating: () => L.jump('heating'),
      magnetCompound: async () => { L.jump('product'); L.exp.run('magnetCompound'); await sleep(1500); },
      lensMixture: async () => { L.jump('mixed'); L.toggleLens(true); },
      lensCompound: async () => { L.jump('product'); L.toggleLens(true); },
    };
    await map[state]?.();
    L.renderControls();
  },
  async electro(state: string) {
    if (current !== 'el') mount('el');
    const L = lab!;
    if (state === 'start') L.jump('start');
    if (state === 'running') L.jump('running');
    if (state === 'done') L.jump('done');
    if (state === 'pop') { L.jump('done'); L.exp.run('match-A'); await sleep(2700); }
    if (state === 'splint') { L.jump('done'); L.exp.run('splint-B'); await sleep(2700); }
    if (state === 'lens') { L.jump('running'); L.toggleLens(true); }
    L.renderControls();
  },
};
