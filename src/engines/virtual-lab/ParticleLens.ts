/**
 * זכוכית מגדלת: עדשה עגולה שמציגה את רמת החלקיקים (Canvas 2D),
 * מסונכרנת עם מה שקורה בכלי. הסצנות מוגדרות בקובץ lensScenes.ts.
 */
import gsap from 'gsap';
import { el } from '../../chem/elements';
import { mix } from '../../ui/particles';
import { icon } from '../../ui/icons';

export interface LensScene {
  /** w,h = גודל הקנבס בפיקסלים לוגיים */
  update(dt: number, w: number, h: number): void;
  draw(ctx: CanvasRenderingContext2D, w: number, h: number, sprites: SpriteCache): void;
  caption?(): string;
}

/** מטמון של ציורי אטומים: עיגול מוצלל עם תווית, בדיוק כמו באיורי SVG */
export class SpriteCache {
  private cache = new Map<string, HTMLCanvasElement>();
  constructor(private dpr = Math.min(2, window.devicePixelRatio || 1)) {}
  get(symbol: string, r: number): HTMLCanvasElement {
    const key = symbol + ':' + Math.round(r);
    let c = this.cache.get(key);
    if (c) return c;
    const e = el(symbol);
    const size = Math.ceil((r * 2 + 4) * this.dpr);
    c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d')!;
    g.scale(this.dpr, this.dpr);
    const cx = r + 2, cy = r + 2;
    const grd = g.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
    grd.addColorStop(0, mix(e.color, '#ffffff', 0.55));
    grd.addColorStop(0.45, e.color);
    grd.addColorStop(1, mix(e.color, '#000000', 0.35));
    g.fillStyle = grd;
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = mix(e.color, '#000000', 0.45);
    g.lineWidth = Math.max(0.8, r * 0.07);
    g.stroke();
    if (r >= 7) {
      g.fillStyle = e.text;
      g.font = `600 ${Math.round(r * (symbol.length > 1 ? 0.78 : 0.95))}px Rubik, Arial`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(symbol, cx, cy + r * 0.05);
    }
    this.cache.set(key, c);
    return c;
  }
  draw(ctx: CanvasRenderingContext2D, symbol: string, x: number, y: number, r: number, alpha = 1) {
    const c = this.get(symbol, r);
    const s = c.width / this.dpr;
    if (alpha !== 1) ctx.globalAlpha = alpha;
    ctx.drawImage(c, x - s / 2, y - s / 2, s, s);
    if (alpha !== 1) ctx.globalAlpha = 1;
  }
}

export class ParticleLens {
  readonly root: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private sprites = new SpriteCache();
  private scene: LensScene | null = null;
  private raf = 0;
  private last = performance.now();
  /** גודל התצוגה בפיקסלים; הסצנות תמיד מצוירות במערכת לוגית של 380×380 */
  private size = 340;
  static readonly LOGICAL = 380;
  private captionEl: HTMLElement;
  /** המארח מצייר את קווי החיבור בין הכלי לעדשה (בקואורדינטות של ה-host); null = להסתיר */
  onConnector: ((c: { anchor: { x: number; y: number }; p1: { x: number; y: number }; p2: { x: number; y: number } } | null) => void) | null = null;
  open = false;

  constructor(private host: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'lens';
    this.root.innerHTML = `
      <div class="lens-ring">
        <canvas class="lens-canvas" aria-hidden="true"></canvas>
        <div class="lens-glare"></div>
      </div>
      <div class="lens-caption" aria-live="polite"></div>
      <button type="button" class="lens-close btn btn-secondary btn-sm" aria-label="סגור את הזכוכית המגדלת">${icon('x')}</button>`;
    host.append(this.root);
    this.canvas = this.root.querySelector('canvas')!;
    this.ctx = this.canvas.getContext('2d')!;
    this.captionEl = this.root.querySelector('.lens-caption')!;
    this.root.querySelector('.lens-close')!.addEventListener('click', () => this.close());
    this.resizeCanvas();
  }

  setScene(scene: LensScene | null) {
    this.scene = scene;
  }

