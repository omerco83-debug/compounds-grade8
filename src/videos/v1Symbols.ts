/**
 * סרטון 1: סמלים כימיים. האנימציה מתוזמנת לפי זמני הפרקים בקובץ התוכן (content/videos/v1-symbols.json).
 */
import gsap from 'gsap';
import type { VideoDef } from '../engines/video-player';
import { g, text, tile, defs, bubble } from './svgKit';

const ACC = '#D9822B';   // צבע הדגשה
const BLUE = '#2457A3';

export function buildV1(svg: SVGSVGElement, def: VideoDef) {
  svg.innerHTML = defs();
  const C = Object.fromEntries(def.chapters.map((c, i) => [i + 1, c.start])) as Record<number, number>;
  const tl = gsap.timeline({ paused: true });
  const at = (ch: number, dt: number) => C[ch] + dt;

  // ------------------------------------------------ פרק 1: שפה משותפת
  const p1 = g(svg, { opacity: 1 });
  const title = g(p1, {}, text(640, 110, 'סמלים כימיים', { size: 56, weight: 700 }) + text(640, 160, 'השפה המשותפת של הכימאים', { size: 26, fill: '#64748B' }));
  const grid = g(p1, {});
  const cells: SVGGElement[] = [];
  for (let r = 0; r < 5; r++) for (let c = 0; c < 18; c++) {
    if ((r === 0 && c > 0 && c < 17) || (r < 3 && c > 1 && c < 12)) continue; // צורה שמזכירה טבלה, בלי לפרט
    cells.push(g(grid, { transform: `translate(${190 + c * 52} ${250 + r * 52})` }, `<rect width="46" height="46" rx="7" fill="#FFFFFF" stroke="#C3CEDB" stroke-width="1.5"/>`));
  }
  const names = g(p1, { opacity: 0 }, bubble(330, 360, 'מימן', 'rtl') + bubble(640, 300, 'Hydrogen', 'ltr', '#2B8A57') + bubble(950, 360, 'Wasserstoff', 'ltr', '#6E54B8'));
  const bigH = g(p1, { opacity: 0, transform: 'translate(640 420)' }, tile(0, 0, 'H', 'מימן', { size: 190 }));

  tl.from(title, { opacity: 0, y: -20, duration: 0.8 }, 0.2)
    .from(cells, { opacity: 0, scale: 0.6, transformOrigin: '23px 23px', duration: 0.35, stagger: { each: 0.04, from: 'random' } }, 0.6)
    .to(grid, { opacity: 0.25, duration: 0.6 }, at(1, 6))
    .to(names, { opacity: 1, duration: 0.6 }, at(1, 6.3))
    .from(names.children, { y: 30, duration: 0.6, stagger: 0.5 }, at(1, 6.3))
    .to(names.children, { x: (i) => [310, 0, -310][i], y: 60, scale: 0.4, opacity: 0, duration: 0.9, ease: 'power2.in', stagger: 0.05 }, at(1, 11))
    .to(bigH, { opacity: 1, duration: 0.5 }, at(1, 11.7))
    .from(bigH, { scale: 0.3, transformOrigin: '0 0', duration: 0.8, ease: 'back.out(1.8)' }, at(1, 11.7))
    .to(p1, { opacity: 0, duration: 0.6 }, at(2, -0.6));

  // ------------------------------------------------ פרק 2: אות אחת
  const p2 = g(svg, { opacity: 0 });
  g(p2, {}, text(640, 130, 'סמל של אות אחת', { size: 44, weight: 700 }));
  const ones = [['H', 'מימן'], ['O', 'חמצן'], ['C', 'פחמן'], ['N', 'חנקן'], ['S', 'גופרית']];
  // מסודרים מימין לשמאל, כמו סדר ההקראה בעברית
  const oneTiles = ones.map(([s, n], i) => g(p2, { opacity: 0 }, tile(1040 - i * 200, 360, s, n, { size: 160 })));
  const capRule = g(p2, { opacity: 0 }, `
    <rect x="390" y="520" width="500" height="70" rx="35" fill="#FCF1E4" stroke="${ACC}" stroke-width="2"/>
    ${text(640, 566, 'אות אחת = תמיד אות גדולה', { size: 30, weight: 600, fill: '#A35A12' })}`);
  const underl = oneTiles.map((_, i) => g(p2, { opacity: 0 }, `<rect x="${1040 - i * 200 - 26}" y="410" width="52" height="6" rx="3" fill="${ACC}"/>`));
  tl.to(p2, { opacity: 1, duration: 0.6 }, at(2, 0))
    .to(oneTiles, { opacity: 1, duration: 0.4, stagger: 1.3 }, at(2, 6))
    .from(oneTiles, { y: 40, duration: 0.5, ease: 'back.out(2)', stagger: 1.3 }, at(2, 6))
    .to(underl, { opacity: 1, duration: 0.3, stagger: 0.15 }, at(2, 13.2))
    .to(capRule, { opacity: 1, duration: 0.5 }, at(2, 13.6))
    .to(p2, { opacity: 0, duration: 0.6 }, at(3, -0.6));

  // ------------------------------------------------ פרק 3: שתי אותיות
  const p3 = g(svg, { opacity: 0 });
  g(p3, {}, text(640, 110, 'אותה אות ראשונה, יסודות שונים', { size: 42, weight: 700 }));
  const cTile = g(p3, { opacity: 0 }, tile(640, 260, 'C', 'פחמן', { size: 150 }));
  const kids = [['Ca', 'סידן', 960], ['Cl', 'כלור', 640], ['Cu', 'נחושת', 320]] as const;
  const lines = g(p3, { opacity: 0 }, kids.map(([, , x]) => `<path d="M640 340 C 640 400, ${x} 380, ${x} 440" stroke="#A7B3C4" stroke-width="3" fill="none" stroke-dasharray="6 6"/>`).join(''));
  const kidTiles = kids.map(([s, n, x]) => g(p3, { opacity: 0 }, tile(x, 520, s, n, { size: 150 })));
  const highlight = g(p3, { opacity: 0 }, kids.map(([, , x]) => `
      <circle cx="${x + 26}" cy="510" r="34" fill="none" stroke="${ACC}" stroke-width="4"/>
      ${text(x + 26, 632, 'קטנה', { size: 22, fill: ACC, weight: 600 })}`).join(''));
  tl.to(p3, { opacity: 1, duration: 0.6 }, at(3, 0))
    .to(cTile, { opacity: 1, duration: 0.5 }, at(3, 1.5))
    .to(lines, { opacity: 1, duration: 0.6 }, at(3, 7))
    .to(kidTiles, { opacity: 1, duration: 0.4, stagger: 1.5 }, at(3, 7.5))
    .from(kidTiles, { y: 30, duration: 0.5, stagger: 1.5, ease: 'back.out(2)' }, at(3, 7.5))
    .to(highlight, { opacity: 1, duration: 0.6 }, at(3, 15.2))
    .to(kidTiles.map((k) => k.querySelector('.t2')), { attr: { fill: ACC }, duration: 0.4 }, at(3, 15.2))
    .to(p3, { opacity: 0, duration: 0.6 }, at(4, -0.6));

  // ------------------------------------------------ פרק 4: שמות לטיניים
  const p4 = g(svg, { opacity: 0 });
  g(p4, {}, text(640, 100, 'למה Na ו-Fe?', { size: 44, weight: 700 }));
  const q = g(p4, { opacity: 0 }, `
    ${tile(800, 330, 'Na', 'נתרן', { size: 170 })}${tile(480, 330, 'Fe', 'ברזל', { size: 170 })}
    ${text(640, 345, '?', { size: 90, weight: 700, fill: ACC })}`);
  const latin = g(p4, { opacity: 0 }, `
    <rect x="390" y="510" width="500" height="64" rx="32" fill="#E7EEF9" stroke="${BLUE}" stroke-width="2"/>
    ${text(640, 552, 'הסמלים לקוחים מהשמות הלטיניים', { size: 28, weight: 600, fill: BLUE })}`);
  const rows = [['נתרן', 'Natrium', 2, 'Na'], ['ברזל', 'Ferrum', 2, 'Fe'], ['אשלגן', 'Kalium', 1, 'K'], ['נחושת', 'Cuprum', 2, 'Cu']] as const;
  const rowEls = rows.map(([he, la, n, sym], i) => {
    const y = 200 + i * 118;
    // השורה זורמת מימין לשמאל: עברית ← לטינית ← סמל
    return g(p4, { opacity: 0 }, `
      ${text(1040, y + 12, he, { size: 36, weight: 600 })}
      <path d="M960 ${y} L880 ${y}" stroke="#A7B3C4" stroke-width="3" marker-end="url(#none)"/><path d="M888 ${y - 8} L878 ${y} L888 ${y + 8}" stroke="#A7B3C4" stroke-width="3" fill="none"/>
      <text x="700" y="${y + 13}" font-family="Rubik, Arial" font-size="40" text-anchor="middle" direction="ltr" fill="#64748B"><tspan fill="${ACC}" font-weight="700">${la.slice(0, n)}</tspan>${la.slice(n)}</text>
      <path d="M560 ${y} L480 ${y}" stroke="#A7B3C4" stroke-width="3"/><path d="M488 ${y - 8} L478 ${y} L488 ${y + 8}" stroke="#A7B3C4" stroke-width="3" fill="none"/>
      ${tile(380, y, sym, '', { size: 96 })}`);
  });
  tl.to(p4, { opacity: 1, duration: 0.6 }, at(4, 0))
    .to(q, { opacity: 1, duration: 0.6 }, at(4, 0.6))
    .to(latin, { opacity: 1, duration: 0.6 }, at(4, 7.2))
    .to([q, latin], { opacity: 0, duration: 0.6 }, at(4, 14.2))
    .to(rowEls, { opacity: 1, duration: 0.5, stagger: { each: 3.5 } }, at(4, 15))
    .from(rowEls, { x: 60, duration: 0.6, stagger: { each: 3.5 } }, at(4, 15))
    .to(p4, { opacity: 0, duration: 0.6 }, at(5, -0.6));

  // ------------------------------------------------ פרק 5: Co לעומת CO
  const p5 = g(svg, { opacity: 0 });
  g(p5, {}, text(640, 110, 'אות גדולה או קטנה: זה משנה!', { size: 44, weight: 700 }));
  const vs = g(p5, { opacity: 0 }, `
    <text x="640" y="360" font-family="Rubik, Arial" font-size="120" font-weight="700" text-anchor="middle" direction="ltr" fill="#142032">Co <tspan fill="#A7B3C4" font-size="60">?</tspan> CO</text>`);
  const co = g(p5, { opacity: 0 }, `
    ${tile(900, 330, 'Co', 'קובלט', { size: 180, color: '#3D59AB', second: ACC })}
    <rect x="770" y="470" width="260" height="56" rx="28" fill="#E7EEF9"/>
    ${text(900, 507, 'יסוד אחד: מתכת', { size: 26, weight: 600, fill: BLUE })}`);
  const cO = g(p5, { opacity: 0 }, `
    ${tile(300, 330, 'C', 'פחמן', { size: 150 })}${tile(470, 330, 'O', 'חמצן', { size: 150 })}
    ${text(385, 345, '+', { size: 50, fill: '#A7B3C4', weight: 700 })}
    <rect x="245" y="470" width="280" height="56" rx="28" fill="#FCF1E4"/>
    ${text(385, 507, 'שני יסודות יחד', { size: 26, weight: 600, fill: '#A35A12' })}
    ${text(385, 575, 'גז רעיל', { size: 24, fill: '#C0442A', weight: 600 })}`);
  tl.to(p5, { opacity: 1, duration: 0.6 }, at(5, 0))
    .to(vs, { opacity: 1, duration: 0.6 }, at(5, 0.8))
    .to(vs, { opacity: 0, duration: 0.5 }, at(5, 6.6))
    .to(co, { opacity: 1, duration: 0.6 }, at(5, 7.1))
    .from(co, { scale: 0.8, transformOrigin: '900px 330px', duration: 0.6, ease: 'back.out(2)' }, at(5, 7.1))
    .to(cO, { opacity: 1, duration: 0.6 }, at(5, 15))
    .from(cO, { scale: 0.8, transformOrigin: '385px 330px', duration: 0.6, ease: 'back.out(2)' }, at(5, 15))
    .to(p5, { opacity: 0, duration: 0.6 }, at(6, -0.6));

  // ------------------------------------------------ פרק 6: סיכום
  const p6 = g(svg, { opacity: 0 });
  g(p6, {}, `
    <rect x="190" y="90" width="900" height="460" rx="28" fill="#FFFFFF" stroke="#C3CEDB" stroke-width="2" filter="url(#v-shadow)"/>
    ${text(640, 165, 'לסיכום', { size: 46, weight: 700 })}`);
  const r1 = g(p6, { opacity: 0 }, `
    ${text(1020, 270, 'אות אחת: תמיד גדולה', { size: 32, weight: 600, anchor: 'start' })}
    ${tile(490, 260, 'H', '', { size: 86 })}${tile(390, 260, 'O', '', { size: 86 })}${tile(290, 260, 'C', '', { size: 86 })}`);
  const r2 = g(p6, { opacity: 0 }, `
    ${text(1020, 420, 'שתי אותיות: גדולה ואחריה קטנה', { size: 32, weight: 600, anchor: 'start' })}
    ${tile(490, 410, 'Na', '', { size: 86, second: ACC })}${tile(390, 410, 'Cl', '', { size: 86, second: ACC })}${tile(290, 410, 'Fe', '', { size: 86, second: ACC })}`);
  tl.to(p6, { opacity: 1, duration: 0.6 }, at(6, 0))
    .to(r1, { opacity: 1, duration: 0.6 }, at(6, 1))
    .to(r2, { opacity: 1, duration: 0.6 }, at(6, 3));

  tl.to({}, { duration: Math.max(0, def.duration - tl.duration()) });
  return tl;
}
