/**
 * מצב התלמיד ביחידה: תשובות, ניסיונות, רמזים, זמנים, ניבויים, צפייה בסרטונים ולוג פעולות.
 * כל שינוי נשמר דרך שכבת הנתונים (adapter), עם השהיה קצרה כדי לא לשמור בכל הקשה.
 */
import { getAdapter, studentKey, type DataAdapter, type ItemResult, type Progress, type UnitEvent } from '../data';

const SAVE_DELAY = 600;

export class Store {
  p: Progress;
  private adapter: DataAdapter;
  private events: UnitEvent[] = [];
  private timer = 0;
  private listeners = new Set<() => void>();
  /** ההתקדמות הוחלפה במיזוג עם השרת: לא שומרים יותר מהעותק הזה, והדף נטען מחדש */
  private replaced = false;
  currentScreen = '';

  constructor(p: Progress, adapter = getAdapter()) {
    this.p = p;
    this.adapter = adapter;
    window.addEventListener('pagehide', () => this.flush(true, true));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') this.flush(true); });
    // בשרת הייתה התקדמות אחרת של התלמיד (למשל התחיל במחשב שלא הצליח לטעון): ממשיכים מהמיזוג
    (adapter as { onReplaced?: (f: (k: string, p: Progress) => void) => void }).onReplaced?.((k, merged) => {
      if (k !== this.p.student.key || this.replaced) return;
      this.replaced = true;
      this.p = merged;
      clearTimeout(this.timer);
      location.reload();
    });
    // בדיקת המורה מגיעה מהשרת (בתשובה לשמירה): מעדכנים בלי לשמור שוב
    (adapter as { onReview?: (f: (k: string, r: Progress['review'] | null) => void) => void }).onReview?.((k, r) => {
      if (k !== this.p.student.key) return;
      if (r) this.p.review = r; else delete this.p.review;
      this.listeners.forEach((f) => f());
    });
  }

  static fresh(name: string, cls: string): Progress {
    const now = Date.now();
    return {
      v: 1, student: { key: studentKey(cls, name), name: name.trim().replace(/\s+/g, ' '), cls },
      createdAt: now, updatedAt: now, parts: {}, screens: {}, items: {}, data: {}, predictions: {},
      videos: {}, media: {}, self: {}, personal: {},
    };
  }

  static async open(name: string, cls: string, adapter = getAdapter()): Promise<{ store: Store; returning: boolean }> {
    const key = studentKey(cls, name);
    const saved = await adapter.loadProgress(key);
    const store = new Store(saved ?? Store.fresh(name, cls), adapter);
    store.log(saved ? 'login-return' : 'login-new', {});
    store.save();
    return { store, returning: !!saved };
  }

  get key() { return this.p.student.key; }

  onChange(fn: () => void) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  // ------------------------------------------------------------------ פריטים (שאלות ומשימות)
  item(id: string, kind = 'task'): ItemResult {
    return (this.p.items[id] ??= { kind, attempts: 0, hints: 0, correct: null, final: false, answers: [], misconceptions: [] });
  }

  updateItem(id: string, patch: Partial<ItemResult>, kind?: string) {
    const it = this.item(id, kind);
    Object.assign(it, patch);
    it.firstAt ??= Date.now();
    if (patch.final && !it.finishedAt) it.finishedAt = Date.now();
    this.save();
    return it;
  }

  addMisconception(id: string, code?: string) {
    if (!code) return;
    const it = this.item(id);
    if (!it.misconceptions.includes(code)) it.misconceptions.push(code);
  }

  // ------------------------------------------------------------------ מצב רכיבים
  getData<T>(id: string): T | undefined { return this.p.data[id] as T | undefined; }
  setData(id: string, v: unknown) { this.p.data[id] = v; this.save(); }

  // ------------------------------------------------------------------ זמנים במסכים
  enterScreen(id: string) {
    const now = Date.now();
    const s = (this.p.screens[id] ??= { timeMs: 0, visits: 0, firstAt: now, lastAt: now, done: false });
    s.visits++;
    s.lastAt = now;
    this.currentScreen = id;
    this.log('screen-enter', { screen: id });
    this.save();
  }

  leaveScreen(id: string) {
    const s = this.p.screens[id];
    if (!s) return;
    const now = Date.now();
    s.timeMs += Math.max(0, now - s.lastAt);
    s.lastAt = now;
    this.log('screen-leave', { screen: id, ms: s.timeMs });
    this.save();
  }

  /** זמן שעבר במסך הנוכחי נצבר גם בלי לעזוב אותו (לשמירה תקופתית) */
  tickScreen() {
    const s = this.p.screens[this.currentScreen];
    if (!s) return;
    const now = Date.now();
    s.timeMs += Math.max(0, now - s.lastAt);
    s.lastAt = now;
  }

  markScreenDone(id: string) {
    const s = this.p.screens[id];
    if (s && !s.done) { s.done = true; this.log('screen-done', { screen: id }); this.save(); }
  }

  // ------------------------------------------------------------------ לוג
  log(type: string, data: Record<string, unknown> = {}) {
    this.events.push({ t: Date.now(), type, screen: this.currentScreen || undefined, ...data });
    this.save();
  }

  // ------------------------------------------------------------------ שמירה
  save() {
    this.p.updatedAt = Date.now();
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.flush(false), SAVE_DELAY);
    this.listeners.forEach((f) => f());
  }

  /**
   * שמירה במחשב ובתור. urgent: לשלוח לשרת עכשיו (סיום חלק, יציאה, מעבר לכרטיסייה אחרת),
   * אחרת השליחה מתאחדת עם השמירות הבאות ויוצאת תוך כמה שניות. unloading: הדף נסגר
   */
  async flush(urgent = true, unloading = false) {
    if (this.replaced) return;
    clearTimeout(this.timer);
    this.tickScreen();
    const ev = this.events.splice(0);
    await Promise.all([this.adapter.saveProgress(this.p), this.adapter.appendEvents(this.key, ev)]);
    if (urgent) await (this.adapter as { syncNow?: (u?: boolean) => Promise<boolean> }).syncNow?.(unloading);
  }

  get adapterRef() { return this.adapter; }
}
