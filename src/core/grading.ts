/**
 * חישוב ציונים. פונקציות טהורות: מקבלות את תוכן החלק, את ההתקדמות של התלמיד ואת הגדרות הניקוד
 * (content/scoring.json), ומחזירות ציון, סטטוס ופירוט לכל משימה. משמש גם את התלמיד וגם את לוח הבקרה.
 *
 * כללים (מהמפרט):
 * - משימה אוטומטית: ניסיון ראשון = מלא, ניסיון שני = חצי; כל רמז מוריד 10%.
 * - משימת מורה: ניקוד מחוון 0–3, מנורמל ל-0–1.
 * - ציון חלק = אוטומטי × 50% + מורה × 50%. עד שכל משימות המורה נבדקו: "ציון זמני".
 * - חלק שלא הושלם: ציון חלקי (משימות שלא נעשו = 0) עם סימון "לא הושלם".
 * - המורה יכול לקבוע ציון לחלק ולהוסיף הערה; אז הציון סופי.
 * - ציון היחידה = ממוצע ציוני החלקים.
 */
import type { ItemResult, Progress } from '../data/adapter';
import type { Block, PartContent, Screen } from '../unit/types';

export interface ScoringConfig {
  weights: { auto: number; teacher: number };
  attemptFactors: number[];
  hintPenalty: number;
  rubricMax: number;
  includeHomework: boolean;
  goodThreshold: number;
  reviewThreshold: number;
  autoTypes: string[];
  teacherTypes: string[];
  scoreOnlyTypes: string[];
  itemWeights: Record<string, number>;
  exclude: string[];
}

export type GradeStatus = 'incomplete' | 'provisional' | 'final';

export interface ItemGrade {
  id: string;
  type: string;
  kind: 'auto' | 'teacher';
  screen: string;
  section: string;
  weight: number;
  /** 0–1; null = משימת מורה שעוד לא נבדקה */
  score: number | null;
  /** התלמיד סיים את המשימה (ענה / שלח) */
  done: boolean;
  /** משימת מורה שהתלמיד שלח ומחכה לבדיקה */
  pending: boolean;
  comment?: string;
  misconceptions: string[];
}

