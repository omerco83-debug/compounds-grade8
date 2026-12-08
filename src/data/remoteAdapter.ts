/**
 * אחסון מרוחק: Google Apps Script (גיליון + דרייב של המורה), עם תור לשליחה כשאין רשת.
 *
 * כל כתיבה נשמרת קודם במחשב (LocalAdapter), ואז נכנסת לתור ב-localStorage.
 * התור נשלח לפי הסדר; אם השליחה נכשלת הוא נשאר, וננסה שוב (עם המתנה שגדלה) וכשהרשת חוזרת.
 * כך תלמיד יכול להמשיך לעבוד גם בלי אינטרנט, ושום דבר לא הולך לאיבוד.
 */
import type { DataAdapter, MediaRecord, MediaUpload, Progress, Review, UnitEvent } from './adapter';
import { LocalAdapter } from './localAdapter';
import { getCode, isAuthError } from './auth';

// לכל משימה בתור מצורף הקוד של התלמיד ששלח אותה, כדי שתישלח נכון גם אם תלמיד אחר נכנס בינתיים באותו מחשב
type Job = { code?: string } & (
  | { op: 'save'; key: string }
  | { op: 'events'; key: string; events: UnitEvent[] }
  | { op: 'upload'; key: string; mediaId: string; name: string; cls: string; taskId: string; kind: 'audio' | 'photo'; mime: string; durationSec?: number; source: string; at: number });

export interface SyncStatus { pending: number; online: boolean; error?: string; lastSync?: number }

const QUEUE = 'cmp8:queue';
const RETRY = [3000, 8000, 20000, 60000];

export type Transport = (body: Record<string, unknown>, timeoutMs?: number) => Promise<any>;

/** שליחה ל-Apps Script: text/plain כדי שהדפדפן לא ישלח בקשת OPTIONS (ש-Apps Script לא עונה עליה) */
export function fetchTransport(url: string): Transport {
  return async (body, timeoutMs = 25000) => {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: ctl.signal, redirect: 'follow' });
      if (!res.ok) throw new Error('http ' + res.status);
      const data = await res.json();
      if (!data.ok) throw new Error(data.error ?? 'server');
      return data;
    } finally { clearTimeout(t); }
  };
}

export class RemoteAdapter implements DataAdapter {
  readonly name = 'remote';
  readonly remote = true;
  private flushing = false;
  private chain: Promise<boolean> = Promise.resolve(true);
  private retryIdx = 0;
  private timer: number | null = null;
  private listeners: ((s: SyncStatus) => void)[] = [];
  private reviewListeners: ((key: string, r: Review | null) => void)[] = [];
  private status: SyncStatus = { pending: 0, online: true };
  /** קבצים שהשרת דחה בגלל קוד (mediaId ← שגיאה), כדי שהטלפון לא יראה "נשלח" */
  private rejected = new Map<string, string>();

