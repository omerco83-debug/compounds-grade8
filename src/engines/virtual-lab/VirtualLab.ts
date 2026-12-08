/**
 * המעבדה הווירטואלית: רכיב עצמאי (SVG + GSAP).
 * מקבל ניסוי (Experiment) ופרמטרים אישיים, מצייר את הבמה והפקדים,
 * מתעד כל פעולה עם חותמת זמן, ומאפשר "לעצור" לפני פעולה כדי לבקש ניבוי.
 */
import { labDefs } from './equipment';
import { ParticleLens, type LensScene } from './ParticleLens';
import { icon } from '../../ui/icons';
import './lab.css';

export interface LabAction { id: string; label: string; icon?: string; primary?: boolean }
export interface LabEvent { type: string; t: number; [k: string]: unknown }

export interface LabHooks {
  onEvent?(e: LabEvent): void;
  /** נקרא לפני ביצוע פעולה. החזרת false מבטלת (למשל: המארח מבקש ניבוי קודם) */
  beforeAction?(actionId: string, state: string): Promise<boolean> | boolean;
  onStateChange?(state: string, exp: Experiment): void;
}

export abstract class Experiment {
  abstract readonly id: string;
  abstract readonly title: string;
  state = 'start';
  constructor(protected lab: VirtualLab, readonly params: Record<string, number>) {}
  /** מצייר את הציוד לבמה */
  abstract build(): void;
  /** הפעולות הזמינות במצב הנוכחי */
  abstract actions(): LabAction[];
  /** מבצע פעולה (מונפש) */
  abstract run(actionId: string): Promise<void>;
  /** קפיצה מיידית למצב (לחזרה של תלמיד שנכנס שוב, ולצילומי מסך) */
  abstract jump(state: string): void;
  /** הנקודה בבמה שממנה נפתחת הזכוכית המגדלת (בקואורדינטות SVG) */
  abstract lensAnchor(): { x: number; y: number };
  abstract lensScene(): LensScene;
  /** מה התלמיד מדד/ראה בפועל (נשמר ללוג ולבדיקה) */
  results(): Record<string, unknown> { return {}; }
}

export interface LabOptions {
  controls?: HTMLElement | null;
  hooks?: LabHooks;
}

export const SVGNS = 'http://www.w3.org/2000/svg';

export class VirtualLab {
  readonly root: HTMLElement;
  readonly svg: SVGSVGElement;
  readonly lens: ParticleLens;
  exp!: Experiment;
  private controls: HTMLElement | null;
  private hooks: LabHooks;
  private busy = false;
  private journal: { t: number; label: string }[] = [];
  private toastEl: HTMLElement;

