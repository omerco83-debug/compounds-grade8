/**
 * הצגת הציון לתלמיד: כרטיס ציון, מה הצלחתי, מה כדאי לחזור עליו, והערות המורה.
 * החישוב עצמו ב-src/core/grading.ts; ההגדרות ב-content/scoring.json.
 */
import scoringJson from '../../content/scoring.json';
import miscJson from '../../content/misconceptions.json';
import { gradePart, gradeUnit, STATUS_LABEL, type PartGrade, type ScoringConfig, type UnitGrade } from '../core/grading';
import type { Progress } from '../data/adapter';
import type { PartContent } from './types';
import { rt } from './ui';
import { icon } from '../ui/icons';

export const SCORING = scoringJson as unknown as ScoringConfig;
const MISC = (miscJson as { misconceptions: { id: string; short: string; fix: string }[] }).misconceptions;

export const partGrade = (part: PartContent, p: Progress): PartGrade => gradePart(part, p, SCORING);
export const unitGrade = (parts: PartContent[], p: Progress): UnitGrade => gradeUnit(parts, p, SCORING);

export function statusPill(g: { status: PartGrade['status'] }) {
  return `<span class="grade-status is-${g.status}">${STATUS_LABEL[g.status]}</span>`;
}

const allScreens = (part: PartContent) => [...part.screens, ...(part.homework ?? [])];
const screenTitle = (part: PartContent, id: string) => allScreens(part).find((s) => s.id === id)?.title ?? '';
const isHomework = (part: PartContent, screenId: string) => !!part.homework?.some((s) => s.id === screenId);

/** הכרטיס המלא בסוף חלק */
export function gradeSummaryHTML(part: PartContent, g: PartGrade) {
  const sectionPct = (secId: string) => {
    const its = g.items.filter((i) => i.section === secId && i.score !== null);
    const w = its.reduce((a, i) => a + i.weight, 0);
    return w ? its.reduce((a, i) => a + i.weight * (i.score ?? 0), 0) / w : null;
  };
  const good = part.sections.filter((s) => (sectionPct(s.id) ?? 0) >= SCORING.goodThreshold);

  // משימות לחזרה: נעשו (או נבדקו) והציון נמוך; לפי מסך, בלי כפילויות
  const weak = new Map<string, number>();
  for (const i of g.items) {
    if (i.score === null || !i.done) continue;
    if (i.score < SCORING.reviewThreshold) weak.set(i.screen, Math.min(weak.get(i.screen) ?? 1, i.score));
  }
  const weakList = [...weak.entries()].sort((a, b) => a[1] - b[1]).slice(0, 5);

  const miscSeen = [...new Set(g.items.flatMap((i) => i.misconceptions))]
    .map((id) => ({ m: MISC.find((x) => x.id === id), screen: g.items.find((i) => i.misconceptions.includes(id))!.screen }))
    .filter((x) => x.m);

  const missing = g.items.filter((i) => !i.done);
  const missingHw = missing.length > 0 && missing.every((i) => isHomework(part, i.screen));
  const comments = g.items.filter((i) => i.comment);

  const parts: string[] = [];
  parts.push(`<div class="grade-card is-${g.status}">
    <div class="grade-num"><span class="grade-big">${g.grade}</span><span class="muted">מתוך 100</span></div>
    <div class="grade-info">
      ${statusPill(g)}
      <p class="grade-why">${g.status === 'final' ? (g.overridden ? 'המורה קבע את הציון.' : 'המורה בדק את כל המשימות.')
        : g.status === 'provisional' ? `${g.pendingCount === 1 ? 'משימה אחת מחכה' : `${g.pendingCount} משימות מחכות`} לבדיקת המורה. הציון יכול להשתנות.`
        : missingHw ? 'הציון יתעדכן אחרי שתגיש את שיעורי הבית.' : `עוד ${missing.length === 1 ? 'משימה אחת לא הושלמה' : `${missing.length} משימות לא הושלמו`}. משימה שלא נעשתה נחשבת 0.`}</p>
      <dl class="grade-split">
        <div><dt>בדיקה אוטומטית</dt><dd>${g.auto ?? '–'}</dd></div>
        <div><dt>בדיקת המורה</dt><dd>${g.teacher ?? (g.pendingCount ? 'בבדיקה' : '–')}</dd></div>
      </dl>
    </div>
  </div>`);
  if (g.comment) parts.push(`<div class="teacher-note">${icon('user')}<div><b>הערת המורה:</b> ${rt(g.comment)}</div></div>`);

  if (good.length) parts.push(`<div class="sum-box is-good"><h3>${icon('check')} מה הצלחתי</h3><ul>${good.map((s) => `<li>${s.title}</li>`).join('')}</ul></div>`);
  if (weakList.length || miscSeen.length) {
    parts.push(`<div class="sum-box is-review"><h3>${icon('book')} כדאי לחזור על</h3><ul>
      ${weakList.map(([sid]) => `<li><span>${rt(screenTitle(part, sid))}</span><button type="button" class="btn btn-ghost btn-sm" data-go="${sid}">${icon('eye')} חזרה למסך</button></li>`).join('')}
      ${miscSeen.map(({ m, screen }) => `<li class="sum-misc"><span><b>${rt(m!.short)}:</b> ${rt(m!.fix)}</span>${weak.has(screen) ? '' : `<button type="button" class="btn btn-ghost btn-sm" data-go="${screen}">${icon('eye')} חזרה למסך</button>`}</li>`).join('')}
    </ul></div>`);
  }
  if (comments.length) parts.push(`<div class="sum-box"><h3>${icon('user')} הערות המורה למשימות</h3><ul>${comments.map((i) => `<li><span><b>${rt(screenTitle(part, i.screen))}:</b> ${rt(i.comment!)}</span></li>`).join('')}</ul></div>`);
  return parts.join('');
}

/** שורה קצרה לכרטיס החלק במסך הבית */
export function gradeChipHTML(g: PartGrade) {
  return `<span class="grade-chip is-${g.status}"><b>${g.grade}</b> ${STATUS_LABEL[g.status]}</span>`;
}
