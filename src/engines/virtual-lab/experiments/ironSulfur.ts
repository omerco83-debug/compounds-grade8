/**
 * ניסוי: ברזל + גופרית.
 * לפני החימום → מגנט מפריד את הברזל. חימום → ברזל גופרי (שחור) → המגנט לא מושך.
 * params: feMass, sMass (גרם, אישי לכל תלמיד). מסת התוצר = סכום המסות (חוק שימור החומר).
 */
import gsap from 'gsap';
import { Experiment, sleep, type LabAction } from '../VirtualLab';
import { testTube, bunsenBurner, horseshoeMagnet, digitalBalance, watchGlass, clampStand } from '../equipment';
import { IronSulfurScene } from '../lensScenes';
import { Rng } from '../../../core/random';

const DISH = { x: 430, y: 462 };
const TUBE = { x: 790, y: 150, h: 190 };   // y = הפתח
const BAL = { x: 165, y: 520 };
const MAG_PARK = { x: 430, y: -900 };   // מחוץ לתמונה, גם במסך גבוה
const MAG_OVER_DISH = { x: 430, y: 392 };

export class IronSulfurExperiment extends Experiment {
  readonly id = 'iron-sulfur';
  readonly title = 'ברזל וגופרית';
  private lens = new IronSulfurScene('fes');
  private g: Record<string, SVGGElement> = {};
  private filings: SVGGElement | null = null;
  heated = false;
  magnetTests: { on: 'mixture' | 'compound'; attracted: boolean; t: number }[] = [];

  get product() { return Math.round((this.params.feMass + this.params.sMass) * 10) / 10; }

  build() {
    const L = this.lab;
    this.g.balance = L.place(digitalBalance('0.0'), BAL.x, BAL.y);
    this.g.balPile = L.place('', BAL.x, BAL.y - 58);
    this.g.stand = L.place(clampStand(-382, 92), 700, 520);
    this.g.burner = L.place(bunsenBurner(false), TUBE.x, 520);
    this.g.tube = L.place(testTube('fes-tube', { h: TUBE.h }), TUBE.x, TUBE.y);
    L.place(`<rect x="-26" y="-8" width="52" height="16" rx="3" fill="url(#lg-metal-dark)"/>`, TUBE.x, 138);
    this.g.dish = L.place(watchGlass('fes-dish'), DISH.x, DISH.y);
    this.g.magnet = L.place(horseshoeMagnet(), MAG_PARK.x, MAG_PARK.y);
    this.g.labels = L.place(`
      ${label(BAL.x, 556, 'מאזניים')}
      ${label(DISH.x, 556, 'זכוכית שעון')}
      ${label(TUBE.x, 556, 'מבער')}`, 0, 0);
    // שתי צנצנות חומרים
    L.place(jar('ברזל', 'url(#pat-iron)'), 300, 520);
    L.place(jar('גופרית', 'url(#pat-sulfur)'), 560, 520);
  }

  private dishContent() { return this.g.dish.querySelector('.dish-content') as SVGGElement; }
  private tubeContent() { return this.g.tube.querySelector('.tube-content') as SVGRectElement; }
  private tubeExtra() { return this.g.tube.querySelector('.tube-extra') as SVGGElement; }
  private reading(v: string) { (this.g.balance.querySelector('.scale-reading') as SVGTextElement).textContent = v; }
  private flame(on: boolean) { (this.g.burner.querySelector('.flame') as SVGGElement).style.display = on ? 'inline' : 'none'; }

