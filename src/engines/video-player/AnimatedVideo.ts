/**
 * נגן "סרטוני אנימציה" שנבנים בדפדפן (SVG + GSAP).
 * בקרים: נגן/השהה, קפיצה, מהירות, כתוביות, מסך מלא.
 * קריינות: אם קיים קובץ MP3, הוא השעון הראשי והאנימציה מסתנכרנת אליו. בלי קובץ, הכתוביות מספיקות.
 * מעקב צפייה: נרשם אילו שניות נצפו בפועל (לא קפיצות), ונפתחת התקדמות אחרי אחוז הצפייה הנדרש.
 */
import gsap from 'gsap';
import { richText } from '../../chem/formula';
import { icon } from '../../ui/icons';
import './video.css';

export interface Caption { start: number; end: number; text: string }
export interface Chapter { start: number; title: string }
export interface VideoDef {
  id: string; title: string; duration: number; audio?: string; requiredWatchPct?: number;
  chapters: Chapter[]; captions: Caption[];
}
export type SceneBuilder = (stage: SVGSVGElement, def: VideoDef) => gsap.core.Timeline;

export interface VideoEvent { type: string; t: number; [k: string]: unknown }
export interface VideoOptions {
  /** כתובת בסיס לקובצי הקול (ברירת מחדל: יחסית לאתר) */
  audioBase?: string;
  onProgress?: (p: { watchedPct: number; unlocked: boolean; watched: number[] }) => void;
  onEvent?: (e: VideoEvent) => void;
  /** שניות שכבר נצפו בכניסה קודמת (המשך מאיפה שעצר) */
  watchedBefore?: number[];
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export class AnimatedVideo {
  readonly root: HTMLElement;
  private tl: gsap.core.Timeline;
  private audio: HTMLAudioElement | null = null;
  private hasAudio = false;
  private playing = false;
  private speed = 1;
  private watched = new Set<number>();
  private lastT = 0;
  private raf = 0;
  private els: Record<string, HTMLElement> = {};
  private captionsOn = true;
  private unlocked = false;
  private scrubbing = false;

  constructor(container: HTMLElement, readonly def: VideoDef, build: SceneBuilder, private opts: VideoOptions = {}) {
    for (const s of opts.watchedBefore ?? []) this.watched.add(s);
    this.root = document.createElement('div');
    this.root.className = 'vp-root';
    this.root.tabIndex = 0;
    this.root.setAttribute('aria-label', `סרטון: ${def.title}`);
    this.root.innerHTML = `
      <div class="vp-frame">
        <svg class="vp-stage" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${def.title}"></svg>
        <div class="vp-caption" data-el="caption" aria-live="polite"></div>
        <button type="button" class="vp-bigplay" data-el="bigplay" aria-label="נגן">${icon('play')}</button>
      </div>
      <div class="vp-bar">
        <button type="button" class="vp-btn" data-act="play" aria-label="נגן">${icon('play')}</button>
        <span class="vp-time" data-el="time" dir="ltr">0:00 / ${fmt(def.duration)}</span>
        <div class="vp-track" data-el="track">
          <div class="vp-watched" data-el="watchedBar"></div>
          <div class="vp-fill" data-el="fill"></div>
          ${def.chapters.map((c) => `<span class="vp-chapter" style="left:${(c.start / def.duration) * 100}%" title="${c.title}"></span>`).join('')}
          <input type="range" class="vp-scrub" data-el="scrub" min="0" max="${def.duration * 10}" value="0" aria-label="מיקום בסרטון" dir="ltr">
        </div>
        <select class="vp-speed" data-el="speed" aria-label="מהירות">
          <option value="0.75">0.75×</option><option value="1" selected>1×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option>
        </select>
        <button type="button" class="vp-btn is-on" data-act="cc" aria-pressed="true" aria-label="כתוביות">${icon('captions')}</button>
        <button type="button" class="vp-btn" data-act="fs" aria-label="מסך מלא">${icon('fullscreen')}</button>
      </div>
      <div class="vp-meta">
        <span class="vp-chapter-name" data-el="chapter"></span>
        <span class="vp-audio" data-el="audioState">קריינות: כתוביות בלבד</span>
        <span class="vp-progress" data-el="progress"></span>
      </div>`;
    container.appendChild(this.root);
    this.root.querySelectorAll<HTMLElement>('[data-el]').forEach((e) => (this.els[e.dataset.el!] = e));

    const svg = this.root.querySelector<SVGSVGElement>('.vp-stage')!;
    this.tl = build(svg, def);
    this.tl.pause(0);
    this.tl.duration() < def.duration && this.tl.to({}, { duration: def.duration - this.tl.duration() });

    this.loadAudio();
    this.bind();
    this.render();
    this.emitProgress();
  }

  // ------------------------------------------------------------------ audio
  private loadAudio() {
    if (!this.def.audio) return;
    const src = (this.opts.audioBase ?? import.meta.env.BASE_URL) + this.def.audio;
    const a = new Audio();
    a.preload = 'auto';
    a.addEventListener('canplaythrough', () => {
      if (this.hasAudio) return;
      this.hasAudio = true;
      this.audio = a;
      this.els.audioState.textContent = 'קריינות: פעילה';
      this.els.audioState.classList.add('is-on');
      a.currentTime = this.time();
    }, { once: true });
    a.addEventListener('error', () => { this.hasAudio = false; this.audio = null; });
    a.addEventListener('ended', () => this.pause());
    a.src = src;
  }

  // ------------------------------------------------------------------ clock
  time(): number { return this.hasAudio && this.audio ? this.audio.currentTime : this.tl.time(); }

  play() {
    if (this.time() >= this.def.duration - 0.05) this.seek(0);
    this.playing = true;
    if (this.hasAudio && this.audio) { this.audio.playbackRate = this.speed; this.audio.play().catch(() => { this.hasAudio = false; this.tl.play(); }); }
    else { this.tl.timeScale(this.speed); this.tl.play(); }
    this.lastT = this.time();
    this.updatePlayBtn();
    this.log('play');
    this.loop();
  }

  pause() {
    this.playing = false;
    this.audio?.pause();
    this.tl.pause();
    this.updatePlayBtn();
    this.log('pause');
  }

  seek(t: number) {
    t = Math.max(0, Math.min(this.def.duration, t));
    this.tl.time(t, false);
    if (this.audio) this.audio.currentTime = t;
    this.lastT = t;
    this.render();
  }

  setSpeed(s: number) {
    this.speed = s;
    if (this.audio) this.audio.playbackRate = s;
    this.tl.timeScale(s);
    (this.els.speed as HTMLSelectElement).value = String(s);
    this.log('speed', { speed: s });
  }

  private loop() {
    cancelAnimationFrame(this.raf);
    const tick = () => {
      if (!this.playing) return;
      const t = this.time();
      if (this.hasAudio) this.tl.time(t, false);
      // רק התקדמות רציפה נחשבת כצפייה (לא קפיצות)
      if (t >= this.lastT && t - this.lastT < 1.2) {
        for (let s = Math.floor(this.lastT); s <= Math.floor(t); s++) if (s < this.def.duration) this.watched.add(s);
      }
      this.lastT = t;
      if (t >= this.def.duration) { this.pause(); this.log('ended'); }
      this.render();
      this.emitProgress();
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  // ------------------------------------------------------------------ UI
  private render() {
    const t = this.time();
    const d = this.def.duration;
    this.els.time.textContent = `${fmt(t)} / ${fmt(d)}`;
    (this.els.fill as HTMLElement).style.width = `${(t / d) * 100}%`;
    if (!this.scrubbing) (this.els.scrub as HTMLInputElement).value = String(Math.round(t * 10));
    const cap = this.def.captions.find((c) => t >= c.start && t < c.end);
    const html = cap && this.captionsOn ? `<span>${richText(cap.text)}</span>` : '';
    if (this.els.caption.innerHTML !== html) this.els.caption.innerHTML = html;
    const ch = [...this.def.chapters].reverse().find((c) => t >= c.start);
    this.els.chapter.textContent = ch ? `פרק: ${ch.title}` : '';
    this.els.bigplay.hidden = this.playing || t > 0.1;
  }

  private emitProgress() {
    const pct = this.watched.size / Math.ceil(this.def.duration);
    const need = this.def.requiredWatchPct ?? 0.8;
    const was = this.unlocked;
    this.unlocked = pct >= need;
    this.els.progress.innerHTML = this.unlocked
      ? `${icon('check')} נצפו ${Math.round(pct * 100)}%`
      : `נצפו ${Math.round(pct * 100)}% (נדרש ${Math.round(need * 100)}%)`;
    this.els.progress.classList.toggle('is-done', this.unlocked);
    // מקטעים שנצפו על הציר
    this.els.watchedBar.style.background = this.watchedGradient();
    this.opts.onProgress?.({ watchedPct: pct, unlocked: this.unlocked, watched: [...this.watched].sort((a, b) => a - b) });
    if (this.unlocked && !was) this.log('unlocked', { pct });
  }

  private watchedGradient() {
    const d = Math.ceil(this.def.duration);
    const stops: string[] = [];
    let inRun = false;
    for (let s = 0; s <= d; s++) {
      const w = this.watched.has(s);
      if (w !== inRun) {
        const p = (s / d) * 100;
        stops.push(`${inRun ? 'rgba(36,87,163,.25)' : 'transparent'} ${p}%`, `${w ? 'rgba(36,87,163,.25)' : 'transparent'} ${p}%`);
        inRun = w;
      }
    }
    return stops.length ? `linear-gradient(to right, transparent 0%, ${stops.join(', ')}, ${inRun ? 'rgba(36,87,163,.25)' : 'transparent'} 100%)` : 'none';
  }

  private updatePlayBtn() {
    const b = this.root.querySelector<HTMLButtonElement>('[data-act="play"]')!;
    b.innerHTML = icon(this.playing ? 'pause' : 'play');
    b.setAttribute('aria-label', this.playing ? 'השהה' : 'נגן');
    this.render();
  }

  private bind() {
    const toggle = () => (this.playing ? this.pause() : this.play());
    this.root.querySelector('[data-act="play"]')!.addEventListener('click', toggle);
    this.els.bigplay.addEventListener('click', toggle);
    this.root.querySelector('.vp-stage')!.addEventListener('click', toggle);
    const scrub = this.els.scrub as HTMLInputElement;
    scrub.addEventListener('input', () => { this.scrubbing = true; this.seek(Number(scrub.value) / 10); });
    scrub.addEventListener('change', () => { this.scrubbing = false; this.log('seek', { to: Number(scrub.value) / 10 }); });
    this.els.speed.addEventListener('change', () => this.setSpeed(Number((this.els.speed as HTMLSelectElement).value)));
    const cc = this.root.querySelector<HTMLButtonElement>('[data-act="cc"]')!;
    cc.addEventListener('click', () => {
      this.captionsOn = !this.captionsOn;
      cc.setAttribute('aria-pressed', String(this.captionsOn));
      cc.classList.toggle('is-on', this.captionsOn);
      this.render();
    });
    this.root.querySelector('[data-act="fs"]')!.addEventListener('click', () => {
      if (document.fullscreenElement) document.exitFullscreen(); else this.root.requestFullscreen?.();
    });
    this.root.addEventListener('keydown', (e) => {
      if (e.key === ' ') { e.preventDefault(); toggle(); }
      // ציר הזמן מוצג משמאל לימין, כמו בכל נגן
      if (e.key === 'ArrowRight') this.seek(this.time() + 5);
      if (e.key === 'ArrowLeft') this.seek(this.time() - 5);
    });
  }

  private log(type: string, d: Record<string, unknown> = {}) {
    this.opts.onEvent?.({ type, t: Date.now(), videoT: Math.round(this.time() * 10) / 10, video: this.def.id, ...d });
  }

  getWatched() { return [...this.watched]; }
  isUnlocked() { return this.unlocked; }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.audio?.pause();
    this.tl.kill();
    this.root.remove();
  }
}
