/**
 * מריץ את apps-script/Code.gs עצמו ב-Node, מול סביבת Google מדומה (גיליון, דרייב, מטמון),
 * כדי לבדוק את השרת לפני שמתקינים אותו: קודים אישיים, נעילה, שמירה, בדיקת מורה.
 */
import { describe, it, expect, beforeEach } from 'vitest';
// @ts-expect-error קובץ JS בלי טיפוסים
import { appsScriptServer } from '../support/fakeGoogle.mjs';

let S: ReturnType<typeof appsScriptServer>;
const post = (req: Record<string, unknown>) => S.post(req);
const token = () => S.token();
const progress = (cls: string, name: string, extra: Record<string, unknown> = {}) =>
  ({ v: 1, student: { key: `${cls}|${name}`, name, cls }, updatedAt: Date.now(), parts: {}, screens: {}, items: {}, data: {}, ...extra });
beforeEach(() => { S = appsScriptServer(); });
describe('Code.gs', () => {
  it('בלי רשימה: נכנסים ושומרים בשם ובכיתה בלבד', () => {
    expect(post({ op: 'login', key: 'ח1|דנה כהן' })).toEqual({ ok: true, student: null });
    expect(post({ op: 'save', progress: progress('ח1', 'דנה כהן') }).ok).toBe(true);
    expect(post({ op: 'load', key: 'ח1|דנה כהן' }).progress.student.name).toBe('דנה כהן');
  });

  it('פעולות מורה דורשות את קוד המורה', () => {
    expect(post({ op: 'all' })).toEqual({ ok: false, error: 'unauthorized' });
    expect(post({ op: 'rosterSet', token: 'x', cls: 'ח1', names: ['א ב'] }).error).toBe('unauthorized');
    expect(post({ op: 'ping', token: token() }).ok).toBe(true);
  });

  it('רשימה: קוד לכל תלמיד, שנשמר כשמעדכנים את הרשימה', () => {
    const r1 = post({ op: 'rosterSet', token: token(), cls: 'ח1', names: ['דנה  כהן', 'יוסי לוי', 'דנה כהן', ''] }).roster;
    expect(r1.map((r: any) => r.name)).toEqual(['דנה כהן', 'יוסי לוי']);
    expect(r1.every((r: any) => /^\d{4}$/.test(r.code))).toBe(true);
    expect(new Set(r1.map((r: any) => r.code)).size).toBe(2);
    const r2 = post({ op: 'rosterSet', token: token(), cls: 'ח1', names: ['יוסי לוי', 'רון גל'] }).roster;
    expect(r2.find((r: any) => r.name === 'יוסי לוי').code).toBe(r1[1].code);
    expect(r2.some((r: any) => r.name === 'דנה כהן')).toBe(false);
  });

  it('עם רשימה: בלי קוד או עם קוד שגוי אי אפשר לקרוא או לשמור', () => {
    const r = post({ op: 'rosterSet', token: token(), cls: 'ח1', names: ['דנה כהן', 'יוסי לוי'] }).roster;
    const dana = r.find((x: any) => x.name === 'דנה כהן'), yossi = r.find((x: any) => x.name === 'יוסי לוי');
    expect(post({ op: 'login', key: dana.key }).error).toBe('bad-code');
    expect(post({ op: 'login', key: dana.key, code: yossi.code }).error).toBe('bad-code');
    expect(post({ op: 'login', key: 'ח1|דנה כהנ', code: dana.code }).error).toBe('not-in-roster');
    expect(post({ op: 'login', key: dana.key, code: dana.code })).toEqual({ ok: true, student: { name: 'דנה כהן', cls: 'ח1' } });
    expect(post({ op: 'save', progress: progress('ח1', 'דנה כהן'), code: dana.code }).ok).toBe(true);
    // הקוד של יוסי לא מאפשר לשמור או לקרוא את דנה
    expect(post({ op: 'save', progress: progress('ח1', 'דנה כהן'), code: yossi.code }).error).toBe('bad-code');
    expect(post({ op: 'load', key: dana.key, code: yossi.code }).error).toBe('bad-code');
    expect(post({ op: 'events', key: dana.key, events: [{ t: 1, type: 'x' }] }).error).toBe('bad-code');
    // כיתה בלי רשימה נשארת פתוחה
    expect(post({ op: 'login', key: 'ח2|מישהו אחר' }).ok).toBe(true);
    // המורה רואה הכל עם קוד המורה
    expect(post({ op: 'listMedia', token: token(), key: dana.key, taskId: 'x' }).ok).toBe(true);
    expect(post({ op: 'all', token: token() }).students).toHaveLength(1);
  });

  it('נעילה אחרי 8 ניסיונות שגויים, וקוד חדש משחרר אותה', () => {
    const [dana] = post({ op: 'rosterSet', token: token(), cls: 'ח1', names: ['דנה כהן'] }).roster;
    const wrong = dana.code === '1111' ? '2222' : '1111';
    const errs = Array.from({ length: 8 }, () => post({ op: 'login', key: dana.key, code: wrong }).error);
    expect(errs.slice(0, 7).every((e) => e === 'bad-code')).toBe(true);
    expect(errs[7]).toBe('locked');
    expect(post({ op: 'login', key: dana.key, code: dana.code }).error).toBe('locked');
    const fresh = post({ op: 'rosterReset', token: token(), key: dana.key }).roster[0];
    expect(fresh.code).not.toBe(dana.code);
    expect(post({ op: 'login', key: dana.key, code: dana.code }).error).toBe('bad-code');
    expect(post({ op: 'login', key: dana.key, code: fresh.code }).ok).toBe(true);
  });

  it('שמירה מהתלמיד לא דורסת את בדיקת המורה ולא גרסה חדשה יותר', () => {
    post({ op: 'save', progress: progress('ח1', 'דנה כהן', { updatedAt: 1000 }) });
    const review = { items: { a: { points: 3, at: 1 } }, parts: {} };
    post({ op: 'review', token: token(), key: 'ח1|דנה כהן', review });
    expect(post({ op: 'save', progress: progress('ח1', 'דנה כהן', { updatedAt: 2000 }) }).review).toEqual(review);
    post({ op: 'save', progress: progress('ח1', 'דנה כהן', { updatedAt: 1500, items: { old: {} } }) });
    const p = post({ op: 'load', key: 'ח1|דנה כהן' }).progress;
    expect(p.updatedAt).toBe(2000);
    expect(p.review).toEqual(review);
  });

  it('sync: בקשה אחת שומרת התקדמות ואירועים, ומחזירה את בדיקת המורה', () => {
    const key = 'ח1|דנה כהן';
    const p = progress('ח1', 'דנה כהן', { createdAt: 5, updatedAt: 1000 });
    expect(post({ op: 'sync', key, progress: p, events: [{ t: 1, type: 'a' }] })).toEqual({ ok: true, review: null });
    post({ op: 'sync', key, events: [{ t: 2, type: 'b' }, { t: 3, type: 'c' }] });
    const evFile = [...S.G.files.values()].find((f: any) => f.name === 'ח1_דנה כהן.jsonl');
    expect(evFile.content.trim().split('\n').map((l: string) => JSON.parse(l).type)).toEqual(['a', 'b', 'c']);
    const review = { items: { x: { points: 2, at: 1 } }, parts: {} };
    post({ op: 'review', token: token(), key, review });
    expect(post({ op: 'sync', key, progress: { ...p, updatedAt: 2000 } }).review).toEqual(review);
    // בלי התקדמות לא מחזירים review בכלל, כדי שהדפדפן לא ימחק את מה שיש לו
    expect('review' in post({ op: 'sync', key, events: [] })).toBe(false);
    expect(post({ op: 'all', token: token() }).students[0].review).toEqual(review);
    expect(post({ op: 'load', key }).progress.review).toEqual(review);
  });

  it('sync: אי אפשר לשמור תלמיד אחר עם הקוד שלך', () => {
    const r = post({ op: 'rosterSet', token: token(), cls: 'ח1', names: ['דנה כהן', 'יוסי לוי'] }).roster;
    const yossi = r.find((x: any) => x.name === 'יוסי לוי');
    expect(post({ op: 'sync', key: yossi.key, code: yossi.code, progress: progress('ח1', 'דנה כהן') }).error).toBe('key-mismatch');
    expect(post({ op: 'sync', key: 'ח1|דנה כהן', code: yossi.code, progress: progress('ח1', 'דנה כהן') }).error).toBe('bad-code');
  });

  it('התקדמות שהתחילה במחשב אחר לא דורסת את מה שבשרת', () => {
    const key = 'ח1|דנה כהן';
    post({ op: 'sync', key, progress: progress('ח1', 'דנה כהן', { createdAt: 100, updatedAt: 1000, screens: { s1: { done: true } } }) });
    const res = post({ op: 'sync', key, progress: progress('ח1', 'דנה כהן', { createdAt: 900, updatedAt: 5000 }) });
    expect(res.conflict.createdAt).toBe(100);
    expect(res.conflict.screens.s1.done).toBe(true);
    expect(post({ op: 'load', key }).progress.updatedAt).toBe(1000);
  });

  it('מאה ועשרים תלמידים: כל אחד בשורה ובקובץ משלו, והשורה מתעדכנת כשמשהו השתנה', () => {
    for (let i = 0; i < 120; i++) {
      const name = 'תלמיד ' + i;
      post({ op: 'sync', key: 'ח3|' + name, progress: progress('ח3', name, { createdAt: 1, updatedAt: 10 }), events: [{ t: 1, type: 'x' }] });
    }
    expect(S.sheet('students').data).toHaveLength(121);
    expect(post({ op: 'all', token: token() }).students).toHaveLength(120);
    const row = () => S.sheet('students').data.find((r: any[]) => r[0] === 'ח3|תלמיד 7');
    // מסך שהושלם: השורה לא מתעדכנת בכל שמירה (לכל היותר פעם בשתי דקות), כדי לא להעמיס על הגיליון
    post({ op: 'sync', key: 'ח3|תלמיד 7', progress: progress('ח3', 'תלמיד 7', { createdAt: 1, updatedAt: 20, screens: { a: { done: true } } }) });
    expect(row()[7]).toBe(0);
    // חלק שהתחיל: מתעדכן מיד
    post({ op: 'sync', key: 'ח3|תלמיד 7', progress: progress('ח3', 'תלמיד 7', { createdAt: 1, updatedAt: 30, screens: { a: { done: true } }, parts: { p1: { current: 'a', maxIndex: 1 } } }) });
    expect(row()[5]).toBe('בתהליך');
    expect(row()[7]).toBe(1);
    expect(post({ op: 'load', key: 'ח3|תלמיד 7' }).progress.updatedAt).toBe(30);
  });

  it('ניקוי בדיקת עומס מוחק רק את הכיתה "בדיקת עומס"', () => {
    post({ op: 'sync', key: 'בדיקת עומס|א', progress: progress('בדיקת עומס', 'א'), events: [{ t: 1, type: 'x' }] });
    post({ op: 'sync', key: 'ח1|ב', progress: progress('ח1', 'ב') });
    S.G.cleanupLoadTest();
    expect(S.sheet('students').data.map((r: any[]) => r[0])).toEqual(['key', 'ח1|ב']);
    expect(post({ op: 'load', key: 'בדיקת עומס|א' }).progress).toBeNull();
    expect(post({ op: 'load', key: 'ח1|ב' }).progress).not.toBeNull();
  });
});

