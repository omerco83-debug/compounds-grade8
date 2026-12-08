/**
 * נגן החלק: מציג מסך אחרי מסך, שומר זמנים, פותח בלוקים נעולים,
 * ומאפשר להמשיך רק כשהמשימות הנדרשות במסך הושלמו.
 */
import type { PartContent, Screen, Block } from './types';
import type { Store } from './store';
import { BLOCKS } from './blocks';
import { makeRng, type BlockCtx, type BlockInstance } from './ctx';
import { h, rt } from './ui';
import { icon } from '../ui/icons';
import type { SyncStatus } from '../data';

export interface PlayerOptions {
  preview: boolean;
  onHome(): void;
}

interface Mounted { block: Block; inst: BlockInstance | null; slot: HTMLElement }

export class PartPlayer {
  readonly root: HTMLElement;
  private main: HTMLElement;
  private screen!: Screen;
  private mounted: Mounted[] = [];
  private actions: Record<string, (...a: any[]) => any> = {};
  private tick = 0;
  private els: Record<string, HTMLElement> = {};

  constructor(host: HTMLElement, readonly part: PartContent, readonly store: Store, private opts: PlayerOptions) {
    this.root = h('div', 'player');
    const s = store.p.student;
    this.root.innerHTML = `
      <header class="app-header p-header">
        <button type="button" class="btn btn-ghost btn-icon" data-el="home" aria-label="למסך הבית">${icon('home')}</button>
        <div class="brand"><span class="brand-mark">${icon('atom')}</span><span>${part.title}</span></div>
        <span class="crumbs" data-el="crumb"></span>
        <span class="spacer"></span>
        <div class="p-progress"><span class="muted" data-el="count"></span><div class="progress"><span data-el="bar"></span></div></div>
        <button type="button" class="btn btn-secondary btn-sm" data-el="mapBtn" aria-expanded="false">${icon('menu')} מפת החלק</button>
        <span class="sync-chip" hidden></span>
        ${opts.preview ? '<span class="tag tag-teacher">תצוגת מורה: בלי נעילות</span>' : `<span class="student-chip">${icon('user')} ${s.name} · ${s.cls}</span>`}
      </header>
      <main class="p-main" data-el="main"></main>
      <footer class="p-footer">
        <button type="button" class="btn btn-secondary" data-el="back">${icon('arrowRight')} הקודם</button>
        <span class="p-pos muted" data-el="pos"></span>
        <span class="p-todo" data-el="todo" aria-live="polite"></span>
        <button type="button" class="btn btn-primary" data-el="next">המשך ${icon('arrowLeft')}</button>
      </footer>
      <div class="p-scrim" data-el="scrim" hidden></div>
      <aside class="p-map" data-el="map" hidden aria-label="מפת החלק"></aside>`;
    host.appendChild(this.root);
    this.root.querySelectorAll<HTMLElement>('[data-el]').forEach((e) => (this.els[e.dataset.el!] = e));
    this.main = this.els.main;
    this.els.home.addEventListener('click', () => opts.onHome());
    this.els.back.addEventListener('click', () => this.back());
    this.els.next.addEventListener('click', () => this.next());
    this.els.mapBtn.addEventListener('click', () => this.toggleMap());
    this.els.scrim.addEventListener('click', () => this.toggleMap(false));
    this.tick = window.setInterval(() => { store.tickScreen(); store.save(); }, 15000);
    // מצב השמירה בשרת (רק כשיש חיבור ל-Google Sheets)
    const chip = this.root.querySelector<HTMLElement>('.sync-chip')!;
    (store.adapterRef as { onStatus?: (f: (s: SyncStatus) => void) => void }).onStatus?.((s) => {
      if (!chip.isConnected && chip.dataset.used) return;
      chip.dataset.used = '1';
      chip.hidden = s.online && !s.pending;
      chip.className = `sync-chip ${s.online ? 'is-pending' : 'is-offline'}`;
      chip.innerHTML = s.online ? `${icon('upload')} שומר…` : `${icon('info')} אין חיבור · נשמר במחשב ויישלח אחר כך`;
    });
    (window as any).__unit = Object.assign((window as any).__unit ?? {}, { player: this, act: (n: string, ...a: any[]) => this.actions[n]?.(...a), actions: () => Object.keys(this.actions) });
  }

  get progress() { return (this.store.p.parts[this.part.id] ??= { current: this.part.screens[0].id, maxIndex: 0, startedAt: Date.now() }); }
  private allScreens() { return [...this.part.screens, ...(this.part.homework ?? [])]; }
  private indexOf(id: string) { return this.part.screens.findIndex((s) => s.id === id); }
  private isHomework(id: string) { return !!this.part.homework?.some((s) => s.id === id); }

  canOpen(id: string) {
    if (this.opts.preview) return true;
    if (this.isHomework(id)) return !!this.progress.finishedAt || this.progress.maxIndex >= this.part.screens.length - 1;
    const i = this.indexOf(id);
    return i >= 0 && i <= this.progress.maxIndex;
  }