export interface PartGrade {
  part: string;
  /** 0–100, מעוגל */
  grade: number;
  /** 0–100 או null אם אין משימות מסוג זה / עוד לא נבדק דבר */
  auto: number | null;
  teacher: number | null;
  status: GradeStatus;
  overridden: boolean;
  comment?: string;
  items: ItemGrade[];
  /** כמה משימות מחכות לבדיקת המורה */
  pendingCount: number;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

export function attemptFactor(cfg: ScoringConfig, attempts: number) {
  const f = cfg.attemptFactors;
  if (attempts <= 0) return f[0] ?? 1;
  return f[Math.min(attempts, f.length) - 1] ?? 0;
}
export function hintFactor(cfg: ScoringConfig, hints: number) {
  return clamp01(1 - cfg.hintPenalty * Math.max(0, hints));
}

/** כמה תת-משימות צפויות בבלוק (כדי שתת-משימה שלא נעשתה תיחשב 0) */
function expectedParts(b: Block): number {
  if (b.type === 'builder-tasks') return b.targets?.length ?? b.count ?? 1;
  if (b.type === 'symbol-write') return (b as { count?: number }).count ?? 1;
  if (b.type === 'complete-after') return b.count;
  return 0;
}

/** ציון 0–1 של תוצאה אוטומטית אחת */
export function autoItemScore(cfg: ScoringConfig, type: string, it: ItemResult | undefined, expected = 0): number {
  if (!it) return 0;
  const parts = it.parts ? Object.values(it.parts) : [];
  if (parts.length && type !== 'table') {
    const scores = parts.map((p) => (p.correct ? attemptFactor(cfg, p.attempts) * hintFactor(cfg, p.hints) : 0));
    const n = Math.max(parts.length, expected);
    return clamp01((scores.reduce((a, b) => a + b, 0) / n) * hintFactor(cfg, it.hints));
  }
  if (!it.final && it.correct !== true) return 0;
  if (cfg.scoreOnlyTypes.includes(type)) return clamp01((it.score ?? (it.correct ? 1 : 0)) * hintFactor(cfg, it.hints));
  const base = it.correct === true ? 1 : (it.score ?? 0);
  return clamp01(base * attemptFactor(cfg, it.attempts) * hintFactor(cfg, it.hints));
}

function partScreens(part: PartContent, cfg: ScoringConfig): Screen[] {
  return cfg.includeHomework && part.homework ? [...part.screens, ...part.homework] : part.screens;
}

/** כל המשימות שנכנסות לציון, לפי סדר ההופעה */
export function gradableBlocks(part: PartContent, cfg: ScoringConfig) {
  const out: { block: Block; screen: Screen; kind: 'auto' | 'teacher' }[] = [];
  for (const s of partScreens(part, cfg)) {
    for (const b of [...(s.stage ? [s.stage] : []), ...s.blocks]) {
      if (cfg.exclude.includes(b.id)) continue;
      if (cfg.autoTypes.includes(b.type)) out.push({ block: b, screen: s, kind: 'auto' });
      else if (cfg.teacherTypes.includes(b.type)) out.push({ block: b, screen: s, kind: 'teacher' });
    }
  }
  return out;
}

function gradeItem(cfg: ScoringConfig, p: Progress, block: Block, screen: Screen, kind: 'auto' | 'teacher'): ItemGrade {
  const id = block.id;
  // משימה עם כמה תוצאות נפרדות (למשל השלמת איור: id:משימה)
  const own = p.items[id];
  const subs = Object.entries(p.items).filter(([k, v]) => k.startsWith(id + ':') && v.kind !== 'prediction').map(([, v]) => v);
  const results = own ? [own] : subs;
  const misconceptions = [...new Set(results.flatMap((r) => r.misconceptions ?? []))];
  const base = { id, type: block.type, kind, screen: screen.id, section: screen.section, weight: cfg.itemWeights[id] ?? 1, misconceptions };

  if (kind === 'auto') {
    let score: number, done: boolean;
    if (!own && subs.length) {
      const n = Math.max(subs.length, expectedParts(block) || subs.length);
      score = subs.reduce((a, r) => a + autoItemScore(cfg, block.type, r), 0) / n;
      done = subs.length >= n && subs.every((r) => r.final);
    } else {
      score = autoItemScore(cfg, block.type, own, expectedParts(block));
      done = !!own?.final;
    }
    return { ...base, score, done, pending: false };
  }
  const submitted = !!own?.final;
  const rv = p.review?.items[id];
  if (rv) return { ...base, score: clamp01(rv.points / cfg.rubricMax), done: submitted, pending: false, comment: rv.comment };
  return { ...base, score: null, done: submitted, pending: submitted };
}

const weightedPct = (items: ItemGrade[]) => {
  const w = items.reduce((a, i) => a + i.weight, 0);
  return w ? (items.reduce((a, i) => a + i.weight * (i.score ?? 0), 0) / w) * 100 : null;
};

export function gradePart(part: PartContent, p: Progress, cfg: ScoringConfig): PartGrade {
  const items = gradableBlocks(part, cfg).map(({ block, screen, kind }) => gradeItem(cfg, p, block, screen, kind));
  const autoItems = items.filter((i) => i.kind === 'auto');
  const teacherItems = items.filter((i) => i.kind === 'teacher');
  const auto = weightedPct(autoItems);
  // משימת מורה שלא נשלחה = 0; שנשלחה ועוד לא נבדקה = לא נספרת (עד הבדיקה)
  // כשיש עבודות שמחכות לבדיקה והמורה עוד לא בדק דבר: רכיב המורה "בבדיקה" (לא 0)
  const pendingCount = teacherItems.filter((i) => i.pending).length;
  const anyReviewed = teacherItems.some((i) => i.score !== null);
  const teacher = pendingCount && !anyReviewed ? null : weightedPct(teacherItems.filter((i) => i.score !== null || !i.done));

  let grade: number;
  const wa = cfg.weights.auto, wt = cfg.weights.teacher;
  if (auto !== null && teacher !== null) grade = (auto * wa + teacher * wt) / (wa + wt);
  else grade = auto ?? teacher ?? 0;

  const finished = !!p.parts[part.id]?.finishedAt && items.every((i) => i.done);
  let status: GradeStatus = !finished ? 'incomplete' : pendingCount ? 'provisional' : 'final';

  const ov = p.review?.parts[part.id];
  let overridden = false;
  if (ov && typeof ov.grade === 'number') { grade = ov.grade; overridden = true; status = 'final'; }

  return { part: part.id, grade: Math.round(grade), auto: auto === null ? null : Math.round(auto), teacher: teacher === null ? null : Math.round(teacher), status, overridden, comment: ov?.comment, items, pendingCount };
}

export interface UnitGrade { grade: number; status: GradeStatus; parts: PartGrade[] }

/** ציון היחידה: ממוצע החלקים. הסטטוס הוא החלש מבין החלקים */
export function gradeUnit(parts: PartContent[], p: Progress, cfg: ScoringConfig): UnitGrade {
  const grades = parts.map((pt) => gradePart(pt, p, cfg));
  const grade = Math.round(grades.reduce((a, g) => a + g.grade, 0) / Math.max(1, grades.length));
  const order: GradeStatus[] = ['incomplete', 'provisional', 'final'];
  const status = grades.reduce<GradeStatus>((s, g) => (order.indexOf(g.status) < order.indexOf(s) ? g.status : s), 'final');
  return { grade, status, parts: grades };
}

export const STATUS_LABEL: Record<GradeStatus, string> = { incomplete: 'לא הושלם', provisional: 'ציון זמני', final: 'ציון סופי' };
