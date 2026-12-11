/**
 * אחסון מרוחק: Google Apps Script (גיליון + דרייב של המורה), עם תור לשליחה כשאין רשת.
 *
 * כל כתיבה נשמרת קודם במחשב (LocalAdapter), ואז נכנסת לתור ב-localStorage.
 * התור לא נשלח בכל הקשה: כל כמה שניות (SYNC_DELAY) נשלחת בקשה אחת שמאחדת את ההתקדמות ואת האירועים,
 * ומיד כשסוגרים את הדף או מסיימים חלק (syncNow). כך גם 120 תלמידים במקביל לא מעמיסים על השרת.
 * אם השליחה נכשלת התור נשאר, וננסה שוב (עם המתנה שגדלה) וכשהרשת חוזרת. שום דבר לא הולך לאיבוד.
 */
import type { DataAdapter, MediaRecord, MediaUpload, Progress, Review, UnitEvent } from './adapter';
import { LocalAdapter } from './localAdapter';
import { getCode, isAuthError } from './auth';

// לכל משימה בתור מצורף הקוד של התלמיד ששלח אותה, כדי שתישלח נכון גם אם תלמיד אחר נכנס בינתיים באותו מחשב
type Job = { id?: string; code?: string } & (
  | { op: 'save'; key: string }
  | { op: 'events'; key: string; events: UnitEvent[] }
  | { op: 'upload'; key: string; mediaId: string; name: string; cls: string; taskId: string; kind: 'audio' | 'photo'; mime: string; durationSec?: number; source: string; at: number });

export interface SyncStatus { pending: number; online: boolean; error?: string; lastSync?: number }

const QUEUE = 'cmp8:queue';
const RETRY = [3000, 8000, 20000, 45000];
const MAX_EVENTS_PER_SYNC = 450;

export interface RemoteOptions {
  /** המתנה לפני שליחה רגילה (מ"ש), ועוד תוספת אקראית כדי שכל הכיתה לא תשלח באותה שנייה */
  syncDelay: number;
  syncJitter: number;
  /** המתנה לפני ניסיון חוזר בכניסה ובטעינה */
  retryGap: number;
}
const DEFAULTS: RemoteOptions = { syncDelay: 25000, syncJitter: 15000, retryGap: 1500 };

export type Transport = (body: Record<string, unknown>, timeoutMs?: number, keepalive?: boolean) => Promise<any>;

/** שליחה ל-Apps Script: text/plain כדי שהדפדפן לא ישלח בקשת OPTIONS (ש-Apps Script לא עונה עליה) */
export function fetchTransport(url: string): Transport {
  return async (body, timeoutMs = 25000, keepalive = false) => {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const text = JSON.stringify(body);
      // keepalive: הבקשה ממשיכה גם אם הדף נסגר (רק לבקשות קטנות מ-64KB)
      const res = await fetch(url, { method: 'POST', body: text, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: ctl.signal, redirect: 'follow', keepalive: keepalive && text.length < 60000 });
      if (!res.ok) throw new Error('http ' + res.status);
      const data = await res.json();
      if (!data.ok) throw new Error(data.error ?? 'server');
      return data;
    } finally { clearTimeout(t); }
  };
}

const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * מיזוג כשבשרת יש התקדמות אחרת של אותו תלמיד (למשל התחיל מחדש במחשב שלא הצליח לטעון):
 * הבסיס הוא מה שבשרת; מה שנעשה רק במחשב הזה נוסף, ובמשימה שקיימת בשניהם נשאר מה שמתקדם יותר.
 */
export function mergeProgress(server: Progress, here: Progress): Progress {
  const rank = (v: any) => (v && typeof v === 'object' ? (v.finishedAt ? 4 : 0) + (v.done || v.final ? 2 : 0) + (Number(v.maxIndex) || 0) / 1000 : 0);
  const out: Progress = structuredClone(server);
  for (const m of ['parts', 'screens', 'items', 'data', 'predictions', 'videos', 'media', 'self', 'personal'] as const) {
    const a = (server[m] ?? {}) as Record<string, unknown>, b = (here[m] ?? {}) as Record<string, unknown>;
    const res: Record<string, unknown> = { ...a };
    for (const k of Object.keys(b)) if (!(k in a) || rank(b[k]) > rank(a[k])) res[k] = b[k];
    (out as any)[m] = res;
  }
  out.updatedAt = Date.now();
  return out;
}

