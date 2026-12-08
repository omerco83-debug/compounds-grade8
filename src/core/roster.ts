/**
 * רשימות כיתה וקודים אישיים. אותה לוגיקה כמו ב-apps-script/Code.gs (rosterSet, rosterReset),
 * כאן בשביל מצב הבדיקה של לוח הבקרה ובשביל הבדיקות.
 */
import { studentKey } from '../data/adapter';

export interface RosterRow { cls: string; name: string; code: string; key: string }

export function newCode(used: Set<string>, rnd = Math.random): string {
  for (let i = 0; i < 50; i++) {
    const c = String(1000 + Math.floor(rnd() * 9000));
    if (!used.has(c)) { used.add(c); return c; }
  }
  return String(1000 + Math.floor(rnd() * 9000));
}

/** שורה לכל שם בהדבקה; מוסר מספור, נקודות ופסיקים בתחילת שורה, ושורות ריקות */
export function parseNames(text: string): string[] {
  return text.split(/[\r\n]+/).map((l) => l.replace(/^[\s\d.)\-–•,]+/, '').replace(/[\t,;]+/g, ' ').trim().replace(/\s+/g, ' ')).filter((l) => l.length >= 2);
}

/** מחליף את רשימת הכיתה. מי שהיה ברשימה שומר על הקוד שלו */
export function rosterSet(rows: RosterRow[], cls: string, names: string[], rnd = Math.random): RosterRow[] {
  const old = new Map(rows.filter((r) => r.cls === cls).map((r) => [r.key, r.code]));
  const used = new Set(rows.filter((r) => r.cls === cls).map((r) => r.code));
  const seen = new Set<string>();
  const mine: RosterRow[] = [];
  for (const n of names) {
    const name = n.trim().replace(/\s+/g, ' ');
    if (name.length < 2) continue;
    const key = studentKey(cls, name);
    if (seen.has(key)) continue;
    seen.add(key);
    mine.push({ cls, name, code: old.get(key) ?? '', key });
  }
  for (const r of mine) if (!r.code) r.code = newCode(used, rnd);
  return [...rows.filter((r) => r.cls !== cls), ...mine];
}

export function rosterReset(rows: RosterRow[], key: string, rnd = Math.random): RosterRow[] {
  const used = new Set(rows.map((r) => r.code));
  return rows.map((r) => (r.key === key ? { ...r, code: newCode(used, rnd) } : r));
}