  actions(): LabAction[] {
    switch (this.state) {
      case 'start': return [{ id: 'weighFe', label: 'שקול ברזל', icon: 'flask', primary: true }];
      case 'fe': return [{ id: 'weighS', label: 'שקול גופרית', icon: 'flask', primary: true }];
      case 'fe+s': return [{ id: 'mix', label: 'ערבב', primary: true }];
      case 'mixed': return [{ id: 'magnetMixture', label: 'קרב מגנט לאבקה', icon: 'magnet', primary: true }, { id: 'heat', label: 'העבר למבחנה וחמם', icon: 'flame' }];
      case 'magnetMixture': return [{ id: 'returnFilings', label: 'החזר את הברזל לגופרית', icon: 'replay', primary: true }];
      case 'mixedTested': return [{ id: 'heat', label: 'העבר למבחנה וחמם', icon: 'flame', primary: true }];
      case 'heated': return [{ id: 'cool', label: 'קרר והוצא את התוצר', primary: true }];
      case 'product': return [{ id: 'magnetCompound', label: 'קרב מגנט לתוצר', icon: 'magnet', primary: true }, { id: 'weighProduct', label: 'שקול את התוצר', icon: 'flask' }];
      case 'productTested': return [{ id: 'weighProduct', label: 'שקול את התוצר', icon: 'flask', primary: true }];
      case 'weighedAfterTest': return [];
      case 'weighed': return [{ id: 'magnetCompound', label: 'קרב מגנט לתוצר', icon: 'magnet', primary: true }];
      default: return [];
    }
  }

  async run(id: string) {
    switch (id) {
      case 'weighFe': await this.weigh('Fe'); this.state = 'fe'; break;
      case 'weighS': await this.weigh('S'); this.state = 'fe+s'; break;
      case 'mix': await this.mix(); this.state = 'mixed'; break;
      case 'magnetMixture': await this.magnetOnMixture(); this.state = 'magnetMixture'; break;
      case 'returnFilings': await this.returnFilings(); this.state = 'mixedTested'; break;
      case 'heat': await this.heat(); this.state = 'heated'; break;
      case 'cool': await this.cool(); this.state = 'product'; break;
      case 'magnetCompound': await this.magnetOnCompound(); this.state = this.state === 'weighed' ? 'weighedAfterTest' : 'productTested'; break;
      case 'weighProduct': await this.weighProduct(); this.state = this.state === 'productTested' ? 'weighedAfterTest' : 'weighed'; break;
    }
  }

  // ------------------------------------------------------------------ שלבים
  private async weigh(which: 'Fe' | 'S') {
    const mass = which === 'Fe' ? this.params.feMass : this.params.sMass;
    const fill = which === 'Fe' ? 'url(#pat-iron)' : 'url(#pat-sulfur)';
    this.g.balPile.innerHTML = `<path d="M-30 0 Q-30 -4 -26 -4 L26 -4 Q30 -4 30 0 Z" fill="#CBD3DC"/><path class="pile" d="${mound(0, -3, 24, 0)}" fill="${fill}" stroke="rgba(0,0,0,.25)"/>`;
    const pile = this.g.balPile.querySelector('.pile')!;
    const obj = { m: 0, h: 0 };
    await gsap.to(obj, { m: mass, h: 16, duration: 1.4, ease: 'power2.out', onUpdate: () => {
      pile.setAttribute('d', mound(0, -3, 24, obj.h));
      this.reading(obj.m.toFixed(1));
    } });
    this.lab.log('reading', { what: which === 'Fe' ? 'feMass' : 'sMass', value: mass });
    await sleep(700);
    // העברה לצלוחית
    const dx = which === 'Fe' ? -26 : 26;
    const p = this.dishContent();
    p.insertAdjacentHTML('beforeend', `<path class="pile-${which}" d="${mound(dx, 14, 30, 0)}" fill="${fill}" stroke="rgba(0,0,0,.25)"/>`);
    const dp = p.querySelector(`.pile-${which}`)!;
    const o2 = { h: 0 };
    gsap.to(this.g.balPile, { opacity: 0, duration: 0.5, onComplete: () => { this.g.balPile.innerHTML = ''; gsap.set(this.g.balPile, { opacity: 1 }); this.reading('0.0'); } });
    await gsap.to(o2, { h: 14, duration: 0.8, ease: 'power1.out', onUpdate: () => dp.setAttribute('d', mound(dx, 14, 30, o2.h)) });
  }

