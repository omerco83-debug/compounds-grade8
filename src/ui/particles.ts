/**
 * איורי חלקיקים דו-ממדיים (SVG) בסגנון אחיד:
 * אטום = עיגול מוצלל בצבע CPK; מולקולה = עיגולים חופפים (מילוי מרחבי שטוח).
 * משמש לכרטיסי מיון, לספירת אטומים ולתצוגת הזכוכית המגדלת.
 */
import { el } from '../chem/elements';
import { moleculeById } from '../chem/graph';
import { Rng } from '../core/random';

const R_SCALE = 9;   // רדיוס אטום בפיקסלים לכל אנגסטרם של רדיוס ואן-דר-ואלס
const POS_SCALE = 15; // מיקום בפיקסלים לכל אנגסטרם

export function atomRadius(symbol: string, scale = 1) {
  return el(symbol).vdw * R_SCALE * scale;
}

/** הגדרות מעברי צבע לכל יסוד: יש לשבץ פעם אחת בכל SVG */
export function atomDefs(symbols: string[]): string {
  return `<defs>${[...new Set(symbols)].map((s) => {
    const c = el(s).color;
    return `<radialGradient id="pg-${s}" cx="35%" cy="30%" r="75%">
      <stop offset="0" stop-color="${mix(c, '#ffffff', 0.55)}"/>
      <stop offset=".45" stop-color="${c}"/>
      <stop offset="1" stop-color="${mix(c, '#000000', 0.35)}"/>
    </radialGradient>`;
  }).join('')}</defs>`;
}

export function atomSVG(symbol: string, x: number, y: number, r: number, label = true): string {
  const e = el(symbol);
  const stroke = mix(e.color, '#000000', 0.45);
  const fs = Math.max(7, r * (symbol.length > 1 ? 0.78 : 0.95));
  return `<g class="p-atom" data-el="${symbol}">
    <circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="url(#pg-${symbol})" stroke="${stroke}" stroke-width="${f(Math.max(0.8, r * 0.07))}"/>
    ${label ? `<text x="${f(x)}" y="${f(y + fs * 0.35)}" font-size="${f(fs)}" text-anchor="middle" font-weight="600" fill="${e.text}" font-family="Rubik, Arial" direction="ltr">${symbol}</text>` : ''}
  </g>`;
}

export interface PlacedAtom { symbol: string; x: number; y: number; r: number }

/** מיקומי האטומים של מולקולה מוכרת, מסובבים וממוקמים */
export function moleculeAtoms(id: string, cx: number, cy: number, rot = 0, scale = 1, spread = 1): PlacedAtom[] {
  const t = moleculeById(id);
  if (!t) throw new Error('unknown molecule ' + id);
  const c = Math.cos(rot), s = Math.sin(rot);
  return t.atoms
    .map(([sym, x, y, z]) => ({ sym, x, y, z }))
    .sort((a, b) => a.z - b.z) // מהרחוק לקרוב
    .map(({ sym, x, y }) => ({
      symbol: sym,
      x: cx + (x * c - y * s) * POS_SCALE * scale * spread,
      y: cy + (x * s + y * c) * POS_SCALE * scale * spread,
      r: atomRadius(sym, scale),
    }));
}

/**
 * מולקולה: קודם כל העיגולים, ואז כל התוויות מעליהם,
 * כדי שאטום קטן שמכסה חלק מאטום גדול לא יסתיר את הסמל שלו.
 */
export function moleculeSVG(id: string, cx: number, cy: number, rot = 0, scale = 1, label = true, spread = 1): string {
  const atoms = moleculeAtoms(id, cx, cy, rot, scale, spread);
  const circles = atoms.map((a) => atomSVG(a.symbol, a.x, a.y, a.r, false)).join('');
  const labels = label ? atoms.map((a) => atomLabel(a.symbol, a.x, a.y, a.r)).join('') : '';
  return `<g class="p-mol" data-mol="${id}">${circles}${labels}</g>`;
}

function atomLabel(symbol: string, x: number, y: number, r: number) {
  const e = el(symbol);
  const fs = Math.max(7, r * (symbol.length > 1 ? 0.78 : 0.95));
  // תווית לבנה מקבלת קו מתאר כהה דק, ותווית כהה קו בהיר, כדי שתיקרא גם מעל אטום שכן
  const halo = e.text.toUpperCase() === '#FFFFFF' ? 'rgba(0,0,0,.35)' : 'rgba(255,255,255,.55)';
  return `<text x="${f(x)}" y="${f(y + fs * 0.35)}" font-size="${f(fs)}" text-anchor="middle" font-weight="600" fill="${e.text}" stroke="${halo}" stroke-width="${f(fs * 0.12)}" paint-order="stroke" font-family="Rubik, Arial" direction="ltr" data-el="${symbol}">${symbol}</text>`;
}