describe('Code.gs: לוח הבקרה מהיר', () => {
  it('עמודים: offset ו-limit, עם סך הכול', () => {
    for (let i = 0; i < 40; i++) post({ op: 'sync', key: 'ח4|ת' + i, progress: progress('ח4', 'ת' + i, { createdAt: 1, updatedAt: 5 }) });
    const p1 = post({ op: 'all', token: token(), offset: 0, limit: 15 });
    const p3 = post({ op: 'all', token: token(), offset: 30, limit: 15 });
    expect(p1.total).toBe(40);
    expect(p1.students).toHaveLength(15);
    expect(p3.students).toHaveLength(10);
  });

  it('לוח הבקרה קורא מהמטמון, ובלי מטמון מהדרייב', () => {
    post({ op: 'sync', key: 'ח4|דן', progress: progress('ח4', 'דן', { createdAt: 1, updatedAt: 5, screens: { a: { done: true } } }) });
    expect(!!S.G.CacheService.getScriptCache().get('p:ח4|דן')).toBe(true);
    S.G.CacheService.getScriptCache().remove('p:ח4|דן');
    const all = post({ op: 'all', token: token() });
    expect(all.students[0].screens.a.done).toBe(true);
    expect(!!S.G.CacheService.getScriptCache().get('p:ח4|דן')).toBe(true); // נשמר שוב במטמון
  });
});
