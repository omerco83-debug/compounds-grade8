import { describe, it, expect } from 'vitest';
import { personalLabData } from '../../src/core/labData';

describe('נתוני מעבדה אישיים', () => {
  it('קבועים לאותו תלמיד', () => {
    expect(personalLabData('ח1|דנה כהן')).toEqual(personalLabData('ח1|דנה כהן'));
  });

  it('שונים בין תלמידים', () => {
    const keys = Array.from({ length: 120 }, (_, i) => `ח${(i % 4) + 1}|תלמיד ${i}`);
    const combos = new Set(keys.map((k) => JSON.stringify(personalLabData(k))));
    expect(combos.size).toBeGreaterThan(110);
  });

  it('יחס נפחים באלקטרוליזה קרוב ל-2:1 וחוק שימור החומר בברזל וגופרית', () => {
    for (let i = 0; i < 200; i++) {
      const d = personalLabData('s' + i);
      const ratio = d.electrolysis.vA / d.electrolysis.vB;
      expect(ratio).toBeGreaterThan(1.75);
      expect(ratio).toBeLessThan(2.3);
      expect(d.electrolysis.vA).toBeLessThanOrEqual(20);
      expect(d.ironSulfur.productMass).toBeCloseTo(d.ironSulfur.feMass + d.ironSulfur.sMass, 5);
      expect(d.magnesium.oxideMass).toBeGreaterThan(d.magnesium.mgMass);
    }
  });
});
