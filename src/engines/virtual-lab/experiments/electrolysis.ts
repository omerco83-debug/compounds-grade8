/**
 * ניסוי: אלקטרוליזה של מים (פירוק תרכובת בעזרת חשמל).
 * בקוטב השלילי נאסף מימן, ובקוטב החיובי חמצן, ביחס נפחים של בערך 2:1.
 * params: minutes (זמן הפעלה), vA (נפח בגז במבחנה א, ליד הקוטב השלילי), vB (מבחנה ב, ליד הקוטב החיובי).
 * הנפחים כוללים "רעש מדידה" קטן ושונים בין תלמידים.
 *
 * בדיקות גזים: גפרור בוער ← מימן: "פופ"; חמצן: הלהבה מתחזקת.
 *              קיסם לוחש ← חמצן: מתלקח; מימן: הקיסם כבה (מימן אינו מאפשר בעירה).
 */
import gsap from 'gsap';
import { Experiment, sleep, SVGNS, type LabAction } from '../VirtualLab';
import { battery, splint } from '../equipment';
import { ElectrolysisScene } from '../lensScenes';
import { pop, whoosh } from '../../../ui/sfx';

const BEAKER = { x: 450, bottom: 515, w: 320, h: 230 };
const WATER_Y = 322;
const TUBE_W = 46;
const TUBE_TOP = 108;       // החלק העליון הסגור
const TUBE_MOUTH = 468;     // הפתח (בתוך המים)
const ZERO_Y = 124;         // קו 0 מ"ל
const PX_PER_ML = 14;       // 20 מ"ל = 280 פיקסלים
const TUBES = { A: { x: 388, pole: '−' }, B: { x: 512, pole: '+' } } as const;
type TubeId = keyof typeof TUBES;
const LAB_SECONDS_PER_MIN = 1.1;

export class ElectrolysisExperiment extends Experiment {
  readonly id = 'electrolysis';
  readonly title = 'אלקטרוליזה של מים';
  private lens = new ElectrolysisScene('el');
  private g: Record<string, SVGGElement> = {};
  private vol = { A: 0, B: 0 };
  private bubbleTimer: gsap.core.Tween | null = null;
  tests: { tube: TubeId; tool: 'match' | 'splint'; result: string; t: number }[] = [];
  ran = false;

  build() {
    const L = this.lab;
    L.place(beakerBack(), BEAKER.x, BEAKER.bottom);
    this.g.tubeA = L.place(invertedTube('A'), TUBES.A.x, 0, 'tube-A');
    this.g.tubeB = L.place(invertedTube('B'), TUBES.B.x, 0, 'tube-B');
    this.g.bubbles = L.place('', 0, 0);
    L.place(beakerFront(), BEAKER.x, BEAKER.bottom);
    L.place(electrodesAndWires(), 0, 0);
    this.g.battery = L.place(battery(), 800, 520);
    this.g.led = L.place(`<circle r="6" fill="#3A4A3E" stroke="#1A2029"/><text x="-12" y="4" font-size="12" fill="#E6ECF2" font-family="Rubik">פועל</text>`, 826, 500);
    this.g.clock = L.place(`
      <rect x="-70" y="-30" width="140" height="58" rx="8" fill="#2C3440" stroke="#1A2029"/>
      <rect x="-60" y="-20" width="120" height="30" rx="4" fill="#1F2A24"/>
      <text class="lcd clock-text" x="0" y="3" text-anchor="middle" font-size="22" direction="ltr">00:00</text>
      <text x="0" y="22" text-anchor="middle" font-size="11" fill="#C9D2DC" font-family="Rubik">דקות : שניות</text>`, 800, 230);
    L.place(`<text x="0" y="0" text-anchor="middle" class="lab-label">שעון עצר</text>`, 800, 188);
    // תוויות המבחנות והקטבים
    for (const id of ['A', 'B'] as TubeId[]) {
      const t = TUBES[id];
      L.place(`<rect x="-22" y="-20" width="44" height="26" rx="6" class="lab-label-bg"/><text x="0" y="0" text-anchor="middle" class="lab-label" font-weight="600">${id === 'A' ? 'א' : 'ב'}</text>`, t.x, TUBE_TOP - 16);
      L.place(`<circle r="13" fill="${t.pole === '+' ? '#C0442A' : '#1C2738'}"/><text y="6" text-anchor="middle" font-size="19" font-weight="700" fill="#fff" font-family="Arial">${t.pole}</text>`, t.x, 548);
    }
    L.place(`<text x="0" y="0" text-anchor="middle" class="lab-label" font-size="13">מים עם מעט חומר שעוזר להעביר זרם חשמלי</text>`, BEAKER.x, 590);
    this.g.tools = L.place('', 0, 0);
    this.setVolumes(0, 0);
  }