export class RemoteAdapter implements DataAdapter {
  readonly name = 'remote';
  readonly remote = true;
  private chain: Promise<boolean> = Promise.resolve(true);
  private retryIdx = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private dueAt = 0;
  private unloading = false;
  private inflight = new Set<string>();
  private opts: RemoteOptions;
  private listeners: ((s: SyncStatus) => void)[] = [];
  private reviewListeners: ((key: string, r: Review | null) => void)[] = [];
  private replacedListeners: ((key: string, p: Progress) => void)[] = [];
  private status: SyncStatus = { pending: 0, online: true };
  /** קבצים שהשרת דחה בגלל קוד (mediaId ← שגיאה), כדי שהטלפון לא יראה "נשלח" */
  private rejected = new Map<string, string>();

  constructor(private send: Transport, readonly local = new LocalAdapter(), opts: Partial<RemoteOptions> = {}) {
    this.opts = { ...DEFAULTS, ...opts };
    this.status.pending = this.queue().length;
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => { this.retryIdx = 0; this.flush(); });
      if (this.status.pending) setTimeout(() => this.flush(), 500 + Math.random() * 2000);
    }
  }

  // ------------------------------------------------ תור
  private queue(): Job[] { try { return JSON.parse(localStorage.getItem(QUEUE) ?? '[]'); } catch { return []; } }
  private setQueue(q: Job[]) { localStorage.setItem(QUEUE, JSON.stringify(q)); this.emit({ pending: q.length }); }
  private enqueue(job: Job, urgent = false) {
    const q = this.queue();
    job.code ??= getCode();
    job.id = uid();
    const free = (j: Job) => !j.id || !this.inflight.has(j.id);
    const same = q.find((j) => j.op === 'save' && j.key === job.key && free(j));
    if (job.op === 'save' && same) { same.code = job.code; this.setQueue(q); }
    else {
      const last = q[q.length - 1];
      if (job.op === 'events' && last?.op === 'events' && free(last) && last.key === job.key && last.code === job.code && last.events.length < 400) last.events.push(...job.events);
      else q.push(job);
      this.setQueue(q);
    }
    this.schedule(urgent ? 0 : this.opts.syncDelay + Math.random() * this.opts.syncJitter);
  }
  /** מתזמן שליחה. אם כבר מתוזמנת שליחה מוקדמת יותר, היא נשארת */
  private schedule(ms: number) {
    const due = Date.now() + ms;
    if (this.timer !== null) {
      if (this.dueAt <= due) return;
      clearTimeout(this.timer);
    }
    this.dueAt = due;
    this.timer = setTimeout(() => { this.timer = null; this.flush(); }, ms);
  }

  /** שליחה עכשיו (סיום חלק, יציאה, סגירת הדף). unloading: הדף נסגר, שולחים בבקשה ששורדת את הסגירה */
  syncNow(unloading = false) {
    if (unloading) this.unloading = true;
    if (this.timer !== null) { clearTimeout(this.timer); this.timer = null; }
    return this.flush();
  }

  /** שולח את התור לפי הסדר. מחזיר true אם התור התרוקן. קריאות חופפות ממתינות זו לזו */
  flush(): Promise<boolean> {
    this.chain = this.chain.then(() => this.drain(), () => this.drain());
    return this.chain;
  }

  /** המשימה הראשונה בתור, ואיתה כל השמירות והאירועים של אותו תלמיד (בקשה אחת) */
  private nextBatch(q: Job[]): Job[] {
    const first = q[0];
    if (first.op === 'upload') return [first];
    const out: Job[] = [];
    let events = 0;
    for (const j of q) {
      if (j.op === 'upload' || j.key !== first.key || j.code !== first.code) continue;
      if (j.op === 'events') {
        if (out.some((x) => x.op === 'events') && events + j.events.length > MAX_EVENTS_PER_SYNC) continue;
        events += j.events.length;
      }
      out.push(j);
    }
    return out;
  }

  private removeJobs(batch: Job[]) {
    const ids = new Set(batch.map((j) => j.id));
    const rest = this.queue();
    const keep = rest.filter((j) => !(j.id ? ids.has(j.id) : batch.some((b) => JSON.stringify(b) === JSON.stringify(j))));
    this.setQueue(keep);
  }

  private async drain(): Promise<boolean> {
    try {
      for (;;) {
        const q = this.queue();
        if (!q.length) { this.retryIdx = 0; this.emit({ online: true, error: undefined, lastSync: Date.now() }); return true; }
        const batch = this.nextBatch(q);
        batch.forEach((j) => j.id && this.inflight.add(j.id));
        try { await this.run(batch); }
        catch (e) {
          const msg = String((e as Error)?.message ?? e);
          if (isAuthError(msg)) {
            // השרת לא יקבל את המשימות האלה לעולם (למשל המורה החליפה את הקוד). הן נשארות שמורות במחשב, ולא חוסמות את שאר התור
            this.removeJobs(batch);
            batch.forEach((j) => { if (j.op === 'upload') this.rejected.set(j.mediaId, msg); });
            this.emit({ error: msg });
            continue;
          }
          // המתנה שגדלה, עם תוספת אקראית כדי שכל הכיתה לא תנסה שוב באותו רגע
          const base = RETRY[Math.min(this.retryIdx++, RETRY.length - 1)];
          this.emit({ online: false, error: msg });
          this.schedule(base * (0.7 + Math.random() * 0.6));
          return false;
        } finally {
          batch.forEach((j) => j.id && this.inflight.delete(j.id));
        }
        this.retryIdx = 0;
        this.removeJobs(batch);
      }
    } finally { this.unloading = false; }
  }

  private async run(batch: Job[]) {
    const first = batch[0];
    if (first.op === 'upload') {
      const blob = await this.local.getBlob(first.mediaId);
      if (!blob) return; // הקובץ נמחק מהדפדפן: אין מה לשלוח
      const { mediaId, op: _op, id: _id, ...meta } = first;
      await this.send({ op: 'upload', id: mediaId, ...meta, data: await toBase64(blob) }, 120000); // meta כולל את code
      return;
    }
    const key = first.key;
    const events = batch.flatMap((j) => (j.op === 'events' ? j.events : []));
    const progress = batch.some((j) => j.op === 'save') ? await this.local.loadProgress(key) : null;
    if (!progress && !events.length) return;
    const res = await this.send({ op: 'sync', key, code: first.code, events, ...(progress ? { progress } : {}) }, 30000, this.unloading);
    if (res.conflict) await this.resolveConflict(key, res.conflict as Progress, first.code);
    else if ('review' in res) this.applyReview(key, res.review ?? null);
  }

  /** בשרת יש התקדמות אחרת: ממזגים, שומרים במחשב, שולחים את המיזוג ומודיעים ליחידה לטעון מחדש */
  private async resolveConflict(key: string, server: Progress, code?: string) {
    const here = await this.local.loadProgress(key);
    const merged = here ? mergeProgress(server, here) : server;
    await this.local.saveProgress(merged);
    const q = this.queue();
    q.push({ op: 'save', key, code, id: uid() });
    this.setQueue(q);
    this.replacedListeners.forEach((f) => f(key, merged));
  }

  private applyReview(key: string, review: Review | null) {
    this.local.loadProgress(key).then((p) => {
      if (!p) return;
      if (JSON.stringify(p.review ?? null) === JSON.stringify(review)) return;
      if (review) p.review = review; else delete p.review;
      this.local.saveProgress(p);
      this.reviewListeners.forEach((f) => f(key, review));
    });
  }

  /** בדיקת שם, כיתה וקוד מול השרת. offline: אין חיבור, ממשיכים עם מה שיש במחשב */
  async login(key: string, code: string): Promise<{ ok: true; student: { name: string; cls: string } | null } | { ok: false; error: 'bad-code' | 'not-in-roster' | 'locked' | 'offline' }> {
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await this.send({ op: 'login', key, code }, 15000);
        this.emit({ online: true });
        return { ok: true, student: res.student ?? null };
      } catch (e) {
        const msg = String((e as Error)?.message ?? e);
        if (isAuthError(msg)) return { ok: false, error: msg };
        // השרת עמוס (למשל כל הכיתה נכנסת יחד): ניסיון נוסף אחד לפני שממשיכים בלי חיבור
        if (attempt === 0) { await sleep(this.opts.retryGap * (1 + Math.random())); continue; }
        this.emit({ online: false });
        return { ok: false, error: 'offline' };
      }
    }
  }

  // ------------------------------------------------ DataAdapter
  async loadProgress(key: string): Promise<Progress | null> {
    const local = await this.local.loadProgress(key);
    let remote: Progress | null = null;
    for (let attempt = 0; ; attempt++) {
      try { remote = (await this.send({ op: 'load', key, code: getCode() }, 15000)).progress ?? null; this.emit({ online: true }); break; }
      catch {
        if (attempt === 0) { await sleep(this.opts.retryGap * (1 + Math.random())); continue; }
        // אין חיבור: ממשיכים מהמחשב. אם בשרת יש התקדמות אחרת, השרת לא ידרוס אותה, והמיזוג יקרה בשליחה הבאה
        this.emit({ online: false });
        return local;
      }
    }
    if (remote && (!local || (remote.updatedAt ?? 0) >= (local.updatedAt ?? 0) || local.createdAt !== remote.createdAt)) {
      const use = local && local.createdAt !== remote.createdAt ? mergeProgress(remote, local) : remote;
      await this.local.saveProgress(use);
      if (use !== remote) this.enqueue({ op: 'save', key });
      return use;
    }
    if (local) {
      // המחשב הזה מעודכן יותר (עבד בלי רשת): שולחים, ולוקחים מהשרת רק את בדיקת המורה
      if (remote?.review) local.review = remote.review;
      await this.local.saveProgress(local);
      this.enqueue({ op: 'save', key });
    }
    return local;
  }

  async saveProgress(p: Progress) {
    await this.local.saveProgress(p);
    this.enqueue({ op: 'save', key: p.student.key });
  }

  async appendEvents(key: string, events: UnitEvent[]) {
    if (!events.length) return;
    await this.local.appendEvents(key, events);
    this.enqueue({ op: 'events', key, events: [...events] });
  }

  async uploadMedia(m: MediaUpload): Promise<MediaRecord> {
    const rec = await this.local.uploadMedia(m);
    this.enqueue({ op: 'upload', key: m.studentKey, mediaId: rec.id, name: m.studentName, cls: m.cls, taskId: m.taskId, kind: m.kind, mime: rec.mime, durationSec: m.durationSec, source: m.source, at: rec.at }, true);
    // בטלפון מחכים שהשליחה תסתיים, כדי שהתלמיד יידע שהקובץ באמת הגיע
    if (m.source === 'phone') {
      const ok = await this.syncNow();
      const denied = this.rejected.get(rec.id);
      if (denied) throw new Error(denied);
      if (!ok) throw new Error('offline');
    }
    return rec;
  }

  async listMedia(key: string, taskId: string): Promise<MediaRecord[]> {
    const mine = await this.local.listMedia(key, taskId);
    try {
      const res = await this.send({ op: 'listMedia', key, taskId, code: getCode() }, 10000);
      const ids = new Set(mine.map((r) => r.id));
      return [...mine, ...(res.records as MediaRecord[]).filter((r) => !ids.has(r.id))].sort((a, b) => a.at - b.at);
    } catch { return mine; }
  }

  // ------------------------------------------------ מצב
  onStatus(f: (s: SyncStatus) => void) { this.listeners.push(f); f(this.status); }
  onReview(f: (key: string, r: Review | null) => void) { this.reviewListeners.push(f); }
  /** ההתקדמות במחשב הוחלפה במיזוג עם השרת: היחידה צריכה לטעון אותה מחדש */
  onReplaced(f: (key: string, p: Progress) => void) { this.replacedListeners.push(f); }
  private emit(patch: Partial<SyncStatus>) {
    this.status = { ...this.status, ...patch, pending: patch.pending ?? this.queue().length };
    this.listeners.forEach((f) => f(this.status));
  }
}

async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
