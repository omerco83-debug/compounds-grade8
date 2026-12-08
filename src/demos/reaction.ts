import { demoShell } from './shell';
import { ReactionSim, SCENARIOS } from '../engines/reaction-sim';
import { richText } from '../chem/formula';

const main = demoShell('reaction.html', 'שלב א · מנוע: הדמיית תגובה');
main.innerHTML = `
  <div class="sim-screen no-controls">
    <section class="card task-card">
      <div class="eyebrow">תגובה כימית = סידור מחדש של אטומים</div>
      <h2 class="card-title" id="title"></h2>
      <p>${richText('צפה במה שקורה לאטומים בזמן התגובה. אפשר לעצור, להתקדם שלב אחר שלב ולהאט.')}</p>
      <p class="muted" style="font-size:var(--fs-sm)">שים לב למונה האטומים: כמה אטומים יש מכל סוג לפני התגובה, וכמה אחריה?</p>
      <div class="field" style="margin-top:12px">
        <label for="sc">תרחיש (הדגמה)</label>
        <select id="sc" class="select">${SCENARIOS.map((s) => `<option value="${s.id}">${s.title}</option>`).join('')}</select>
      </div>
      <h4 style="margin-top:16px;font-size:var(--fs-sm)">לוג פעולות</h4>
      <ol id="log" style="margin:0;padding-inline-start:18px;font-size:var(--fs-xs);color:var(--ink-700);max-height:200px;overflow:auto"></ol>
    </section>
    <section class="stage" id="stage" aria-label="הדמיית תגובה"></section>
  </div>`;

const $ = (id: string) => document.getElementById(id)!;
let sim: ReactionSim;

function mount(id: string) {
  sim?.destroy();
  $('title').textContent = SCENARIOS.find((s) => s.id === id)!.title;
  sim = new ReactionSim($('stage'), id, {
    onEvent: (e) => {
      const li = document.createElement('li');
      li.textContent = `${e.type}${e.a ? ` ${e.a}–${e.b}` : ''} (t=${e.simT})`;
      $('log').prepend(li);
    },
  });
}
$('sc').addEventListener('change', (e) => mount((e.target as HTMLSelectElement).value));
mount(SCENARIOS[0].id);

(window as any).__demo = {
  get sim() { return sim; },
  async seekPhase(p: any, f: number) { await sim.whenReady(); sim.seekPhase(p, f); },
  async scenario(id: string) { ($('sc') as HTMLSelectElement).value = id; mount(id); await sim.whenReady(); },
};
