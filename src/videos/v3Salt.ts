/**
 * סרטון 3: נתרן וכלור יוצרים מלח בישול. מתוזמן לפי content/videos/v3-salt.json.
 * המלח מוצג כסידור קבוע של חלקיקים מתחלפים, בלי מונחים של מבנה פנימי ובלי המילה "מולקולה".
 */
import gsap from 'gsap';
import type { VideoDef } from '../engines/video-player';
import { g, text, tile, defs, formulaSVG, arrow, pill, hazard, card } from './svgKit';
import { atomDefs, atomSVG, atomRadius } from '../ui/particles';

const ACC = '#D9822B';
const BLUE = '#2457A3';
const GAS = '#C8D64A';

function extraDefs() {
  return `<defs>
    <linearGradient id="v3-na" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#EEF1F4"/><stop offset=".5" stop-color="#C5CCD4"/><stop offset="1" stop-color="#8E98A4"/></linearGradient>
    <linearGradient id="v3-na-crust" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B9B4A4"/><stop offset="1" stop-color="#8F8A7B"/></linearGradient>
    <linearGradient id="v3-shine" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".45" stop-color="#E4E9EE"/><stop offset="1" stop-color="#AEB7C2"/></linearGradient>
    <radialGradient id="v3-gas" cx="50%" cy="55%" r="60%"><stop offset="0" stop-color="${GAS}" stop-opacity=".75"/><stop offset="1" stop-color="#9DB236" stop-opacity=".55"/></radialGradient>
    <linearGradient id="v3-oil" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F3D58A" stop-opacity=".75"/><stop offset="1" stop-color="#D9A93E" stop-opacity=".8"/></linearGradient>
    <linearGradient id="v3-glass" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFFFFF" stop-opacity=".55"/><stop offset=".2" stop-color="#E9F1F8" stop-opacity=".25"/><stop offset=".85" stop-color="#DDE8F2" stop-opacity=".2"/><stop offset="1" stop-color="#FFFFFF" stop-opacity=".5"/></linearGradient>
    <radialGradient id="v3-flash" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".35" stop-color="#FFF6C9" stop-opacity=".95"/><stop offset="1" stop-color="#FFE27A" stop-opacity="0"/></radialGradient>
  </defs>`;
}

/** צנצנת גז (כלי זכוכית גבוה עם פקק) */
function gasJar(cx: number, bottom: number, fill: string) {
  const w = 190, h = 290;
  return `<g>
    <ellipse cx="${cx}" cy="${bottom + 4}" rx="${w / 2 + 14}" ry="10" fill="#1C2738" opacity=".12"/>
    <rect class="jar-gas" x="${cx - w / 2 + 6}" y="${bottom - h + 30}" width="${w - 12}" height="${h - 36}" rx="10" fill="${fill}"/>
    <rect x="${cx - w / 2}" y="${bottom - h + 24}" width="${w}" height="${h - 24}" rx="16" fill="url(#v3-glass)" stroke="#55697F" stroke-width="3"/>
    <rect x="${cx - w / 2 - 12}" y="${bottom - h}" width="${w + 24}" height="30" rx="8" fill="#7C8796" stroke="#55697F" stroke-width="2"/>
    <path d="M${cx - w / 2 + 16} ${bottom - h + 50} L${cx - w / 2 + 16} ${bottom - 30}" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".7"/>
  </g>`;
}

/** גביש מלח קטן (קובייה) */
function crystal(x: number, y: number, s: number) {
  return `<g transform="translate(${x} ${y})">
    <path d="M0 ${-s * 0.5} L${s * 0.55} ${-s * 0.2} L${s * 0.55} ${s * 0.45} L0 ${s * 0.75} L${-s * 0.55} ${s * 0.45} L${-s * 0.55} ${-s * 0.2} Z" fill="#F7F9FB" stroke="#AEB9C6" stroke-width="1.5"/>
    <path d="M0 ${-s * 0.5} L${s * 0.55} ${-s * 0.2} L0 ${s * 0.1} L${-s * 0.55} ${-s * 0.2} Z" fill="#FFFFFF" stroke="#C3CEDB" stroke-width="1"/>
    <path d="M0 ${s * 0.1} L${s * 0.55} ${-s * 0.2} L${s * 0.55} ${s * 0.45} L0 ${s * 0.75} Z" fill="#E3E9F0"/>
  </g>`;
}

