import type { BlockFactory } from '../ctx';
import { textBlock, illoBlock, videoBlock, externalVideoBlock } from './basic';
import { mcqBlock, openBlock, predictionBlock, predictionRecallBlock, selfAssessBlock } from './questions';
import { symbolWriteBlock, tableBlock } from './practice';
import { builderTasksBlock, modelFormulaBlock } from './builderTasks';
import { compareBlock, sortBlock, matchBlock } from './sims';
import { voiceBlock, photoBlock, compoundsFormBlock, summaryBlock } from './media';
import { reactionSimBlock, labBlock, labDataBlock } from './lab';
import { atomCountBlock, completeAfterBlock, findMistakeBlock, particleDrawBlock } from './conservation';

/** סוג בלוק בקובץ התוכן ← הרכיב שמציג אותו */
export const BLOCKS: Record<string, BlockFactory> = {
  text: textBlock,
  illo: illoBlock,
  video: videoBlock,
  'external-video': externalVideoBlock,
  mcq: mcqBlock,
  open: openBlock,
  prediction: predictionBlock,
  'prediction-recall': predictionRecallBlock,
  'self-assess': selfAssessBlock,
  'symbol-write': symbolWriteBlock,
  table: tableBlock,
  'builder-tasks': builderTasksBlock,
  'model-formula': modelFormulaBlock,
  compare: compareBlock,
  sort: sortBlock,
  match: matchBlock,
  voice: voiceBlock,
  photo: photoBlock,
  'compounds-form': compoundsFormBlock,
  summary: summaryBlock,
  'reaction-sim': reactionSimBlock,
  lab: labBlock,
  'lab-data': labDataBlock,
  'atom-count': atomCountBlock,
  'complete-after': completeAfterBlock,
  'find-mistake': findMistakeBlock,
  'particle-draw': particleDrawBlock,
};
