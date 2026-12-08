/**
 * ניסוי: שריפת מגנזיום (יצירת תרכובת מיסוד ומחמצן שבאוויר).
 * שוקלים סרט מגנזיום, מדליקים אותו בלהבה: אור לבן בוהק, ונוצרת אבקה לבנה (תחמוצת מגנזיום).
 * שוקלים את האבקה: המסה גדולה ממסת המגנזיום, כי אטומי חמצן מהאוויר הצטרפו.
 * params: mgMass, oxideMass (גרם, אישי לכל תלמיד).
 */
import gsap from 'gsap';
import { Experiment, sleep, SVGNS, type LabAction } from '../VirtualLab';
import { bunsenBurner, digitalBalance } from '../equipment';
import { MagnesiumScene } from '../lensScenes';
import { whoosh } from '../../../ui/sfx';

const BAL = { x: 170, y: 520 };
const BURNER_X = 520;
const MAT = { x: 790, y: 512 };
const RIB = 96;                                  // אורך סרט המגנזיום
const T_BAL = { x: 170 + RIB / 2, y: 452 };      // קצה המלקחיים כשהסרט על המאזניים
const T_FLAME = { x: BURNER_X + RIB - 6, y: 330 };
const T_MAT = { x: MAT.x + RIB / 2 + 6, y: 420 };

export class MagnesiumExperiment extends Experiment {
  readonly id = 'magnesium';
  readonly title = 'שריפת מגנזיום';
  private lens = new MagnesiumScene('mg');
  private g: Record<string, SVGGElement> = {};
  burned = false;
  weighedPowder = false;

  build() {
    const L = this.lab;
    this.g.balance = L.place(digitalBalance('0.00'), BAL.x, BAL.y);
    this.g.balPile = L.place('', BAL.x, BAL.y - 58);
    this.g.burner = L.place(bunsenBurner(false), BURNER_X, 520);
    this.g.mat = L.place(`
      <ellipse cx="0" cy="8" rx="96" ry="7" fill="#1C2738" opacity=".14"/>
      <rect x="-90" y="-6" width="180" height="14" rx="3" fill="#B9C0C8" stroke="#7C8796" stroke-width="1.2"/>
      <rect x="-90" y="-6" width="180" height="4" rx="2" fill="#D3D8DE"/>
      <g class="mat-content"></g>`, MAT.x, MAT.y);
    this.g.glow = L.place(`<circle r="260" fill="url(#rg-white-flash)" opacity="0"/>`, 0, 0);
    this.g.tongs = L.place(tongs(), T_BAL.x, T_BAL.y);
    gsap.set(this.g.tongs, { opacity: 0 });
    this.g.labels = L.place(`
      <text x="${BAL.x}" y="556" text-anchor="middle" class="lab-label">מאזניים</text>
      <text x="${BURNER_X}" y="556" text-anchor="middle" class="lab-label">מבער</text>
      <text x="${MAT.x}" y="556" text-anchor="middle" class="lab-label">משטח חסין אש</text>`, 0, 0);
    this.g.smoke = L.place('', 0, 0);
    this.reading('0.00');
  }

  private reading(v: string) { (this.g.balance.querySelector('.scale-reading') as SVGTextElement).textContent = v; }
  private flame(on: boolean) { (this.g.burner.querySelector('.flame') as SVGGElement).style.display = on ? 'inline' : 'none'; }
  private ribbon() { return this.g.tongs.querySelector('.ribbon') as SVGRectElement; }
  private front() { return this.g.tongs.querySelector('.burn-front') as SVGGElement; }
  private matContent() { return this.g.mat.querySelector('.mat-content') as SVGGElement; }

  actions(): LabAction[] {
    switch (this.state) {
      case 'start': return [{ id: 'weighMg', label: 'שקול את סרט המגנזיום', icon: 'flask', primary: true }];
      case 'weighed': return [{ id: 'ignite', label: 'הכנס את הסרט ללהבה', icon: 'flame', primary: true }];
      case 'burned': return [{ id: 'weighPowder', label: 'שקול את האבקה הלבנה', icon: 'flask', primary: true }];
      default: return [];
    }
  }

