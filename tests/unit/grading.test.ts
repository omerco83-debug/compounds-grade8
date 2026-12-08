import { describe, expect, it } from 'vitest';
import { autoItemScore, gradePart, gradeUnit, type ScoringConfig } from '../../src/core/grading';
import type { ItemResult, Progress } from '../../src/data/adapter';
import type { PartContent } from '../../src/unit/types';
import scoringJson from '../../content/scoring.json';
import part1Json from '../../content/part1.json';
import part2Json from '../../content/part2.json';

const cfg = { ...(scoringJson as unknown as ScoringConfig), itemWeights: {} };

const part = {
  id: 'px', title: '', subtitle: '', minutes: 0, sections: [{ id: 's', title: '', minutes: 1 }],
  screens: [
    { id: 'a', section: 's', title: '', layout: 'column', blocks: [
      { id: 'q1', type: 'mcq' }, { id: 'q2', type: 'mcq' }, { id: 'pred', type: 'prediction' }, { id: 'op', type: 'open' },
    ] },
    { id: 'b', section: 's', title: '', layout: 'sim', stage: { id: 'bt', type: 'builder-tasks', targets: ['O2', 'H2'] }, blocks: [{ id: 'ca', type: 'complete-after', count: 2 }] },
  ],
} as unknown as PartContent;

const res = (o: Partial<ItemResult>): ItemResult => ({ kind: 'x', attempts: 1, hints: 0, correct: true, final: true, answers: [], misconceptions: [], ...o });
const prog = (items: Record<string, ItemResult>, finished = true, review?: Progress['review']): Progress => ({
  v: 1, student: { key: 'k', name: 'n', cls: 'ח1' }, createdAt: 0, updatedAt: 0,
  parts: { px: { current: 'a', maxIndex: 1, ...(finished ? { finishedAt: 1 } : {}) } },
  screens: {}, items, data: {}, predictions: {}, videos: {}, media: {}, self: {}, personal: {}, review,
});
const perfect = () => ({
  q1: res({}), q2: res({}), op: res({ correct: null }),
  bt: res({ parts: { O2: { attempts: 1, hints: 0, correct: true, final: true }, H2: { attempts: 1, hints: 0, correct: true, final: true } } }),
  'ca:t1': res({}), 'ca:t2': res({}),
});

describe('ניקוד משימה אוטומטית', () => {
  it('ניסיון ראשון מלא, שני חצי, רמז מוריד 10%', () => {
    expect(autoItemScore(cfg, 'mcq', res({}))).toBe(1);
    expect(autoItemScore(cfg, 'mcq', res({ attempts: 2 }))).toBe(0.5);
    expect(autoItemScore(cfg, 'mcq', res({ hints: 1 }))).toBeCloseTo(0.9);
    expect(autoItemScore(cfg, 'mcq', res({ attempts: 2, hints: 2 }))).toBeCloseTo(0.4);
    expect(autoItemScore(cfg, 'mcq', res({ attempts: 2, correct: false }))).toBe(0);
    expect(autoItemScore(cfg, 'mcq', undefined)).toBe(0);
  });
  it('משימה חלקית: ציון חלקי כפול מקדם הניסיון', () => {
    expect(autoItemScore(cfg, 'sort', res({ attempts: 2, correct: false, score: 0.8 }))).toBeCloseTo(0.4);
  });
  it('התאמה: לפי מספר הטעויות, לא לפי מספר הלחיצות', () => {
    expect(autoItemScore(cfg, 'match', res({ attempts: 14, score: 0.8 }))).toBeCloseTo(0.8);
  });
  it('תת-משימה שלא נעשתה נחשבת 0', () => {
    expect(autoItemScore(cfg, 'builder-tasks', res({ parts: { O2: { attempts: 1, hints: 0, correct: true, final: true } } }), 2)).toBe(0.5);
  });
});

