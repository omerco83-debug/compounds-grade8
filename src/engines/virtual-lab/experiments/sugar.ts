/**
 * ניסוי: חימום סוכר (פירוק תרכובת בעזרת חום).
 * הסוכר הלבן נמס, מזהיב, משחיר (פחמן), וטיפות מים מופיעות על הדופן הקרה של המבחנה.
 * בדיקה: נייר קובלט כלורי כחול הופך לוורוד במגע עם מים.
 * params: sugarMass, carbonMass (גרם, אישי). השארית השחורה קלה מהסוכר, כי המים יצאו כאדים.
 */
import gsap from 'gsap';
import { Experiment, sleep, SVGNS, type LabAction } from '../VirtualLab';
import { testTube, bunsenBurner, digitalBalance, clampStand } from '../equipment';
import { SugarScene } from '../lensScenes';

const TUBE = { x: 700, y: 150, h: 190 };
const BAL = { x: 170, y: 520 };
const PAPER = { x: 420, y: 520 };
const LEVEL = 40;

export class SugarExperiment extends Experiment {
  readonly id = 'sugar';
  readonly title = 'חימום סוכר';
  private lens = new SugarScene('sugar');
  private g: Record<string, SVGGElement> = {};
  heated = false;
  paperTested = false;
  weighedResidue = false;

  build() {
    const L = this.lab;
    this.g.balance = L.place(digitalBalance('0.0'), BAL.x, BAL.y);
    this.g.balPile = L.place('', BAL.x, BAL.y - 58);
    this.g.stand = L.place(clampStand(-382, 92), 610, 520);
    this.g.burner = L.place(bunsenBurner(false), TUBE.x, 520);
    this.g.tube = L.place(testTube('sugar-tube', { h: TUBE.h }), TUBE.x, TUBE.y);
    L.place(`<rect x="-26" y="-8" width="52" height="16" rx="3" fill="url(#lg-metal-dark)"/>`, TUBE.x, 138);
    this.g.steam = L.place('', 0, 0);
    // נייר קובלט כלורי במחזיק
    this.g.paper = L.place(`
      <rect x="-26" y="-4" width="52" height="8" rx="2" fill="url(#lg-metal-dark)"/>
      <rect x="-3" y="-100" width="6" height="96" fill="url(#lg-metal)"/>
      <g class="paper-strip"><rect x="-7" y="-160" width="14" height="62" rx="2" fill="#3F74C9" stroke="#2C5394" stroke-width="1"/></g>`, PAPER.x, PAPER.y);
    L.place(`
      <text x="${BAL.x}" y="556" text-anchor="middle" class="lab-label">מאזניים</text>
      <text x="${TUBE.x}" y="556" text-anchor="middle" class="lab-label">מבער</text>
      <text x="${PAPER.x}" y="556" text-anchor="middle" class="lab-label">נייר קובלט כלורי</text>`, 0, 0);
    // צנצנת סוכר
    L.place(`<g>
      <ellipse cx="0" cy="0" rx="30" ry="5" fill="#1C2738" opacity=".12"/>
      <rect x="-24" y="-62" width="48" height="60" rx="8" fill="url(#lg-glass)" stroke="#55697F" stroke-width="1.5"/>
      <rect x="-21" y="-36" width="42" height="32" rx="6" fill="url(#pat-sugar)"/>
      <rect x="-18" y="-72" width="36" height="12" rx="3" fill="#3B4656"/>
      <rect x="-20" y="-56" width="40" height="16" rx="2" fill="#FFFFFF" stroke="#C3CEDB"/>
      <text x="0" y="-44" text-anchor="middle" font-size="11" font-family="Rubik, Arial" fill="#1B2433" font-weight="500">סוכר</text>
    </g>`, 300, 520);
  }

  private reading(v: string) { (this.g.balance.querySelector('.scale-reading') as SVGTextElement).textContent = v; }
  private flame(on: boolean) { (this.g.burner.querySelector('.flame') as SVGGElement).style.display = on ? 'inline' : 'none'; }
  private tubeContent() { return this.g.tube.querySelector('.tube-content') as SVGRectElement; }
  private tubeExtra() { return this.g.tube.querySelector('.tube-extra') as SVGGElement; }