  async run(id: string) {
    if (id === 'weighMg') { await this.weighMg(); this.state = 'weighed'; }
    if (id === 'ignite') { await this.ignite(); this.state = 'burned'; }
    if (id === 'weighPowder') { await this.weighPowder(); this.state = 'done'; }
  }

  private async weighMg() {
    this.g.balPile.innerHTML = `<path d="M-30 0 Q-30 -4 -26 -4 L26 -4 Q30 -4 30 0 Z" fill="#CBD3DC"/>`;
    gsap.set(this.g.tongs, { x: T_BAL.x, y: T_BAL.y - 120, opacity: 0 });
    // הסרט יורד אל המאזניים בתוך המלקחיים
    await gsap.to(this.g.tongs, { opacity: 1, y: T_BAL.y, duration: 0.9, ease: 'power2.out' });
    const o = { m: 0 };
    await gsap.to(o, { m: this.params.mgMass, duration: 1.2, ease: 'power2.out', onUpdate: () => this.reading(o.m.toFixed(2)) });
    this.lab.log('reading', { what: 'mgMass', value: this.params.mgMass });
  }

  private async ignite() {
    this.reading('0.00');
    await gsap.to(this.g.tongs, { y: T_BAL.y - 90, duration: 0.5, ease: 'power2.out' });
    this.flame(true);
    await gsap.to(this.g.tongs, { x: T_FLAME.x, y: T_FLAME.y, duration: 1.2, ease: 'power2.inOut' });
    await sleep(1300);
    // הסרט נדלק: אור לבן בוהק
    whoosh();
    this.lab.toast('אור לבן בוהק! במעבדה אמיתית אסור להסתכל ישירות על הלהבה.', 3400);
    const front = this.front();
    front.style.display = 'inline';
    const glow = this.g.glow.querySelector('circle')!;
    const flicker = gsap.to(front, { scale: 1.25, transformOrigin: '50% 50%', duration: 0.07, repeat: -1, yoyo: true });
    gsap.set(this.g.glow, { x: T_FLAME.x - RIB, y: T_FLAME.y });
    gsap.to(glow, { opacity: 0.85, duration: 0.25 });
    await gsap.to(this.g.tongs, { x: T_MAT.x, y: T_MAT.y, duration: 1.2, ease: 'power2.inOut', onUpdate: () => this.followGlow() });
    this.flame(false);
    // הסרט נשרף מהקצה אל המלקחיים; אבקה לבנה נופלת למשטח
    const rib = this.ribbon();
    const mat = this.matContent();
    mat.innerHTML = `<path class="mgo-pile" d="${mound(0, -6, 60, 0)}" fill="url(#pat-mgo)" stroke="#C9CCC4" stroke-width=".8"/>`;
    const pile = mat.querySelector('.mgo-pile')!;
    const o = { k: 0 };
    const smokeT = gsap.to({}, { duration: 0.22, repeat: -1, onRepeat: () => this.puff() });
    const ashT = gsap.to({}, { duration: 0.08, repeat: -1, onRepeat: () => this.ash(o.k) });
    await gsap.to(o, { k: 1, duration: 4.2, ease: 'none', onUpdate: () => {
      const len = RIB * (1 - o.k * 0.94);
      rib.setAttribute('x', String(-len));
      rib.setAttribute('width', String(len));
      front.setAttribute('transform', `translate(${-len} 0)`);
      pile.setAttribute('d', mound(0, -6, 60, 3 + o.k * 13));
      this.followGlow();
      this.lens.progress = o.k;
      this.lens.bright = 1;
    } });
    smokeT.kill(); ashT.kill(); flicker.kill();
    front.style.display = 'none';
    rib.setAttribute('width', '0');
    await gsap.to(glow, { opacity: 0, duration: 0.8 });
    this.lens.bright = 0; this.lens.progress = 1;
    await gsap.to(this.g.tongs, { y: T_MAT.y - 150, opacity: 0, duration: 0.7 });
    this.burned = true;
    this.lab.log('observation', { light: 'bright-white', product: 'white-powder' });
    this.lab.toast('הסרט הכסוף נעלם. על המשטח נשארה אבקה לבנה.');
  }

