import { describe, it, expect } from 'vitest';
import { parseNames, rosterReset, rosterSet } from '../../src/core/roster';

describe('רשימות כיתה', () => {
  it('הדבקה מ-Excel או מרשימה ממוספרת', () => {
    expect(parseNames('1. דנה כהן\n2) יוסי  לוי\n\n\tרון\tגל\n- מאיה פרץ\r\nא')).toEqual(['דנה כהן', 'יוסי לוי', 'רון גל', 'מאיה פרץ']);
  });

  it('קודים: 4 ספרות, שונים בכיתה, נשמרים בעדכון', () => {
    const a = rosterSet([], 'ח1', ['דנה כהן', 'יוסי לוי', 'דנה  כהן']);
    expect(a).toHaveLength(2);
    expect(a.every((r) => /^\d{4}$/.test(r.code))).toBe(true);
    expect(a[0].code).not.toBe(a[1].code);
    const b = rosterSet(rosterSet(a, 'ח2', ['רון גל']), 'ח1', ['יוסי לוי', 'מאיה פרץ']);
    expect(b.find((r) => r.name === 'יוסי לוי')!.code).toBe(a[1].code);
    expect(b.some((r) => r.name === 'דנה כהן')).toBe(false);
    expect(b.some((r) => r.cls === 'ח2')).toBe(true);
  });

  it('קוד חדש לתלמיד אחד', () => {
    const a = rosterSet([], 'ח1', ['דנה כהן', 'יוסי לוי']);
    const b = rosterReset(a, a[0].key);
    expect(b[0].code).not.toBe(a[0].code);
    expect(b[1].code).toBe(a[1].code);
  });
});
