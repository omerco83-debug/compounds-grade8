/**
 * מאיפה לוח הבקרה קורא: מהשרת (Apps Script, עם קוד המורה), או מהדפדפן הזה (מצב בדיקה).
 */
import type { MediaRecord, Progress, Review } from '../data/adapter';
import { LocalAdapter } from '../data/localAdapter';
import { fetchTransport, type Transport } from '../data/remoteAdapter';
import { rosterReset, rosterSet, type RosterRow } from '../core/roster';

export interface TeacherSource {
  readonly label: string;
  roster(): Promise<RosterRow[]>;
  setRoster(cls: string, names: string[]): Promise<RosterRow[]>;
  resetCode(key: string): Promise<RosterRow[]>;
  list(): Promise<Progress[]>;
  saveReview(key: string, review: Review): Promise<void>;
  media(key: string, taskId: string): Promise<(MediaRecord & { url?: string })[]>;
  /** כתובת לנגן או להציג קובץ שנשלח */
  mediaUrl(rec: MediaRecord & { url?: string }): Promise<string | null>;
}

export class RemoteSource implements TeacherSource {
  readonly label = 'Google Sheets';
  private send: Transport;
  private cache = new Map<string, string>();
  constructor(url: string, private token: string, send?: Transport) { this.send = send ?? fetchTransport(url); }

  async check() { await this.send({ op: 'ping', token: this.token }, 15000); }
  /** כל התלמידים, בעמודים של 15 שנטענים עד 5 במקביל (קריאה אחת של 120 קבצים לוקחת יותר מדי זמן) */
  async list() {
    const PAGE = 15;
    const first = await this.send({ op: 'all', token: this.token, offset: 0, limit: PAGE }, 120000);
    const out = [...(first.students as Progress[])];
    const total: number = first.total ?? out.length;
    const offsets: number[] = [];
    for (let o = PAGE; o < total; o += PAGE) offsets.push(o);
    const pages: Progress[][] = new Array(offsets.length);
    let next = 0;
    const worker = async () => {
      while (next < offsets.length) {
        const i = next++;
        pages[i] = (await this.send({ op: 'all', token: this.token, offset: offsets[i], limit: PAGE }, 120000)).students as Progress[];
      }
    };
    await Promise.all(Array.from({ length: Math.min(5, offsets.length) }, worker));
    return out.concat(...pages);
  }
  async saveReview(key: string, review: Review) { await this.send({ op: 'review', token: this.token, key, review }, 30000); }
  async media(key: string, taskId: string) { return (await this.send({ op: 'listMedia', token: this.token, key, taskId }, 20000)).records as MediaRecord[]; }
  async roster() { return (await this.send({ op: 'rosterGet', token: this.token }, 30000)).roster as RosterRow[]; }
  async setRoster(cls: string, names: string[]) { return (await this.send({ op: 'rosterSet', token: this.token, cls, names }, 30000)).roster as RosterRow[]; }
  async resetCode(key: string) { return (await this.send({ op: 'rosterReset', token: this.token, key }, 30000)).roster as RosterRow[]; }
  async mediaUrl(rec: MediaRecord) {
    const hit = this.cache.get(rec.id);
    if (hit) return hit;
    const d = (await this.send({ op: 'mediaData', token: this.token, id: rec.id }, 60000)).data as { mime: string; base64: string };
    const bytes = Uint8Array.from(atob(d.base64), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: d.mime }));
    this.cache.set(rec.id, url);
    return url;
  }
}

/** מצב בדיקה: הנתונים של התלמידים שעבדו בדפדפן הזה */
export class LocalSource implements TeacherSource {
  readonly label = 'הדפדפן הזה (מצב בדיקה)';
  private local = new LocalAdapter();
  async list() {
    const out: Progress[] = [];
    for (const k of LocalAdapter.keys()) { const p = await this.local.loadProgress(k); if (p) out.push(p); }
    return out;
  }
  async saveReview(key: string, review: Review) {
    const p = await this.local.loadProgress(key);
    if (!p) return;
    p.review = review;
    await this.local.saveProgress(p);
  }
  media(key: string, taskId: string) { return this.local.listMedia(key, taskId); }
  async mediaUrl(rec: MediaRecord & { url?: string }) { return rec.url ?? null; }
  // במצב בדיקה הרשימות נשמרות בדפדפן, והכניסה של התלמידים לא נבדקת מולן
  private static RKEY = 'cmp8:roster';
  async roster(): Promise<RosterRow[]> { try { return JSON.parse(localStorage.getItem(LocalSource.RKEY) ?? '[]'); } catch { return []; } }
  private keep(rows: RosterRow[]) { localStorage.setItem(LocalSource.RKEY, JSON.stringify(rows)); return rows; }
  async setRoster(cls: string, names: string[]) { return this.keep(rosterSet(await this.roster(), cls, names)); }
  async resetCode(key: string) { return this.keep(rosterReset(await this.roster(), key)); }
}
