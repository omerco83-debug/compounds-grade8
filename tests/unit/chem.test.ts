import { describe, it, expect } from 'vitest';
import { parseFormula, countsOf, formulaFromCounts, formulaHTML, richText } from '../../src/chem/formula';
import { MOLECULES, diagnose, identify, moleculeById, templateGraph, type MolGraph } from '../../src/chem/graph';

const TASK_MOLECULES = ['O2', 'H2', 'N2', 'H2O', 'CO2', 'NH3', 'CH4', 'CO', 'H2O2', 'CH3Cl', 'CH3OH', 'C2H4', 'N2H4', 'C2H6', 'C2H5OH', 'C3H8'];

describe('נוסחאות', () => {
  it('מפרק נוסחאות תקינות', () => {
    expect(parseFormula('H2O2')).toEqual([{ symbol: 'H', count: 2 }, { symbol: 'O', count: 2 }]);
    expect(countsOf('NaCl')).toEqual({ Na: 1, Cl: 1 });
    expect(countsOf('H₂O')).toEqual({ H: 2, O: 1 });
  });
  it('דוחה כתיב שגוי', () => {
    expect(parseFormula('h2o')).toBeNull();
    expect(parseFormula('NA')).not.toBeNull(); // N ו-A? A אינו סמל, אבל זה כתיב תקין. הבדיקה מול יסודות נעשית בנפרד
    expect(parseFormula('H0')).toBeNull();
    expect(parseFormula('2H')).toBeNull();
  });
  it('כותב נוסחה בסדר המקובל', () => {
    expect(formulaFromCounts({ H: 3, N: 1 })).toBe('NH3');
    expect(formulaFromCounts({ O: 1, H: 2 })).toBe('H2O');
    expect(formulaFromCounts({ Cl: 1, Na: 1 })).toBe('NaCl');
    expect(formulaFromCounts({ H: 4, C: 1 })).toBe('CH4');
  });
  it('HTML של נוסחה: LTR ואינדקס תחתי', () => {
    expect(formulaHTML('CO2')).toBe('<bdi class="chem" dir="ltr">CO<sub>2</sub></bdi>');
    expect(richText('מים הם {H2O}.')).toContain('H<sub>2</sub>O');
  });
});

describe('זיהוי מולקולות בבונה', () => {
  it('מזהה נכון כל מולקולה שבמשימות', () => {
    for (const id of TASK_MOLECULES) {
      const t = moleculeById(id)!;
      expect(t, id).toBeTruthy();
      // מערבבים את סדר האטומים כדי לוודא שהזיהוי לא תלוי בסדר הבנייה
      const g = templateGraph(t);
      const perm = g.atoms.map((_, i) => i).reverse();
      const inv = perm.map((_, i) => perm.indexOf(i));
      const shuffled: MolGraph = { atoms: perm.map((p) => g.atoms[p]), bonds: g.bonds.map(([a, b]) => [inv[a], inv[b]]) };
      expect(identify(shuffled)?.template.id, id).toBe(id);
      expect(diagnose(shuffled, t).code, id).toBe('ok');
    }
  });

  it('אין שתי תבניות עם אותו מבנה', () => {
    for (const a of MOLECULES) {
      expect(identify(templateGraph(a))?.template.id).toBe(a.id);
    }
  });

  it('H2 ועוד אטום O אינם H2O', () => {
    const scene: MolGraph = { atoms: ['H', 'H', 'O'], bonds: [[0, 1]] };
    expect(diagnose(scene, moleculeById('H2O')!).code).toBe('split');
  });

  it('H2O2 שמחובר לא נכון', () => {
    // H-H-O-O? לא אפשרי בבונה (H עם קשר אחד), אבל O-O עם שני H על אותו O כן אפשרי
    const scene: MolGraph = { atoms: ['O', 'O', 'H', 'H'], bonds: [[0, 1], [0, 2], [0, 3]] };
    expect(diagnose(scene, moleculeById('H2O2')!).code).toBe('connectivity');
  });

  it('CO במקום CO2: חסר חמצן', () => {
    const scene: MolGraph = { atoms: ['C', 'O'], bonds: [[0, 1]] };
    expect(diagnose(scene, moleculeById('CO2')!)).toMatchObject({ code: 'too-few', element: 'O' });
  });

  it('מולקולה נכונה ועוד אטום מיותר', () => {
    const scene: MolGraph = { atoms: ['H', 'H', 'N'], bonds: [[0, 1]] };
    expect(diagnose(scene, moleculeById('H2')!).code).toBe('extra-parts');
  });

  it('יסוד שלא שייך', () => {
    const scene: MolGraph = { atoms: ['C', 'H', 'H', 'H', 'H'], bonds: [[0, 1], [0, 2], [0, 3], [0, 4]] };
    expect(diagnose(scene, moleculeById('NH3')!)).toMatchObject({ code: 'wrong-element', element: 'C' });
  });
});
