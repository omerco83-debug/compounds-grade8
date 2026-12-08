/** מחולל אקראי עם זרע: אותו זרע נותן תמיד אותה סדרה (נתונים אישיים קבועים לכל תלמיד) */
export function hashString(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Rng {
  private next: () => number;
  constructor(seed: number | string) {
    this.next = mulberry32(typeof seed === 'string' ? hashString(seed) : seed);
  }
  float(min = 0, max = 1) { return min + (max - min) * this.next(); }
  int(min: number, max: number) { return Math.floor(this.float(min, max + 1)); }
  /** ערך בטווח, מעוגל לצעד (למשל 0.1 גרם) */
  step(min: number, max: number, step: number) { return Math.round(this.float(min, max) / step) * step; }
  /** רעש מדידה: ערך ± אחוז קטן */
  noisy(value: number, pct: number) { return value * (1 + this.float(-pct, pct)); }
  pick<T>(arr: T[]): T { return arr[Math.floor(this.next() * arr.length)]; }
  shuffle<T>(arr: T[]): T[] {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
}

export const round1 = (n: number) => Math.round(n * 10) / 10;
export const round2 = (n: number) => Math.round(n * 100) / 100;
