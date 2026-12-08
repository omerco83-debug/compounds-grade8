/**
 * הממשק בין נגן המסכים לבלוקים. כל בלוק (שאלה, סרטון, הדמיה...) מקבל ctx ו-host,
 * ומחזיר מופע שיודע לומר אם הושלם.
 */
import type { Store } from './store';
import type { Block, PartContent } from './types';
import { Rng } from '../core/random';

export interface BlockCtx {
  store: Store;
  part: PartContent;
  screenId: string;
  /** מחולל אקראי אישי: אותו תלמיד ואותו תג = תמיד אותה תוצאה */
  rng(tag: string): Rng;
  /** הבלוק מודיע שמצבו השתנה (לבדיקת מעבר למסך הבא ולפתיחת בלוקים נעולים) */
  changed(): void;
  log(type: string, data?: Record<string, unknown>): void;
  /** תצוגת מורה: אין נעילות, ורואים משבצות ריקות */
  preview: boolean;
  goTo(screenId: string): void;
  /** חשיפת פעולות לבדיקות אוטומטיות */
  expose(name: string, fn: (...a: any[]) => any): void;
}

export interface BlockHost {
  /** המקום הראשי של הבלוק (בעמודה, או בכרטיס המשימה) */
  main: HTMLElement;
  /** בפריסת sim: הבמה הגדולה */
  stage?: HTMLElement;
}

export interface BlockInstance {
  done(): boolean;
  /** האם נדרש להשלים כדי להמשיך */
  required: boolean;
  /** מה חסר כדי להשלים (לטקסט ליד כפתור ההמשך) */
  todo?: string;
  /** בלוק שנפתח במצב ביניים של בלוק אחר: after = "id@מצב" (למשל אחרי שהניסוי רץ, לפני הבדיקות) */
  reached?(key: string): boolean;
  destroy?(): void;
}

export type BlockFactory<B extends Block = any> = (b: B, host: BlockHost, ctx: BlockCtx) => BlockInstance;

export function makeRng(studentKey: string, tag: string) {
  return new Rng(`${studentKey}|${tag}`);
}

/** בחירה אישית: קודם הפריטים שחייבים להופיע, ואז השלמה אקראית מהמאגר; הסדר מעורבב */
export function pickPersonal<T>(rng: Rng, pool: T[], count: number, must: T[] = []): T[] {
  const rest = rng.shuffle(pool.filter((x) => !must.includes(x)));
  return rng.shuffle([...must, ...rest].slice(0, Math.max(count, must.length)));
}