  constructor(stage: HTMLElement, factory: (lab: VirtualLab) => Experiment, opts: LabOptions = {}) {
    this.hooks = opts.hooks ?? {};
    this.controls = opts.controls ?? null;
    this.root = document.createElement('div');
    this.root.className = 'lab-root';
    this.root.innerHTML = `
      <svg class="lab-svg" viewBox="0 0 1000 600" preserveAspectRatio="xMidYMax meet" role="img">
        ${labDefs()}
        <!-- הקיר והשולחן חורגים מה-viewBox כדי למלא כל יחס מסך -->
        <rect x="-1000" y="-600" width="3000" height="1120" fill="#EEF2F6"/>
        <rect width="1000" height="600" fill="url(#lg-wall)"/>
        <g class="lab-wall-tiles" opacity=".5">${tiles()}</g>
        <rect x="-1000" y="520" width="3000" height="600" fill="url(#lg-bench)"/>
        <rect x="-1000" y="518" width="3000" height="5" fill="#AEB9C6"/>
        <g class="lab-scene"></g>
        <g class="lab-fx"></g>
      </svg>
      <button type="button" class="lab-magnifier btn btn-secondary" aria-pressed="false">${icon('magnifier')} זכוכית מגדלת</button>
      <div class="toast" role="status"></div>`;
    stage.appendChild(this.root);
    this.svg = this.root.querySelector('svg')!;
    this.svg.querySelector('defs')!.insertAdjacentHTML('beforeend', `<linearGradient id="lg-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F4F7FA"/><stop offset="1" stop-color="#E6ECF2"/></linearGradient>`);
    this.toastEl = this.root.querySelector('.toast')!;
    this.lens = new ParticleLens(this.root);
    // קווי החיבור בין הכלי לעדשה: שני קווים מקווקווים ועיגול סביב נקודת העיגון (HTML פשוט)
    const conn = document.createElement('div');
    conn.className = 'lens-conn';
    conn.innerHTML = '<i class="lens-line"></i><i class="lens-line"></i><i class="lens-anchor"></i>';
    this.root.appendChild(conn);
    const [l1, l2, ring] = Array.from(conn.children) as HTMLElement[];
    const line = (el: HTMLElement, a: { x: number; y: number }, b: { x: number; y: number }) => {
      const len = Math.hypot(b.x - a.x, b.y - a.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
      el.style.cssText = `left:${a.x}px;top:${a.y}px;width:${len}px;transform:rotate(${ang}rad)`;
    };
    this.lens.onConnector = (c) => {
      conn.hidden = !c;
      if (!c) return;
      line(l1, c.anchor, c.p1);
      line(l2, c.anchor, c.p2);
      ring.style.cssText = `left:${c.anchor.x - 18}px;top:${c.anchor.y - 18}px`;
    };
    conn.hidden = true;

    const mag = this.root.querySelector<HTMLButtonElement>('.lab-magnifier')!;
    mag.addEventListener('click', () => this.toggleLens());

    this.exp = factory(this);
    this.svg.setAttribute('aria-label', this.exp.title);
    this.exp.build();
    this.lens.setScene(this.exp.lensScene());
    this.renderControls();
  }

  get scene(): SVGGElement { return this.svg.querySelector('.lab-scene')!; }
  get fx(): SVGGElement { return this.svg.querySelector('.lab-fx')!; }

  /** הוספת SVG לבמה במיקום נתון; מחזיר את הקבוצה */
  place(markup: string, x: number, y: number, cls = ''): SVGGElement {
    const g = document.createElementNS(SVGNS, 'g');
    g.setAttribute('transform', `translate(${x} ${y})`);
    if (cls) g.setAttribute('class', cls);
    g.innerHTML = markup;
    this.scene.appendChild(g);
    return g;
  }

  /** ממיר נקודה בקואורדינטות SVG לקואורדינטות של ה-root (פיקסלים) */
  toHost(x: number, y: number) {
    const ctm = this.svg.getScreenCTM();
    const r = this.root.getBoundingClientRect();
    if (!ctm) return { x, y };
    const p = new DOMPoint(x, y).matrixTransform(ctm);
    return { x: p.x - r.left, y: p.y - r.top };
  }

  /** ההפך: מפיקסלים של ה-root לקואורדינטות SVG */
  fromHost(x: number, y: number) {
    const ctm = this.svg.getScreenCTM();
    const r = this.root.getBoundingClientRect();
    if (!ctm) return { x, y };
    const p = new DOMPoint(x + r.left, y + r.top).matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  }

  toggleLens(force?: boolean) {
    const open = force ?? !this.lens.open;
    const mag = this.root.querySelector<HTMLButtonElement>('.lab-magnifier')!;
    mag.setAttribute('aria-pressed', String(open));
    if (open) {
      const a = this.exp.lensAnchor();
      this.lens.show(this.toHost(a.x, a.y));
      this.log('lens-open', {});
    } else {
      this.lens.close();
    }
  }

  log(type: string, data: Record<string, unknown> = {}) {
    this.hooks.onEvent?.({ type, t: Date.now(), state: this.exp?.state, ...data });
  }

  toast(msg: string, ms = 2600) {
    const t = this.toastEl;
    t.innerHTML = msg;
    t.classList.add('show');
    clearTimeout((t as any)._h);
    (t as any)._h = setTimeout(() => t.classList.remove('show'), ms);
  }

  async perform(actionId: string) {
    if (this.busy) return;
    const action = this.exp.actions().find((a) => a.id === actionId);
    if (!action) return;
    if (this.hooks.beforeAction) {
      const ok = await this.hooks.beforeAction(actionId, this.exp.state);
      if (!ok) return;
    }
    this.busy = true;
    this.renderControls();
    this.log('action', { action: actionId });
    this.journal.push({ t: Date.now(), label: action.label });
    try {
      await this.exp.run(actionId);
    } finally {
      this.busy = false;
      this.hooks.onStateChange?.(this.exp.state, this.exp);
      this.renderControls();
    }
  }

  jump(state: string) {
    this.exp.jump(state);
    this.renderControls();
  }

  renderControls() {
    if (!this.controls) return;
    const acts = this.exp.actions();
    this.controls.innerHTML = `
      <div class="control-group">
        <h4>${this.exp.title}: פעולות</h4>
        ${acts.length ? acts.map((a) => `<button type="button" class="btn ${a.primary ? 'btn-primary' : 'btn-secondary'}" data-act="${a.id}" ${this.busy ? 'disabled' : ''}>${a.icon ? icon(a.icon) : ''}<span>${a.label}</span></button>`).join('') : '<p class="muted" style="font-size:var(--fs-xs);margin:0">הניסוי הסתיים.</p>'}
      </div>
      <div class="control-group">
        <h4>יומן הניסוי שלי</h4>
        <ol class="lab-journal">${this.journal.map((j) => `<li><time>${new Date(j.t).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</time> ${j.label}</li>`).join('') || '<li class="muted">עוד לא בוצעו פעולות</li>'}</ol>
      </div>`;
    this.controls.querySelectorAll<HTMLButtonElement>('[data-act]').forEach((b) => b.addEventListener('click', () => this.perform(b.dataset.act!)));
  }

  destroy() {
    this.lens.destroy();
    this.root.remove();
  }
}

function tiles() {
  let s = '';
  for (let x = 0; x < 1000; x += 80) s += `<line x1="${x}" y1="0" x2="${x}" y2="520" stroke="#DCE3EA" stroke-width="1"/>`;
  for (let y = 40; y < 520; y += 80) s += `<line x1="0" y1="${y}" x2="1000" y2="${y}" stroke="#DCE3EA" stroke-width="1"/>`;
  return s;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