  constructor(private send: Transport, readonly local = new LocalAdapter()) {
    this.status.pending = this.queue().length;
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => { this.retryIdx = 0; this.flush(); });
      if (this.status.pending) setTimeout(() => this.flush(), 500);
    }
  }

  // ------------------------------------------------ תור
  private queue(): Job[] { try { return JSON.parse(localStorage.getItem(QUEUE) ?? '[]'); } catch { return []; } }
  private setQueue(q: Job[]) { localStorage.setItem(QUEUE, JSON.stringify(q)); this.emit({ pending: q.length }); }
  private enqueue(job: Job) {
    const q = this.queue();
    job.code ??= getCode();
    const same = q.find((j) => j.op === 'save' && j.key === job.key);
    if (job.op === 'save' && same) { same.code = job.code; this.setQueue(q); this.schedule(0); return; }
    const last = q[q.length - 1];
    if (job.op === 'events' && last?.op === 'events' && last.key === job.key && last.code === job.code && last.events.length < 400) last.events.push(...job.events);
    else q.push(job);
    this.setQueue(q);
    this.schedule(0);
  }
  private schedule(ms: number) {
    if (this.timer !== null) return;
    this.timer = window.setTimeout(() => { this.timer = null; this.flush(); }, ms);
  }

  /** שולח את התור לפי הסדר. מחזיר true אם התור התרוקן. קריאות חופפות ממתינות זו לזו */
  flush(): Promise<boolean> {
    this.chain = this.chain.then(() => this.drain(), () => this.drain());
    return this.chain;
  }

  private async drain(): Promise<boolean> {
    this.flushing = true;
    try {
      for (;;) {
        const q = this.queue();
        if (!q.length) { this.retryIdx = 0; this.emit({ online: true, error: undefined, lastSync: Date.now() }); return true; }
        const job = q[0];
        try { await this.run(job); }
        catch (e) {
          const msg = String((e as Error)?.message ?? e);
          if (isAuthError(msg)) {
            // השרת לא יקבל את המשימה הזו לעולם (למשל המורה החליפה את הקוד). היא נשארת שמורה במחשב, ולא חוסמת את שאר התור
            const rest = this.queue();
            const i = rest.findIndex((j) => JSON.stringify(j) === JSON.stringify(job));
            rest.splice(i >= 0 ? i : 0, 1);
            this.setQueue(rest);
            if (job.op === 'upload') this.rejected.set(job.mediaId, msg);
            this.emit({ error: msg });
            continue;
          }
          const delay = RETRY[Math.min(this.retryIdx++, RETRY.length - 1)];
          this.emit({ online: false, error: String((e as Error)?.message ?? e) });
          this.schedule(delay);
          return false;
        }
        const rest = this.queue();
        // ייתכן שנוספו משימות בזמן השליחה: מסירים רק את זו שנשלחה
        const i = rest.findIndex((j) => JSON.stringify(j) === JSON.stringify(job));
        rest.splice(i >= 0 ? i : 0, 1);
        this.setQueue(rest);
      }
    } finally { this.flushing = false; }
  }

  private async run(job: Job) {
    if (job.op === 'save') {
      const p = await this.local.loadProgress(job.key);
      if (!p) return;
      const res = await this.send({ op: 'save', progress: p, code: job.code });
      this.applyReview(job.key, res.review ?? null);
    } else if (job.op === 'events') {
      await this.send({ op: 'events', key: job.key, events: job.events, code: job.code });
    } else {
      const blob = await this.local.getBlob(job.mediaId);
      if (!blob) return; // הקובץ נמחק מהדפדפן: אין מה לשלוח
      const { mediaId, op: _op, ...meta } = job;
      await this.send({ op: 'upload', id: mediaId, ...meta, data: await toBase64(blob) }, 120000); // meta כולל את code
    }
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
    try {
      const res = await this.send({ op: 'login', key, code }, 15000);
      this.emit({ online: true });
      return { ok: true, student: res.student ?? null };
    } catch (e) {
      const msg = String((e as Error)?.message ?? e);
      if (isAuthError(msg)) return { ok: false, error: msg };
      this.emit({ online: false });
      return { ok: false, error: 'offline' };
    }
  }

  // ------------------------------------------------ DataAdapter
  async loadProgress(key: string): Promise<Progress | null> {
    const local = await this.local.loadProgress(key);
    let remote: Progress | null = null;
    try { remote = (await this.send({ op: 'load', key, code: getCode() }, 10000)).progress ?? null; this.emit({ online: true }); }
    catch { this.emit({ online: false }); return local; }
    if (remote && (!local || (remote.updatedAt ?? 0) >= (local.updatedAt ?? 0))) {
      await this.local.saveProgress(remote);
      return remote;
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
    this.enqueue({ op: 'upload', key: m.studentKey, mediaId: rec.id, name: m.studentName, cls: m.cls, taskId: m.taskId, kind: m.kind, mime: rec.mime, durationSec: m.durationSec, source: m.source, at: rec.at });
    // בטלפון מחכים שהשליחה תסתיים, כדי שהתלמיד יידע שהקובץ באמת הגיע
    if (m.source === 'phone') {
      const ok = await this.flush();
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