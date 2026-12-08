/**
 * הקוד האישי של התלמיד שמחובר בלשונית הזו. נשמר ב-sessionStorage בלבד: נמחק כשסוגרים את הלשונית,
 * כך שתלמיד הבא באותו מחשב לא רואה אותו.
 */
const KEY = 'cmp8:code';
let mem = '';

export function getCode(): string {
  try { return sessionStorage.getItem(KEY) ?? mem; } catch { return mem; }
}

export function setCode(code: string) {
  mem = code;
  try { if (code) sessionStorage.setItem(KEY, code); else sessionStorage.removeItem(KEY); } catch { /* אין גישה לאחסון */ }
}

/** שגיאות כניסה שהשרת מחזיר: לא כדאי לנסות שוב עם אותו קוד */
export const AUTH_ERRORS = ['bad-code', 'not-in-roster', 'locked'] as const;
export type AuthError = (typeof AUTH_ERRORS)[number];
export const isAuthError = (msg: string): msg is AuthError => (AUTH_ERRORS as readonly string[]).includes(msg);
