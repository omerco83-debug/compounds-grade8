import { beforeEach, describe, expect, it } from 'vitest';
import type { Progress } from '../../src/data/adapter';

// סביבת דפדפן מינימלית: localStorage ו-window (בלי ספריות נוספות)
const mem = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
  setItem: (k: string, v: string) => void mem.set(k, String(v)),
  removeItem: (k: string) => void mem.delete(k),
};
(globalThis as any).window = Object.assign(globalThis, { addEventListener: () => {} });

const { RemoteAdapter } = await import('../../src/data/remoteAdapter');
const { setCode } = await import('../../src/data/auth');

/** אחסון מקומי מזויף בזיכרון */
class FakeLocal {
  progress = new Map<string, Progress>();
  events: unknown[] = [];
  blobs = new Map<string, Blob>();
  async loadProgress(k: string) { const p = this.progress.get(k); return p ? structuredClone(p) : null; }
  async saveProgress(p: Progress) { this.progress.set(p.student.key, structuredClone(p)); }
  async appendEvents(_k: string, e: unknown[]) { this.events.push(...e); }
  async uploadMedia(m: any) { const id = 'm' + this.blobs.size; this.blobs.set(id, m.blob); return { id, taskId: m.taskId, kind: m.kind, mime: m.blob.type, size: m.blob.size, at: 1, source: m.source }; }
  async listMedia() { return []; }
  async getBlob(id: string) { return this.blobs.get(id) ?? null; }
}

/** שרת מזויף: אפשר לנתק אותו */
function fakeServer() {
  const s = { online: true, calls: [] as any[], stored: new Map<string, Progress>(), review: null as any };
  const send = async (body: any) => {
    if (!s.online) throw new Error('offline');
    s.calls.push(body);
    if (body.op === 'save') { const p = structuredClone(body.progress); if (s.review) p.review = s.review; s.stored.set(p.student.key, p); return { ok: true, review: s.review }; }
    if (body.op === 'load') return { ok: true, progress: s.stored.get(body.key) ?? null };
    if (body.op === 'listMedia') return { ok: true, records: [] };
    return { ok: true };
  };
  return { s, send };
}

const prog = (updatedAt: number, extra: Partial<Progress> = {}): Progress => ({
  v: 1, student: { key: 'ח1|דנה', name: 'דנה', cls: 'ח1' }, createdAt: 0, updatedAt,
  parts: {}, screens: {}, items: {}, data: {}, predictions: {}, videos: {}, media: {}, self: {}, personal: {}, ...extra,
});

