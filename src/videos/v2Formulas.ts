/**
 * סרטון 2: איך קוראים נוסחה כימית. מתוזמן לפי זמני הפרקים ב-content/videos/v2-formulas.json.
 */
import gsap from 'gsap';
import type { VideoDef } from '../engines/video-player';
import { g, text, tile, defs, formulaSVG, arrow, pill, hazard, card } from './svgKit';
import { atomDefs, moleculeSVG, moleculeAtoms } from '../ui/particles';

const ACC = '#D9822B';
const BLUE = '#2457A3';
const OK = '#2B8A57';
const MUTED = '#64748B';

export function buildV2(svg: SVGSVGElement, def: VideoDef) {
  svg.innerHTML = defs() + atomDefs(['H', 'O', 'C', 'N']);
  const C = Object.fromEntries(def.chapters.map((c, i) => [i + 1, c.start])) as Record<number, number>;
  const at = (ch: number, dt: number) => C[ch] + dt;
  const tl = gsap.timeline({ paused: true });

  // ------------------------------------------------ פרק 1: מסמלים לנוסחה
  const p1 = g(svg, {});
  const t1 = g(p1, {}, text(640, 110, 'מסמלים לנוסחה', { size: 52, weight: 700 }));
  const symRow = g(p1, {}, ['H', 'O', 'C', 'N'].map((s, i) => tile(828 - i * 125, 300, s, '', { size: 104 })).join(''));
  const cards = ['H2O', 'CO2', 'NH3'].map((f, i) => g(p1, { opacity: 0 }, `
    ${card(900 - i * 260 - 105, 400, 210, 150)}
    ${formulaSVG(900 - i * 260, 500, f, 72)}`));
  const label1 = g(p1, { opacity: 0 }, `
    <path d="M285 590 Q285 612 310 612 L970 612 Q995 612 995 590" stroke="${ACC}" stroke-width="3" fill="none"/>
    ${pill(640, 640, 'נוסחה כימית', { fill: '#FCF1E4', stroke: ACC, color: '#A35A12', size: 26 })}`);
  tl.from(t1, { opacity: 0, y: -20, duration: 0.7 }, 0.3)
    .from(symRow.children, { opacity: 0, y: 30, duration: 0.5, stagger: 0.25, ease: 'back.out(2)' }, 0.8)
    .to(symRow, { opacity: 0.35, duration: 0.6 }, at(1, 6))
    .to(cards, { opacity: 1, duration: 0.5, stagger: 0.9 }, at(1, 6.6))
    .from(cards, { y: 30, duration: 0.5, stagger: 0.9, ease: 'back.out(2)' }, at(1, 6.6))
    .to(label1, { opacity: 1, duration: 0.6 }, at(1, 12))
    .to(p1, { opacity: 0, duration: 0.6 }, at(2, -0.6));

  // ------------------------------------------------ פרק 2: ספרת האינדקס (H2O)
  const p2 = g(svg, { opacity: 0 });
  g(p2, {}, text(640, 90, 'הנוסחה של מים', { size: 40, weight: 700 }));
  const big = g(p2, {}, formulaSVG(640, 280, 'H2O', 170));
  const fH = big.querySelector('.fs0')! as SVGTSpanElement, f2 = big.querySelector('.fi0')! as SVGTSpanElement, fO = big.querySelector('.fs1')!;
  // מיקום התווים נמדד בפועל; אם המדידה לא זמינה, הערכה לפי רוחב הגופן
  const box = (e: SVGTSpanElement, fb: { x: number; y: number; width: number; height: number }) => {
    try { const b = e.getBBox(); return b.width > 0 ? b : fb; } catch { return fb; }
  };
  const bH = box(fH, { x: 487, y: 160, width: 118, height: 130 });
  const b2 = box(f2, { x: 607, y: 240, width: 58, height: 80 });
  const c2 = { x: b2.x + b2.width / 2, y: b2.y + b2.height / 2 };
  const cH = { x: bH.x + bH.width / 2, y: bH.y + bH.height };
  const idxRing = g(p2, { opacity: 0 }, `<circle cx="${c2.x}" cy="${c2.y}" r="${Math.max(b2.width, b2.height) * 0.62}" fill="none" stroke="${ACC}" stroke-width="5"/>`);
  const idxLabel = g(p2, { opacity: 0 }, `${arrow(c2.x + 150, c2.y + 95, c2.x + 45, c2.y + 35, ACC, 4)}${pill(c2.x + 250, c2.y + 115, 'ספרת אינדקס', { fill: '#FCF1E4', stroke: ACC, color: '#A35A12' })}`);
  const startY = c2.y + b2.height * 0.6, endY = cH.y + 6;
  const back = g(p2, { opacity: 0 }, `
    <path d="M${c2.x} ${startY} Q${(c2.x + cH.x) / 2} ${startY + 90} ${cH.x} ${endY + 8}" stroke="${ACC}" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path d="M${cH.x - 12} ${endY + 26} L${cH.x} ${endY + 6} L${cH.x + 16} ${endY + 22}" stroke="${ACC}" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    ${text(cH.x - 40, startY + 120, 'שייכת ליסוד שלפניה', { size: 26, weight: 600, fill: '#A35A12', anchor: 'end' })}`);
  const molY = 520;
  const mol = g(p2, { opacity: 0 }, moleculeSVG('H2O', 640, molY, 0, 4.4));
  const hAtoms = Array.from(mol.querySelectorAll('[data-el="H"]'));
  const oAtoms = Array.from(mol.querySelectorAll('[data-el="O"]'));
  const twoH = g(p2, { opacity: 0 }, pill(960, molY, 'שני אטומי מימן', { fill: '#E7EEF9', stroke: BLUE, color: BLUE }));
  const oneO = g(p2, { opacity: 0 }, pill(320, molY, 'אטום חמצן אחד', { fill: '#FBE9E4', stroke: '#C0442A', color: '#C0442A' }));
  tl.to(p2, { opacity: 1, duration: 0.6 }, at(2, 0))
    .from(big, { scale: 0.7, transformOrigin: '640px 230px', duration: 0.7, ease: 'back.out(1.8)' }, at(2, 0.3))
    .to(f2, { attr: { fill: ACC }, duration: 0.4 }, at(2, 6))
    .to(idxRing, { opacity: 1, duration: 0.4 }, at(2, 6))
    .to(idxLabel, { opacity: 1, duration: 0.5 }, at(2, 6.5))
    .to(idxLabel, { opacity: 0, duration: 0.4 }, at(2, 12.5))
    .to(back, { opacity: 1, duration: 0.6 }, at(2, 13))
    .to(fH, { attr: { fill: ACC }, duration: 0.4 }, at(2, 14))
    .to(mol, { opacity: 1, duration: 0.6 }, at(2, 20))
    .from(hAtoms, { scale: 1.35, transformOrigin: 'center', duration: 0.5, stagger: 0.3, ease: 'back.out(3)' }, at(2, 20.4))
    .to(twoH, { opacity: 1, duration: 0.5 }, at(2, 21))
    .to([back, idxRing], { opacity: 0, duration: 0.4 }, at(2, 25.5))
    .to([fH, f2], { attr: { fill: '#142032' }, duration: 0.4 }, at(2, 25.5))
    .to(fO, { attr: { fill: '#C0442A' }, duration: 0.4 }, at(2, 26))
    .from(oAtoms, { scale: 1.3, transformOrigin: 'center', duration: 0.5, ease: 'back.out(3)' }, at(2, 26.4))
    .to(oneO, { opacity: 1, duration: 0.5 }, at(2, 26.6))
    .to(p2, { opacity: 0, duration: 0.6 }, at(3, -0.6));

  // ------------------------------------------------ פרק 3: קוראים עוד נוסחאות
  const p3 = g(svg, { opacity: 0 });
  g(p3, {}, text(640, 80, 'קוראים עוד נוסחאות', { size: 40, weight: 700 }));
  const rows = [
    { f: 'CO2', counts: [['C', 1], ['O', 2]], y: 205, t: 0 },
    { f: 'NH3', counts: [['N', 1], ['H', 3]], y: 375, t: 14 },
    { f: 'CH4', counts: [['C', 1], ['H', 4]], y: 545, t: 21 },
  ] as const;
  const NAMES: Record<string, string> = { C: 'פחמן', O: 'חמצן', N: 'חנקן', H: 'מימן' };
  tl.to(p3, { opacity: 1, duration: 0.5 }, at(3, 0));
  rows.forEach((r) => {
    const row = g(p3, { opacity: 0 }, `
      ${card(150, r.y - 72, 980, 144)}
      ${formulaSVG(1010, r.y + 26, r.f, 76)}
      ${arrow(880, r.y, 800, r.y)}
      ${moleculeSVG(r.f, 660, r.y, 0.15, 2.5)}`);
    const chips = r.counts.map(([s, n], i) => g(p3, { opacity: 0 }, pill(450 - i * 185, r.y, `${NAMES[s]}: ${n}`, { fill: '#F6F8FB', size: 24, w: 170 })));
    tl.to(row, { opacity: 1, duration: 0.5 }, at(3, r.t + 0.2))
      .from(row, { x: 40, duration: 0.5 }, at(3, r.t + 0.2))
      .to(chips, { opacity: 1, duration: 0.4, stagger: r.t === 0 ? 7 : 1.2 }, at(3, r.t + (r.t === 0 ? 2.5 : 2)));
  });
  tl.to(p3, { opacity: 0, duration: 0.6 }, at(4, -0.6));

  // ------------------------------------------------ פרק 4: מולקולה של יסוד, מולקולה של תרכובת
  const p4 = g(svg, { opacity: 0 });
  g(p4, {}, text(640, 80, 'מולקולה של יסוד, מולקולה של תרכובת', { size: 40, weight: 700 }));
  const elPanel = g(p4, { opacity: 0 }, `
    ${card(680, 130, 460, 400)}
    ${formulaSVG(910, 225, 'O2', 80)}
    ${moleculeSVG('O2', 910, 345, 0, 2.6)}`);
  const elTag = g(p4, { opacity: 0 }, `${text(910, 455, 'סוג אחד של אטומים', { size: 26, fill: MUTED })}${pill(910, 495, 'יסוד', { fill: '#E4F4EA', stroke: OK, color: OK, size: 26, w: 140 })}`);
  const cmPanel = g(p4, { opacity: 0 }, `
    ${card(140, 130, 460, 400)}
    ${formulaSVG(370, 225, 'H2O', 80)}
    ${moleculeSVG('H2O', 370, 345, 0, 2.6)}`);
  const cmTag = g(p4, { opacity: 0 }, `${text(370, 455, 'שני סוגים של אטומים', { size: 26, fill: MUTED })}${pill(370, 495, 'תרכובת', { fill: '#E7EEF9', stroke: BLUE, color: BLUE, size: 26, w: 160 })}`);
  const banner = g(p4, { opacity: 0 }, pill(640, 600, 'לא כל מולקולה היא תרכובת!', { fill: '#FCF1E4', stroke: ACC, color: '#A35A12', size: 30 }));
  tl.to(p4, { opacity: 1, duration: 0.5 }, at(4, 0))
    .to(elPanel, { opacity: 1, duration: 0.6 }, at(4, 0.4))
    .to(elTag, { opacity: 1, duration: 0.5 }, at(4, 7))
    .to(cmPanel, { opacity: 1, duration: 0.6 }, at(4, 14))
    .to(cmTag, { opacity: 1, duration: 0.5 }, at(4, 15.5))
    .to(banner, { opacity: 1, duration: 0.5 }, at(4, 18.5))
    .from(banner, { scale: 0.8, transformOrigin: '640px 600px', duration: 0.5, ease: 'back.out(2.5)' }, at(4, 18.5))
    .to(p4, { opacity: 0, duration: 0.6 }, at(5, -0.6));

  // ------------------------------------------------ פרק 5: אותם יסודות, חומרים שונים
  const p5 = g(svg, { opacity: 0 });
  g(p5, {}, text(640, 80, 'אותם יסודות, חומרים שונים', { size: 40, weight: 700 }));
  const pairA = g(p5, {});
  const coP = g(pairA, { opacity: 0 }, `${card(680, 130, 460, 420)}${formulaSVG(910, 220, 'CO', 80)}${moleculeSVG('CO', 910, 340, 0, 3.2)}`);
  const co2P = g(pairA, { opacity: 0 }, `${card(140, 130, 460, 420)}${formulaSVG(370, 220, 'CO2', 80)}${moleculeSVG('CO2', 370, 340, 0, 2.9)}`);
  const coTag = g(pairA, { opacity: 0 }, `${hazard(850, 470, 52)}${text(935, 485, 'גז רעיל', { size: 28, weight: 600, fill: '#C0442A' })}`);
  const co2Tag = g(pairA, { opacity: 0 }, text(370, 485, 'הגז שאנחנו נושפים', { size: 28, weight: 600, fill: BLUE }));
  const co2Atoms = moleculeAtoms('CO2', 370, 340, 0, 2.9).filter((a) => a.symbol === 'O');
  const extraO = g(pairA, { opacity: 0 }, `<circle cx="${co2Atoms[0].x}" cy="${co2Atoms[0].y}" r="${co2Atoms[0].r + 10}" fill="none" stroke="${ACC}" stroke-width="5" stroke-dasharray="10 7"/>`);
  const pairB = g(p5, { opacity: 0 });
  g(pairB, {}, `${card(680, 130, 460, 420)}${formulaSVG(910, 220, 'H2O', 80)}${moleculeSVG('H2O', 910, 340, 0, 2.6)}
    ${text(910, 485, 'מים לשתייה', { size: 28, weight: 600, fill: BLUE })}
    ${card(140, 130, 460, 420)}${formulaSVG(370, 220, 'H2O2', 80)}${moleculeSVG('H2O2', 370, 345, Math.PI / 2, 2.3)}
    ${text(370, 485, 'מי חמצן לחיטוי', { size: 28, weight: 600, fill: '#A35A12' })}`);
  const eq = g(p5, { opacity: 0 }, pill(640, 620, 'אטום אחד משנה את החומר', { fill: '#FCF1E4', stroke: ACC, color: '#A35A12', size: 28 }));
  tl.to(p5, { opacity: 1, duration: 0.5 }, at(5, 0))
    .to([coP, co2P], { opacity: 1, duration: 0.6, stagger: 0.5 }, at(5, 0.4))
    .to(extraO, { opacity: 1, duration: 0.5 }, at(5, 4))
    .to(coTag, { opacity: 1, duration: 0.5 }, at(5, 8))
    .to(co2Tag, { opacity: 1, duration: 0.5 }, at(5, 10.5))
    .to(pairA, { opacity: 0, duration: 0.5 }, at(5, 14.6))
    .to(pairB, { opacity: 1, duration: 0.6 }, at(5, 15.1))
    .to(eq, { opacity: 1, duration: 0.5 }, at(5, 19))
    .to(p5, { opacity: 0, duration: 0.6 }, at(6, -0.6));

  // ------------------------------------------------ פרק 6: סיכום
  const p6 = g(svg, { opacity: 0 });
  g(p6, {}, `${card(190, 90, 900, 470)}${text(640, 165, 'לסיכום', { size: 46, weight: 700 })}`);
  const s1 = g(p6, { opacity: 0 }, `
    ${text(1030, 265, 'נוסחה אומרת:', { size: 30, weight: 600, anchor: 'start' })}
    ${text(1030, 315, 'אילו יסודות יש בחומר, וכמה אטומים מכל יסוד.', { size: 28, anchor: 'start', fill: '#33445C' })}`);
  const s2 = g(p6, { opacity: 0 }, `
    ${text(1030, 405, 'ספרת האינדקס שייכת ליסוד שלפניה.', { size: 30, weight: 600, anchor: 'start' })}
    ${formulaSVG(420, 470, 'H2O', 96)}
    <path d="M422 488 Q395 530 360 482" stroke="${ACC}" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M352 498 L360 480 L375 493" stroke="${ACC}" stroke-width="4" fill="none" stroke-linecap="round"/>`);
  tl.to(p6, { opacity: 1, duration: 0.6 }, at(6, 0))
    .to(s1, { opacity: 1, duration: 0.6 }, at(6, 0.8))
    .to(s2, { opacity: 1, duration: 0.6 }, at(6, 6));

  tl.to({}, { duration: Math.max(0, def.duration - tl.duration()) });
  return tl;
}
