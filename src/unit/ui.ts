/** רכיבי ממשק קטנים שחוזרים בבלוקים */
import { richText } from '../chem/formula';
import { icon } from '../ui/icons';

export const rt = richText;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
}

export type Tone = 'ok' | 'bad' | 'hint' | 'info';
const TONE_ICON: Record<Tone, string> = { ok: 'check', bad: 'x', hint: 'hint', info: 'info' };

export function feedback(tone: Tone, html: string, title = '') {
  return `<div class="feedback feedback-${tone}" role="${tone === 'bad' ? 'alert' : 'status'}">${icon(TONE_ICON[tone])}<div>${title ? `<strong class="fb-title">${title}</strong> ` : ''}${html}</div></div>`;
}

/** החלפת %key% בערכים (לפני עיבוד הטקסט העשיר) */
export function fill(tpl: string, vars: Record<string, string | number>) {
  return tpl.replace(/%(\w+)%/g, (_, k) => String(vars[k] ?? ''));
}

export const LETTERS = ['א', 'ב', 'ג', 'ד', 'ה', 'ו'];

export function timeHe(t: number) {
  return new Date(t).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
}

export function dateTimeHe(t: number) {
  const d = new Date(t);
  return `${d.toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' })} בשעה ${timeHe(t)}`;
}

/** שורת כפתורי בדיקה ורמז, עם מונה רמזים */
export function hintLabel(used: number, total: number) {
  return `${icon('hint')} רמז${total ? ` (${Math.max(0, total - used)} נותרו)` : ''}`;
}

/** מספר במילים, לתיאור כמות אטומים */
const NUM_M = ['', 'אחד', 'שני', 'שלושה', 'ארבעה', 'חמישה', 'שישה'];
export function atomsPhrase(n: number, nameHe: string) {
  if (n === 1) return `אטום ${nameHe} אחד`;
  return `${NUM_M[n] ?? n} אטומי ${nameHe}`;
}

export function joinHe(parts: string[]) {
  if (parts.length <= 1) return parts.join('');
  return parts.slice(0, -1).join(', ') + ' ו' + parts[parts.length - 1];
}