export type ParticleItem =
  | { mol: string; n: number }                 // מולקולות מוכרות
  | { atom: string; n: number }                // אטומים בודדים (למשל הליום)
  | { grid: [string, string]; n: number };     // תרכובת שאינה מולקולרית: סידור מתחלף פשוט

export interface ParticleBoxOptions {
  width?: number;
  height?: number;
  seed?: string | number;
  labels?: boolean;
  scale?: number;
  /** ריווח בין האטומים בתוך מולקולה (1 = צמודים), כדי שיהיה קל לספור */
  spread?: number;
  title?: string;
  frame?: boolean;
}

/** קופסת חלקיקים: פיזור אקראי בלי חפיפות (זרע קבוע = אותו איור תמיד) */
export function particleBox(items: ParticleItem[], o: ParticleBoxOptions = {}): string {
  const W = o.width ?? 220, H = o.height ?? 170, scale = o.scale ?? 1;
  const rng = new Rng(o.seed ?? JSON.stringify(items));
  const symbols: string[] = [];
  const parts: string[] = [];
  const placed: { x: number; y: number; r: number }[] = [];

  const place = (radius: number) => {
    for (let k = 0; k < 400; k++) {
      const x = rng.float(radius + 8, W - radius - 8), y = rng.float(radius + 8, H - radius - 8);
      if (placed.every((p) => Math.hypot(p.x - x, p.y - y) > p.r + radius + 4)) { placed.push({ x, y, r: radius }); return { x, y }; }
    }
    return { x: rng.float(radius, W - radius), y: rng.float(radius, H - radius) };
  };

  for (const it of items) {
    if ('mol' in it) {
      const t = moleculeById(it.mol)!;
      t.atoms.forEach((a) => symbols.push(a[0]));
      const ext = Math.max(...t.atoms.map(([s, x, y]) => Math.hypot(x, y) * POS_SCALE * scale * (o.spread ?? 1) + atomRadius(s, scale)));
      for (let i = 0; i < it.n; i++) {
        const p = place(ext);
        parts.push(moleculeSVG(it.mol, p.x, p.y, rng.float(0, Math.PI * 2), scale, o.labels ?? true, o.spread ?? 1));
      }
    } else if ('atom' in it) {
      symbols.push(it.atom);
      const r = atomRadius(it.atom, scale);
      for (let i = 0; i < it.n; i++) { const p = place(r); parts.push(atomSVG(it.atom, p.x, p.y, r, o.labels ?? true)); }
    } else {
      // גוש של חלקיקים מתחלפים (למשל Na/Cl, Fe/S, Mg/O) – בלי מונחים של מבנה פנימי
      const [a, b] = it.grid;
      symbols.push(a, b);
      const ra = atomRadius(a, scale * 0.8), rb = atomRadius(b, scale * 0.8);
      const step = (ra + rb) * 1.02;
      const cols = Math.max(2, Math.round(Math.sqrt(it.n * 1.4))), rows = Math.ceil(it.n / cols);
      const x0 = W / 2 - ((cols - 1) * step) / 2, y0 = H / 2 - ((rows - 1) * step) / 2;
      let count = 0;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols && count < it.n; c++, count++) {
        const s = (r + c) % 2 === 0 ? a : b;
        parts.push(atomSVG(s, x0 + c * step, y0 + r * step, s === a ? ra : rb, o.labels ?? true));
      }
    }
  }
  const frame = o.frame ?? true;
  return `<svg class="particle-box" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${o.title ?? 'איור חלקיקים'}">
    ${atomDefs(symbols)}
    ${frame ? `<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="12" fill="#FBFCFE" stroke="#C3CEDB" stroke-width="1.5"/>` : ''}
    ${parts.join('')}
  </svg>`;
}

// ---------------------------------------------------------------- utils
function f(n: number) { return Math.round(n * 10) / 10; }

export function mix(a: string, b: string, t: number): string {
  const pa = hex(a), pb = hex(b);
  return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
function hex(h: string) {
  const s = h.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16));
}