  actions(): LabAction[] {
    switch (this.state) {
      case 'start': return [{ id: 'weighSugar', label: 'שקול סוכר והכנס למבחנה', icon: 'flask', primary: true }];
      case 'weighed': return [{ id: 'heat', label: 'חמם את המבחנה', icon: 'flame', primary: true }];
      case 'heated': {
        const a: LabAction[] = [];
        if (!this.paperTested) a.push({ id: 'testDroplets', label: 'בדוק את הטיפות בנייר קובלט', icon: 'magnifier', primary: true });
        if (!this.weighedResidue) a.push({ id: 'weighResidue', label: 'שקול את השארית השחורה', icon: 'flask', primary: this.paperTested });
        return a;
      }
      default: return [];
    }
  }

  async run(id: string) {
    if (id === 'weighSugar') { await this.weighSugar(); this.state = 'weighed'; }
    if (id === 'heat') { await this.heat(); this.state = 'heated'; }
    if (id === 'testDroplets') await this.testDroplets();
    if (id === 'weighResidue') await this.weighResidue();
    if (this.state === 'heated' && this.paperTested && this.weighedResidue) this.state = 'done';
  }

  private async weighSugar() {
    this.g.balPile.innerHTML = `<path d="M-30 0 Q-30 -4 -26 -4 L26 -4 Q30 -4 30 0 Z" fill="#CBD3DC"/><path class="pile" d="${mound(0, -3, 24, 0)}" fill="url(#pat-sugar)" stroke="#C9C4B8"/>`;
    const pile = this.g.balPile.querySelector('.pile')!;
    const o = { m: 0, h: 0 };
    await gsap.to(o, { m: this.params.sugarMass, h: 16, duration: 1.4, ease: 'power2.out', onUpdate: () => {
      pile.setAttribute('d', mound(0, -3, 24, o.h));
      this.reading(o.m.toFixed(1));
    } });
    this.lab.log('reading', { what: 'sugarMass', value: this.params.sugarMass });
    await sleep(600);
    gsap.to(this.g.balPile, { opacity: 0, duration: 0.5, onComplete: () => { this.g.balPile.innerHTML = ''; gsap.set(this.g.balPile, { opacity: 1 }); this.reading('0.0'); } });
    const rect = this.tubeContent();
    rect.setAttribute('fill', 'url(#pat-sugar)');
    await gsap.fromTo(rect, { attr: { y: TUBE.h, height: 0 } }, { attr: { y: TUBE.h - LEVEL, height: LEVEL + 2 }, duration: 0.8 });
  }

  private async heat() {
    const extra = this.tubeExtra();
    extra.innerHTML = `
      <rect class="melt" x="-20" y="${TUBE.h - LEVEL}" width="40" height="${LEVEL + 4}" fill="#F3F1EC" opacity="0"/>
      <g class="melt-bubbles"></g>
      <g class="droplets">${droplets()}</g>
      <rect class="fog" x="-20" y="0" width="40" height="${TUBE.h - LEVEL}" fill="#FFFFFF" opacity="0"/>`;
    const melt = extra.querySelector('.melt')!;
    const drops = Array.from(extra.querySelectorAll('.droplets circle'));
    const fog = extra.querySelector('.fog')!;
    gsap.set(drops, { opacity: 0, scale: 0.2, transformOrigin: '50% 50%' });
    this.flame(true);
    await sleep(900);
    const o = { k: 0 };
    const steamT = gsap.to({}, { duration: 0.3, repeat: -1, onRepeat: () => { if (o.k > 0.25 && o.k < 0.95) this.steamPuff(); } });
    const bubT = gsap.to({}, { duration: 0.12, repeat: -1, onRepeat: () => { if (o.k > 0.15 && o.k < 0.9) this.meltBubble(o.k); } });
    const tl = gsap.timeline();
    tl.to(melt, { opacity: 1, duration: 0.6 }, 0)
      .to(melt, { attr: { fill: '#E7C27A' }, duration: 1.4 }, 0.6)       // נמס ומזהיב
      .to(melt, { attr: { fill: '#8A5420' }, duration: 1.6 }, 2.0)        // מחום
      .to(melt, { attr: { fill: '#231E1B', y: TUBE.h - LEVEL - 18, height: LEVEL + 22 }, duration: 1.8 }, 3.6) // משחיר ותופח
      .to(fog, { opacity: 0.35, duration: 1.2 }, 1.6)
      .to(fog, { opacity: 0, duration: 1.5 }, 4.8)
      .to(drops, { opacity: 1, scale: 1, duration: 0.5, stagger: 0.18 }, 2.2);
    await gsap.to(o, { k: 1, duration: 6.2, ease: 'none', onUpdate: () => { this.lens.progress = o.k; this.lens.heat = Math.min(1, o.k * 3); } });
    await tl;
    steamT.kill(); bubT.kill();
    this.flame(false);
    this.lens.heat = 0; this.lens.progress = 1;
    const rect = this.tubeContent();
    rect.setAttribute('fill', 'url(#pat-carbon)');
    rect.setAttribute('y', String(TUBE.h - LEVEL - 18)); rect.setAttribute('height', String(LEVEL + 22));
    gsap.to(melt, { opacity: 0, duration: 0.4 });
    this.heated = true;
    this.lab.log('observation', { color: 'black', droplets: true });
    this.lab.toast('הסוכר השחיר, ועל הדופן העליונה הקרה הופיעו טיפות.');
  }