export function buildV3(svg: SVGSVGElement, def: VideoDef) {
  svg.innerHTML = defs() + extraDefs() + atomDefs(['Na', 'Cl']);
  const C = Object.fromEntries(def.chapters.map((c, i) => [i + 1, c.start])) as Record<number, number>;
  const at = (ch: number, dt: number) => C[ch] + dt;
  const tl = gsap.timeline({ paused: true });

  // ------------------------------------------------ פרק 1: שני יסודות
  const p1 = g(svg, {});
  const tNa = g(p1, {}, tile(800, 330, 'Na', 'נתרן', { size: 190 }));
  const tCl = g(p1, {}, tile(480, 330, 'Cl', 'כלור', { size: 190 }));
  const plus = g(p1, {}, text(640, 350, '+', { size: 80, weight: 700, fill: '#A7B3C4' }));
  tl.from([tNa, plus, tCl], { opacity: 0, y: 30, duration: 0.6, stagger: 0.5, ease: 'back.out(2)' }, 0.4)
    .to(p1, { opacity: 0, duration: 0.6 }, at(2, -0.6));

  // ------------------------------------------------ פרק 2: נתרן
  const p2 = g(svg, { opacity: 0 });
  g(p2, {}, text(640, 90, 'נתרן', { size: 48, weight: 700 }) + formulaSVG(640, 140, 'Na', 40, { fill: '#8E5AC8' }));
  // גוש נתרן על משטח, עם קליפה עמומה; אחרי החיתוך נחשף משטח מבריק
  const board = g(p2, {}, `<rect x="300" y="470" width="480" height="26" rx="8" fill="#C9B79A" stroke="#A8957A" stroke-width="2"/>`);
  const block = g(p2, {}, `
    <rect x="390" y="350" width="300" height="122" rx="14" fill="url(#v3-na-crust)" stroke="#6F6A5D" stroke-width="2"/>
    <rect class="na-cut" x="540" y="350" width="0" height="122" fill="url(#v3-shine)"/>`);
  const cutFace = block.querySelector('.na-cut')!;
  const knife = g(p2, { opacity: 0 }, `
    <path d="M0 0 L16 0 L16 210 L0 240 Z" fill="#D9DEE4" stroke="#7C8796" stroke-width="2"/>
    <rect x="-6" y="-120" width="28" height="122" rx="8" fill="#3B4048"/>`);
  gsap.set(knife, { x: 532, y: 120 });
  const soft = g(p2, { opacity: 0 }, pill(540, 560, 'רך: נחתך בסכין', { fill: '#F6F8FB' }));
  const shiny = g(p2, { opacity: 0 }, `${arrow(650, 262, 625, 340, BLUE)}${pill(650, 232, 'כסוף ומבריק', { fill: '#E7EEF9', stroke: BLUE, color: BLUE })}`);
  const jarGroup = g(p2, { opacity: 0 }, `
    ${gasJar(1010, 520, 'url(#v3-oil)')}
    <rect x="960" y="430" width="44" height="34" rx="6" fill="url(#v3-na-crust)" stroke="#6F6A5D"/>
    <rect x="1018" y="450" width="36" height="28" rx="6" fill="url(#v3-na-crust)" stroke="#6F6A5D"/>
    ${text(1010, 575, 'נשמר בתוך נפט', { size: 24, fill: '#64748B' })}`);
  const naWarn = g(p2, { opacity: 0 }, `${hazard(230, 250, 70)}${text(230, 330, 'מגיב בעוצמה', { size: 24, weight: 600, fill: '#C0442A' })}${text(230, 362, 'עם מים', { size: 24, weight: 600, fill: '#C0442A' })}`);
  tl.to(p2, { opacity: 1, duration: 0.6 }, at(2, 0))
    .from([board, block], { opacity: 0, y: 20, duration: 0.6 }, at(2, 0.4))
    .to(knife, { opacity: 1, duration: 0.3 }, at(2, 7))
    .to(knife, { y: 232, duration: 1.4, ease: 'power2.inOut' }, at(2, 7.3))
    .to(cutFace, { attr: { width: 150 }, duration: 0.8 }, at(2, 8.4))
    .to(knife, { opacity: 0, y: 120, duration: 0.6 }, at(2, 9.2))
    .to(soft, { opacity: 1, duration: 0.5 }, at(2, 8))
    .to(shiny, { opacity: 1, duration: 0.5 }, at(2, 10))
    .to(jarGroup, { opacity: 1, duration: 0.6 }, at(2, 14))
    .to(naWarn, { opacity: 1, duration: 0.6 }, at(2, 16))
    .to(p2, { opacity: 0, duration: 0.6 }, at(3, -0.6));

  // ------------------------------------------------ פרק 3: כלור
  const p3 = g(svg, { opacity: 0 });
  g(p3, {}, text(640, 90, 'כלור', { size: 48, weight: 700 }) + formulaSVG(640, 140, 'Cl', 40, { fill: '#2FB34A' }));
  const clJar = g(p3, {}, gasJar(640, 560, 'url(#v3-gas)'));
  const swirl = g(p3, {}, [0, 1, 2].map((i) => `<ellipse cx="${600 + i * 40}" cy="${390 + i * 40}" rx="60" ry="24" fill="${GAS}" opacity=".35"/>`).join(''));
  const clLbl = g(p3, { opacity: 0 }, `${arrow(880, 330, 760, 380, '#7E8F27')}${pill(990, 310, 'גז ירקרק-צהבהב', { fill: '#F4F8DC', stroke: '#9DB236', color: '#5E6B16' })}`);
  const clWarn = g(p3, { opacity: 0 }, `${hazard(330, 330, 84)}${text(330, 425, 'רעיל לנשימה', { size: 28, weight: 600, fill: '#C0442A' })}`);
  tl.to(p3, { opacity: 1, duration: 0.6 }, at(3, 0))
    .from(clJar, { opacity: 0, y: 20, duration: 0.6 }, at(3, 0.3))
    .to(swirl.children, { x: (i) => [30, -40, 25][i], duration: 4, ease: 'sine.inOut', yoyo: true, repeat: 3 }, at(3, 0.5))
    .to(clLbl, { opacity: 1, duration: 0.5 }, at(3, 2))
    .to(clWarn, { opacity: 1, duration: 0.6 }, at(3, 7.5))
    .to(p3, { opacity: 0, duration: 0.6 }, at(4, -0.6));

  // ------------------------------------------------ פרק 4: התגובה
  const p4 = g(svg, { opacity: 0 });
  g(p4, {}, text(640, 90, 'התגובה', { size: 48, weight: 700 }));
  const rJar = g(p4, {}, gasJar(640, 590, 'url(#v3-gas)'));
  const jarGas = rJar.querySelector('.jar-gas')!;
  const spoon = g(p4, {}, `
    <path d="M0 -200 L0 0" stroke="#7C8796" stroke-width="6" stroke-linecap="round"/>
    <path d="M-34 0 Q0 30 34 0 Z" fill="#9AA6B5" stroke="#55697F" stroke-width="2"/>
    <ellipse class="na-bead" cx="0" cy="2" rx="18" ry="9" fill="url(#v3-na)"/>`);
  gsap.set(spoon, { x: 640, y: 150 });
  const flash = g(p4, { opacity: 0 }, `<circle cx="640" cy="440" r="190" fill="url(#v3-flash)"/>`);
  const powder = g(p4, { opacity: 0 }, `
    <rect x="556" y="548" width="168" height="34" rx="6" fill="#F7F9FB"/>
    ${Array.from({ length: 22 }, (_, i) => `<circle cx="${560 + ((i * 37) % 160)}" cy="${330 + ((i * 53) % 210)}" r="${3 + (i % 3)}" fill="#FFFFFF" stroke="#C3CEDB" stroke-width=".8"/>`).join('')}`);
  const q = g(p4, { opacity: 0 }, `${text(1000, 320, '?', { size: 120, weight: 700, fill: ACC })}`);
  const newLbl = g(p4, { opacity: 0 }, `${arrow(900, 560, 760, 565, BLUE)}${pill(1010, 540, 'אבקה לבנה', { fill: '#E7EEF9', stroke: BLUE, color: BLUE })}`);
  tl.to(p4, { opacity: 1, duration: 0.6 }, at(4, 0))
    .to(q, { opacity: 1, duration: 0.5 }, at(4, 1.5))
    .to(spoon, { y: 360, duration: 2.2, ease: 'power2.inOut' }, at(4, 4))
    .to(q, { opacity: 0, duration: 0.4 }, at(4, 7))
    .to(flash, { opacity: 1, duration: 0.25 }, at(4, 8.1))
    .to(flash, { opacity: 0.55, duration: 0.12, repeat: 13, yoyo: true }, at(4, 8.4))
    .to(jarGas, { opacity: 0.08, duration: 5 }, at(4, 9))
    .to(powder, { opacity: 1, duration: 3 }, at(4, 10.5))
    .to(flash, { opacity: 0, duration: 1 }, at(4, 13))
    .to(spoon.querySelector('.na-bead'), { opacity: 0, duration: 1 }, at(4, 11))
    .to(newLbl, { opacity: 1, duration: 0.5 }, at(4, 16.5))
    .to(p4, { opacity: 0, duration: 0.6 }, at(5, -0.6));

  // ------------------------------------------------ פרק 5: מלח בישול
  const p5 = g(svg, { opacity: 0 });
  g(p5, {}, text(640, 90, 'מלח בישול', { size: 48, weight: 700 }));
  const pile = g(p5, {}, `
    <ellipse cx="640" cy="420" rx="220" ry="34" fill="#2C3440"/>
    ${Array.from({ length: 34 }, (_, i) => {
      const row = Math.floor(i / 9), col = i % 9;
      return crystal(560 + col * 22 - row * 4 + (row % 2) * 11, 400 - row * 22, 26);
    }).join('')}`);
  const props = g(p5, { opacity: 0 }, `${pill(640, 500, 'גבישים לבנים', { fill: '#F6F8FB' })}`);
  const props2 = g(p5, { opacity: 0 }, `${pill(640, 560, 'מתמוסס במים, אפשר לאכול בכמות קטנה', { fill: '#F6F8FB', size: 24 })}`);
  const compare = g(p5, { opacity: 0 });
  g(compare, {}, `
    ${card(820, 150, 300, 220)}${formulaSVG(970, 215, 'Na', 52, { fill: '#8E5AC8' })}
    ${text(970, 280, 'מתכת כסופה', { size: 24 })}${text(970, 318, 'מגיבה עם מים', { size: 24, fill: '#C0442A' })}
    ${card(160, 150, 300, 220)}${formulaSVG(310, 215, 'Cl', 52, { fill: '#2FB34A' })}
    ${text(310, 280, 'גז ירקרק', { size: 24 })}${text(310, 318, 'רעיל', { size: 24, fill: '#C0442A' })}
    ${pill(640, 620, 'תכונות חדשות!', { fill: '#FCF1E4', stroke: ACC, color: '#A35A12', size: 30 })}`);
  tl.to(p5, { opacity: 1, duration: 0.6 }, at(5, 0))
    .from(pile.children, { opacity: 0, y: -16, duration: 0.3, stagger: 0.04 }, at(5, 0.4))
    .to(props, { opacity: 1, duration: 0.5 }, at(5, 2))
    .to(props2, { opacity: 1, duration: 0.5 }, at(5, 7.2))
    .to([props, props2], { opacity: 0, duration: 0.4 }, at(5, 13.6))
    .to(compare, { opacity: 1, duration: 0.6 }, at(5, 14))
    .to(p5, { opacity: 0, duration: 0.6 }, at(6, -0.6));

  // ------------------------------------------------ פרק 6: הנוסחה NaCl
  const p6 = g(svg, { opacity: 0 });
  g(p6, {}, text(640, 90, 'מלח בישול: תרכובת', { size: 44, weight: 700 }));
  const nacl = g(p6, {}, formulaSVG(640, 190, 'NaCl', 92));
  const grid = g(p6, { opacity: 0 });
  const rNa = atomRadius('Na', 2.2) * 0.8, rCl = atomRadius('Cl', 2.2) * 0.8;
  const step = (rNa + rCl) * 1.02, cols = 8, rows = 5;
  const x0 = 640 - ((cols - 1) * step) / 2, y0 = 420 - ((rows - 1) * step) / 2;
  const cells: SVGGElement[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const s = (r + c) % 2 === 0 ? 'Na' : 'Cl';
    cells.push(g(grid, {}, atomSVG(s, x0 + c * step, y0 + r * step, s === 'Na' ? rNa : rCl)));
  }
  const pair = g(p6, { opacity: 0 }, `<rect x="${x0 + 3 * step - rNa - 10}" y="${y0 + 2 * step - rCl - 10}" width="${step + rNa + rCl + 20}" height="${2 * rCl + 20}" rx="${rCl + 10}" fill="none" stroke="${ACC}" stroke-width="5"/>`);
  const ratio = g(p6, { opacity: 0 }, pill(640, 640, 'על כל חלקיק נתרן: חלקיק כלור אחד', { fill: '#FCF1E4', stroke: ACC, color: '#A35A12', size: 26 }));
  tl.to(p6, { opacity: 1, duration: 0.6 }, at(6, 0))
    .from(nacl, { scale: 0.7, transformOrigin: '640px 160px', duration: 0.6, ease: 'back.out(2)' }, at(6, 0.3))
    .to(grid, { opacity: 1, duration: 0.3 }, at(6, 7))
    .from(cells, { opacity: 0, scale: 0.4, transformOrigin: '50% 50%', duration: 0.35, stagger: { each: 0.05, from: 'center' } }, at(6, 7))
    .to(pair, { opacity: 1, duration: 0.5 }, at(6, 13))
    .to(ratio, { opacity: 1, duration: 0.5 }, at(6, 13.3))
    .to(p6, { opacity: 0, duration: 0.6 }, at(7, -0.6));

  // ------------------------------------------------ פרק 7: סיכום (קורא מימין לשמאל: מגיבים מימין, תוצר משמאל)
  const p7 = g(svg, { opacity: 0 });
  g(p7, {}, `${card(150, 110, 980, 460)}${text(640, 185, 'לסיכום', { size: 46, weight: 700 })}`);
  const eqn = g(p7, { opacity: 0 }, `
    ${tile(980, 330, 'Na', 'נתרן', { size: 130 })}
    ${text(860, 345, '+', { size: 60, weight: 700, fill: '#A7B3C4' })}
    ${tile(740, 330, 'Cl', 'כלור', { size: 130 })}
    ${arrow(640, 330, 520, 330, '#55697F', 5)}
    ${card(300, 265, 190, 130)}${formulaSVG(395, 342, 'NaCl', 54)}${text(395, 380, 'מלח בישול', { size: 20, fill: '#64748B' })}`);
  const moral = g(p7, { opacity: 0 }, pill(640, 490, 'תרכובת היא חומר חדש, עם תכונות משלה', { fill: '#E4F4EA', stroke: '#2B8A57', color: '#2B8A57', size: 28 }));
  tl.to(p7, { opacity: 1, duration: 0.6 }, at(7, 0))
    .to(eqn, { opacity: 1, duration: 0.6 }, at(7, 0.6))
    .to(moral, { opacity: 1, duration: 0.6 }, at(7, 7));

  tl.to({}, { duration: Math.max(0, def.duration - tl.duration()) });
  return tl;
}
