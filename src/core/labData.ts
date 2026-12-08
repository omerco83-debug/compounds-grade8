/**
 * נתוני מעבדה אישיים: נגזרים מזהות התלמיד, ולכן קבועים בכל כניסה ושונים בין תלמידים.
 * הבדיקה האוטומטית משתמשת באותם ערכים (ובערכים שהתלמיד ראה בפועל, כפי שנרשמו בלוג).
 */
import P from '../../content/lab-params.json';
import { Rng, round1, round2 } from './random';

export interface PersonalLabData {
  ironSulfur: { feMass: number; sMass: number; productMass: number };
  magnesium: { mgMass: number; oxideMass: number };
  electrolysis: { minutes: number; vA: number; vB: number };
  sugar: { sugarMass: number; carbonMass: number };
}

/**
 * ערך מתוך הנתונים האישיים לפי מפתח, כולל ערכים מחושבים (לשאלות על התוצאות של התלמיד):
 * ironSulfur.sum = ברזל + גופרית; magnesium.gain = תוספת המסה; electrolysis.ratio = vA / vB; sugar.lost = המסה שיצאה כאדים
 */
export function labValue(d: PersonalLabData, key: string): number {
  switch (key) {
    case 'ironSulfur.sum': return round1(d.ironSulfur.feMass + d.ironSulfur.sMass);
    case 'magnesium.gain': return round2(d.magnesium.oxideMass - d.magnesium.mgMass);
    case 'electrolysis.ratio': return round1(d.electrolysis.vA / d.electrolysis.vB);
    case 'sugar.lost': return round1(d.sugar.sugarMass - d.sugar.carbonMass);
  }
  const [a, b] = key.split('.');
  const v = (d as any)[a]?.[b];
  if (typeof v !== 'number') throw new Error('ערך לא מוכר: ' + key);
  return v;
}

/** החלפת %ironSulfur.feMass% וכדומה בטקסט בערכים האישיים */
export function fillLab(tpl: string, d: PersonalLabData) {
  return tpl.replace(/%([a-zA-Z]+\.[a-zA-Z]+)%/g, (_, k) => String(labValue(d, k)));
}

export function personalLabData(studentKey: string): PersonalLabData {
  const rng = new Rng('lab:' + studentKey);
  const fe = round1(rng.step(P.ironSulfur.feMass.min, P.ironSulfur.feMass.max, P.ironSulfur.feMass.step));
  const s = round1((fe * 4) / 7);
  const mg = round2(rng.step(P.magnesium.mgMass.min, P.magnesium.mgMass.max, P.magnesium.mgMass.step));
  const minutes = rng.step(P.electrolysis.minutes.min, P.electrolysis.minutes.max, P.electrolysis.minutes.step);
  const h2 = minutes * P.electrolysis.h2PerMinute;
  // רעש מדידה קטן; הנפח מעוגל לחצי מ"ל, כמו שקוראים בסקאלה
  const vA = Math.round(rng.noisy(h2, P.electrolysis.noise) * 2) / 2;
  const vB = Math.round(rng.noisy(h2 / 2, P.electrolysis.noise) * 2) / 2;
  const sugar = round1(rng.step(P.sugar.sugarMass.min, P.sugar.sugarMass.max, P.sugar.sugarMass.step));
  return {
    ironSulfur: { feMass: fe, sMass: s, productMass: round1(fe + s) },
    magnesium: { mgMass: mg, oxideMass: round2((mg * 5) / 3) },
    electrolysis: { minutes, vA, vB },
    sugar: { sugarMass: sugar, carbonMass: round1(sugar * P.sugar.carbonFraction) },
  };
}
