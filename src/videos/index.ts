/** רשימת הסרטונים המונפשים: תוכן (JSON) + בונה סצנה */
import type { SceneBuilder, VideoDef } from '../engines/video-player';
import v1 from '../../content/videos/v1-symbols.json';
import v2 from '../../content/videos/v2-formulas.json';
import v3 from '../../content/videos/v3-salt.json';
import v4 from '../../content/videos/v4-particles.json';
import { buildV1 } from './v1Symbols';
import { buildV2 } from './v2Formulas';
import { buildV3 } from './v3Salt';
import { buildV4 } from './v4Particles';

export const VIDEOS: Record<string, { def: VideoDef; build: SceneBuilder }> = {
  'v1-symbols': { def: v1 as VideoDef, build: buildV1 },
  'v2-formulas': { def: v2 as VideoDef, build: buildV2 },
  'v3-salt': { def: v3 as VideoDef, build: buildV3 },
  'v4-particles': { def: v4 as VideoDef, build: buildV4 },
};
