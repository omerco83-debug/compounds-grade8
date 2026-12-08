import { describe, expect, it } from 'vitest';
import { screenMedians, studentFlags } from '../../src/core/flags';
import type { ItemResult, Progress } from '../../src/data/adapter';

const res = (o: Partial<ItemResult>): ItemResult => ({ kind: 'open', attempts: 1, hints: 0, correct: null, final: true, answers: [], misconceptions: [], ...o });
const prog = (o: Partial<Progress>): Progress => ({
  v: 1, student: { key: 'ח2|נועה', name: 'נועה', cls: 'ח2' }, createdAt: 0, updatedAt: 0,
  parts: {}, screens: {}, items: {}, data: {}, predictions: {}, videos: {}, media: {}, self: {}, personal: {}, ...o,
});
const long = 'א'.repeat(120);

describe('סימוני חשד', () => {
  it('טקסט שהודבק', () => {
    const f = studentFlags(prog({ items: { q: res({ answers: [long], finishedAt: 100000 }) }, data: { 'q:writing': { startAt: 1000, pasted: 110 } } }));
    expect(f.map((x) => x.kind)).toEqual(['paste']);
  });
  it('תשובה ארוכה שנכתבה ב-5 שניות', () => {
    const f = studentFlags(prog({ items: { q: res({ answers: [long], finishedAt: 6000 }) }, data: { 'q:writing': { startAt: 1000 } } }));
    expect(f.map((x) => x.kind)).toEqual(['fast-writing']);
  });
  it('כתיבה רגילה: אין סימון', () => {
    const f = studentFlags(prog({ items: { q: res({ answers: [long], finishedAt: 91000 }) }, data: { 'q:writing': { startAt: 1000, pasted: 5 } } }));
    expect(f).toEqual([]);
  });
  it('מיון נכון בלי שום הזזה', () => {
    expect(studentFlags(prog({ items: { s: res({ kind: 'sort', correct: true, actions: 0 }) } }))[0].kind).toBe('no-actions');
    expect(studentFlags(prog({ items: { s: res({ kind: 'sort', correct: true, actions: 12 }) } }))).toEqual([]);
  });
  it('מסך מהיר ביחס לחציון הכיתה', () => {
    const scr = (ms: number) => ({ a: { timeMs: ms, visits: 1, firstAt: 0, lastAt: 0, done: true } });
    const all = [300000, 240000, 200000, 260000].map((ms) => prog({ screens: scr(ms) }));
    const med = screenMedians(all);
    expect(med.a).toBe(260000);
    expect(studentFlags(prog({ screens: scr(20000) }), med)[0].kind).toBe('fast-screen');
    expect(studentFlags(prog({ screens: scr(120000) }), med)).toEqual([]);
  });
});
