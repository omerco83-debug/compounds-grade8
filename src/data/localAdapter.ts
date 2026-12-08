/**
 * אחסון מקומי בדפדפן: התקדמות ואירועים ב-localStorage, הקלטות וצילומים ב-IndexedDB.
 * משמש כשאין חיבור ל-Google Sheets, ובפיתוח. הנתונים נשארים רק במחשב הזה.
 */
import type { DataAdapter, MediaRecord, MediaUpload, Progress, UnitEvent } from './adapter';

const P = 'cmp8:progress:';
const E = 'cmp8:events:';
const MAX_EVENTS = 5000;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('cmp8-media', 1);
    req.onupgradeneeded = () => {
      const s = req.result.createObjectStore('media', { keyPath: 'id' });
      s.createIndex('byTask', ['studentKey', 'taskId']);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export class LocalAdapter implements DataAdapter {
  readonly name = 'local';
  readonly remote = false;
  private db: Promise<IDBDatabase> | null = null;
  private urls = new Map<string, string>();

  private idb() { return (this.db ??= openDb()); }

  async loadProgress(key: string): Promise<Progress | null> {
    const raw = localStorage.getItem(P + key);
    if (!raw) return null;
    try { return JSON.parse(raw) as Progress; } catch { return null; }
  }

  async saveProgress(p: Progress) {
    localStorage.setItem(P + p.student.key, JSON.stringify(p));
  }

  async appendEvents(key: string, events: UnitEvent[]) {
    if (!events.length) return;
    let list: UnitEvent[] = [];
    try { list = JSON.parse(localStorage.getItem(E + key) ?? '[]'); } catch { /* קובץ פגום: מתחילים מחדש */ }
    list.push(...events);
    if (list.length > MAX_EVENTS) list = list.slice(-MAX_EVENTS);
    localStorage.setItem(E + key, JSON.stringify(list));
  }

  async uploadMedia(m: MediaUpload): Promise<MediaRecord> {
    const rec: MediaRecord = {
      id: `${m.taskId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      taskId: m.taskId, kind: m.kind, mime: m.blob.type, size: m.blob.size,
      durationSec: m.durationSec, at: Date.now(), source: m.source,
    };
    const db = await this.idb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('media', 'readwrite');
      tx.objectStore('media').put({ ...rec, studentKey: m.studentKey, blob: m.blob });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return { ...rec, url: this.urlFor(rec.id, m.blob) };
  }

  async listMedia(key: string, taskId: string): Promise<MediaRecord[]> {
    const db = await this.idb();
    const rows = await new Promise<any[]>((resolve, reject) => {
      const req = db.transaction('media').objectStore('media').index('byTask').getAll([key, taskId]);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return rows.map(({ blob, studentKey: _k, ...rec }) => ({ ...rec, url: this.urlFor(rec.id, blob) }));
  }

  /** הקובץ עצמו (לשליחה מאוחרת לשרת) */
  async getBlob(id: string): Promise<Blob | null> {
    const db = await this.idb();
    return new Promise((resolve, reject) => {
      const req = db.transaction('media').objectStore('media').get(id);
      req.onsuccess = () => resolve(req.result?.blob ?? null);
      req.onerror = () => reject(req.error);
    });
  }

  private urlFor(id: string, blob: Blob) {
    let u = this.urls.get(id);
    if (!u) { u = URL.createObjectURL(blob); this.urls.set(id, u); }
    return u;
  }

  /** לבדיקות ולתצוגת מורה: כל המפתחות השמורים בדפדפן */
  static keys(): string[] {
    return Object.keys(localStorage).filter((k) => k.startsWith(P)).map((k) => k.slice(P.length));
  }

  static readEvents(key: string): UnitEvent[] {
    try { return JSON.parse(localStorage.getItem(E + key) ?? '[]'); } catch { return []; }
  }
}
