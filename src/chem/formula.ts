import { WRITE_ORDER } from './elements';

export interface FormulaPart { symbol: string; count: number }
export type Counts = Record<string, number>;

const SUB_DIGITS = '₀₁₂₃₄₅₆₇₈₉';

/** ממיר ספרות תחתיות (₂) לספרות רגילות */
export function normalizeDigits(s: string): string {
  return s.replace(/[₀-₉]/g, (d) => String(SUB_DIGITS.indexOf(d))).replace(/\s+/g, '');
}

/**
 * מפרק נוסחה כמו "H2O2" לחלקים. מחזיר null אם הנוסחה לא תקינה מבחינת כתיב:
 * כל סמל מתחיל באות גדולה ואחריה לכל היותר אות קטנה אחת.
 */
export function parseFormula(input: string): FormulaPart[] | null {
  const s = normalizeDigits(input);
  if (!s) return null;
  const re = /([A-Z][a-z]?)(\d*)/y;
  const parts: FormulaPart[] = [];
  let i = 0;
  while (i < s.length) {
    re.lastIndex = i;
    const m = re.exec(s);
    if (!m) return null;
    const count = m[2] ? parseInt(m[2], 10) : 1;
    if (count < 1 || (m[2] && m[2].startsWith('0'))) return null;
    parts.push({ symbol: m[1], count });
    i = re.lastIndex;
  }
  return parts;
}

export function countsOf(formula: string): Counts | null {
  const parts = parseFormula(formula);
  if (!parts) return null;
  const c: Counts = {};
  for (const p of parts) c[p.symbol] = (c[p.symbol] ?? 0) + p.count;
  return c;
}

export function sameCounts(a: Counts, b: Counts): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) if ((a[k] ?? 0) !== (b[k] ?? 0)) return false;
  return true;
}

/** כותב נוסחה מספירת אטומים לפי סדר הכתיבה המקובל */
export function formulaFromCounts(c: Counts): string {
  const keys = Object.keys(c).filter((k) => c[k] > 0);
  keys.sort((a, b) => {
    const ia = WRITE_ORDER.indexOf(a), ib = WRITE_ORDER.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
  });
  return keys.map((k) => k + (c[k] > 1 ? c[k] : '')).join('');
}

const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);

/**
 * HTML של נוסחה: תמיד משמאל לימין (גם בתוך טקסט עברי), ספרות האינדקס בכתב תחתי.
 * נוסחה לא תקינה (למשל קלט של תלמיד) מוצגת כמו שהיא, בלי פענוח.
 */
export function formulaHTML(formula: string): string {
  const parts = parseFormula(formula);
  const inner = parts
    ? parts.map((p) => esc(p.symbol) + (p.count > 1 ? `<sub>${p.count}</sub>` : '')).join('')
    : esc(formula);
  return `<bdi class="chem" dir="ltr">${inner}</bdi>`;
}

/**
 * טקסט עשיר לתוכן: {H2O} הופך לנוסחה, **מודגש** להדגשה. כל השאר עובר escape.
 */
export function richText(text: string): string {
  return esc(text)
    .replace(/\{([A-Za-z0-9₀-₉]+)\}/g, (_, f) => formulaHTML(f))
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\n/g, '<br>');
}

/** טקסט נקי לקריין מסך / תיאור נגיש: H2O → "H 2 O" */
export function formulaSpeech(formula: string): string {
  const parts = parseFormula(formula);
  if (!parts) return formula;
  return parts.map((p) => (p.count > 1 ? `${p.symbol} ${p.count}` : p.symbol)).join(' ');
}