  private followGlow() {
    const x = Number(gsap.getProperty(this.g.tongs, 'x')), y = Number(gsap.getProperty(this.g.tongs, 'y'));
    const len = Number(this.ribbon().getAttribute('width') ?? RIB);
    gsap.set(this.g.glow, { x: x - len, y });
  }

  private puff() {
    const x = Number(gsap.getProperty(this.g.tongs, 'x')) - Number(this.ribbon().getAttribute('width'));
    const y = Number(gsap.getProperty(this.g.tongs, 'y'));
    const c = document.createElementNS(SVGNS, 'circle');
    c.setAttribute('r', String(6 + Math.random() * 6));
    c.setAttribute('fill', '#FFFFFF');
    c.setAttribute('opacity', '.8');
    this.g.smoke.appendChild(c);
    gsap.set(c, { x, y: y - 8 });
    gsap.to(c, { x: x + (Math.random() - 0.5) * 40, y: y - 120 - Math.random() * 60, scale: 3, opacity: 0, duration: 1.8, ease: 'power1.out', onComplete: () => c.remove() });
  }

  private ash(k: number) {
    if (k > 0.98) return;
    const x = Number(gsap.getProperty(this.g.tongs, 'x')) - Number(this.ribbon().getAttribute('width'));
    const y = Number(gsap.getProperty(this.g.tongs, 'y'));
    const c = document.createElementNS(SVGNS, 'circle');
    c.setAttribute('r', String(1.5 + Math.random() * 1.8));
    c.setAttribute('fill', '#F6F6F2');
    c.setAttribute('stroke', '#C9CCC4');
    c.setAttribute('stroke-width', '.5');
    this.g.smoke.appendChild(c);
    gsap.set(c, { x: x + (Math.random() - 0.5) * 8, y });
    gsap.to(c, { x: MAT.x + (Math.random() - 0.5) * 70, y: MAT.y - 10, duration: 0.6 + Math.random() * 0.3, ease: 'power1.in', onComplete: () => c.remove() });
  }

  private async weighPowder() {
    const pile = this.matContent().querySelector('.mgo-pile');
    if (pile) await gsap.to(pile, { opacity: 0, duration: 0.5 });
    this.g.balPile.innerHTML = `<path d="M-30 0 Q-30 -4 -26 -4 L26 -4 Q30 -4 30 0 Z" fill="#CBD3DC"/><path class="pile" d="${mound(0, -3, 24, 0)}" fill="url(#pat-mgo)" stroke="#C9CCC4"/>`;
    const p = this.g.balPile.querySelector('.pile')!;
    const o = { m: 0, h: 0 };
    await gsap.to(o, { m: this.params.oxideMass, h: 12, duration: 1.4, ease: 'power2.out', onUpdate: () => {
      p.setAttribute('d', mound(0, -3, 24, o.h));
      this.reading(o.m.toFixed(2));
    } });
    this.weighedPowder = true;
    this.lab.log('reading', { what: 'oxideMass', value: this.params.oxideMass });
  }

