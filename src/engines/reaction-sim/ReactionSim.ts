/**
 * הדמיית תגובה: רכיב עצמאי (PixiJS).
 * מגיבים מתקרבים → קשרים נשברים (הבזק) → האטומים מסתדרים מחדש → קשרים חדשים נוצרים (הבזק) → תוצרים מתרחקים.
 * מונה אטומים "לפני ואחרי" מתעדכן בזמן אמת. כל המצב הוא פונקציה של הזמן t, ולכן אפשר לקפוץ לכל רגע.
 */
import { Application, Container, Graphics, Sprite, Texture, Text } from 'pixi.js';
import { moleculeById } from '../../chem/graph';
import { el } from '../../chem/elements';
import { formulaHTML } from '../../chem/formula';
import { mix } from '../../ui/particles';
import { icon } from '../../ui/icons';
import data from '../../../content/reactions.json';
import './reaction.css';

export interface PlacedMol { mol: string; x: number; y: number; rot: number }
export interface ReactionScenario {
  id: string; title: string; beforeWords: string; afterWords: string;
  reactants: PlacedMol[]; products: PlacedMol[];
}
export const SCENARIOS = data.scenarios as ReactionScenario[];

export interface ReactionEvent { type: string; t: number; [k: string]: unknown }
export interface ReactionOptions {
  onEvent?: (e: ReactionEvent) => void;
  onPhase?: (phase: PhaseId) => void;
  autoplay?: boolean;
  /** מימין לשמאל: המגיבים מימין, התוצרים משמאל (כמו באיורי היחידה) */
  rtl?: boolean;
}

export type PhaseId = 'intro' | 'approach' | 'break' | 'rearrange' | 'form' | 'separate' | 'end';
const PHASES: { id: PhaseId; dur: number; label: string }[] = [
  { id: 'intro', dur: 1.4, label: 'המגיבים: מולקולות נפרדות' },
  { id: 'approach', dur: 1.8, label: 'המולקולות מתקרבות ומתנגשות' },
  { id: 'break', dur: 2.2, label: 'קשרים נשברים' },
  { id: 'rearrange', dur: 2.0, label: 'האטומים מסתדרים מחדש' },
  { id: 'form', dur: 2.2, label: 'קשרים חדשים נוצרים' },
  { id: 'separate', dur: 1.8, label: 'התוצרים מתרחקים' },
  { id: 'end', dur: 0.01, label: 'התגובה הסתיימה' },
];
const PHASE_START: Record<string, number> = {};
let acc = 0;
for (const p of PHASES) { PHASE_START[p.id] = acc; acc += p.dur; }
const TOTAL = acc;

const PX_PER_A = 78;       // מרחק בין אטומים (פיקסלים לאנגסטרם)
const R_K = 12.5;          // רדיוס אטום לכל אנגסטרם vdw
const W = 1000, H = 600, CX = 500, CY = 270;

interface SimAtom {
  el: string;
  r: number;
  start: { x: number; y: number };   // מיקום במגיבים
  meet: { x: number; y: number };    // מיקום בהתנגשות
  drift: { x: number; y: number };   // סטייה אחרי שבירת הקשרים
  form: { x: number; y: number };    // מיקום ביצירת התוצרים
  end: { x: number; y: number };     // מיקום סופי בתוצרים
  phase: number;
  sprite?: Sprite;
}
interface SimBond { a: number; b: number; order: number; at: number; kind: 'old' | 'new'; mol: number }

const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const lerp = (a: { x: number; y: number }, b: { x: number; y: number }, k: number) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });

export class ReactionSim {
  readonly root: HTMLElement;
  private app = new Application();
  private world = new Container();
  private bondG = new Graphics();
  private fxG = new Graphics();
  private atomLayer = new Container();
  private labelLayer = new Container();
  private atoms: SimAtom[] = [];
  private bonds: SimBond[] = [];
  private productMolAtoms: number[][] = [];
  private scenario!: ReactionScenario;
  private t = 0;
  private playing = false;
  private speed = 1;
  private ready: Promise<void>;
  private els: Record<string, HTMLElement> = {};
  private lastPhase: PhaseId | null = null;
  private loggedEvents = new Set<string>();
  private textures = new Map<string, Texture>();
  private floatTexts: { text: Text; at: number }[] = [];

