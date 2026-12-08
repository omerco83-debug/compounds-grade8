/** כלים קטנים לבניית סצנות SVG לסרטונים */
import { el, isKnownSymbol } from '../chem/elements';
import { mix } from '../ui/particles';

export const NS = 'http://www.w3.org/2000/svg';

export function g(parent: Element, attrs: Record<string, string | number> = {}, html = ''): SVGGElement {
  const e = document.createElementNS(NS, 'g');
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  e.innerHTML = html;
  parent.appendChild(e);
  return e;
}

export interface TextOpts { size?: number; weight?: number; fill?: string; anchor?: 'start' | 'middle' | 'end'; dir?: 'rtl' | 'ltr'; cls?: string }
export function text(x: number, y: number, s: string, o: TextOpts = {}) {
  return `<text x="${x}" y="${y}" font-family="Rubik, Arial" font-size="${o.size ?? 28}" font-weight="${o.weight ?? 500}" fill="${o.fill ?? '#142032'}" text-anchor="${o.anchor ?? 'middle'}" direction="${o.dir ?? 'rtl'}" ${o.cls ? `class="${o.cls}"` : ''}>${s}</text>`;
}

/** אריח יסוד: סמל גדול ושם בעברית. אפשר לצבוע את האות השנייה (highlight) */
export function tile(x: number, y: number, symbol: string, name: string, o: { size?: number; color?: string; second?: string } = {}) {
  const s = o.size ?? 150;
  const color = o.color ?? (isKnownSymbol(symbol) ? el(symbol).color : '#5A6E9A');
  const stripe = color === '#F4F6F8' ? '#B7C2CF' : color;
  const first = symbol[0], rest = symbol.slice(1);
  return `<g class="tile" transform="translate(${x} ${y})">
    <rect x="${-s / 2}" y="${-s / 2}" width="${s}" height="${s}" rx="${s * 0.12}" fill="#FFFFFF" stroke="#C3CEDB" stroke-width="2" filter="url(#v-shadow)"/>
    <rect x="${-s / 2}" y="${-s / 2}" width="${s}" height="${s * 0.1}" rx="${s * 0.05}" fill="${stripe}"/>
    <text x="0" y="${s * 0.12}" font-family="Rubik, Arial" font-size="${s * 0.46}" font-weight="600" fill="#142032" text-anchor="middle" direction="ltr"><tspan class="t1">${first}</tspan><tspan class="t2" fill="${o.second ?? '#142032'}">${rest}</tspan></text>
    <text x="0" y="${s * 0.37}" font-family="Rubik, Arial" font-size="${s * 0.14}" fill="#64748B" text-anchor="middle" direction="rtl">${name}</text>
  </g>`;
}

export function defs() {
  return `<defs>
    <filter id="v-shadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#1C2738" flood-opacity=".14"/></filter>
    <linearGradient id="v-bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F7F9FC"/><stop offset="1" stop-color="#E6ECF3"/></linearGradient>
  </defs>
  <rect width="1280" height="720" fill="url(#v-bg)"/>`;
}

export function bubble(x: number, y: number, s: string, dir: 'rtl' | 'ltr', color = '#2457A3') {
  const w = Math.max(140, s.length * 22 + 40);
  return `<g transform="translate(${x} ${y})">
    <rect x="${-w / 2}" y="-34" width="${w}" height="64" rx="32" fill="#FFFFFF" stroke="${color}" stroke-width="2.5" filter="url(#v-shadow)"/>
    <path d="M-10 30 L0 48 L12 30 Z" fill="#FFFFFF" stroke="${color}" stroke-width="2.5" stroke-linejoin="round"/>
    <rect x="-12" y="26" width="26" height="6" fill="#FFFFFF"/>
    ${text(0, 10, s, { size: 30, dir, fill: color, weight: 600 })}
  </g>`;
}

/**
 * נוסחה ב-SVG: משמאל לימין, ספרות אינדקס קטנות ונמוכות.
 * כל חלק מקבל class: fs0, fs1... לסמלים ו-fi0, fi1... לספרות, כדי שאפשר יהיה להדגיש אותם באנימציה.
 */
export function formulaSVG(x: number, y: number, formula: string, size = 120, o: { fill?: string; weight?: number; anchor?: 'start' | 'middle' | 'end' } = {}) {
  const parts = [...formula.matchAll(/([A-Z][a-z]?)(\d*)/g)];
  const drop = size * 0.22;
  let html = '';
  let low = false;
  parts.forEach((m, i) => {
    html += `<tspan class="fs${i}"${low ? ` dy="${-drop}"` : ''}>${m[1]}</tspan>`;
    low = false;
    if (m[2]) { html += `<tspan class="fi${i}" font-size="${size * 0.6}" dy="${drop}">${m[2]}</tspan>`; low = true; }
  });
  return `<text x="${x}" y="${y}" font-family="Rubik, Arial" font-size="${size}" font-weight="${o.weight ?? 600}" fill="${o.fill ?? '#142032'}" text-anchor="${o.anchor ?? 'middle'}" direction="ltr">${html}</text>`;
}

/** חץ ישר עם ראש */
export function arrow(x1: number, y1: number, x2: number, y2: number, color = '#A7B3C4', w = 4) {
  const a = Math.atan2(y2 - y1, x2 - x1), h = 14;
  const p1 = [x2 - h * Math.cos(a - 0.45), y2 - h * Math.sin(a - 0.45)];
  const p2 = [x2 - h * Math.cos(a + 0.45), y2 - h * Math.sin(a + 0.45)];
  return `<path d="M${x1} ${y1} L${x2} ${y2}" stroke="${color}" stroke-width="${w}" stroke-linecap="round" fill="none"/>
    <path d="M${p1[0]} ${p1[1]} L${x2} ${y2} L${p2[0]} ${p2[1]}" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
}

/** תווית בצורת גלולה */
export function pill(x: number, y: number, s: string, o: { fill?: string; stroke?: string; color?: string; size?: number; w?: number } = {}) {
  const size = o.size ?? 26;
  const w = o.w ?? Math.max(120, s.length * size * 0.56 + 48);
  const h = size * 2.1;
  return `<g transform="translate(${x} ${y})">
    <rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${h / 2}" fill="${o.fill ?? '#FFFFFF'}" stroke="${o.stroke ?? '#C3CEDB'}" stroke-width="2"/>
    ${text(0, size * 0.36, s, { size, weight: 600, fill: o.color ?? '#142032' })}
  </g>`;
}

/** משולש אזהרה פשוט (בלי אייקון מהרשת) */
export function hazard(x: number, y: number, s = 64, color = '#C0442A') {
  return `<g transform="translate(${x} ${y})">
    <path d="M0 ${-s * 0.5} L${s * 0.52} ${s * 0.42} L${-s * 0.52} ${s * 0.42} Z" fill="#FFF4E5" stroke="${color}" stroke-width="${s * 0.08}" stroke-linejoin="round"/>
    <rect x="${-s * 0.045}" y="${-s * 0.2}" width="${s * 0.09}" height="${s * 0.34}" rx="${s * 0.04}" fill="${color}"/>
    <circle cx="0" cy="${s * 0.26}" r="${s * 0.055}" fill="${color}"/>
  </g>`;
}

/** כרטיס לבן מעוגל */
export function card(x: number, y: number, w: number, h: number, o: { fill?: string; stroke?: string } = {}) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="22" fill="${o.fill ?? '#FFFFFF'}" stroke="${o.stroke ?? '#C3CEDB'}" stroke-width="2" filter="url(#v-shadow)"/>`;
}

export { mix };
