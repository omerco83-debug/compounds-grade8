import { describe, expect, it } from 'vitest';
import { evaluateFormula } from '../../src/chem/evaluate';
import { makeRng, pickPersonal } from '../../src/unit/ctx';
import { studentKey } from '../../src/data/adapter';
import part1 from '../../content/part1.json';

describe('בדיקת נוסחה שכתב התלמיד', () => {
  it('נכון', () => expect(evaluateFormula('H2O', 'H2O')).toBe('ok'));
  it('ספרות בכתב אחר (תחתיות) נחשבות נכונות', () => expect(evaluateFormula('H₂O', 'H2O')).toBe('ok'));
  it('ספירה נכונה בסדר לא מקובל', () => expect(evaluateFormula('OH2', 'H2O')).toBe('order'));
  it('מספר לפני הנוסחה', () => expect(evaluateFormula('2HO', 'H2O')).toBe('leading'));
  it('אותיות גדולות/קטנות', () => {
    expect(evaluateFormula('h2o', 'H2O')).toBe('case');
    expect(evaluateFormula('HCL', 'HCl')).toBe('case');
  });
  it('ספרה שויכה ליסוד הלא נכון', () => {
    expect(evaluateFormula('N3H', 'NH3')).toBe('index');
    expect(evaluateFormula('HO2', 'H2O')).toBe('index');
  });
  it('ספירה שגויה', () => {
    expect(evaluateFormula('H2O2', 'H2O')).toBe('counts');
    expect(evaluateFormula('CO2', 'CO')).toBe('counts');
  });
});

describe('נתונים אישיים', () => {
  const pool = ['H2S', 'HCl', 'H2O2', 'NH3', 'CH4', 'CO2'];
  it('אותו תלמיד מקבל תמיד אותו סט', () => {
    const a = pickPersonal(makeRng('ח1|דנה כהן', 'x'), pool, 3);
    const b = pickPersonal(makeRng('ח1|דנה כהן', 'x'), pool, 3);
    expect(a).toEqual(b);
  });
  it('תלמידים שונים מקבלים סטים שונים (ברוב המקרים)', () => {
    const sets = new Set(Array.from({ length: 30 }, (_, i) => pickPersonal(makeRng(`ח2|תלמיד ${i}`, 'x'), pool, 2).join(',')));
    expect(sets.size).toBeGreaterThan(8);
  });
  it('פריטי חובה תמיד נכללים', () => {
    for (let i = 0; i < 20; i++) {
      const s = pickPersonal(makeRng(`ח3|ת ${i}`, 'm'), ['Na', 'Fe', 'K', 'Cu', 'H', 'O', 'C', 'N', 'S', 'Cl', 'Mg', 'Ca'], 10, ['Na', 'Fe', 'K', 'Cu']);
      expect(s).toHaveLength(10);
      expect(s).toEqual(expect.arrayContaining(['Na', 'Fe', 'K', 'Cu']));
      expect(new Set(s).size).toBe(10);
    }
  });
  it('מפתח תלמיד מתעלם מרווחים מיותרים', () => {
    expect(studentKey(' ח1 ', 'דנה   כהן ')).toBe('ח1|דנה כהן');
  });
});

describe('קובץ התוכן של חלק 1', () => {
  const p = part1 as any;
  const blocks = p.screens.concat(p.homework ?? []).flatMap((s: any) => [s.stage, ...s.blocks].filter(Boolean));
  it('מזהים ייחודיים', () => {
    const ids = blocks.map((b: any) => b.id).concat(p.screens.map((s: any) => s.id));
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('כל "after" מפנה לבלוק באותו מסך', () => {
    for (const s of p.screens) {
      const ids = [s.stage, ...s.blocks].filter(Boolean).map((b: any) => b.id);
      for (const b of s.blocks) if (b.after) expect(ids).toContain(b.after);
    }
  });
  it('בכל שאלה סגורה יש תשובה נכונה אחת ומשוב לכל מסיח', () => {
    for (const b of blocks.filter((x: any) => x.type === 'mcq')) {
      expect(b.options.filter((o: any) => o.correct)).toHaveLength(1);
      for (const o of b.options) expect(o.feedback?.length ?? 0).toBeGreaterThan(5);
      expect(b.hints.length).toBeLessThanOrEqual(2);
      expect(b.explanation.length).toBeGreaterThan(10);
    }
  });
  it('בכל שאלה פתוחה יש תשובה לדוגמה ורשימת בדיקה', () => {
    for (const b of blocks.filter((x: any) => x.type === 'open')) {
      expect(b.sample.length).toBeGreaterThan(20);
      expect(b.checklist.length).toBeGreaterThan(1);
    }
  });
  it('סכום הזמנים בחלק הוא 90 דקות', () => {
    expect(p.sections.reduce((a: number, s: any) => a + s.minutes, 0)).toBe(90);
  });
});
