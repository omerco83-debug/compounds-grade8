/**
 * מבנה התוכן של היחידה (קובצי content/part*.json).
 * כל הטקסטים, השאלות, המסיחים, המשובים והמחוונים נמצאים בקובצי ה-JSON; כאן רק ההגדרה של הצורה.
 * טקסט "עשיר": {H2O} = נוסחה, **מודגש** = הדגשה, שורה חדשה = מעבר שורה.
 */
import type { ParticleItem } from '../ui/particles';

export type Rich = string;

export interface Illo {
  /** איור חלקיקים */
  particles?: ParticleItem[];
  seed?: string;
  /** סצנה מונפשת בשם (למשל riddle) */
  scene?: string;
  caption?: Rich;
}

export interface McqOption {
  id: string;
  text?: Rich;
  illo?: Illo;
  correct?: boolean;
  /** הסבר שמכוון לתפיסה השגויה שמאחורי המסיח */
  feedback: Rich;
  /** קוד תפיסה שגויה (content/misconceptions.json) */
  misconception?: string;
}

interface BlockBase {
  id: string;
  type: string;
  /** הבלוק נפתח רק אחרי שהבלוק הזה הושלם (למשל שאלות אחרי סרטון) */
  after?: string;
  /** האם נדרש להשלים כדי להמשיך (ברירת מחדל: כן לכל משימה) */
  required?: boolean;
}

export interface TextBlock extends BlockBase { type: 'text'; title?: Rich; html: Rich; tone?: 'plain' | 'info' | 'key'; illo?: Illo }
export interface IlloBlock extends BlockBase { type: 'illo'; scene?: string; particles?: ParticleItem[]; caption?: Rich; reactants?: ParticleItem[]; products?: ParticleItem[]; reactantsLabel?: Rich; productsLabel?: Rich }
export interface McqBlock extends BlockBase {
  type: 'mcq'; prompt: Rich; illo?: Illo; options: McqOption[]; hints: Rich[]; explanation: Rich;
  reminder?: string; shuffle?: boolean; layout?: 'list' | 'illos';
}
export interface OpenBlock extends BlockBase {
  type: 'open'; prompt: Rich; sample: Rich; checklist: Rich[]; rubric: Record<string, Rich>; minChars?: number; placeholder?: string;
}
export interface PredictionBlock extends BlockBase {
  type: 'prediction'; prompt: Rich; choices?: { id: string; text: Rich }[]; explainPrompt: Rich; note?: Rich; minChars?: number;
}
export interface PredictionRecallBlock extends BlockBase { type: 'prediction-recall'; prediction: string; title: Rich; reveal: Rich }
export interface VideoBlock extends BlockBase { type: 'video'; video: string }
export interface ExternalVideoBlock extends BlockBase { type: 'external-video'; slot: string }
export interface BuilderTasksBlock extends BlockBase {
  type: 'builder-tasks';
  targets?: string[];
  /** בחירה אישית מתוך מאגר (לפי התלמיד) */
  pool?: string[]; count?: number;
  palette: string[];
  intro: Rich;
  hints?: Record<string, Rich[]>;
  showModelAfterFail?: boolean;
}
export interface ModelFormulaBlock extends BlockBase {
  type: 'model-formula';
  compounds: string[]; elements: string[]; compoundsCount: number; elementsCount: number;
  intro: Rich; feedback: Record<string, Rich>; hints: Rich[];
}
export interface ComparePair { a: string; b: string; infoA: Rich; infoB: Rich }
export interface CompareBlock extends BlockBase { type: 'compare'; pairs: ComparePair[] }
export interface SortCard { id: string; kind: 'element' | 'compound' | 'mixture'; particles: ParticleItem[]; feedback: Partial<Record<'element' | 'compound' | 'mixture', Rich>>; misconception?: string; fixed?: boolean }
export interface SortBlock extends BlockBase {
  type: 'sort'; intro: Rich; bins: { id: 'element' | 'compound' | 'mixture'; title: Rich; sub: Rich }[];
  cards: SortCard[]; perKind: number; hints: Rich[]; explanation: Rich;
}
export interface MatchBlock extends BlockBase {
  type: 'match'; intro: Rich; must: string[]; total: number; feedback: { wrong: Rich; latin: Rich; done: Rich };
}
export interface SymbolWriteBlock extends BlockBase {
  type: 'symbol-write'; pool: string[]; count: number; prompt: Rich;
  feedback: { ok: Rich; allCaps: Rich; lowerFirst: Rich; wrong: Rich; wrongLatin: Rich; reveal: Rich };
}
export interface TableBlock extends BlockBase {
  type: 'table'; title: Rich; rows: { id: string; label: Rich; answers: string[]; explain: Rich }[];
  columns: { title: Rich; options: string[] }[]; hints: Rich[];
}
export interface VoiceBlock extends BlockBase {
  type: 'voice'; title: Rich; prompt: Rich; include: Rich[]; minSec: number; maxSec: number; rubric: Record<string, Rich>;
}
export interface PhotoBlock extends BlockBase { type: 'photo'; title: Rich; prompt: Rich; rubric: Record<string, Rich> }
export interface CompoundsFormBlock extends BlockBase { type: 'compounds-form'; count: number; prompt: Rich; feedback: Record<string, Rich> }
export interface SelfAssessBlock extends BlockBase { type: 'self-assess'; prompt: Rich; statements: { id: string; text: Rich }[]; scale: string[] }
export interface SummaryBlock extends BlockBase { type: 'summary'; title: Rich; homework?: { screen: string; title: Rich; text: Rich } }