  constructor(container: HTMLElement, scenarioId = 'water-formation', private opts: ReactionOptions = {}) {
    this.root = document.createElement('div');
    this.root.className = 'rx-root' + (opts.rtl ? ' is-rtl' : '');
    this.root.innerHTML = `
      <div class="rx-canvas" data-el="canvas"></div>
      <div class="rx-zone-labels" aria-hidden="true">
        <div class="rx-zone rx-zone-before"><span class="rx-zone-title">לפני: מגיבים</span><span data-el="beforeWords"></span></div>
        <div class="rx-arrow">${icon(opts.rtl ? 'arrowLeft' : 'arrowRight')}</div>
        <div class="rx-zone rx-zone-after"><span class="rx-zone-title">אחרי: תוצרים</span><span data-el="afterWords"></span></div>
      </div>
      <div class="rx-phase" data-el="phase" aria-live="polite"></div>
      <div class="rx-counter" data-el="counter" aria-live="polite"></div>
      <div class="rx-controls">
        <button type="button" class="btn btn-primary btn-icon" data-act="play" aria-label="נגן">${icon('play')}</button>
        <button type="button" class="btn btn-secondary btn-sm" data-act="step">${icon('step')} השלב הבא</button>
        <button type="button" class="btn btn-secondary btn-sm" data-act="restart">${icon('replay')} מההתחלה</button>
        <div class="segmented" role="group" aria-label="מהירות">
          <button type="button" data-speed="0.5" aria-pressed="false">איטי</button>
          <button type="button" data-speed="1" aria-pressed="true">רגיל</button>
          <button type="button" data-speed="2" aria-pressed="false">מהיר</button>
        </div>
        <input type="range" class="rx-scrub" data-el="scrub" min="0" max="1000" value="0" aria-label="ציר זמן של התגובה">
      </div>`;
    container.appendChild(this.root);
    this.root.querySelectorAll<HTMLElement>('[data-el]').forEach((e) => (this.els[e.dataset.el!] = e));
    this.bindControls();
    this.ready = this.init(scenarioId);
  }

  private async init(scenarioId: string) {
    await this.app.init({ backgroundAlpha: 0, antialias: true, resolution: Math.min(2, window.devicePixelRatio || 1), autoDensity: true, resizeTo: this.els.canvas, preference: 'webgl' });
    this.els.canvas.appendChild(this.app.canvas);
    this.world.addChild(this.zones(), this.bondG, this.atomLayer, this.fxG, this.labelLayer);
    this.app.stage.addChild(this.world);
    this.app.renderer.on('resize', () => this.fit());
    this.fit();
    this.load(scenarioId);
    this.app.ticker.add((tk) => this.tick(tk.deltaMS / 1000));
    if (this.opts.autoplay) this.play();
  }

  whenReady() { return this.ready; }

  // ------------------------------------------------------------------ setup
  private zones() {
    const g = new Graphics();
    g.roundRect(30, 95, 390, 350, 24).fill({ color: 0xffffff, alpha: 0.65 }).stroke({ width: 1.5, color: 0xc3cedb });
    g.roundRect(580, 95, 390, 350, 24).fill({ color: 0xffffff, alpha: 0.65 }).stroke({ width: 1.5, color: 0xc3cedb });
    return g;
  }

  private fit() {
    const w = this.app.screen.width, h = this.app.screen.height;
    const s = Math.min(w / W, h / H);
    this.world.scale.set(s);
    this.world.position.set((w - W * s) / 2, (h - H * s) / 2);
  }