  open(id?: string) {
    const target = id && this.allScreens().some((s) => s.id === id) && this.canOpen(id) ? id : this.progress.current;
    const screen = this.allScreens().find((s) => s.id === target) ?? this.part.screens[0];
    this.unmount();
    this.screen = screen;
    if (!this.isHomework(screen.id)) this.progress.current = screen.id;
    this.store.enterScreen(screen.id);
    history.replaceState(null, '', `#/${this.part.id}/${screen.id}`);
    this.render();
  }

  private unmount() {
    if (this.screen) this.store.leaveScreen(this.screen.id);
    for (const m of this.mounted) m.inst?.destroy?.();
    this.mounted = [];
    this.actions = {};
    this.main.innerHTML = '';
  }

  private ctx(): BlockCtx {
    return {
      store: this.store,
      part: this.part,
      screenId: this.screen.id,
      preview: this.opts.preview,
      rng: (tag) => makeRng(this.store.key, tag),
      changed: () => this.changed(),
      log: (type, data = {}) => this.store.log(type, data),
      goTo: (id) => this.open(id),
      expose: (name, fn) => (this.actions[name] = fn),
    };
  }

  private render() {
    const sc = this.screen;
    const section = this.part.sections.find((s) => s.id === sc.section);
    const eyebrow = this.isHomework(sc.id) ? 'שיעורי בית' : section?.title ?? '';
    let body: HTMLElement;
    let stage: HTMLElement | undefined;
    if (sc.layout === 'sim') {
      const wrap = h('div', 'sim-screen no-controls unit-sim');
      const card = h('section', 'card task-card');
      card.innerHTML = `<div class="eyebrow">${eyebrow}</div><h2 class="card-title">${rt(sc.title)}</h2>`;
      body = h('div', 'side-body');
      card.appendChild(body);
      stage = h('section', 'stage');
      stage.setAttribute('aria-label', sc.title);
      wrap.append(card, stage);
      this.main.appendChild(wrap);
      this.main.classList.remove('is-column');
    } else {
      const col = h('div', 'col-screen');
      body = h('div', 'col-inner');
      body.innerHTML = `<div class="eyebrow">${eyebrow}</div><h1 class="col-title">${rt(sc.title)}</h1>`;
      col.appendChild(body);
      this.main.appendChild(col);
      this.main.classList.add('is-column');
    }
    const blocks: { b: Block; isStage: boolean }[] = [...(sc.stage ? [{ b: sc.stage, isStage: true }] : []), ...sc.blocks.map((b) => ({ b, isStage: false }))];
    for (const { b, isStage } of blocks) {
      const slot = h('div', 'blk-slot');
      body.appendChild(slot);
      const m: Mounted = { block: b, inst: null, slot };
      this.mounted.push(m);
      if (isStage) (m as any).stage = stage;
    }
    this.mountReady();
    this.updateChrome();
    this.main.scrollTop = 0;
  }

  /** מציג בלוקים שאינם נעולים (או שהבלוק שהם תלויים בו הושלם) */
  private mountReady() {
    const noted = new Set<string>();
    for (const m of this.mounted) {
      if (m.inst) continue;
      const [depId, depKey] = (m.block.after ?? '').split('@');
      const dep = depId ? this.mounted.find((x) => x.block.id === depId) : null;
      const open = this.opts.preview || !dep || (depKey ? dep.inst?.reached?.(depKey) ?? false : dep.inst?.done() ?? false);
      if (!open) {
        // הודעת נעילה אחת לכל משימה שממתינים לה; משבצת סרטון חיצוני לא מוצגת בכלל עד שנפתחת
        const quiet = m.block.type === 'external-video' || noted.has(dep!.block.id);
        noted.add(dep!.block.id);
        if (quiet) { m.slot.innerHTML = ''; continue; }
        if (!m.slot.innerHTML) {
          const t = dep?.block.type;
          const msg = t === 'video' ? 'השאלות ייפתחו אחרי שתצפה ברוב הסרטון.'
            : t === 'lab' ? 'השאלות ייפתחו אחרי שתבצע את הניסוי.'
            : t === 'reaction-sim' ? 'השאלות ייפתחו אחרי שתצפה בתגובה עד הסוף.'
            : 'החלק הזה ייפתח אחרי שתסיים את המשימה שלמעלה.';
          m.slot.innerHTML = `<div class="locked-note">${icon('lock')} ${msg}</div>`;
        }
        continue;
      }
      m.slot.innerHTML = '';
      const factory = BLOCKS[m.block.type];
      if (!factory) { m.slot.textContent = `סוג בלוק לא מוכר: ${m.block.type}`; continue; }
      m.inst = factory(m.block, { main: m.slot, stage: (m as any).stage }, this.ctx());
      if (m.block.required === false) m.inst.required = false;
      if (dep && !this.opts.preview) m.slot.classList.add('just-opened');
    }
  }

  private changed() {
    this.mountReady();
    this.updateChrome();
  }

  private screenComplete() {
    return this.mounted.every((m) => !m.inst ? m.block.required === false || !BLOCKS[m.block.type] : !m.inst.required || m.inst.done());
  }