describe('אחסון מרוחק עם תור', () => {
  beforeEach(() => mem.clear());

  it('שמירה נשלחת לשרת, והתור מתרוקן', async () => {
    const { s, send } = fakeServer();
    const a = new RemoteAdapter(send, new FakeLocal() as any);
    await a.saveProgress(prog(5));
    expect(await a.flush()).toBe(true);
    expect(s.stored.get('ח1|דנה')!.updatedAt).toBe(5);
    expect(JSON.parse(mem.get('cmp8:queue')!)).toEqual([]);
  });

  it('בלי רשת: נשמר מקומית ונשאר בתור; כשהרשת חוזרת – נשלח הכול לפי הסדר', async () => {
    const { s, send } = fakeServer();
    const local = new FakeLocal();
    const a = new RemoteAdapter(send, local as any);
    s.online = false;
    await a.saveProgress(prog(1));
    await a.appendEvents('ח1|דנה', [{ t: 1, type: 'a' }]);
    await a.appendEvents('ח1|דנה', [{ t: 2, type: 'b' }]);
    await a.saveProgress(prog(2));
    expect(await a.flush()).toBe(false);
    expect((await local.loadProgress('ח1|דנה'))!.updatedAt).toBe(2);
    const q = JSON.parse(mem.get('cmp8:queue')!);
    expect(q.filter((j: any) => j.op === 'save')).toHaveLength(1); // שמירות מאוחדות
    expect(q.find((j: any) => j.op === 'events').events).toHaveLength(2); // אירועים מאוחדים
    s.online = true;
    expect(await a.flush()).toBe(true);
    expect(s.stored.get('ח1|דנה')!.updatedAt).toBe(2);
    expect(s.calls.find((c) => c.op === 'events').events.map((e: any) => e.type)).toEqual(['a', 'b']);
  });

  it('טעינה: לוקחים את הגרסה החדשה יותר; בדיקת המורה תמיד מהשרת', async () => {
    const { s, send } = fakeServer();
    const local = new FakeLocal();
    s.stored.set('ח1|דנה', prog(3, { review: { items: { x: { points: 3, at: 1 } }, parts: {} } }));
    await local.saveProgress(prog(9));
    const a = new RemoteAdapter(send, local as any);
    const p = (await a.loadProgress('ח1|דנה'))!;
    expect(p.updatedAt).toBe(9);
    expect(p.review!.items.x.points).toBe(3);
    await a.flush();
    expect(s.stored.get('ח1|דנה')!.updatedAt).toBe(9);
  });

  it('מחשב אחר: אין עותק מקומי, טוענים מהשרת', async () => {
    const { s, send } = fakeServer();
    s.stored.set('ח1|דנה', prog(4));
    const a = new RemoteAdapter(send, new FakeLocal() as any);
    expect((await a.loadProgress('ח1|דנה'))!.updatedAt).toBe(4);
  });

  it('בלי רשת בכניסה: ממשיכים מהעותק המקומי', async () => {
    const { s, send } = fakeServer();
    const local = new FakeLocal();
    await local.saveProgress(prog(7));
    s.online = false;
    const a = new RemoteAdapter(send, local as any);
    expect((await a.loadProgress('ח1|דנה'))!.updatedAt).toBe(7);
  });

  it('בדיקת מורה שמגיעה בתשובה לשמירה מעדכנת את התלמיד', async () => {
    const { s, send } = fakeServer();
    const local = new FakeLocal();
    const a = new RemoteAdapter(send, local as any);
    const got: any[] = [];
    a.onReview((k, r) => got.push([k, r]));
    s.review = { items: {}, parts: { p1: { grade: 90, comment: 'יפה', at: 1 } } };
    await a.saveProgress(prog(1));
    await a.flush();
    await new Promise((r) => setTimeout(r, 10));
    expect(got[0][1].parts.p1.grade).toBe(90);
    expect((await local.loadProgress('ח1|דנה'))!.review!.parts.p1.comment).toBe('יפה');
  });

  it('קוד אישי: כל משימה בתור נשלחת עם הקוד של מי ששלח אותה, גם אחרי שתלמיד אחר נכנס', async () => {
    const { s, send } = fakeServer();
    const a = new RemoteAdapter(send, new FakeLocal() as any);
    s.online = false;
    setCode('1234');
    await a.saveProgress(prog(1));
    await a.appendEvents('ח1|דנה', [{ t: 1, type: 'a' }]);
    setCode('5678'); // תלמיד אחר באותו מחשב
    await a.appendEvents('ח1|יוסי', [{ t: 2, type: 'b' }]);
    s.online = true;
    await a.flush();
    expect(s.calls.find((c) => c.op === 'save').code).toBe('1234');
    expect(s.calls.filter((c) => c.op === 'events').map((c) => [c.key, c.code])).toEqual([['ח1|דנה', '1234'], ['ח1|יוסי', '5678']]);
    setCode('');
  });

  it('קוד שנדחה: המשימה יוצאת מהתור ולא חוסמת את השאר', async () => {
    const calls: any[] = [];
    const send = async (b: any) => { calls.push(b); if (b.code === 'bad') throw new Error('bad-code'); return { ok: true }; };
    const local = new FakeLocal();
    const a = new RemoteAdapter(send, local as any);
    setCode('bad');
    await a.appendEvents('ח1|דנה', [{ t: 1, type: 'a' }]);
    setCode('good');
    await a.appendEvents('ח1|יוסי', [{ t: 2, type: 'b' }]);
    expect(await a.flush()).toBe(true);
    expect(calls.filter((c) => c.code === 'good')).toHaveLength(1);
    expect(JSON.parse(mem.get('cmp8:queue')!)).toEqual([]);
    setCode('');
  });

  it('כניסה: שגיאת קוד מול אין חיבור', async () => {
    const res = { err: '' };
    const send = async (b: any) => { if (res.err) throw new Error(res.err); return { ok: true, student: { name: 'דנה כהן', cls: 'ח1' }, b }; };
    const a = new RemoteAdapter(send, new FakeLocal() as any);
    expect(await a.login('ח1|דנה כהן', '1234')).toEqual({ ok: true, student: { name: 'דנה כהן', cls: 'ח1' } });
    res.err = 'bad-code';
    expect(await a.login('ח1|דנה כהן', '1')).toEqual({ ok: false, error: 'bad-code' });
    res.err = 'Failed to fetch';
    expect(await a.login('ח1|דנה כהן', '1')).toEqual({ ok: false, error: 'offline' });
  });

  it('הקלטה מהטלפון: נשלחת מיד; בלי רשת – שגיאה כדי שהתלמיד ינסה שוב', async () => {
    const { s, send } = fakeServer();
    const a = new RemoteAdapter(send, new FakeLocal() as any);
    const up = { studentKey: 'ח1|דנה', studentName: 'דנה', cls: 'ח1', taskId: 'p1-voice', kind: 'audio' as const, blob: new Blob(['abc'], { type: 'audio/webm' }), source: 'phone' as const };
    await a.uploadMedia(up);
    const call = s.calls.find((c) => c.op === 'upload');
    expect(call.taskId).toBe('p1-voice');
    expect(atob(call.data)).toBe('abc');
    s.online = false;
    await expect(a.uploadMedia(up)).rejects.toThrow();
  });
});