  private async mix() {
    const p = this.dishContent();
    const rod = this.lab.place(`<rect x="-3" y="-120" width="6" height="130" rx="3" fill="url(#lg-glass)" stroke="#55697F" stroke-width="1.2"/>`, DISH.x - 30, DISH.y);
    await gsap.to(rod, { x: 60, duration: 0.35, repeat: 5, yoyo: true, ease: 'sine.inOut' });
    rod.remove();
    p.innerHTML = `<path class="pile-mix" d="${mound(0, 14, 54, 15)}" fill="url(#pat-mix)" stroke="rgba(0,0,0,.25)"/>`;
    this.lens.progress = 0;
  }

  // הערה: GSAP מתייחס ל-x/y של קבוצת SVG כמיקום מוחלט (מחליף את translate)
  private magnetDown(to = MAG_OVER_DISH) {
    return gsap.to(this.g.magnet, { x: to.x, y: to.y, duration: 1.1, ease: 'power2.inOut' });
  }
  private magnetUp() {
    return gsap.to(this.g.magnet, { x: MAG_PARK.x, y: MAG_PARK.y, duration: 0.9, ease: 'power2.inOut' });
  }

  private async magnetOnMixture() {
    await this.magnetDown();
    // שבבי ברזל קופצים אל הקטבים
    const rng = new Rng('filings');
    const fx = this.lab.fx;
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    fx.appendChild(g);
    this.filings = g;
    const tweens: Promise<unknown>[] = [];
    for (let i = 0; i < 46; i++) {
      const sx = DISH.x + rng.float(-40, 40), sy = DISH.y + rng.float(2, 12);
      const pole = i % 2 ? 1 : -1;
      const tx = MAG_OVER_DISH.x + pole * 33 + rng.float(-12, 12), ty = MAG_OVER_DISH.y + rng.float(1, 9);
      const ang = rng.float(0, 180);
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', '-3'); line.setAttribute('x2', '3'); line.setAttribute('y1', '0'); line.setAttribute('y2', '0');
      line.setAttribute('stroke', i % 3 ? '#4E555C' : '#8E979F'); line.setAttribute('stroke-width', '2'); line.setAttribute('stroke-linecap', 'round');
      g.appendChild(line);
      gsap.set(line, { x: sx, y: sy, rotation: ang });
      tweens.push(gsap.to(line, { x: tx, y: ty, rotation: 90, duration: 0.5 + rng.float(0, 0.5), delay: rng.float(0, 0.6), ease: 'power3.in' }).then());
    }
    const pile = this.dishContent().querySelector('.pile-mix');
    gsap.to(pile, { attr: { fill: 'url(#pat-sulfur)' }, duration: 0, delay: 0.9 });
    await Promise.all(tweens);
    this.magnetTests.push({ on: 'mixture', attracted: true, t: Date.now() });
    this.lab.log('observation', { magnet: 'mixture', attracted: true });
    this.lab.toast('המגנט משך את גרגרי הברזל. הגופרית נשארה בצלוחית.');
  }

  private async returnFilings() {
    if (this.filings) {
      await gsap.to(this.filings.children, { x: () => DISH.x + (Math.random() - 0.5) * 70, y: DISH.y + 8, duration: 0.5, stagger: 0.005 });
      this.filings.remove();
      this.filings = null;
    }
    await this.magnetUp();
    const pile = this.dishContent().querySelector('.pile-mix');
    pile?.setAttribute('fill', 'url(#pat-mix)');
  }