  private updateChrome() {
    const sc = this.screen;
    const i = this.indexOf(sc.id);
    const n = this.part.screens.length;
    const hw = this.isHomework(sc.id);
    const section = this.part.sections.find((s) => s.id === sc.section);
    this.els.crumb.textContent = hw ? 'שיעורי בית' : `${section?.title ?? ''} · כ-${section?.minutes ?? ''} דקות`;
    const doneCount = this.part.screens.filter((s) => this.store.p.screens[s.id]?.done).length;
    this.els.count.textContent = `${doneCount} מתוך ${n} מסכים`;
    this.els.bar.style.width = `${(doneCount / n) * 100}%`;
    this.els.pos.textContent = hw ? '' : `מסך ${i + 1} מתוך ${n}`;
    const complete = this.screenComplete();
    if (complete && !hw) this.store.markScreenDone(sc.id);
    if (complete && hw) this.store.markScreenDone(sc.id);
    const pendingTodo = this.mounted.find((m) => m.inst && m.inst.required && !m.inst.done())?.inst?.todo
      ?? (this.mounted.some((m) => !m.inst && m.block.required !== false) ? 'השלם את המשימה כדי לפתוח את ההמשך' : '');
    this.els.todo.innerHTML = complete || this.opts.preview ? '' : `${icon('info')} כדי להמשיך: ${pendingTodo || 'השלם את המשימות'}`;
    const next = this.els.next as HTMLButtonElement;
    const back = this.els.back as HTMLButtonElement;
    if (hw) {
      back.innerHTML = `${icon('arrowRight')} לסיכום החלק`;
      back.disabled = false;
      next.innerHTML = `${icon('home')} למסך הבית`;
      next.disabled = false;
    } else {
      back.innerHTML = `${icon('arrowRight')} הקודם`;
      back.disabled = i <= 0;
      next.innerHTML = i === n - 1 ? `${icon('home')} למסך הבית` : `המשך ${icon('arrowLeft')}`;
      next.disabled = !(complete || this.opts.preview);
    }
    this.renderMap();
  }

  next() {
    const sc = this.screen;
    if (this.isHomework(sc.id)) { this.opts.onHome(); return; }
    const i = this.indexOf(sc.id);
    if (!(this.screenComplete() || this.opts.preview)) return;
    this.store.markScreenDone(sc.id);
    if (i >= this.part.screens.length - 1) { this.opts.onHome(); return; }
    this.progress.maxIndex = Math.max(this.progress.maxIndex, i + 1);
    this.open(this.part.screens[i + 1].id);
  }

  back() {
    const sc = this.screen;
    if (this.isHomework(sc.id)) { this.open(this.part.screens[this.part.screens.length - 1].id); return; }
    const i = this.indexOf(sc.id);
    if (i > 0) this.open(this.part.screens[i - 1].id);
  }

  private toggleMap(force?: boolean) {
    const open = force ?? this.els.map.hidden;
    this.els.map.hidden = !open;
    this.els.scrim.hidden = !open;
    this.els.mapBtn.setAttribute('aria-expanded', String(open));
  }

  private renderMap() {
    const cur = this.screen.id;
    const secs = this.part.sections.map((sec) => {
      const items = this.part.screens.filter((s) => s.section === sec.id).map((s) => {
        const done = this.store.p.screens[s.id]?.done;
        const can = this.canOpen(s.id);
        const st = s.id === cur ? 'is-current' : done ? 'is-done' : can ? '' : 'is-locked';
        return `<li class="${st}"><button type="button" data-go="${s.id}" ${can ? '' : 'disabled'}>${icon(done ? 'check' : can ? 'arrowLeft' : 'lock')}<span>${rt(s.title)}</span></button></li>`;
      }).join('');
      return `<div class="map-sec"><div class="map-sec-title">${sec.title} <span class="muted">· ${sec.minutes} דק'</span></div><ol>${items}</ol></div>`;
    }).join('');
    const hw = (this.part.homework ?? []).map((s) => {
      const can = this.canOpen(s.id);
      return `<li class="${s.id === cur ? 'is-current' : can ? '' : 'is-locked'}"><button type="button" data-go="${s.id}" ${can ? '' : 'disabled'}>${icon(can ? 'camera' : 'lock')}<span>${rt(s.title)}</span></button></li>`;
    }).join('');
    this.els.map.innerHTML = `
      <div class="map-head"><strong>${this.part.title}</strong><button type="button" class="btn btn-ghost btn-icon" data-close aria-label="סגור">${icon('x')}</button></div>
      ${secs}
      ${hw ? `<div class="map-sec"><div class="map-sec-title">שיעורי בית</div><ol>${hw}</ol></div>` : ''}`;
    this.els.map.querySelector('[data-close]')!.addEventListener('click', () => this.toggleMap(false));
    this.els.map.querySelectorAll<HTMLButtonElement>('[data-go]').forEach((b) => b.addEventListener('click', () => { this.toggleMap(false); this.open(b.dataset.go!); }));
  }

  destroy() {
    clearInterval(this.tick);
    this.unmount();
    this.store.flush();
    this.root.remove();
  }
}