  private setVolumes(a: number, b: number) {
    this.vol = { A: a, B: b };
    for (const id of ['A', 'B'] as TubeId[]) {
      const g = id === 'A' ? this.g.tubeA : this.g.tubeB;
      const v = id === 'A' ? a : b;
      const water = g.querySelector('.tube-water') as SVGRectElement;
      const top = ZERO_Y + v * PX_PER_ML;
      water.setAttribute('y', String(top));
      water.setAttribute('height', String(Math.max(0, TUBE_MOUTH + 4 - top)));
      (g.querySelector('.tube-meniscus') as SVGPathElement).setAttribute('transform', `translate(0 ${top})`);
    }
  }

  private setClock(min: number) {
    const total = Math.round(min * 60);
    const mm = String(Math.floor(total / 60)).padStart(2, '0'), ss = String(total % 60).padStart(2, '0');
    (this.g.clock.querySelector('.clock-text') as SVGTextElement).textContent = `${mm}:${ss}`;
  }

  private setLed(on: boolean) {
    (this.g.led.querySelector('circle') as SVGCircleElement).setAttribute('fill', on ? '#5BF08A' : '#3A4A3E');
  }

  actions(): LabAction[] {
    const tests = (['A', 'B'] as TubeId[]).flatMap((id) => {
      const name = id === 'A' ? 'א' : 'ב';
      if (this.vol[id] < 1) return [];
      return [
        { id: `match-${id}`, label: `גפרור בוער ← מבחנה ${name}`, icon: 'flame' },
        { id: `splint-${id}`, label: `קיסם לוחש ← מבחנה ${name}`, icon: 'flame' },
      ];
    });
    switch (this.state) {
      case 'start': return [{ id: 'run', label: 'חבר את הסוללה', icon: 'zap', primary: true }];
      case 'done': return tests.length ? tests : [{ id: 'reset', label: 'מלא מחדש והפעל שוב', icon: 'replay' }];
      default: return [];
    }
  }

  async run(id: string) {
    if (id === 'run') { await this.runCurrent(); this.state = 'done'; return; }
    if (id === 'reset') { this.setVolumes(0, 0); this.setClock(0); this.state = 'start'; return; }
    const [tool, tube] = id.split('-') as ['match' | 'splint', TubeId];
    await this.testGas(tube, tool);
  }

  private async runCurrent() {
    const { minutes, vA, vB } = this.params;
    this.setLed(true);
    this.lens.running = true;
    this.startBubbles();
    const o = { k: 0 };
    await gsap.to(o, { k: 1, duration: minutes * LAB_SECONDS_PER_MIN, ease: 'none', onUpdate: () => {
      this.setVolumes(vA * o.k, vB * o.k);
      this.setClock(minutes * o.k);
    } });
    this.stopBubbles();
    this.setLed(false);
    this.lens.running = false;
    this.ran = true;
    this.lab.log('observation', { minutes, vA, vB });
    this.lab.toast('הזרם נותק. התבונן במבחנות וקרא את נפח הגז בכל אחת.');
  }