  private async heat() {
    const tubeH = TUBE.h, level = 46;
    // העברה למבחנה
    const pile = this.dishContent().querySelector('.pile-mix');
    await gsap.to(pile, { opacity: 0, duration: 0.6 });
    this.dishContent().innerHTML = '';
    const rect = this.tubeContent();
    rect.setAttribute('fill', 'url(#pat-mix)');
    await gsap.fromTo(rect, { attr: { y: tubeH, height: 0 } }, { attr: { y: tubeH - level, height: level + 2 }, duration: 0.8 });
    // הדלקת המבער
    this.flame(true);
    await sleep(1200);
    // לוהט: חזית זוהרת עולה מלמטה, ומאחוריה חומר שחור
    const extra = this.tubeExtra();
    extra.innerHTML = `
      <rect class="fes" x="-20" y="${tubeH}" width="40" height="0" fill="url(#pat-fes)"/>
      <rect class="glow" x="-20" y="${tubeH - 14}" width="40" height="20" fill="#FF7A2A" opacity="0" filter="url(#f-soft)"/>
      <circle class="halo" cx="0" cy="${tubeH - 20}" r="34" fill="url(#rg-glow)" opacity="0"/>`;
    const fes = extra.querySelector('.fes')!, glow = extra.querySelector('.glow')!, halo = extra.querySelector('.halo')!;
    gsap.to([glow, halo], { opacity: 0.95, duration: 0.6 });
    const o = { k: 0 };
    await gsap.to(o, { k: 1, duration: 3.2, ease: 'none', onUpdate: () => {
      const front = tubeH - level * o.k;
      fes.setAttribute('y', String(front + 6)); fes.setAttribute('height', String(tubeH - front));
      glow.setAttribute('y', String(front - 8));
      halo.setAttribute('cy', String(front));
      this.lens.progress = o.k * 1.05;
      this.lens.heat = Math.min(1, o.k * 2);
    } });
    this.flame(false);
    await gsap.to([glow, halo], { opacity: 0, duration: 1.2 });
    // מסירים את שכבות הזוהר (עם מסנן טשטוש): שכבה שקופה עם מסנן מכבידה על הציור
    rect.setAttribute('fill', 'url(#pat-fes)');
    extra.innerHTML = '';
    this.lens.heat = 0; this.lens.progress = 1;
    this.heated = true;
    this.lab.log('observation', { heated: true });
    this.lab.toast('החומר זהר והתחמם גם אחרי שהלהבה כבתה. נוצר חומר שחור.');
  }

  private async cool() {
    const rect = this.tubeContent();
    await sleep(400);
    await gsap.to(rect, { attr: { y: TUBE.h, height: 0 }, duration: 0.7 });
    this.tubeExtra().innerHTML = '';
    this.dishContent().innerHTML = `<path class="pile-fes" d="${lumps(0, 14)}" fill="url(#pat-fes)" stroke="#111" stroke-width=".8" opacity="0"/>`;
    await gsap.to(this.dishContent().querySelector('.pile-fes'), { opacity: 1, duration: 0.6 });
  }

  private async magnetOnCompound() {
    await this.magnetDown();
    await gsap.to(this.g.magnet, { x: '+=6', duration: 0.08, repeat: 7, yoyo: true });
    await sleep(800);
    this.magnetTests.push({ on: 'compound', attracted: false, t: Date.now() });
    this.lab.log('observation', { magnet: 'compound', attracted: false });
    this.lab.toast('המגנט לא משך את החומר השחור.');
    await sleep(900);
    await this.magnetUp();
  }

  private async weighProduct() {
    const pile = this.dishContent().querySelector('.pile-fes');
    if (pile) await gsap.to(pile, { opacity: 0, duration: 0.4 });
    this.g.balPile.innerHTML = `<path d="M-30 0 Q-30 -4 -26 -4 L26 -4 Q30 -4 30 0 Z" fill="#CBD3DC"/><path d="${lumps(0, -3, 0.7)}" fill="url(#pat-fes)" stroke="#111" stroke-width=".8"/>`;
    const o = { m: 0 };
    await gsap.to(o, { m: this.product, duration: 1.4, ease: 'power2.out', onUpdate: () => this.reading(o.m.toFixed(1)) });
    this.lab.log('reading', { what: 'productMass', value: this.product });
  }

