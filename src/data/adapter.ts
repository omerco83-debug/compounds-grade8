/**
 * שכבת הנתונים: ממשק אחד (DataAdapter) שכל סוג אחסון מממש.
 * היום: LocalAdapter (בדפדפן). בהמשך: Google Sheets + Drive דרך Apps Script.
 * היחידה לא יודעת איפה הנתונים נשמרים, ולכן אפשר להחליף אחסון בלי לגעת בשאר הקוד.
 */

export interface ItemResult {
  kind: string;
  attempts: number;
  hints: number;
  /** null = עוד לא נבדק / נבדק בידי המורה */
  correct: boolean | null;
  /** ציון חלקי אוטומטי (0–1) למשימות עם כמה חלקים */
  score?: number;
  /** הסתיים: נענה נכון, או שנגמרו הניסיונות */
  final: boolean;
  answers: unknown[];
  misconceptions: string[];
  firstAt?: number;
  finishedAt?: number;
  /** כמה פעולות בהדמיה בוצעו בדרך לתשובה (לזיהוי חשד) */
  actions?: number;
  /** פרטים נוספים (למשל תת-משימות) */
  parts?: Record<string, { attempts: number; hints: number; correct: boolean | null; final: boolean }>;
}

export interface ScreenStat { timeMs: number; visits: number; firstAt: number; lastAt: number; done: boolean }

export interface MediaRecord {
  id: string;
  taskId: string;
  kind: 'audio' | 'photo';
  mime: string;
  size: number;
  durationSec?: number;
  at: number;
  /** קישור לצפייה (ב-Drive) או blob מקומי */
  url?: string;
  source: 'phone' | 'computer';
}

export interface Progress {
  v: 1;
  student: { key: string; name: string; cls: string };
  createdAt: number;
  updatedAt: number;
  parts: Record<string, { current: string; maxIndex: number; startedAt?: number; finishedAt?: number }>;
  screens: Record<string, ScreenStat>;
  items: Record<string, ItemResult>;
  /** מצב שמור של רכיבים (מה נבנה, מה מוין, מה הוקלד) כדי להמשיך מאיפה שעצרו */
  data: Record<string, unknown>;
  predictions: Record<string, { at: number; choice?: string; choiceText?: string; text: string }>;
  videos: Record<string, { watched: number[]; pct: number; unlocked: boolean }>;
  media: Record<string, MediaRecord[]>;
  self: Record<string, number>;
  /** הנתונים האישיים שהתלמיד קיבל (לבדיקה ולמורה) */
  personal: Record<string, unknown>;
  /** בדיקת המורה: נכתב רק מלוח הבקרה, התלמיד רק קורא */
  review?: Review;
}

export interface Review {
  /** ניקוד מחוון (0–rubricMax) ומשוב לכל משימה שהמורה בודק */
  items: Record<string, { points: number; comment?: string; at: number }>;
  /** שינוי ציון של חלק שלם, עם הערה שמוצגת לתלמיד */
  parts: Record<string, { grade?: number; comment?: string; at: number }>;
}

export interface UnitEvent { t: number; type: string; screen?: string; [k: string]: unknown }

export interface MediaUpload {
  studentKey: string;
  studentName: string;
  cls: string;
  taskId: string;
  kind: 'audio' | 'photo';
  blob: Blob;
  durationSec?: number;
  source: 'phone' | 'computer';
}

export interface DataAdapter {
  readonly name: string;
  /** האם הנתונים מגיעים גם למורה (ולא רק לדפדפן הזה) */
  readonly remote: boolean;
  loadProgress(studentKey: string): Promise<Progress | null>;
  saveProgress(p: Progress): Promise<void>;
  appendEvents(studentKey: string, events: UnitEvent[]): Promise<void>;
  uploadMedia(m: MediaUpload): Promise<MediaRecord>;
  listMedia(studentKey: string, taskId: string): Promise<MediaRecord[]>;
}

/** מפתח תלמיד: "כיתה|שם" אחרי ניקוי רווחים */
export function studentKey(cls: string, name: string) {
  return `${cls.trim()}|${name.trim().replace(/\s+/g, ' ')}`;
}