  private startBubbles() {
    const layer = this.g.bubbles;
    const spawn = (id: TubeId) => {
      const x = TUBES[id].x + (Math.random() - 0.5) * 10;
      const c = document.createElementNS(SVGNS, 'circle');
      const r = 1.5 + Math.random() * 2.2;
      c.setAttribute('r', String(r));
      c.setAttribute('cx', String(x));
      c.setAttribute('cy', '432');
      c.setAttribute('fill', 'rgba(255,255,255,.85)');
      c.setAttribute('stroke', 'rgba(80,130,180,.7)');
      c.setAttribute('stroke-width', '.8');
      layer.appendChild(c);
      const top = ZERO_Y + this.vol[id] * PX_PER_ML + 4;
      gsap.to(c, { attr: { cx: x + (Math.random() - 0.5) * 12, cy: top }, duration: 0.9 + Math.random() * 0.5, ease: 'power1.in', onComplete: () => c.remove() });
    };
    let n = 0;
    this.bubbleTimer = gsap.to({}, { duration: 0.06, repeat: -1, onRepeat: () => {
      n++;
      spawn('A');                    // מימן: פי שניים בועות
      if (n % 2 === 0) spawn('B');
    } });
  }
  private stopBubbles() { this.bubbleTimer?.kill(); this.bubbleTimer = null; }

  /** בדיקת גז: המבחנה מורמת, הופכת, והכלי מקורב לפתח */
  private async testGas(tube: TubeId, tool: 'match' | 'splint') {
    const g = tube === 'A' ? this.g.tubeA : this.g.tubeB;
    const isH2 = tube === 'A';
    const startX = TUBES[tube].x;
    // הרמה מהכלי והזזה לאזור הבדיקה (הפתח למטה, כדי שהגז לא יברח)
    // GSAP: x/y הם מיקום מוחלט של הקבוצה
    await gsap.to(g, { x: startX, y: -60, duration: 0.6, ease: 'power2.out' });
    await gsap.to(g, { x: 640, y: -40, duration: 0.8, ease: 'power2.inOut' });
    const water = g.querySelector('.tube-water') as SVGRectElement;
    gsap.to(water, { opacity: 0, duration: 0.3 });
    const mouthY = TUBE_MOUTH - 40;
    const tools = this.g.tools;
    tools.innerHTML = '';
    const sp = document.createElementNS(SVGNS, 'g');
    sp.innerHTML = splint(tool === 'match' ? 'flame' : 'ember');
    tools.appendChild(sp);
    // הקצה הבוער למעלה, מתחת לפתח המבחנה; המקל יורד למטה
    gsap.set(sp, { x: 640, y: mouthY + 120, rotation: 90 });
    await gsap.to(sp, { y: mouthY + 14, duration: 0.9, ease: 'power2.out' });

    let result = '';
    if (tool === 'match' && isH2) {
      result = 'pop';
      pop();
      this.burst(640, mouthY, 'פופ!');
      sp.querySelector<SVGGElement>('.splint-flame')!.style.display = 'none';
    } else if (tool === 'match' && !isH2) {
      result = 'brighter';
      whoosh();
      gsap.to(sp.querySelector('.splint-flame'), { scale: 1.6, transformOrigin: '50% 100%', duration: 0.4 });
    } else if (tool === 'splint' && !isH2) {
      result = 'relit';
      whoosh();
      sp.querySelector<SVGGElement>('.splint-ember')!.style.display = 'none';
      const fl = sp.querySelector<SVGGElement>('.splint-flame')!;
      fl.style.display = 'inline';
      gsap.fromTo(fl, { scale: 0.2, transformOrigin: '50% 100%' }, { scale: 1.3, duration: 0.5, ease: 'back.out(3)' });
    } else {
      result = 'out';
      gsap.to(sp.querySelector('.splint-ember'), { opacity: 0, duration: 0.8 });
    }
    this.tests.push({ tube, tool, result, t: Date.now() });
    this.lab.log('observation', { test: tool, tube, result });
    const msg: Record<string, string> = {
      pop: 'נשמע "פופ" קטן!',
      brighter: 'הלהבה של הגפרור התחזקה.',
      relit: 'הקיסם הלוחש התלקח והחל לבעור בלהבה!',
      out: 'הקיסם הלוחש כבה.',
    };
    this.lab.toast(msg[result]);
    await sleep(1800);
    // הגז נוצל/ברח: המבחנה חוזרת מלאה מים
    tools.innerHTML = '';
    this.vol[tube] = 0;
    this.setVolumes(this.vol.A, this.vol.B);
    gsap.to(water, { opacity: 1, duration: 0.3 });
    await gsap.to(g, { x: startX, y: 0, duration: 0.9, ease: 'power2.inOut' });
  }

