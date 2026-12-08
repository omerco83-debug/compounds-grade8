/** בדיקת נוסחה שכתב התלמיד מול נוסחת המטרה (בלי תלות בממשק) */
import { countsOf, normalizeDigits, parseFormula, sameCounts, type Counts } from './formula';
import { isKnownSymbol } from './elements';

/**
 * בדיקת נוסחה שהתלמיד כתב מול נוסחת המטרה.
 * ok | order (ספירה נכונה, סדר לא מקובל) | leading (מספר לפני הנוסחה) | case | index (ספרה שויכה ליסוד שאחריה) | counts
 */
export function evaluateFormula(typedRaw: string, target: string): string {
  const typed = normalizeDigits(typedRaw);
  const want = countsOf(target)!;
  if (/^\d/.test(typed)) return 'leading';
  if (typed === target) return 'ok';
  const parsed = parseFormula(typed);
  if (!parsed || parsed.some((p) => !isKnownSymbol(p.symbol))) {
    // אותן אותיות בלי הבדל גדולה/קטנה: טעות של כתיב
    const lc = (s: string) => s.toLowerCase().replace(/\d/g, '');
    return lc(typed) === lc(target) || lc(typed).split('').sort().join('') === lc(target).split('').sort().join('') ? 'case' : 'counts';
  }
  const got = countsOf(typed)!;
  if (sameCounts(got, want)) return 'order';
  // ספרות שויכו ליסוד שאחריהן (למשל 2HO במקום H2O, או N3H במקום NH3)
  const shifted: Counts = {};
  const tokens = [...typed.matchAll(/(\d*)([A-Z][a-z]?)/g)];
  if (tokens.map((m) => m[0]).join('') === typed) {
    tokens.forEach((m) => (shifted[m[2]] = (shifted[m[2]] ?? 0) + (m[1] ? parseInt(m[1], 10) : 1)));
    if (sameCounts(shifted, want)) return 'index';
  }
  // ספרה נכתבה אחרי היסוד הלא נכון: מספר האטומים הכולל זהה, היסודות זהים
  const total = (c: Counts) => Object.values(c).reduce((a, x) => a + x, 0);
  const sameEls = Object.keys(got).sort().join() === Object.keys(want).sort().join();
  if (sameEls && total(got) === total(want)) return 'index';
  return 'counts';
}