  // ------------------------------------------------------------------ קפיצה למצב
  jump(state: string) {
    gsap.globalTimeline.clear();
    const dish = this.dishContent();
    this.g.balPile.innerHTML = '';
    this.reading('0.0');
    this.tubeContent().setAttribute('height', '0');
    this.tubeExtra().innerHTML = '';
    this.flame(false);
    gsap.set(this.g.magnet, { x: MAG_PARK.x, y: MAG_PARK.y });
    this.filings?.remove(); this.filings = null;
    this.lens.progress = 0; this.lens.heat = 0;
    dish.innerHTML = '';
    const piles = `<path class="pile-Fe" d="${mound(-26, 14, 30, 14)}" fill="url(#pat-iron)" stroke="rgba(0,0,0,.25)"/><path class="pile-S" d="${mound(26, 14, 30, 14)}" fill="url(#pat-sulfur)" stroke="rgba(0,0,0,.25)"/>`;
    const mixed = `<path class="pile-mix" d="${mound(0, 14, 54, 15)}" fill="url(#pat-mix)" stroke="rgba(0,0,0,.25)"/>`;
    const product = `<path class="pile-fes" d="${lumps(0, 14)}" fill="url(#pat-fes)" stroke="#111" stroke-width=".8"/>`;
    if (state === 'fe') dish.innerHTML = piles.split('/>')[0] + '/>';
    if (state === 'fe+s') dish.innerHTML = piles;
    if (state === 'mixed' || state === 'mixedTested') dish.innerHTML = mixed;
    if (state === 'heating') {
      const rect = this.tubeContent();
      rect.setAttribute('fill', 'url(#pat-mix)'); rect.setAttribute('y', String(TUBE.h - 46)); rect.setAttribute('height', '48');
      this.flame(true);
      this.tubeExtra().innerHTML = `
        <rect x="-20" y="${TUBE.h - 20}" width="40" height="22" fill="url(#pat-fes)"/>
        <rect x="-20" y="${TUBE.h - 34}" width="40" height="20" fill="#FF7A2A" opacity=".95" filter="url(#f-soft)"/>
        <circle cx="0" cy="${TUBE.h - 28}" r="34" fill="url(#rg-glow)" opacity=".95"/>`;
      this.lens.progress = 0.5; this.lens.heat = 1;
      this.state = 'heating';
      return;
    }
    if (['product', 'productTested', 'weighed', 'weighedAfterTest'].includes(state)) { dish.innerHTML = product; this.heated = true; this.lens.progress = 1; }
    this.state = state;
  }

  lensAnchor() {
    return ['heating', 'heated'].includes(this.state) ? { x: TUBE.x, y: TUBE.y + TUBE.h - 22 } : { x: DISH.x, y: DISH.y + 6 };
  }
  lensScene() { return this.lens; }

  results() {
    return { feMass: this.params.feMass, sMass: this.params.sMass, productMass: this.product, magnetTests: this.magnetTests, heated: this.heated };
  }
}

// ------------------------------------------------------------------ עזר לציור
function mound(cx: number, base: number, halfW: number, h: number) {
  return `M${cx - halfW} ${base} C ${cx - halfW * 0.6} ${base - h * 0.2} ${cx - halfW * 0.45} ${base - h} ${cx} ${base - h} C ${cx + halfW * 0.45} ${base - h} ${cx + halfW * 0.6} ${base - h * 0.2} ${cx + halfW} ${base} Z`;
}
function lumps(cx: number, base: number, s = 1) {
  const p = (x: number, y: number) => `${cx + x * s} ${base + y * s}`;
  return `M${p(-44, 0)} L${p(-38, -9)} L${p(-26, -12)} L${p(-18, -6)} L${p(-8, -16)} L${p(6, -13)} L${p(14, -6)} L${p(26, -14)} L${p(38, -8)} L${p(46, 0)} Z`;
}
function label(x: number, y: number, t: string) {
  return `<text x="${x}" y="${y}" text-anchor="middle" class="lab-label">${t}</text>`;
}
function jar(name: string, fill: string) {
  return `<g>
    <ellipse cx="0" cy="0" rx="30" ry="5" fill="#1C2738" opacity=".12"/>
    <rect x="-24" y="-62" width="48" height="60" rx="8" fill="url(#lg-glass)" stroke="#55697F" stroke-width="1.5"/>
    <rect x="-21" y="-36" width="42" height="32" rx="6" fill="${fill}"/>
    <rect x="-18" y="-72" width="36" height="12" rx="3" fill="#3B4656"/>
    <rect x="-20" y="-56" width="40" height="16" rx="2" fill="#FFFFFF" stroke="#C3CEDB"/>
    <text x="0" y="-44" text-anchor="middle" font-size="11" font-family="Rubik, Arial" fill="#1B2433" font-weight="500">${name}</text>
  </g>`;
}
