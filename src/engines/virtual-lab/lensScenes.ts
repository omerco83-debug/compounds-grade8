/**
 * סצנות לזכוכית המגדלת. כל סצנה מסונכרנת עם מצב הניסוי דרך שדות ציבוריים (progress / running).
 * עיקרון: אטומים לא משנים זהות ולא נעלמים. הם רק זזים ומסתדרים מחדש.
 */
import type { LensScene, SpriteCache } from './ParticleLens';
import { moleculeAtoms } from '../../ui/particles';
import { Rng } from '../../core/random';
import { formulaHTML } from '../../chem/formula';

const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

// ======================================================================= ברזל + גופרית
interface LatticeAtom { el: 'Fe' | 'S'; sx: number; sy: number; ex: number; ey: number; th: number; ph: number }

/** לפני החימום (גרגרים נפרדים) ← תרכובת (סידור מתחלף). progress: 0..1, heat: 0..1 */
export class IronSulfurScene implements LensScene {
  progress = 0;
  heat = 0;
  private atoms: LatticeAtom[] = [];
  private t = 0;

  constructor(seed = 'fes', size = 380) {
    const rng = new Rng(seed);
    const step = 23, c = size / 2, R = size / 2 - 18;
    const sites: { x: number; y: number; i: number; j: number }[] = [];
    for (let i = -10; i <= 10; i++) for (let j = -10; j <= 10; j++) {
      const x = c + i * step, y = c + j * step;
      if (Math.hypot(x - c, y - c) < R) sites.push({ x, y, i, j });
    }
    if (sites.length % 2) sites.pop();
    // גרגרים: נקודות זרע של ברזל ושל גופרית; כל אתר שייך לזרע הקרוב
    const seeds = Array.from({ length: 8 }, (_, k) => ({ x: rng.float(30, size - 30), y: rng.float(30, size - 30), fe: k % 2 === 0 }));
    const score = (s: { x: number; y: number }) => {
      const dFe = Math.min(...seeds.filter((q) => q.fe).map((q) => Math.hypot(q.x - s.x, q.y - s.y)));
      const dS = Math.min(...seeds.filter((q) => !q.fe).map((q) => Math.hypot(q.x - s.x, q.y - s.y)));
      return dFe - dS;
    };
    const sorted = [...sites].sort((a, b) => score(a) - score(b));
    const half = sites.length / 2;
    const feStart = sorted.slice(0, half), sStart = sorted.slice(half);
    // יעד: סידור מתחלף. מספר אטומי הברזל שווה למספר אטומי הגופרית (יחס 1:1)
    const parityA = sites.filter((s) => ((s.i + s.j) & 1) === 0);
    const parityB = sites.filter((s) => ((s.i + s.j) & 1) === 1);
    while (parityA.length > half) parityB.push(parityA.pop()!);
    while (parityB.length > half) parityA.push(parityB.pop()!);
    const assign = (from: typeof sites, to: typeof sites, elx: 'Fe' | 'S') => {
      const free = [...to];
      for (const a of from) {
        let bi = 0, bd = Infinity;
        free.forEach((b, k) => { const d = Math.hypot(a.x - b.x, a.y - b.y); if (d < bd) { bd = d; bi = k; } });
        const b = free.splice(bi, 1)[0];
        this.atoms.push({ el: elx, sx: a.x, sy: a.y, ex: b.x, ey: b.y, th: (1 - a.y / size) * 0.6 + rng.float(0, 0.15), ph: rng.float(0, 6.28) });
      }
    };
    assign(feStart, parityA, 'Fe');
    assign(sStart, parityB, 'S');
  }