  private meltBubble(k: number) {
    const layer = this.tubeExtra().querySelector('.melt-bubbles')!;
    const c = document.createElementNS(SVGNS, 'circle');
    const top = TUBE.h - LEVEL - 18 * k;
    c.setAttribute('cx', String((Math.random() - 0.5) * 28));
    c.setAttribute('cy', String(TUBE.h - 6 - Math.random() * 10));
    c.setAttribute('r', String(1.5 + Math.random() * 2));
    c.setAttribute('fill', 'rgba(255,255,255,.55)');
    layer.appendChild(c);
    gsap.to(c, { attr: { cy: top + 2 }, duration: 0.6, ease: 'power1.in', onComplete: () => c.remove() });
  }

  private steamPuff() {
    const c = document.createElementNS(SVGNS, 'circle');
    c.setAttribute('r', '6');
    c.setAttribute('fill', '#FFFFFF');
    c.setAttribute('opacity', '.7');
    this.g.steam.appendChild(c);
    gsap.set(c, { x: TUBE.x + (Math.random() - 0.5) * 10, y: TUBE.y - 4 });
    gsap.to(c, { x: `+=${(Math.random() - 0.5) * 50}`, y: TUBE.y - 110 - Math.random() * 40, scale: 3.2, opacity: 0, duration: 1.8, ease: 'power1.out', onComplete: () => c.remove() });
  }

  private async testDroplets() {
    const strip = this.g.paper.querySelector('.paper-strip') as SVGGElement;
    const paperRect = strip.querySelector('rect')!;
    // הנייר עולה ממחזיק ונכנס לפתח המבחנה, עד הטיפות
    const dx = TUBE.x - PAPER.x, dy = TUBE.y + 40 - (PAPER.y - 160);
    await gsap.to(strip, { x: dx * 0.5, y: -60, duration: 0.6, ease: 'power2.out' });
    await gsap.to(strip, { x: dx, y: dy - 60, duration: 0.7, ease: 'power2.inOut' });
    await gsap.to(strip, { y: dy, duration: 0.6, ease: 'power1.inOut' });
    await gsap.to(paperRect, { attr: { fill: '#E88FB4', stroke: '#B9567F' }, duration: 0.9 });
    this.paperTested = true;
    this.lab.log('observation', { test: 'cobalt', result: 'pink' });
    this.lab.toast('הנייר הכחול הפך לוורוד: הטיפות הן מים.');
    await sleep(1200);
    await gsap.to(strip, { y: dy - 60, duration: 0.5 });
    await gsap.to(strip, { x: 0, y: 0, duration: 0.9, ease: 'power2.inOut' });
  }

  private async weighResidue() {
    const rect = this.tubeContent();
    await gsap.to(rect, { attr: { y: TUBE.h, height: 0 }, duration: 0.7 });
    this.g.balPile.innerHTML = `<path d="M-30 0 Q-30 -4 -26 -4 L26 -4 Q30 -4 30 0 Z" fill="#CBD3DC"/><path d="${lumps(0, -3, 0.6)}" fill="url(#pat-carbon)" stroke="#111" stroke-width=".8"/>`;
    const o = { m: 0 };
    await gsap.to(o, { m: this.params.carbonMass, duration: 1.3, ease: 'power2.out', onUpdate: () => this.reading(o.m.toFixed(1)) });
    this.weighedResidue = true;
    this.lab.log('reading', { what: 'carbonMass', value: this.params.carbonMass });
  }