  private atomTexture(symbol: string, r: number) {
    const key = symbol + r;
    let t = this.textures.get(key);
    if (t) return t;
    const e = el(symbol);
    const res = 3, size = Math.ceil((r * 2 + 6) * res);
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d')!;
    g.scale(res, res);
    const cx = r + 3;
    const grd = g.createRadialGradient(cx - r * 0.35, cx - r * 0.4, r * 0.1, cx, cx, r);
    grd.addColorStop(0, mix(e.color, '#ffffff', 0.55)); grd.addColorStop(0.45, e.color); grd.addColorStop(1, mix(e.color, '#000000', 0.35));
    g.fillStyle = grd; g.beginPath(); g.arc(cx, cx, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = mix(e.color, '#000000', 0.45); g.lineWidth = 1.4; g.stroke();
    g.fillStyle = e.text; g.font = `600 ${Math.round(r * (symbol.length > 1 ? 0.8 : 0.95))}px Rubik, Arial`;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(symbol, cx, cx + r * 0.06);
    t = Texture.from(c);
    this.textures.set(key, t);
    return t;
  }

  /** בונה את רשימת האטומים, הקשרים והמיפוי בין מגיבים לתוצרים */
  load(scenarioId: string) {
    let sc = SCENARIOS.find((s) => s.id === scenarioId);
    if (!sc) throw new Error('unknown scenario ' + scenarioId);
    // במצב מימין לשמאל משקפים את מיקומי המולקולות (האזורים סימטריים)
    const flip = (ms: PlacedMol[]) => (this.opts.rtl ? ms.map((m) => ({ ...m, x: W - m.x, rot: Math.PI - m.rot })) : ms);
    sc = { ...sc, reactants: flip(sc.reactants), products: flip(sc.products) };
    this.scenario = sc;
    this.atomLayer.removeChildren();
    this.atoms = []; this.bonds = []; this.productMolAtoms = [];
    this.loggedEvents.clear();
    this.els.beforeWords.textContent = sc.beforeWords;
    this.els.afterWords.textContent = sc.afterWords;

    const place = (m: PlacedMol) => {
      const t = moleculeById(m.mol)!;
      const c = Math.cos(m.rot), s = Math.sin(m.rot);
      return t.atoms.map(([sym, x, y]) => ({ sym, x: m.x + (x * c - y * s) * PX_PER_A, y: m.y + (x * s + y * c) * PX_PER_A }));
    };
    const centroid = (ms: PlacedMol[]) => ({ x: ms.reduce((a, m) => a + m.x, 0) / ms.length, y: ms.reduce((a, m) => a + m.y, 0) / ms.length });
    const rc = centroid(sc.reactants), pc = centroid(sc.products);
    const toward = (p: { x: number; y: number }, c: { x: number; y: number }, k: number, dx: number) => ({ x: CX + dx + (p.x - c.x) * k, y: CY + (p.y - c.y) * k });

    // מגיבים
    const breakTimes = this.stagger(sc.reactants.reduce((n, m) => n + moleculeById(m.mol)!.bonds.length, 0), 'break');
    let bi = 0;
    sc.reactants.forEach((m, mi) => {
      const t = moleculeById(m.mol)!;
      const base = this.atoms.length;
      const meetMol = toward(m, rc, 0.62, this.opts.rtl ? 10 : -10);
      place(m).forEach((a) => {
        const offX = a.x - m.x, offY = a.y - m.y;
        const r = el(a.sym).vdw * R_K;
        this.atoms.push({ el: a.sym, r, start: { x: a.x, y: a.y }, meet: { x: meetMol.x + offX, y: meetMol.y + offY },
          drift: { x: 0, y: 0 }, form: { x: 0, y: 0 }, end: { x: 0, y: 0 }, phase: Math.random() * 6.28 });
      });
      for (const [i, j, order] of t.bonds) this.bonds.push({ a: base + i, b: base + j, order, at: breakTimes[bi++], kind: 'old', mol: mi });
    });

    // תוצרים: חריצים לאטומים, ומיפוי כל אטום מגיב לחריץ מאותו יסוד (הקרוב ביותר)
    const formTimes = this.stagger(sc.products.reduce((n, m) => n + moleculeById(m.mol)!.bonds.length, 0), 'form');
    const slots: { sym: string; form: { x: number; y: number }; end: { x: number; y: number }; mol: number; local: number }[] = [];
    sc.products.forEach((m, mi) => {
      const formMol = toward(m, pc, 0.62, this.opts.rtl ? -10 : 10);
      place(m).forEach((a, k) => slots.push({ sym: a.sym, end: { x: a.x, y: a.y }, form: { x: formMol.x + (a.x - m.x), y: formMol.y + (a.y - m.y) }, mol: mi, local: k }));
    });
    const used = new Set<number>();
    const slotToAtom = new Map<number, number>();
    // מטפלים קודם באטומים הכבדים, כדי שהסידור ייראה טבעי
    const order = [...this.atoms.keys()].sort((a, b) => this.atoms[b].r - this.atoms[a].r);
    for (const ai of order) {
      const a = this.atoms[ai];
      let best = -1, bd = Infinity;
      slots.forEach((s, si) => {
        if (used.has(si) || s.sym !== a.el) return;
        const d = Math.hypot(s.form.x - a.meet.x, s.form.y - a.meet.y);
        if (d < bd) { bd = d; best = si; }
      });
      if (best < 0) throw new Error('האטומים במגיבים ובתוצרים אינם זהים בתרחיש ' + sc.id);
      used.add(best);
      slotToAtom.set(best, ai);
      a.form = slots[best].form;
      a.end = slots[best].end;
      // סטייה קטנה בזמן שבירת הקשרים: כלפי חוץ מהמרכז
      const vx = a.meet.x - CX, vy = a.meet.y - CY, d = Math.hypot(vx, vy) || 1;
      a.drift = { x: (vx / d) * 34 + (Math.random() - 0.5) * 16, y: (vy / d) * 34 + (Math.random() - 0.5) * 16 };
    }
    if (used.size !== slots.length) throw new Error('מספר האטומים שונה בין מגיבים לתוצרים בתרחיש ' + sc.id);
    let fi = 0;
    sc.products.forEach((m, mi) => {
      const t = moleculeById(m.mol)!;
      const idx = slots.map((s, si) => ({ s, si })).filter((x) => x.s.mol === mi).sort((a, b) => a.s.local - b.s.local).map((x) => slotToAtom.get(x.si)!);
      this.productMolAtoms.push(idx);
      for (const [i, j, order] of t.bonds) this.bonds.push({ a: idx[i], b: idx[j], order, at: formTimes[fi++], kind: 'new', mol: mi });
    });

    for (const a of this.atoms) {
      const s = new Sprite(this.atomTexture(a.el, Math.round(a.r)));
      s.anchor.set(0.5);
      s.scale.set(1 / 3);
      a.sprite = s;
      this.atomLayer.addChild(s);
    }
    this.seek(0);
  }

  private stagger(n: number, phase: PhaseId) {
    const p = PHASES.find((x) => x.id === phase)!;
    const s = PHASE_START[phase];
    return Array.from({ length: n }, (_, i) => s + 0.25 + (i * (p.dur - 0.7)) / Math.max(1, n - 1 || 1));
  }

  // ------------------------------------------------------------------ playback
  play() { if (this.t >= TOTAL) this.seek(0); this.playing = true; this.updatePlayBtn(); this.log('play'); }
  pause() { this.playing = false; this.updatePlayBtn(); }
  setSpeed(s: number) {
    this.speed = s;
    this.root.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.speed) === s)));
  }
  /** קופץ לתחילת השלב הבא ועוצר שם */
  step() {
    const cur = this.phaseAt(this.t);
    const idx = PHASES.findIndex((p) => p.id === cur);
    const next = PHASES[Math.min(PHASES.length - 1, idx + 1)];
    this.pause();
    this.animateTo(PHASE_START[next.id] + next.dur * 0.999);
    this.log('step', { to: next.id });
  }
  private animTarget: number | null = null;
  private animateTo(t: number) { this.animTarget = Math.min(TOTAL, t); }

  seek(t: number) {
    this.t = Math.max(0, Math.min(TOTAL, t));
    this.render();
  }
  /** קפיצה לשלב מסוים (frac = כמה מתוך השלב), לצילומי מסך */
  seekPhase(id: PhaseId, frac = 0.5) {
    const p = PHASES.find((x) => x.id === id)!;
    this.pause();
    this.seek(PHASE_START[id] + p.dur * frac);
  }

  private tick(dt: number) {
    if (this.animTarget !== null) {
      this.t = Math.min(this.animTarget, this.t + dt * 1.6);
      if (this.t >= this.animTarget) this.animTarget = null;
      this.render();
    } else if (this.playing) {
      this.t += dt * this.speed;
      if (this.t >= TOTAL) { this.t = TOTAL; this.playing = false; this.updatePlayBtn(); this.log('complete'); }
      this.render();
    } else {
      this.render(dt === 0); // ריטוט קל גם בעצירה
    }
  }

  private phaseAt(t: number): PhaseId {
    let cur: PhaseId = 'intro';
    for (const p of PHASES) if (t >= PHASE_START[p.id]) cur = p.id;
    return cur;
  }

  // ------------------------------------------------------------------ render
  private posOf(a: SimAtom, t: number) {
    const P = PHASE_START;
    const wob = (amp: number) => ({ x: Math.sin(performance.now() / 380 + a.phase) * amp, y: Math.cos(performance.now() / 420 + a.phase) * amp });
    let p: { x: number; y: number };
    if (t < P.approach) p = a.start;
    else if (t < P.break) p = lerp(a.start, a.meet, ease((t - P.approach) / PHASES[1].dur));
    else if (t < P.rearrange) {
      // כל אטום מתרחק מעט אחרי שכל הקשרים שלו נשברו
      const myBreak = Math.max(...this.bonds.filter((b) => b.kind === 'old' && (b.a === this.atoms.indexOf(a) || b.b === this.atoms.indexOf(a))).map((b) => b.at), P.break);
      const k = ease(clamp01((t - myBreak) / 0.5));
      p = { x: a.meet.x + a.drift.x * k, y: a.meet.y + a.drift.y * k };
    } else if (t < P.form) {
      const from = { x: a.meet.x + a.drift.x, y: a.meet.y + a.drift.y };
      p = lerp(from, a.form, ease((t - P.rearrange) / PHASES[3].dur));
    } else if (t < P.separate) p = a.form;
    else p = lerp(a.form, a.end, ease((t - P.separate) / PHASES[5].dur));
    const w = wob(t >= P.break && t < P.rearrange ? 2.2 : 0.9);
    return { x: p.x + w.x, y: p.y + w.y };
  }

  private render(_idle = false) {
    const t = this.t;
    const pos = this.atoms.map((a) => this.posOf(a, t));
    this.atoms.forEach((a, i) => a.sprite?.position.set(pos[i].x, pos[i].y));

    // קשרים
    const g = this.bondG;
    g.clear();
    const fx = this.fxG;
    fx.clear();
    for (const b of this.bonds) {
      let k: number;
      if (b.kind === 'old') k = t < b.at ? 1 : 1 - clamp01((t - b.at) / 0.35);
      else k = t < b.at ? 0 : clamp01((t - b.at) / 0.35);
      const A = pos[b.a], B = pos[b.b];
      if (k > 0) this.drawBond(g, A, B, b.order, k, this.atoms[b.a].el, this.atoms[b.b].el);
      // הבזק אנרגיה
      const since = t - b.at;
      if (since >= 0 && since < 0.6) {
        const m = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
        const q = since / 0.6;
        fx.circle(m.x, m.y, 12 + 52 * q).fill({ color: 0xffc93c, alpha: 0.5 * (1 - q) });
        fx.circle(m.x, m.y, 12 + 52 * q).stroke({ width: 3, color: 0xf0a020, alpha: 0.8 * (1 - q) });
        fx.circle(m.x, m.y, 6 + 14 * (1 - q)).fill({ color: 0xffffff, alpha: 0.95 * (1 - q) });
        this.floatLabel(b, m, since);
      }
      this.logOnce(`${b.kind}-${b.a}-${b.b}`, t >= b.at, () => this.log(b.kind === 'old' ? 'bond-break' : 'bond-form', { a: this.atoms[b.a].el, b: this.atoms[b.b].el }));
    }
    this.updateFloatLabels();

    // שלב ומונה
    const phase = this.phaseAt(t);
    if (phase !== this.lastPhase) {
      this.lastPhase = phase;
      const i = PHASES.findIndex((p) => p.id === phase);
      this.els.phase.innerHTML = `<span class="rx-phase-num">${Math.min(i + 1, 6)}/6</span> ${PHASES[i].label}`;
      this.opts.onPhase?.(phase);
    }
    this.renderCounter(t);
    this.logOnce('reached-end', t >= TOTAL - 0.02, () => this.log('reached-end'));
    (this.els.scrub as HTMLInputElement).value = String(Math.round((t / TOTAL) * 1000));
  }

  private drawBond(g: Graphics, A: { x: number; y: number }, B: { x: number; y: number }, order: number, k: number, ea: string, eb: string) {
    const dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const half = (len / 2) * k;
    const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2;
    const ux = dx / len, uy = dy / len;
    const width = order === 1 ? 10 : 6.5;
    for (let o = 0; o < order; o++) {
      const off = (o - (order - 1) / 2) * 10;
      const ox = nx * off, oy = ny * off;
      // כל חצי קשר בצבע האטום שלו; בשבירה החצאים נסוגים אל האטומים
      g.moveTo(A.x + ox, A.y + oy).lineTo(A.x + ox + ux * half, A.y + oy + uy * half).stroke({ width, color: shade(el(ea).color), cap: 'round' });
      g.moveTo(B.x + ox, B.y + oy).lineTo(B.x + ox - ux * half, B.y + oy - uy * half).stroke({ width, color: shade(el(eb).color), cap: 'round' });
    }
    void mx; void my;
  }

  private floatLabel(b: SimBond, m: { x: number; y: number }, since: number) {
    const key = `lbl-${b.kind}-${b.a}-${b.b}`;
    if (since > 0.05 || this.loggedEvents.has(key)) return;
    this.loggedEvents.add(key);
    // תווית אחת לכל קבוצת קשרים, כדי לא להציף
    if (this.floatTexts.some((f) => Math.abs(f.at - this.t) < 0.4)) return;
    const text = new Text({ text: b.kind === 'old' ? 'קשר נשבר' : 'קשר נוצר', style: { fontFamily: 'Rubik', fontSize: 20, fontWeight: '600', fill: b.kind === 'old' ? '#2457A3' : '#B4650F' } });
    text.anchor.set(0.5);
    text.position.set(m.x, m.y - 34);
    this.labelLayer.addChild(text);
    this.floatTexts.push({ text, at: this.t });
  }
  private updateFloatLabels() {
    for (const f of this.floatTexts) {
      const age = this.t - f.at;
      f.text.alpha = age < 0 ? 0 : Math.max(0, 1 - age / 1.1);
      f.text.y -= 0.2;
    }
    this.floatTexts = this.floatTexts.filter((f) => {
      const keep = this.t - f.at < 1.2 && this.t >= f.at - 0.01;
      if (!keep) { f.text.destroy(); this.loggedEvents.delete(`lbl-${f.at}`); }
      return keep;
    });
  }

  private renderCounter(t: number) {
    const before: Record<string, number> = {};
    for (const a of this.atoms) before[a.el] = (before[a.el] ?? 0) + 1;
    const after: Record<string, number> = {};
    const doneMols = this.productMolAtoms.filter((idx, mi) => this.bonds.filter((b) => b.kind === 'new' && b.mol === mi).every((b) => t >= b.at + 0.35));
    for (const idx of doneMols) for (const i of idx) after[this.atoms[i].el] = (after[this.atoms[i].el] ?? 0) + 1;
    const syms = Object.keys(before);
    const complete = doneMols.length === this.productMolAtoms.length;
    const brokenN = this.bonds.filter((b) => b.kind === 'old' && t >= b.at).length;
    const formedN = this.bonds.filter((b) => b.kind === 'new' && t >= b.at + 0.35).length;
    this.els.counter.innerHTML = `
      <table class="rx-count">
        <thead><tr><th>אטומי</th><th>לפני</th><th>אחרי</th></tr></thead>
        <tbody>${syms.map((s) => `<tr><td><span class="rx-dot" style="--c:${el(s).color}"></span>${el(s).nameHe} <bdi dir="ltr">(${s})</bdi></td><td>${before[s]}</td><td class="${(after[s] ?? 0) === before[s] ? 'is-eq' : ''}">${after[s] ?? 0}</td></tr>`).join('')}</tbody>
      </table>
      <div class="rx-bondstats"><span>קשרים שנשברו: <b>${brokenN}</b></span><span>קשרים שנוצרו: <b>${formedN}</b></span></div>
      ${complete ? `<div class="rx-done">${icon('check')} מספר האטומים מכל סוג זהה לפני ואחרי. האטומים לא נעלמו ולא נוצרו.</div>` : ''}`;
  }

  // ------------------------------------------------------------------ controls
  private bindControls() {
    this.root.querySelector('[data-act="play"]')!.addEventListener('click', () => (this.playing ? this.pause() : this.play()));
    this.root.querySelector('[data-act="step"]')!.addEventListener('click', () => this.step());
    this.root.querySelector('[data-act="restart"]')!.addEventListener('click', () => { this.seek(0); this.floatTexts.forEach((f) => f.text.destroy()); this.floatTexts = []; this.loggedEvents.clear(); this.log('restart'); });
    this.root.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach((b) => b.addEventListener('click', () => this.setSpeed(Number(b.dataset.speed))));
    const scrub = this.root.querySelector<HTMLInputElement>('.rx-scrub')!;
    scrub.addEventListener('input', () => { this.pause(); this.seek((Number(scrub.value) / 1000) * TOTAL); });
  }
  private updatePlayBtn() {
    const b = this.root.querySelector<HTMLButtonElement>('[data-act="play"]')!;
    b.innerHTML = icon(this.playing ? 'pause' : 'play');
    b.setAttribute('aria-label', this.playing ? 'השהה' : 'נגן');
  }
  private logOnce(key: string, cond: boolean, fn: () => void) {
    if (cond && !this.loggedEvents.has(key)) { this.loggedEvents.add(key); fn(); }
    if (!cond) this.loggedEvents.delete(key);
  }
  private log(type: string, d: Record<string, unknown> = {}) { this.opts.onEvent?.({ type, t: Date.now(), simT: Math.round(this.t * 100) / 100, scenario: this.scenario?.id, ...d }); }

  /** ספירת האטומים בתרחיש (לבדיקות ולמשימות) */
  counts() {
    const c: Record<string, number> = {};
    for (const a of this.atoms) c[a.el] = (c[a.el] ?? 0) + 1;
    return c;
  }

  destroy() { this.app.destroy(true); this.root.remove(); }
}

function shade(hex: string) {
  // מקלות כהים מעט יותר מהאטום, כדי שיבלטו על הרקע הבהיר
  return mix(hex === '#F4F6F8' ? '#C9D1DA' : hex, '#000000', 0.12);
}

export { formulaHTML };