  private resizeCanvas() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = this.canvas.height = this.size * dpr;
    this.canvas.style.width = this.canvas.style.height = this.size + 'px';
    const k = (dpr * this.size) / ParticleLens.LOGICAL;
    this.ctx.setTransform(k, 0, 0, k, 0, 0);
    this.root.style.width = this.root.style.height = this.size + 'px';
  }

  /** פותח את העדשה בזום חלק מנקודת העיגון (בקואורדינטות של ה-host) */
  show(anchor: { x: number; y: number }, at?: { x: number; y: number }) {
    // ברירת מחדל: פינה עליונה, מתחת לכפתור הזכוכית המגדלת
    const target = at ?? { x: 24 + this.size / 2, y: 68 + this.size / 2 };
    this.open = true;
    this.root.classList.add('is-open');
    gsap.killTweensOf(this.root);
    gsap.fromTo(this.root,
      { left: anchor.x - this.size / 2, top: anchor.y - this.size / 2, scale: 0.08, opacity: 0 },
      { left: target.x - this.size / 2, top: target.y - this.size / 2, scale: 1, opacity: 1, duration: 0.9, ease: 'power3.inOut',
        onUpdate: () => this.drawConnector(anchor),
        // בסוף הזום מסירים את ה-transform, כדי שהעדשה לא תישאר שכבה מורכבת
        onComplete: () => { gsap.set(this.root, { clearProps: 'transform' }); this.drawConnector(anchor); } });
    this.loop();
  }

  close() {
    if (!this.open) return;
    this.open = false;
    gsap.to(this.root, { scale: 0.08, opacity: 0, duration: 0.45, ease: 'power2.in', onComplete: () => {
      this.root.classList.remove('is-open');
      cancelAnimationFrame(this.raf);
    } });
    this.onConnector?.(null);
  }

  private drawConnector(anchor: { x: number; y: number }) {
    const left = parseFloat(this.root.style.left) || 0, top = parseFloat(this.root.style.top) || 0;
    const cx = left + this.size / 2, cy = top + this.size / 2;
    const s = Number(gsap.getProperty(this.root, 'scale')) || 1;
    // הקווים נעצרים מעט לפני מסגרת העדשה (לא נכנסים מתחתיה)
    const R = (this.size / 2 + 26) * s;
    const dx = anchor.x - cx, dy = anchor.y - cy;
    const d = Math.hypot(dx, dy) || 1;
    // נקודות ההשקה מנקודת העיגון אל מעגל העדשה
    const a = Math.atan2(dy, dx), beta = Math.acos(Math.min(1, R / d));
    const p1 = { x: cx + R * Math.cos(a + beta), y: cy + R * Math.sin(a + beta) };
    const p2 = { x: cx + R * Math.cos(a - beta), y: cy + R * Math.sin(a - beta) };
    if (Number.isFinite(p1.x) && Number.isFinite(p2.x)) this.onConnector?.({ anchor, p1, p2 });
  }

  /** מצייר פריים אחד (גם בלי לולאה, לצילומי מסך) */
  render(dt = 0) {
    const ctx = this.ctx, w = ParticleLens.LOGICAL, h = ParticleLens.LOGICAL;
    ctx.clearRect(0, 0, w, h);
    const bg = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
    bg.addColorStop(0, '#FFFFFF');
    bg.addColorStop(1, '#E6ECF3');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    if (this.scene) {
      this.scene.update(dt, w, h);
      this.scene.draw(ctx, w, h, this.sprites);
      const cap = this.scene.caption?.() ?? '';
      if (this.captionEl.innerHTML !== cap) this.captionEl.innerHTML = cap;
    }
  }

  private loop = () => {
    cancelAnimationFrame(this.raf);
    const tick = () => {
      if (!this.open) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.render(dt);
      this.raf = requestAnimationFrame(tick);
    };
    this.last = performance.now();
    this.raf = requestAnimationFrame(tick);
  };

  destroy() {
    cancelAnimationFrame(this.raf);
    this.root.remove();
  }
}