describe('ציון חלק', () => {
  it('תלמיד מושלם: לפני בדיקת המורה – ציון זמני מהחלק האוטומטי', () => {
    const g = gradePart(part, prog(perfect()), cfg);
    expect(g.auto).toBe(100);
    expect(g.teacher).toBeNull();
    expect(g.grade).toBe(100);
    expect(g.status).toBe('provisional');
    expect(g.pendingCount).toBe(1);
  });
  it('אחרי בדיקת המורה: 50/50 וציון סופי', () => {
    const g = gradePart(part, prog(perfect(), true, { items: { op: { points: 2, comment: 'טוב', at: 1 } }, parts: {} }), cfg);
    expect(g.teacher).toBe(67);
    expect(g.grade).toBe(83);
    expect(g.status).toBe('final');
    expect(g.items.find((i) => i.id === 'op')!.comment).toBe('טוב');
  });
  it('תלמיד עם רמזים וניסיון שני', () => {
    const items = { ...perfect(), q1: res({ hints: 1 }), q2: res({ attempts: 2 }) };
    const g = gradePart(part, prog(items, true, { items: { op: { points: 3, at: 1 } }, parts: {} }), cfg);
    // q1 0.9, q2 0.5, bt 1, ca 1 → 85
    expect(g.auto).toBe(85);
    expect(g.grade).toBe(93);
  });
  it('תלמיד שלא סיים: ציון חלקי ו"לא הושלם"', () => {
    const g = gradePart(part, prog({ q1: res({}), 'ca:t1': res({}) }, false), cfg);
    expect(g.status).toBe('incomplete');
    // q1 1, q2 0, bt 0, ca 0.5 → 37.5 ; מורה: לא נשלח = 0 → 19
    expect(g.auto).toBe(38);
    expect(g.teacher).toBe(0);
    expect(g.grade).toBe(19);
  });
  it('עבודה ששלח מחכה לבדיקה ועבודה אחרת חסרה: רכיב המורה "בבדיקה", ואחרי הבדיקה החסרה = 0', () => {
    const two = { ...part, screens: [...part.screens, { id: 'c', section: 's', title: '', layout: 'column', blocks: [{ id: 'ph', type: 'photo' }] }] } as unknown as PartContent;
    const before = gradePart(two, prog(perfect()), cfg);
    expect(before.teacher).toBeNull();
    expect(before.grade).toBe(100);
    expect(before.status).toBe('incomplete');
    const after = gradePart(two, prog(perfect(), true, { items: { op: { points: 3, at: 1 } }, parts: {} }), cfg);
    expect(after.teacher).toBe(50);
    expect(after.grade).toBe(75);
  });
  it('המורה משנה ציון ומוסיף הערה', () => {
    const g = gradePart(part, prog(perfect(), true, { items: {}, parts: { px: { grade: 72, comment: 'שוחחנו בכיתה', at: 1 } } }), cfg);
    expect(g.grade).toBe(72);
    expect(g.overridden).toBe(true);
    expect(g.status).toBe('final');
    expect(g.comment).toBe('שוחחנו בכיתה');
  });
  it('ציון היחידה הוא ממוצע החלקים, והסטטוס החלש קובע', () => {
    const other = { ...part, id: 'py' } as PartContent;
    const p = prog(perfect());
    p.parts.py = { current: 'a', maxIndex: 0 };
    const u = gradeUnit([part, other], p, cfg);
    expect(u.parts[0].grade).toBe(100);
    expect(u.grade).toBe(Math.round((100 + u.parts[1].grade) / 2));
    expect(u.status).toBe('incomplete');
  });
});

describe('התוכן האמיתי', () => {
  it('כל משימות הציון בשני החלקים מזוהות, ומשקלי scoring.json מתאימים למשימות קיימות', () => {
    const real = scoringJson as unknown as ScoringConfig;
    const ids = new Set<string>();
    for (const pt of [part1Json, part2Json] as unknown as PartContent[]) {
      const g = gradePart(pt, prog({}, false), real);
      expect(g.items.length).toBeGreaterThan(5);
      expect(g.items.some((i) => i.kind === 'teacher')).toBe(true);
      g.items.forEach((i) => ids.add(i.id));
    }
    for (const id of Object.keys(real.itemWeights)) expect(ids.has(id), id).toBe(true);
  });
});