  private burst(x: number, y: number, text: string) {
    const fx = this.lab.fx;
    const g = document.createElementNS(SVGNS, 'g');
    let rays = '';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      rays += `<line x1="${Math.cos(a) * 14}" y1="${Math.sin(a) * 14}" x2="${Math.cos(a) * 34}" y2="${Math.sin(a) * 34}" stroke="#FFB020" stroke-width="3" stroke-linecap="round"/>`;
    }
    g.innerHTML = `<circle r="26" fill="url(#rg-white-flash)"/>${rays}<text x="48" y="-26" font-size="28" font-weight="700" fill="#D9822B" font-family="Rubik">${text}</text>`;
    fx.appendChild(g);
    gsap.set(g, { x, y });
    gsap.fromTo(g, { scale: 0.3, opacity: 1, transformOrigin: '0 0' }, { scale: 1.2, duration: 0.35, ease: 'back.out(2)' });
    gsap.to(g, { opacity: 0, delay: 1.3, duration: 0.5, onComplete: () => g.remove() });
  }

  jump(state: string) {
    this.stopBubbles();
    gsap.set(this.g.tubeA, { x: TUBES.A.x, y: 0 });
    gsap.set(this.g.tubeB, { x: TUBES.B.x, y: 0 });
    this.g.tools.innerHTML = '';
    this.setLed(false);
    this.lens.running = false;
    if (state === 'start') { this.setVolumes(0, 0); this.setClock(0); }
    if (state === 'running') {
      this.setVolumes(this.params.vA * 0.45, this.params.vB * 0.45);
      this.setClock(this.params.minutes * 0.45);
      this.setLed(true); this.lens.running = true; this.startBubbles();
    }
    if (state === 'done') { this.setVolumes(this.params.vA, this.params.vB); this.setClock(this.params.minutes); this.ran = true; }
    this.state = state;
  }

  lensAnchor() { return { x: BEAKER.x, y: 430 }; }
  lensScene() { return this.lens; }

  results() {
    return { minutes: this.params.minutes, vA: this.params.vA, vB: this.params.vB, tests: this.tests, ran: this.ran };
  }
}