  jump(state: string) {
    gsap.killTweensOf(this.g.paper.querySelector('.paper-strip'));
    this.g.steam.innerHTML = '';
    this.flame(false);
    this.g.balPile.innerHTML = '';
    this.reading('0.0');
    const rect = this.tubeContent();
    rect.setAttribute('height', '0');
    this.tubeExtra().innerHTML = '';
    const strip = this.g.paper.querySelector('.paper-strip') as SVGGElement;
    gsap.set(strip, { x: 0, y: 0 });
    strip.querySelector('rect')!.setAttribute('fill', '#3F74C9');
    this.lens.progress = 0; this.lens.heat = 0;
    const sugarIn = () => { rect.setAttribute('fill', 'url(#pat-sugar)'); rect.setAttribute('y', String(TUBE.h - LEVEL)); rect.setAttribute('height', String(LEVEL + 2)); };
    const carbonIn = () => {
      rect.setAttribute('fill', 'url(#pat-carbon)'); rect.setAttribute('y', String(TUBE.h - LEVEL - 18)); rect.setAttribute('height', String(LEVEL + 22));
      this.tubeExtra().innerHTML = `<g class="droplets">${droplets()}</g>`;
    };
    if (state === 'weighed') sugarIn();
    if (state === 'heating') {
      rect.setAttribute('fill', '#8A5420'); rect.setAttribute('y', String(TUBE.h - LEVEL - 6)); rect.setAttribute('height', String(LEVEL + 10));
      this.tubeExtra().innerHTML = `<g class="droplets">${droplets()}</g><rect x="-20" y="0" width="40" height="${TUBE.h - LEVEL}" fill="#FFFFFF" opacity=".3"/>`;
      this.flame(true);
      for (let i = 0; i < 4; i++) {
        const c = document.createElementNS(SVGNS, 'circle');
        c.setAttribute('r', String(8 + i * 5)); c.setAttribute('fill', '#FFFFFF'); c.setAttribute('opacity', String(0.6 - i * 0.12));
        c.setAttribute('cx', String(TUBE.x + (i % 2 ? 10 : -8))); c.setAttribute('cy', String(TUBE.y - 14 - i * 28));
        this.g.steam.appendChild(c);
      }
      this.lens.progress = 0.5; this.lens.heat = 1;
    }
    if (state === 'heated' || state === 'done') { carbonIn(); this.heated = true; this.lens.progress = 1; }
    if (state === 'done') {
      this.paperTested = true; this.weighedResidue = true;
      strip.querySelector('rect')!.setAttribute('fill', '#E88FB4');
      rect.setAttribute('height', '0');
      this.g.balPile.innerHTML = `<path d="M-30 0 Q-30 -4 -26 -4 L26 -4 Q30 -4 30 0 Z" fill="#CBD3DC"/><path d="${lumps(0, -3, 0.6)}" fill="url(#pat-carbon)" stroke="#111" stroke-width=".8"/>`;
      this.reading(this.params.carbonMass.toFixed(1));
    }
    this.state = state;
  }

  lensAnchor() { return { x: TUBE.x, y: TUBE.y + TUBE.h - 30 }; }
  lensScene() { return this.lens; }

  results() {
    return { sugarMass: this.params.sugarMass, carbonMass: this.params.carbonMass, heated: this.heated, paperTested: this.paperTested, weighedResidue: this.weighedResidue };
  }
}

/** טיפות מים על הדופן העליונה (קואורדינטות מקומיות של המבחנה) */
function droplets() {
  const pts = [[-15, 30, 2.6], [14, 44, 2.2], [-14, 62, 3], [15, 74, 2.4], [-15, 92, 2], [13, 22, 1.8], [-13, 48, 1.6], [14, 98, 2.6]];
  return pts.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#BFE0F5" stroke="#6FA6CF" stroke-width=".8"/>`).join('');
}

function mound(cx: number, base: number, halfW: number, h: number) {
  return `M${cx - halfW} ${base} C ${cx - halfW * 0.6} ${base - h * 0.2} ${cx - halfW * 0.45} ${base - h} ${cx} ${base - h} C ${cx + halfW * 0.45} ${base - h} ${cx + halfW * 0.6} ${base - h * 0.2} ${cx + halfW} ${base} Z`;
}
function lumps(cx: number, base: number, s = 1) {
  const p = (x: number, y: number) => `${cx + x * s} ${base + y * s}`;
  return `M${p(-44, 0)} L${p(-38, -9)} L${p(-26, -12)} L${p(-18, -6)} L${p(-8, -16)} L${p(6, -13)} L${p(14, -6)} L${p(26, -14)} L${p(38, -8)} L${p(46, 0)} Z`;
}