// ---------------------------------------------------------------- חלק 2
export interface ReactionSimBlock extends BlockBase {
  type: 'reaction-sim'; intro: Rich;
  /** התרחישים (content/reactions.json); הראשון חובה לצפות בו עד הסוף */
  scenarios: { id: string; label: Rich }[];
}
export interface LabPrediction { action: string; prompt: Rich; choices: { id: string; text: Rich }[]; explainPrompt: Rich }
export type ExperimentId = 'iron-sulfur' | 'magnesium' | 'electrolysis' | 'sugar';
export interface LabBlock extends BlockBase {
  type: 'lab'; experiment: ExperimentId; intro: Rich;
  /** מה לעשות, בשלבים (מוצג כרשימה) */
  steps: Rich[];
  /** עצירה לניבוי לפני פעולה מרכזית (נשמר עם חותמת זמן) */
  predictions: LabPrediction[];
  doneText: Rich;
}
export interface LabDataField { id: string; label: Rich; unit: string; expect: string; tol: number }
export interface LabDataBlock extends BlockBase {
  type: 'lab-data'; prompt: Rich; fields: LabDataField[]; hints: Rich[];
  feedback: { ok: Rich; wrong: Rich; reveal: Rich };
}
export interface Reaction { id: string; words: Rich; reactants: ParticleItem[]; products: ParticleItem[] }
export interface AtomCountBlock extends BlockBase { type: 'atom-count'; prompt: Rich; pool: Reaction[]; hints: Rich[]; explanation: Rich }
export interface CompleteTask { id: string; words: Rich; reactants: ParticleItem[]; given: ParticleItem[]; missing: ParticleItem[] }
export interface CompleteAfterBlock extends BlockBase { type: 'complete-after'; intro: Rich; pool: CompleteTask[]; count: number; palette: string[]; hints: Rich[] }
export interface MistakeCard { id: string; words: Rich; reactants: ParticleItem[]; products: ParticleItem[]; wrong?: { el: string; change: 'missing' | 'extra' } }
export interface FindMistakeBlock extends BlockBase { type: 'find-mistake'; prompt: Rich; pool: MistakeCard[]; hints: Rich[]; explanation: Rich }
export interface ParticleDrawBlock extends BlockBase {
  type: 'particle-draw'; title: Rich; prompt: Rich;
  experiments: { id: string; label: Rich; palette: string[] }[];
  checklist: Rich[]; rubric: Record<string, Rich>;
}

export type Block =
  | TextBlock | IlloBlock | McqBlock | OpenBlock | PredictionBlock | PredictionRecallBlock | VideoBlock | ExternalVideoBlock
  | BuilderTasksBlock | ModelFormulaBlock | CompareBlock | SortBlock | MatchBlock | SymbolWriteBlock | TableBlock
  | VoiceBlock | PhotoBlock | CompoundsFormBlock | SelfAssessBlock | SummaryBlock
  | ReactionSimBlock | LabBlock | LabDataBlock | AtomCountBlock | CompleteAfterBlock | FindMistakeBlock | ParticleDrawBlock;

export interface Screen {
  id: string;
  section: string;
  title: Rich;
  /** column = עמודת תוכן; sim = כרטיס משימה + במה גדולה */
  layout: 'column' | 'sim';
  /** בפריסת sim: הבלוק שמוצג בבמה */
  stage?: Block;
  blocks: Block[];
}

export interface Section { id: string; title: string; minutes: number }

export interface Reminder { title: Rich; items: { term: Rich; def: Rich; illo?: Illo }[] }

export interface PartContent {
  id: string;
  title: string;
  subtitle: string;
  minutes: number;
  sections: Section[];
  screens: Screen[];
  homework?: Screen[];
  reminders?: Record<string, Reminder>;
}