// ------------------------------------------------------------------ איורים
function beakerBack() {
  const { w, h } = BEAKER;
  return `<g>
    <ellipse cx="0" cy="2" rx="${w / 2 + 12}" ry="9" fill="#1C2738" opacity=".14"/>
    <rect x="${-w / 2}" y="${WATER_Y - BEAKER.bottom}" width="${w}" height="${BEAKER.bottom - WATER_Y}" fill="url(#lg-water)" opacity=".85"/>
    <path d="M${-w / 2} ${WATER_Y - BEAKER.bottom} Q0 ${WATER_Y - BEAKER.bottom + 6} ${w / 2} ${WATER_Y - BEAKER.bottom}" stroke="#7DB2D8" stroke-width="2" fill="none"/>
  </g>`;
}
function beakerFront() {
  const { w, h } = BEAKER;
  return `<g>
    <path d="M${-w / 2 - 6} ${-h} L${-w / 2} -8 Q${-w / 2} 0 ${-w / 2 + 8} 0 L${w / 2 - 8} 0 Q${w / 2} 0 ${w / 2} -8 L${w / 2 + 6} ${-h}" fill="url(#lg-glass)" stroke="#55697F" stroke-width="2"/>
    <path d="M${-w / 2 + 10} ${-h + 20} L${-w / 2 + 14} -16" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".8"/>
    ${[50, 100, 150].map((y) => `<line x1="${w / 2 - 34}" x2="${w / 2 - 12}" y1="${-y}" y2="${-y}" stroke="#55697F" stroke-width="1.2"/>`).join('')}
  </g>`;
}
function invertedTube(id: string) {
  const r = TUBE_W / 2;
  const outer = `M${-r} ${TUBE_MOUTH} L${-r} ${TUBE_TOP + r} A${r} ${r} 0 0 1 ${r} ${TUBE_TOP + r} L${r} ${TUBE_MOUTH}`;
  const inner = `M${-r + 3} ${TUBE_MOUTH} L${-r + 3} ${TUBE_TOP + r} A${r - 3} ${r - 3} 0 0 1 ${r - 3} ${TUBE_TOP + r} L${r - 3} ${TUBE_MOUTH} Z`;
  let ticks = '';
  for (let v = 0; v <= 24; v++) {
    const y = ZERO_Y + v * PX_PER_ML;
    if (y > TUBE_MOUTH - 6) break;
    const major = v % 5 === 0;
    ticks += `<line x1="${r - (major ? 14 : 8)}" x2="${r - 2}" y1="${y}" y2="${y}" stroke="#2C3E55" stroke-width="${major ? 1.4 : 0.9}"/>`;
    if (v % 1 === 0 && v > 0 && v < 24) ticks += `<line x1="${r - 5}" x2="${r - 2}" y1="${y + PX_PER_ML / 2}" y2="${y + PX_PER_ML / 2}" stroke="#2C3E55" stroke-width=".6"/>`;
    if (major) ticks += `<text x="${r + 6}" y="${y + 4}" font-size="11" fill="#2C3E55" font-family="Rubik" direction="ltr">${v}</text>`;
  }
  return `<g>
    <clipPath id="clip-el-${id}"><path d="${inner}"/></clipPath>
    <g clip-path="url(#clip-el-${id})">
      <rect x="${-r}" y="${TUBE_TOP}" width="${TUBE_W}" height="${TUBE_MOUTH - TUBE_TOP}" fill="#F6FAFE"/>
      <rect class="tube-water" x="${-r}" y="${ZERO_Y}" width="${TUBE_W}" height="${TUBE_MOUTH - ZERO_Y}" fill="url(#lg-water)"/>
      <path class="tube-meniscus" d="M${-r} 0 Q0 5 ${r} 0" stroke="#6FA6CF" stroke-width="2" fill="none"/>
    </g>
    <path d="${outer}" fill="url(#lg-glass)" stroke="#55697F" stroke-width="1.8"/>
    <path d="M${-r + 7} ${TUBE_TOP + 26} L${-r + 7} ${TUBE_MOUTH - 10}" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".85"/>
    ${ticks}
    <text x="${r + 6}" y="${ZERO_Y - 8}" font-size="10" fill="#2C3E55" font-family="Rubik">מ"ל</text>
  </g>`;
}
function electrodesAndWires() {
  const ex = [TUBES.A.x, TUBES.B.x];
  return `<g>
    ${ex.map((x) => `<rect x="${x - 4}" y="428" width="8" height="${BEAKER.bottom - 428}" rx="2" fill="url(#lg-metal-dark)"/><rect x="${x - 5}" y="424" width="10" height="16" rx="2" fill="#C9CED6" stroke="#6E7884"/>`).join('')}
    <path d="M${TUBES.B.x} ${BEAKER.bottom} C ${TUBES.B.x} 560, 700 556, 735 470 S 778 420, 778 414" fill="none" stroke="#C0392B" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M${TUBES.A.x} ${BEAKER.bottom} C ${TUBES.A.x} 578, 760 584, 850 470 S 822 420, 822 414" fill="none" stroke="#1F2329" stroke-width="4.5" stroke-linecap="round"/>
  </g>`;
}
