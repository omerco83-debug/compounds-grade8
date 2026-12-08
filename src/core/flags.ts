/**
 * סימוני חשד ללוח הבקרה. אלה רמזים למורה לבדוק, לא האשמה:
 * - טקסט שהודבק לתשובה פתוחה.
 * - תשובה פתוחה ארוכה שנכתבה מהר מכפי שאפשר להקליד.
 * - תשובה נכונה במשימת הדמיה בלי הפעולות שהיא דורשת.
 * - מסך שהושלם מהר בהרבה מרוב הכיתה.
 */
import type { Progress } from '../data/adapter';

export interface Flag { key: string; kind: 'paste' | 'fast-writing' | 'no-actions' | 'fast-screen'; ref: string; text: string }

export const FLAG_RULES = {
  /** כמה מהתשובה הודבק כדי לסמן */
  pasteShare: 0.4,
  minPasteChars: 40,
  /** תווים לשנייה: יותר מזה = לא סביר להקליד */
  maxCharsPerSec: 4,
  minLongAnswer: 60,
  /** משימות שבהן תשובה נכונה דורשת פעולות בהדמיה */
  actionKinds: ['sort', 'match'],
  /** מסך מהיר: פחות מהחלק הזה מהחציון של הכיתה */
  fastShare: 0.2,
  /** רק מסכים שהחציון שלהם לפחות כזה (שניות) */
  minMedianSec: 90,
};

const lastText = (answers: unknown[]) => { const a = answers[answers.length - 1]; return typeof a === 'string' ? a : ''; };

export function studentFlags(p: Progress, screenMedians: Record<string, number> = {}, rules = FLAG_RULES): Flag[] {
  const out: Flag[] = [];
  const key = p.student.key;
  for (const [id, it] of Object.entries(p.items)) {
    if (it.kind === 'open' && it.final) {
      const text = lastText(it.answers);
      const w = (p.data[id + ':writing'] ?? {}) as { startAt?: number; pasted?: number };
      if ((w.pasted ?? 0) >= rules.minPasteChars && (w.pasted ?? 0) >= text.length * rules.pasteShare)
        out.push({ key, kind: 'paste', ref: id, text: `הודבקו ${w.pasted} תווים לתשובה (אורך התשובה ${text.length}).` });
      else if (text.length >= rules.minLongAnswer && w.startAt && it.finishedAt) {
        const sec = Math.max(1, (it.finishedAt - w.startAt) / 1000);
        if (text.length / sec > rules.maxCharsPerSec)
          out.push({ key, kind: 'fast-writing', ref: id, text: `${text.length} תווים נכתבו ב-${Math.round(sec)} שניות.` });
      }
    }
    if (rules.actionKinds.includes(it.kind) && it.correct === true && (it.actions ?? 1) === 0)
      out.push({ key, kind: 'no-actions', ref: id, text: 'תשובה נכונה בלי פעולות בהדמיה.' });
  }
  for (const [sid, s] of Object.entries(p.screens)) {
    const med = screenMedians[sid];
    if (!s.done || !med || med < rules.minMedianSec * 1000) continue;
    if (s.timeMs < med * rules.fastShare)
      out.push({ key, kind: 'fast-screen', ref: sid, text: `המסך הושלם ב-${Math.round(s.timeMs / 1000)} שניות (חציון הכיתה ${Math.round(med / 1000)}).` });
  }
  return out;
}

/** חציון זמן לכל מסך, מתוך התלמידים שסיימו אותו */
export function screenMedians(all: Progress[]): Record<string, number> {
  const times: Record<string, number[]> = {};
  for (const p of all) for (const [sid, s] of Object.entries(p.screens)) if (s.done && s.timeMs > 0) (times[sid] ??= []).push(s.timeMs);
  const out: Record<string, number> = {};
  for (const [sid, t] of Object.entries(times)) {
    if (t.length < 3) continue; // צריך כמה תלמידים כדי להשוות
    t.sort((a, b) => a - b);
    out[sid] = t[Math.floor(t.length / 2)];
  }
  return out;
}

export const FLAG_LABEL: Record<Flag['kind'], string> = {
  paste: 'הדבקת טקסט',
  'fast-writing': 'כתיבה מהירה מאוד',
  'no-actions': 'בלי פעולות בהדמיה',
  'fast-screen': 'מסך מהיר מאוד',
};