  jump(state: string) {
    gsap.killTweensOf([this.g.tongs, this.g.glow]);
    this.g.smoke.innerHTML = '';
    this.flame(false);
    this.g.balPile.innerHTML = '';
    this.matContent().innerHTML = '';
    this.reading('0.00');
    const rib = this.ribbon();
    rib.setAttribute('x', String(-RIB)); rib.setAttribute('width', String(RIB));
    this.front().style.display = 'none';
    this.front().setAttribute('transform', `translate(${-RIB} 0)`);
    gsap.set(this.g.glow.querySelector('circle'), { opacity: 0 });
    gsap.set(this.g.tongs, { opacity: 0, x: T_BAL.x, y: T_BAL.y });
    this.lens.progress = 0; this.lens.bright = 0;
    const pan = `<path d="M-30 0 Q-30 -4 -26 -4 L26 -4 Q30 -4 30 0 Z" fill="#CBD3DC"/>`;
    if (state === 'weighed') {
      this.g.balPile.innerHTML = pan;
      gsap.set(this.g.tongs, { opacity: 1 });
      this.reading(this.params.mgMass.toFixed(2));
    }
    if (state === 'burning') {
      const len = RIB * 0.5;
      gsap.set(this.g.tongs, { opacity: 1, x: T_MAT.x, y: T_MAT.y });
      rib.setAttribute('x', String(-len)); rib.setAttribute('width', String(len));
      this.front().style.display = 'inline';
      this.front().setAttribute('transform', `translate(${-len} 0)`);
      gsap.set(this.g.glow, { x: T_MAT.x - len, y: T_MAT.y });
      gsap.set(this.g.glow.querySelector('circle'), { opacity: 0.85 });
      this.matContent().innerHTML = `<path class="mgo-pile" d="${mound(0, -6, 60, 9)}" fill="url(#pat-mgo)" stroke="#C9CCC4" stroke-width=".8"/>`;
      this.lens.progress = 0.5; this.lens.bright = 1;
    }
    if (state === 'burned') {
      this.matContent().innerHTML = `<path class="mgo-pile" d="${mound(0, -6, 60, 16)}" fill="url(#pat-mgo)" stroke="#C9CCC4" stroke-width=".8"/>`;
      this.burned = true; this.lens.progress = 1;
    }
    if (state === 'done') {
      this.g.balPile.innerHTML = `${pan}<path class="pile" d="${mound(0, -3, 24, 12)}" fill="url(#pat-mgo)" stroke="#C9CCC4"/>`;
      this.reading(this.params.oxideMass.toFixed(2));
      this.burned = true; this.weighedPowder = true; this.lens.progress = 1;
    }
    this.state = state;
  }

  lensAnchor() {
    if (this.state === 'start' || this.state === 'weighed') return { x: BAL.x, y: BAL.y - 64 };
    if (this.state === 'burning') return { x: T_MAT.x - RIB / 2, y: T_MAT.y };
    if (this.state === 'done') return { x: BAL.x, y: BAL.y - 66 };
    return { x: MAT.x, y: MAT.y - 12 };
  }
  lensScene() { return this.lens; }

  results() {
    return { mgMass: this.params.mgMass, oxideMass: this.params.oxideMass, burned: this.burned, weighedPowder: this.weighedPowder };
  }
}

/** מלקחיים עם סרט מגנזיום. עיגון: קצה המלקחיים (הסרט נמשך שמאלה) */
function tongs() {
  return `<g class="tongs">
    <rect class="ribbon" x="${-RIB}" y="-2.5" width="${RIB}" height="5" rx="1" fill="url(#lg-metal)" stroke="#5D6772" stroke-width=".6"/>
    <g class="burn-front" transform="translate(${-RIB} 0)" style="display:none">
      <circle r="16" fill="url(#rg-white-flash)"/><circle r="6" fill="#FFFFFF"/>
    </g>
    <path d="M-4 -4 L120 -78" stroke="#59636E" stroke-width="5" stroke-linecap="round"/>
    <path d="M-4 4 L124 -66" stroke="#6E7884" stroke-width="5" stroke-linecap="round"/>
    <circle cx="60" cy="-40" r="5" fill="#3A4148"/>
  </g>`;
}

function mound(cx: number, base: number, halfW: number, h: number) {
  return `M${cx - halfW} ${base} C ${cx - halfW * 0.6} ${base - h * 0.2} ${cx - halfW * 0.45} ${base - h} ${cx} ${base - h} C ${cx + halfW * 0.45} ${base - h} ${cx + halfW * 0.6} ${base - h * 0.2} ${cx + halfW} ${base} Z`;
}
