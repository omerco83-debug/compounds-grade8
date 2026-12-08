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
});