  update(dt: number) { this.t += dt; }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, sp: SpriteCache) {
    if (this.heat > 0.02) {
      const g = ctx.createRadialGradient(w / 2, h, 10, w / 2, h, h);
      g.addColorStop(0, `rgba(255,140,40,${0.35 * this.heat})`);
      g.addColorStop(1, 'rgba(255,140,40,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
    const amp = 0.6 + this.heat * 2.2;
    const list = this.atoms.map((a) => {
      const k = ease((this.progress - a.th) / 0.25);
      return { a, x: a.sx + (a.ex - a.sx) * k + Math.sin(this.t * 9 + a.ph) * amp, y: a.sy + (a.ey - a.sy) * k + Math.cos(this.t * 8 + a.ph) * amp };
    });
    for (const p of list) sp.draw(ctx, p.a.el, p.x, p.y, p.a.el === 'Fe' ? 11 : 10.5);
  }

  caption() {
    if (this.progress < 0.02) return '<b>לפני החימום:</b> גרגרים של ברזל וגרגרים של גופרית, לא קשורים זה לזה. כל יסוד נשאר בנפרד.';
    if (this.progress > 0.98) return `<b>תרכובת: ברזל גופרי (${formulaHTML('FeS')})</b>. אטומי ברזל וגופרית מסודרים לסירוגין. אותם אטומים, בסידור חדש.`;
    return 'החימום נותן אנרגיה. האטומים מתחילים להסתדר מחדש, מלמטה למעלה.';
  }
}

// ======================================================================= שריפת מגנזיום
interface MoveAtom { el: string; sx: number; sy: number; ex: number; ey: number; th: number; ph: number; pair?: number }

/** סרט מגנזיום + חמצן מהאוויר ← תחמוצת מגנזיום (סידור מתחלף). progress: 0..1, bright: 0..1 */
export class MagnesiumScene implements LensScene {
  progress = 0;
  bright = 0;
  private atoms: MoveAtom[] = [];
  private pairs: { x: number; y: number; rot: number; th: number }[] = [];
  private t = 0;

  constructor(seed = 'mg', size = 380) {
    const rng = new Rng(seed);
    const step = 22, cols = 12, rows = 6;
    const x0 = size / 2 - ((cols - 1) * step) / 2, y0 = 196;
    const even: { x: number; y: number }[] = [], odd: { x: number; y: number }[] = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) ((r + c) % 2 ? odd : even).push({ x: x0 + c * step, y: y0 + r * step });
    // לפני: מגנזיום כגוש צפוף (מתכת), באמצע התחתית
    const mStep = 21, mCols = 9, mRows = Math.ceil(even.length / mCols);
    const mx0 = size / 2 - ((mCols - 1) * mStep) / 2, my0 = 214;
    even.forEach((e, i) => {
      const sx = mx0 + (i % mCols) * mStep, sy = my0 + Math.floor(i / mCols) * mStep;
      this.atoms.push({ el: 'Mg', sx, sy, ex: e.x, ey: e.y, th: 0.05 + (sy - my0) / (mRows * mStep) * 0.15 + rng.float(0, 0.15), ph: rng.float(0, 6.28) });
    });
    // מולקולות חמצן באוויר, למעלה; כל אחת נפרדת לשני אטומים שמתיישבים בין אטומי המגנזיום
    const freeOdd = [...odd];
    for (let i = 0; i < odd.length / 2; i++) {
      const x = rng.float(60, size - 60), y = rng.float(70, 160), rot = rng.float(0, 3.14);
      const th = rng.float(0.05, 0.7);
      this.pairs.push({ x, y, rot, th });
      for (const sgn of [-1, 1]) {
        const ax = x + Math.cos(rot) * 9 * sgn, ay = y + Math.sin(rot) * 9 * sgn;
        let bi = 0, bd = Infinity;
        freeOdd.forEach((o, k) => { const d = Math.hypot(o.x - ax, o.y - ay); if (d < bd) { bd = d; bi = k; } });
        const tgt = freeOdd.splice(bi, 1)[0];
        this.atoms.push({ el: 'O', sx: ax, sy: ay, ex: tgt.x, ey: tgt.y, th, ph: rng.float(0, 6.28), pair: i });
      }
    }
  }

  update(dt: number) { this.t += dt; }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, sp: SpriteCache) {
    const drift = (ph: number, amp: number) => ({ x: Math.sin(this.t * 1.3 + ph) * amp, y: Math.cos(this.t * 1.1 + ph) * amp });
    for (const a of this.atoms) {
      const k = ease((this.progress - a.th) / 0.28);
      const free = a.el === 'O' ? drift(a.ph * 0.5 + (a.pair ?? 0), 10 * (1 - k)) : { x: 0, y: 0 };
      const jig = Math.sin(this.t * 10 + a.ph) * (0.5 + this.bright * 1.5);
      const x = a.sx + (a.ex - a.sx) * k + free.x + jig, y = a.sy + (a.ey - a.sy) * k + free.y;
      sp.draw(ctx, a.el, x, y, a.el === 'Mg' ? 10.5 : 9.5);
      // הבזק כשמולקולת חמצן נפרדת
      const since = this.progress - a.th;
      if (a.el === 'O' && since > 0 && since < 0.06) {
        const q = since / 0.06;
        ctx.fillStyle = `rgba(255,230,140,${0.5 * (1 - q)})`;
        ctx.beginPath(); ctx.arc(x, y, 10 + 20 * q, 0, 6.29); ctx.fill();
      }
    }
    if (this.bright > 0.02) {
      const g = ctx.createRadialGradient(w / 2, h * 0.6, 10, w / 2, h * 0.6, w * 0.7);
      g.addColorStop(0, `rgba(255,255,255,${0.35 * this.bright})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
  }

  caption() {
    if (this.progress < 0.02) return `<b>לפני:</b> אטומי מגנזיום צפופים בסרט המתכת. מעליו, באוויר, מולקולות חמצן ${formulaHTML('O2')}.`;
    if (this.progress > 0.98) return `<b>תחמוצת מגנזיום (${formulaHTML('MgO')})</b>: אטומי מגנזיום וחמצן לסירוגין. אטומי החמצן הגיעו מהאוויר, ולכן האבקה כבדה יותר מהסרט.`;
    return 'הקשרים במולקולות החמצן נשברים. אטומי החמצן מתחברים לאטומי המגנזיום.';
  }
}

// ======================================================================= חימום סוכר
interface SugarAtom { el: string; sx: number; sy: number; mx: number; my: number; ex: number; ey: number; th: number; ph: number; water: boolean; rise: number }

/**
 * חלקיקי סוכר (באיור מפושט: כל חלקיק מכיל 2 אטומי C, 2 אטומי O ו-4 אטומי H)
 * ← פחמן (נשאר למטה) + מולקולות מים (עולות כאדים). progress: 0..1, heat: 0..1
 */
export class SugarScene implements LensScene {
  progress = 0;
  heat = 0;
  private atoms: SugarAtom[] = [];
  private t = 0;

  constructor(seed = 'sugar', size = 380) {
    const rng = new Rng(seed);
    const local: [string, number, number][] = [['C', -10, 0], ['C', 10, 0], ['O', -24, -14], ['O', 24, 14], ['H', -34, -24], ['H', -12, -18], ['H', 34, 24], ['H', 12, 18]];
    const centers: { x: number; y: number }[] = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) centers.push({ x: 95 + c * 95 + (r % 2) * 22 - 11, y: 200 + r * 52 });
    let carbonIdx = 0;
    centers.forEach((cn, i) => {
      const rot = rng.float(-0.6, 0.6), cs = Math.cos(rot), sn = Math.sin(rot);
      const th = 0.06 + rng.float(0, 0.5);
      // שתי מולקולות מים לכל חלקיק: O + 2H
      const waters = [0, 1].map((k) => {
        const wx = cn.x + (k ? 26 : -26) + rng.float(-6, 6), wy = cn.y - 30 + rng.float(-6, 6);
        return moleculeAtoms('H2O', wx, wy, rng.float(0, 6.28));
      });
      const used = [0, 0];
      local.forEach(([el, lx, ly]) => {
        const sx = cn.x + lx * cs - ly * sn, sy = cn.y + lx * sn + ly * cs;
        if (el === 'C') {
          const col = carbonIdx % 9, row = Math.floor(carbonIdx / 9);
          carbonIdx++;
          const ex = 190 - 4 * 23 + col * 23 + (row % 2) * 11, ey = 300 + row * 21;
          this.atoms.push({ el, sx, sy, mx: ex, my: ey, ex, ey, th, ph: rng.float(0, 6.28), water: false, rise: 0 });
        } else {
          const k = ly < 0 ? 0 : 1;
          const w = waters[k];
          const slot = el === 'O' ? w.find((a) => a.symbol === 'O')! : w.filter((a) => a.symbol === 'H')[used[k]++];
          this.atoms.push({ el, sx, sy, mx: slot.x, my: slot.y, ex: slot.x + rng.float(-30, 30), ey: slot.y, th, ph: rng.float(0, 6.28), water: true, rise: 120 + i * 6 + rng.float(0, 30) });
        }
      });
    });
  }

  update(dt: number) { this.t += dt; }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, sp: SpriteCache) {
    if (this.heat > 0.02) {
      const g = ctx.createRadialGradient(w / 2, h, 10, w / 2, h, h);
      g.addColorStop(0, `rgba(255,140,40,${0.3 * this.heat})`);
      g.addColorStop(1, 'rgba(255,140,40,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
    const amp = 0.6 + this.heat * 2;
    for (const a of this.atoms) {
      const k1 = ease((this.progress - a.th) / 0.22);
      const k2 = a.water ? ease((this.progress - a.th - 0.2) / 0.35) : 0;
      const x = a.sx + (a.mx - a.sx) * k1 + (a.ex - a.mx) * k2 + Math.sin(this.t * 9 + a.ph) * amp;
      const y = a.sy + (a.my - a.sy) * k1 - a.rise * k2 + Math.cos(this.t * 8 + a.ph) * amp;
      sp.draw(ctx, a.el, x, y, a.el === 'H' ? 8.5 : a.el === 'C' ? 11 : 10.5);
    }
  }

  caption() {
    if (this.progress < 0.02) return 'חלקיקי סוכר: כל חלקיק בנוי מאטומי פחמן, מימן וחמצן. <span class="lens-count">(איור מפושט: חלקיק סוכר אמיתי גדול הרבה יותר.)</span>';
    if (this.progress > 0.98) return `<b>אחרי:</b> אטומי פחמן (השארית השחורה) נשארו למטה. מולקולות מים ${formulaHTML('H2O')} עלו למעלה כאדים, והתעבו לטיפות על הדופן הקרה.`;
    return 'החום נותן אנרגיה. קשרים בחלקיקי הסוכר נשברים, והאטומים מסתדרים מחדש.';
  }
}

// ======================================================================= אלקטרוליזה
interface Mol { id: string; x: number; y: number; vx: number; vy: number; rot: number; vr: number; life?: number }
interface Transit { el: string; x: number; y: number; fx: number; fy: number; tx: number; ty: number; t: number }
interface Flash { x: number; y: number; t: number }

/** מים ← מימן (בקוטב השלילי) + חמצן (בקוטב החיובי) */
export class ElectrolysisScene implements LensScene {
  running = false;
  h2Made = 0;
  o2Made = 0;
  private water: Mol[] = [];
  private gas: Mol[] = [];
  private transit: Transit[] = [];
  private flashes: Flash[] = [];
  private pending: { at: number; h: number; o: number }[] = [];
  private timer = 0;
  private rng: Rng;
  private readonly surface = 120;
  private readonly negX = 95;
  private readonly posX = 285;

  constructor(seed = 'el', private size = 380) {
    this.rng = new Rng(seed);
    for (let i = 0; i < 26; i++) this.water.push(this.newWater(true));
  }

  private newWater(anywhere: boolean): Mol {
    const r = this.rng;
    return { id: 'H2O', x: r.float(30, this.size - 30), y: anywhere ? r.float(this.surface + 30, this.size - 25) : this.size - 20,
      vx: r.float(-20, 20), vy: r.float(-20, 20), rot: r.float(0, 6.28), vr: r.float(-1, 1) };
  }

  update(dt: number, w: number, h: number) {
    const r = this.rng;
    for (const m of this.water) {
      m.vx += r.float(-60, 60) * dt; m.vy += r.float(-60, 60) * dt;
      m.vx *= 0.98; m.vy *= 0.98;
      m.x += m.vx * dt; m.y += m.vy * dt; m.rot += m.vr * dt;
      if (m.x < 28 || m.x > w - 28) m.vx *= -1;
      if (m.y < this.surface + 22 || m.y > h - 22) m.vy *= -1;
      m.x = Math.max(28, Math.min(w - 28, m.x)); m.y = Math.max(this.surface + 22, Math.min(h - 22, m.y));
    }
    for (const g of this.gas) {
      g.y += g.vy * dt; g.x += Math.sin((g.life ?? 0) * 3) * 10 * dt; g.rot += g.vr * dt;
      g.life = (g.life ?? 0) + dt;
    }
    this.gas = this.gas.filter((g) => g.y > -20);

    if (this.running) {
      this.timer += dt;
      if (this.timer > 1.3 && this.water.length >= 2) {
        this.timer = 0;
        this.splitTwoWaters();
      }
    }
    for (const t of this.transit) t.t = Math.min(1, t.t + dt / 0.9);
    const now = performance.now();
    for (const p of this.pending.filter((p) => p.at <= now)) {
      for (let k = 0; k < p.h; k++) { this.gas.push({ id: 'H2', x: this.negX + (k - 0.5) * 26, y: this.surface + 40, vx: 0, vy: -38 - k * 6, rot: r.float(0, 6), vr: r.float(-1, 1) }); this.h2Made++; }
      for (let k = 0; k < p.o; k++) { this.gas.push({ id: 'O2', x: this.posX, y: this.surface + 40, vx: 0, vy: -32, rot: r.float(0, 6), vr: r.float(-1, 1) }); this.o2Made++; }
    }
    this.pending = this.pending.filter((p) => p.at > now);
    this.transit = this.transit.filter((t) => t.t < 1);
    for (const f of this.flashes) f.t += dt;
    this.flashes = this.flashes.filter((f) => f.t < 0.6);
    while (this.water.length < 22) this.water.push(this.newWater(false));
  }

  /** שתי מולקולות מים מתפרקות: 4 אטומי H הולכים לקוטב השלילי, 2 אטומי O לקוטב החיובי */
  private splitTwoWaters() {
    const c = this.size / 2;
    this.water.sort((a, b) => Math.hypot(a.x - c, a.y - c - 40) - Math.hypot(b.x - c, b.y - c - 40));
    const picked = this.water.splice(0, 2);
    for (const m of picked) {
      this.flashes.push({ x: m.x, y: m.y, t: 0 });
      moleculeAtoms('H2O', m.x, m.y, m.rot).forEach((a) => {
        const toNeg = a.symbol === 'H';
        this.transit.push({ el: a.symbol, x: a.x, y: a.y, fx: a.x, fy: a.y,
          tx: (toNeg ? this.negX : this.posX) + this.rng.float(-14, 14), ty: this.surface + 50 + this.rng.float(-8, 8), t: 0 });
      });
    }
    this.pending.push({ at: performance.now() + 900, h: 2, o: 1 });
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, sp: SpriteCache) {
    // נוזל
    ctx.fillStyle = 'rgba(143,195,232,.28)';
    ctx.fillRect(0, this.surface, w, h - this.surface);
    ctx.strokeStyle = 'rgba(80,140,200,.5)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, this.surface); ctx.lineTo(w, this.surface); ctx.stroke();
    // אלקטרודות
    for (const [x, plus] of [[this.negX, false], [this.posX, true]] as const) {
      ctx.fillStyle = '#4A5360';
      ctx.fillRect(x - 7, this.surface + 70, 14, h - this.surface - 70);
      // סימן הקוטב מצויר כצורה (לא כטקסט), בעיגול צבעוני
      ctx.fillStyle = plus ? '#C0442A' : '#1C2738';
      ctx.beginPath(); ctx.arc(x, h - 26, 13, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillRect(x - 7, h - 27.5, 14, 3);
      if (plus) ctx.fillRect(x - 1.5, h - 33, 3, 14);
    }
    for (const m of this.water) for (const a of moleculeAtoms('H2O', m.x, m.y, m.rot)) sp.draw(ctx, a.symbol, a.x, a.y, a.r);
    for (const g of this.gas) for (const a of moleculeAtoms(g.id, g.x, g.y, g.rot)) sp.draw(ctx, a.symbol, a.x, a.y, a.r);
    for (const t of this.transit) {
      const k = ease(t.t);
      sp.draw(ctx, t.el, t.fx + (t.tx - t.fx) * k, t.fy + (t.ty - t.fy) * k, t.el === 'H' ? 10.8 : 13.7);
    }
    for (const f of this.flashes) {
      const a = 1 - f.t / 0.6;
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, 30 + f.t * 40);
      g.addColorStop(0, `rgba(255,230,140,${0.9 * a})`); g.addColorStop(1, 'rgba(255,200,60,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, 30 + f.t * 40, 0, 6.29); ctx.fill();
    }
  }

  caption() {
    return `קשרים במולקולות המים נשברים, והאטומים מסתדרים מחדש: ${formulaHTML('H2')} נוצר ליד הקוטב השלילי, ו-${formulaHTML('O2')} ליד הקוטב החיובי.<br><span class="lens-count">עד עכשיו נוצרו: ${formulaHTML('H2')} × ${this.h2Made} · ${formulaHTML('O2')} × ${this.o2Made}</span>`;
  }
}
