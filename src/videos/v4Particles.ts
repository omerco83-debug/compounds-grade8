/**
 * סרטון 4: יצירה ופירוק ברמת החלקיקים. מתוזמן לפי content/videos/v4-particles.json.
 * מימין לשמאל: המגיבים מימין, התוצרים משמאל. אין מספרים לפני נוסחאות; סופרים אטומים באיור.
 * האטומים והקשרים מצוירים מחדש בכל עדכון של ציר הזמן, ולכן אפשר לקפוץ לכל רגע בסרטון.
 */
import gsap from 'gsap';
import type { VideoDef } from '../engines/video-player';
import { g, text, defs, formulaSVG, arrow, pill, card, NS } from './svgKit';
import { atomDefs, atomSVG, atomRadius, particleBox, type ParticleItem } from '../ui/particles';
import { moleculeById } from '../chem/graph';
import { el } from '../chem/elements';

const ACC = '#D9822B';
const BLUE = '#2457A3';
const GREEN = '#2B8A57';
const S = 2.3;              // קנה מידה של המולקולות
const PX = 28 * S;          // פיקסלים לאנגסטרם: מרווח בין האטומים כדי שהקשרים ייראו

interface P { x: number; y: number }
interface SA { sym: string; node: SVGGElement; pos: P }
interface SB { a: SA; b: SA; order: number; node: SVGGElement; k: { v: number } }
interface Placed { mol: string; x: number; y: number; rot: number }

class Stage {
  atoms: SA[] = [];
  bonds: SB[] = [];
  render = () => {
    for (const a of this.atoms) a.node.setAttribute('transform', `translate(${a.pos.x.toFixed(1)} ${a.pos.y.toFixed(1)})`);
    for (const b of this.bonds) {
      const A = b.a.pos, B = b.b.pos;
      const dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len, half = (len / 2) * b.k.v;
      const ux = dx / len, uy = dy / len;
      b.node.style.opacity = String(Math.min(1, b.k.v * 1.5));
      Array.from(b.node.children).forEach((ln, i) => {
        const pair = Math.floor(i / 2), off = (pair - (b.order - 1) / 2) * 12;
        const fromB = i % 2 === 1;
        const o = fromB ? B : A, s = fromB ? -1 : 1;
        ln.setAttribute('x1', String(o.x + nx * off)); ln.setAttribute('y1', String(o.y + ny * off));
        ln.setAttribute('x2', String(o.x + nx * off + s * ux * half)); ln.setAttribute('y2', String(o.y + ny * off + s * uy * half));
      });
    }
  };
}

function place(m: Placed) {
  const t = moleculeById(m.mol)!;
  const c = Math.cos(m.rot), s = Math.sin(m.rot);
  return t.atoms.map(([sym, x, y]) => ({ sym, x: m.x + (x * c - y * s) * PX, y: m.y + (x * s + y * c) * PX }));
}
const centroid = (ps: P[]) => ({ x: ps.reduce((a, p) => a + p.x, 0) / ps.length, y: ps.reduce((a, p) => a + p.y, 0) / ps.length });
const shade = (hex: string) => (hex === '#F4F6F8' ? '#B9C3CF' : hex);

interface RxTimes { approach: number; brk: number; rearrange: number; form: number; separate: number }

/** תגובה מונפשת: מתקרבים ← קשרים נשברים ← סידור מחדש ← קשרים נוצרים ← מתרחקים */
function reaction(stage: Stage, parent: SVGGElement, tl: gsap.core.Timeline, reactants: Placed[], products: Placed[], T: RxTimes, center: P = { x: 640, y: 410 }) {
  const bondLayer = g(parent, {}), atomLayer = g(parent, {}), fx = g(parent, {});
  const mine: SA[] = [];
  const oldBonds: SB[] = [];
  const meet: P[] = [];
  const allStart = reactants.flatMap(place);
  const rc = centroid(allStart);
  const mkBond = (a: SA, b: SA, order: number, k: number): SB => {
    const node = g(bondLayer, {});
    for (let i = 0; i < order; i++) {
      for (const sa of [a, b]) {
        const ln = document.createElementNS(NS, 'line');
        ln.setAttribute('stroke', shade(el(sa.sym).color));
        ln.setAttribute('stroke-width', order === 1 ? '13' : '9');
        ln.setAttribute('stroke-linecap', 'round');
        node.appendChild(ln);
      }
    }
    const bd = { a, b, order, node, k: { v: k } };
    stage.bonds.push(bd);
    return bd;
  };
  for (const m of reactants) {
    const pts = place(m);
    const base = mine.length;
    for (const p of pts) {
      const node = g(atomLayer, {}, atomSVG(p.sym, 0, 0, atomRadius(p.sym, S)));
      const a = { sym: p.sym, node, pos: { x: p.x, y: p.y } };
      mine.push(a); stage.atoms.push(a);
      meet.push({ x: center.x + (p.x - rc.x) * 0.72, y: center.y + (p.y - rc.y) * 0.72 });
    }
    for (const [i, j, order] of moleculeById(m.mol)!.bonds) oldBonds.push(mkBond(mine[base + i], mine[base + j], order, 1));
  }
  // התוצרים: חריץ לכל אטום, ומיפוי אטום מגיב ← חריץ מאותו יסוד (הקרוב ביותר)
  const allEnd = products.flatMap(place);
  const pc = centroid(allEnd);
  const slots = products.flatMap((m, mi) => place(m).map((p, li) => ({ ...p, mi, li, form: { x: center.x + (p.x - pc.x) * 0.72, y: center.y + (p.y - pc.y) * 0.72 } })));
  const used = new Set<number>();
  const slotOf = new Map<number, number>();
  mine.forEach((a, ai) => {
    let best = -1, bd = Infinity;
    slots.forEach((s, si) => { if (used.has(si) || s.sym !== a.sym) return; const d = Math.hypot(s.form.x - meet[ai].x, s.form.y - meet[ai].y); if (d < bd) { bd = d; best = si; } });
    used.add(best); slotOf.set(ai, best);
  });
  const atomAtSlot = (mi: number, li: number) => mine[[...slotOf.entries()].find(([, si]) => slots[si].mi === mi && slots[si].li === li)![0]];
  const newBonds: SB[] = [];
  products.forEach((m, mi) => { for (const [i, j, order] of moleculeById(m.mol)!.bonds) newBonds.push(mkBond(atomAtSlot(mi, i), atomAtSlot(mi, j), order, 0)); });

  const flash = (p: P, at: number) => {
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', String(p.x)); c.setAttribute('cy', String(p.y)); c.setAttribute('r', '10');
    c.setAttribute('fill', '#FFD45C'); c.setAttribute('opacity', '0');
    fx.appendChild(c);
    tl.fromTo(c, { attr: { r: 10 }, opacity: 0.95 }, { attr: { r: 70 }, opacity: 0, duration: 0.7, ease: 'power2.out', immediateRender: false }, at);
  };
  const mid = (a: P, b: P) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

  mine.forEach((a, i) => tl.to(a.pos, { x: meet[i].x, y: meet[i].y, duration: T.brk - T.approach - 0.1, ease: 'power2.inOut' }, T.approach));
  oldBonds.forEach((b, i) => {
    const at = T.brk + i * ((T.rearrange - T.brk - 0.5) / Math.max(1, oldBonds.length));
    tl.to(b.k, { v: 0, duration: 0.45 }, at);
    flash(mid(meet[mine.indexOf(b.a)], meet[mine.indexOf(b.b)]), at);
  });
  mine.forEach((a, i) => tl.to(a.pos, { x: slots[slotOf.get(i)!].form.x, y: slots[slotOf.get(i)!].form.y, duration: T.form - T.rearrange - 0.1, ease: 'power2.inOut' }, T.rearrange));
  newBonds.forEach((b, i) => {
    const at = T.form + i * ((T.separate - T.form - 0.5) / Math.max(1, newBonds.length));
    tl.to(b.k, { v: 1, duration: 0.45 }, at);
    const fa = slots[slotOf.get(mine.indexOf(b.a))!].form, fb = slots[slotOf.get(mine.indexOf(b.b))!].form;
    flash(mid(fa, fb), at);
  });
  mine.forEach((a, i) => tl.to(a.pos, { x: slots[slotOf.get(i)!].x, y: slots[slotOf.get(i)!].y, duration: 2, ease: 'power2.inOut' }, T.separate));
}

function battery(x: number, y: number, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <rect x="-46" y="-96" width="92" height="96" rx="8" fill="#2C3440" stroke="#1A2029" stroke-width="2"/>
    <rect x="-46" y="-96" width="92" height="30" rx="8" fill="#E0912F"/>
    <rect x="-30" y="-108" width="16" height="12" rx="2" fill="#9AA4AF"/><rect x="14" y="-108" width="16" height="12" rx="2" fill="#9AA4AF"/>
    <path d="M6 -56 L-12 -26 L2 -26 L-6 -4 L16 -36 L2 -36 Z" fill="#FFD45C"/>
  </g>`;
}
function flameIcon(x: number, y: number, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <path d="M0 -92 C 26 -60 34 -30 26 -10 C 20 4 -20 4 -26 -10 C -34 -30 -16 -50 -8 -70 C -2 -54 4 -48 10 -46 C 10 -62 6 -78 0 -92 Z" fill="#F08A24"/>
    <path d="M0 -50 C 12 -34 14 -20 10 -10 C 6 -2 -6 -2 -10 -10 C -14 -22 -6 -34 0 -50 Z" fill="#FFD45C"/>
  </g>`;
}
function box(x: number, y: number, items: ParticleItem[], seed: string, w = 220, h = 150) {
  return `<g transform="translate(${x - w / 2} ${y - h / 2})">${particleBox(items, { seed, width: w, height: h })}</g>`;
}

export function buildV4(svg: SVGSVGElement, def: VideoDef) {
  svg.innerHTML = defs() + atomDefs(['H', 'O', 'C']);
  const C = Object.fromEntries(def.chapters.map((c, i) => [i + 1, c.start])) as Record<number, number>;
  const at = (ch: number, dt: number) => C[ch] + dt;
  const tl = gsap.timeline({ paused: true });
  const stage = new Stage();

  // ------------------------------------------------ פרק 1: מה קורה לאטומים?
  const p1 = g(svg, {});
  g(p1, {}, text(640, 150, 'מה קורה לאטומים בתגובה כימית?', { size: 50, weight: 700 }));
  const q1 = g(p1, {}, `${box(860, 400, [{ mol: 'H2', n: 2 }, { mol: 'O2', n: 1 }], 'v4a', 300, 220)}${text(860, 545, 'לפני', { size: 26, fill: '#64748B' })}`);
  const q2 = g(p1, {}, `${arrow(680, 400, 600, 400, '#55697F', 5)}`);
  const q3 = g(p1, {}, `<rect x="270" y="290" width="300" height="220" rx="12" fill="#FBFCFE" stroke="#C3CEDB" stroke-width="2"/>${text(420, 430, '?', { size: 120, weight: 700, fill: ACC })}${text(420, 545, 'אחרי', { size: 26, fill: '#64748B' })}`);
  tl.from([q1, q2, q3], { opacity: 0, y: 20, duration: 0.6, stagger: 0.6 }, 0.4)
    .to(p1, { opacity: 0, duration: 0.6 }, at(2, -0.6));

  // ------------------------------------------------ פרק 2: יצירת תרכובת
  const p2 = g(svg, { opacity: 0 });
  g(p2, {}, `${text(640, 80, 'יצירת תרכובת: מימן וחמצן יוצרים מים', { size: 42, weight: 700 })}
    ${text(1000, 160, 'לפני: מגיבים', { size: 26, fill: '#64748B', weight: 600 })}${text(280, 160, 'אחרי: תוצרים', { size: 26, fill: '#64748B', weight: 600 })}
    ${arrow(760, 152, 520, 152, '#A7B3C4', 4)}`);
  const r2 = g(p2, {});
  reaction(stage, r2, tl,
    [{ mol: 'H2', x: 1040, y: 300, rot: 0.3 }, { mol: 'H2', x: 1050, y: 520, rot: -0.4 }, { mol: 'O2', x: 860, y: 410, rot: 1.4 }],
    [{ mol: 'H2O', x: 300, y: 320, rot: 0.2 }, { mol: 'H2O', x: 380, y: 520, rot: 2.9 }],
    { approach: at(2, 12), brk: at(2, 14.2), rearrange: at(2, 18), form: at(2, 20.2), separate: at(2, 22.4) });
  const f2a = g(p2, { opacity: 0 }, `${formulaSVG(1140, 300, 'H2', 34, { fill: BLUE })}${formulaSVG(1150, 520, 'H2', 34, { fill: BLUE })}${formulaSVG(860, 500, 'O2', 34, { fill: '#C0442A' })}`);
  const f2b = g(p2, { opacity: 0 }, `${formulaSVG(180, 330, 'H2O', 34, { fill: GREEN })}${formulaSVG(500, 540, 'H2O', 34, { fill: GREEN })}`);
  const cnt2 = g(p2, { opacity: 0 }, `${pill(640, 625, 'אטומי מימן: 4 לפני, 4 אחרי · אטומי חמצן: 2 לפני, 2 אחרי', { fill: '#E4F4EA', stroke: GREEN, color: GREEN, size: 26 })}`);
  tl.to(p2, { opacity: 1, duration: 0.6 }, at(2, 0))
    .to(f2a, { opacity: 1, duration: 0.5 }, at(2, 6.3))
    .to(f2a, { opacity: 0, duration: 0.4 }, at(2, 11.6))
    .to(f2b, { opacity: 1, duration: 0.5 }, at(2, 24.6))
    .to(cnt2, { opacity: 1, duration: 0.5 }, at(2, 24.8))
    .to(p2, { opacity: 0, duration: 0.6 }, at(3, -0.6));

  // ------------------------------------------------ פרק 3: פירוק תרכובת
  const p3 = g(svg, { opacity: 0 });
  g(p3, {}, `${text(640, 80, 'פירוק תרכובת: מים מתפרקים למימן ולחמצן', { size: 42, weight: 700 })}
    ${text(1000, 160, 'לפני: מגיבים', { size: 26, fill: '#64748B', weight: 600 })}${text(280, 160, 'אחרי: תוצרים', { size: 26, fill: '#64748B', weight: 600 })}
    ${arrow(760, 152, 520, 152, '#A7B3C4', 4)}`);
  const energy = g(p3, { opacity: 0 }, `<circle cx="640" cy="245" r="58" fill="#FFE9A8" opacity=".6"/>${battery(640, 285, 0.6)}${text(640, 330, 'אנרגיה חשמלית', { size: 22, weight: 600, fill: ACC })}`);
  const r3 = g(p3, {});
  reaction(stage, r3, tl,
    [{ mol: 'H2O', x: 980, y: 330, rot: 0.2 }, { mol: 'H2O', x: 1040, y: 520, rot: 2.9 }],
    [{ mol: 'H2', x: 260, y: 300, rot: 0.3 }, { mol: 'H2', x: 250, y: 520, rot: -0.4 }, { mol: 'O2', x: 440, y: 420, rot: 1.4 }],
    { approach: at(3, 10), brk: at(3, 12.2), rearrange: at(3, 14.6), form: at(3, 16.6), separate: at(3, 19) }, { x: 640, y: 490 });
  const f3 = g(p3, { opacity: 0 }, `${formulaSVG(150, 300, 'H2', 34, { fill: BLUE })}${formulaSVG(140, 520, 'H2', 34, { fill: BLUE })}${formulaSVG(440, 510, 'O2', 34, { fill: '#C0442A' })}`);
  const cnt3 = g(p3, { opacity: 0 }, pill(640, 640, 'אותם אטומים: 4 אטומי מימן ו-2 אטומי חמצן, לפני ואחרי', { fill: '#E4F4EA', stroke: GREEN, color: GREEN, size: 26 }));
  tl.to(p3, { opacity: 1, duration: 0.6 }, at(3, 0))
    .to(energy, { opacity: 1, duration: 0.6 }, at(3, 6))
    .to(energy.querySelector('circle'), { attr: { r: 76 }, opacity: 0.25, duration: 0.5, repeat: 9, yoyo: true }, at(3, 6.6))
    .to(energy, { opacity: 0.35, duration: 0.6 }, at(3, 19))
    .to(f3, { opacity: 1, duration: 0.5 }, at(3, 21.2))
    .to(cnt3, { opacity: 1, duration: 0.5 }, at(3, 21.6))
    .to(p3, { opacity: 0, duration: 0.6 }, at(4, -0.6));

  // ------------------------------------------------ פרק 4: אנרגיה לפירוק
  const p4 = g(svg, { opacity: 0 });
  g(p4, {}, text(640, 80, 'פירוק דורש אנרגיה', { size: 46, weight: 700 }));
  const glass = g(p4, {}, `
    <path d="M590 170 L600 330 Q602 346 618 346 L662 346 Q678 346 680 330 L690 170 Z" fill="url(#v-bg)" stroke="#55697F" stroke-width="3"/>
    <path d="M594 220 L601 330 Q603 342 618 342 L662 342 Q677 342 679 330 L686 220 Z" fill="#BFE0F5" opacity=".85"/>
    ${text(712, 270, 'מים בכוס', { size: 26, anchor: 'end', fill: '#64748B' })}${text(712, 306, 'נשארים מים', { size: 26, anchor: 'end', fill: '#64748B' })}`);
  const cardE = g(p4, { opacity: 0 }, `${card(680, 370, 520, 250)}${battery(1130, 520, 0.7)}${text(1010, 415, 'חשמל', { size: 30, weight: 700, fill: ACC })}
    ${box(950, 520, [{ mol: 'H2O', n: 3 }], 'v4e1', 150, 120)}${arrow(865, 520, 815, 520, '#55697F', 4)}
    ${text(940, 600, 'מים ← מימן + חמצן', { size: 22, fill: '#64748B' })}`);
  // התוצרים של האלקטרוליזה (איור קטן)
  const cardE2 = g(p4, { opacity: 0 }, box(745, 520, [{ mol: 'H2', n: 3 }, { mol: 'O2', n: 1 }], 'v4e3', 120, 120));
  const cardH = g(p4, { opacity: 0 }, `${card(80, 370, 520, 250)}${flameIcon(520, 545, 0.9)}${text(420, 415, 'חום', { size: 30, weight: 700, fill: ACC })}
    ${text(340, 600, 'סוכר ← פחמן + מים', { size: 22, fill: '#64748B' })}`);
  const sugarAfter = g(p4, { opacity: 0 }, box(280, 505, [{ atom: 'C', n: 6 }, { mol: 'H2O', n: 2 }], 'v4h', 220, 130));
  const need = g(p4, { opacity: 0 }, pill(640, 660, 'בלי אנרגיה, תרכובת לא מתפרקת', { fill: '#FCF1E4', stroke: ACC, color: '#A35A12', size: 26 }));
  tl.to(p4, { opacity: 1, duration: 0.6 }, at(4, 0))
    .from(glass, { opacity: 0, y: 20, duration: 0.6 }, at(4, 0.5))
    .to(cardE, { opacity: 1, duration: 0.6 }, at(4, 6))
    .to(cardE2, { opacity: 1, duration: 0.6 }, at(4, 8))
    .to(cardH, { opacity: 1, duration: 0.6 }, at(4, 13))
    .to(sugarAfter, { opacity: 1, duration: 0.6 }, at(4, 15))
    .to(need, { opacity: 1, duration: 0.5 }, at(4, 20))
    .to(p4, { opacity: 0, duration: 0.6 }, at(5, -0.6));

  // ------------------------------------------------ פרק 5: האטומים נשמרים
  const p5 = g(svg, { opacity: 0 });
  g(p5, {}, text(640, 90, 'האטומים לא נעלמים ולא נוצרים', { size: 46, weight: 700 }));
  const beam = g(p5, {}, `
    <rect x="636" y="230" width="8" height="300" fill="#7C8796"/><path d="M560 540 L720 540 L700 520 L580 520 Z" fill="#55697F"/>
    <rect x="330" y="222" width="620" height="10" rx="5" fill="#55697F"/>
    <path d="M400 232 L370 330 M400 232 L430 330 M880 232 L850 330 M880 232 L910 330" stroke="#9AA6B5" stroke-width="2.5"/>
    <path d="M330 330 L470 330 Q400 370 330 330 Z" fill="#C9D1DA" stroke="#7C8796" stroke-width="2"/>
    <path d="M810 330 L950 330 Q880 370 810 330 Z" fill="#C9D1DA" stroke="#7C8796" stroke-width="2"/>
    ${box(880, 268, [{ mol: 'H2', n: 2 }, { mol: 'O2', n: 1 }], 'v4b1', 150, 100)}${box(400, 268, [{ mol: 'H2O', n: 2 }], 'v4b2', 150, 100)}
    ${text(880, 410, 'לפני', { size: 26, fill: '#64748B' })}${text(400, 410, 'אחרי', { size: 26, fill: '#64748B' })}`);
  const tbl = g(p5, { opacity: 0 }, `${card(470, 440, 340, 150)}
    ${text(740, 480, 'לפני', { size: 22, fill: '#64748B' })}${text(560, 480, 'אחרי', { size: 22, fill: '#64748B' })}
    ${text(780, 525, '4', { size: 30, weight: 700 })}${text(650, 525, 'מימן', { size: 24 })}${text(560, 525, '4', { size: 30, weight: 700, fill: GREEN })}
    ${text(780, 570, '2', { size: 30, weight: 700 })}${text(650, 570, 'חמצן', { size: 24 })}${text(560, 570, '2', { size: 30, weight: 700, fill: GREEN })}`);
  const law = g(p5, { opacity: 0 }, pill(640, 655, 'המסה לפני = המסה אחרי · חוק שימור החומר', { fill: '#E4F4EA', stroke: GREEN, color: GREEN, size: 28 }));
  tl.to(p5, { opacity: 1, duration: 0.6 }, at(5, 0))
    .from(beam, { opacity: 0, duration: 0.6 }, at(5, 0.4))
    .to(tbl, { opacity: 1, duration: 0.6 }, at(5, 6.5))
    .to(law, { opacity: 1, duration: 0.6 }, at(5, 13.2))
    .to(p5, { opacity: 0, duration: 0.6 }, at(6, -0.6));

  // ------------------------------------------------ פרק 6: סיכום
  const p6 = g(svg, { opacity: 0 });
  g(p6, {}, `${card(110, 50, 1060, 620)}${text(640, 120, 'לסיכום', { size: 46, weight: 700 })}`);
  const row1 = g(p6, { opacity: 0 }, `${text(1080, 250, 'יצירה', { size: 32, weight: 700, fill: BLUE, anchor: 'end' })}${text(1080, 288, 'יסודות ← תרכובת', { size: 22, fill: '#64748B', anchor: 'end' })}
    ${box(780, 260, [{ mol: 'H2', n: 2 }, { mol: 'O2', n: 1 }], 'v4s1', 190, 120)}${arrow(660, 260, 590, 260, '#55697F', 4)}${box(450, 260, [{ mol: 'H2O', n: 2 }], 'v4s2', 190, 120)}`);
  const row2 = g(p6, { opacity: 0 }, `${text(1080, 420, 'פירוק', { size: 32, weight: 700, fill: ACC, anchor: 'end' })}${text(1080, 458, 'תרכובת ← יסודות', { size: 22, fill: '#64748B', anchor: 'end' })}
    ${box(780, 430, [{ mol: 'H2O', n: 2 }], 'v4s3', 190, 120)}${arrow(660, 430, 590, 430, '#55697F', 4)}${box(450, 430, [{ mol: 'H2', n: 2 }, { mol: 'O2', n: 1 }], 'v4s4', 190, 120)}
    ${flameIcon(250, 470, 0.55)}${text(250, 505, 'צריך אנרגיה', { size: 20, fill: ACC, weight: 600 })}`);
  const moral = g(p6, { opacity: 0 }, pill(640, 590, 'קשרים נשברים · קשרים נוצרים · האטומים נשמרים', { fill: '#E4F4EA', stroke: GREEN, color: GREEN, size: 28 }));
  tl.to(p6, { opacity: 1, duration: 0.6 }, at(6, 0))
    .to(row1, { opacity: 1, duration: 0.6 }, at(6, 0.6))
    .to(row2, { opacity: 1, duration: 0.6 }, at(6, 7))
    .to(moral, { opacity: 1, duration: 0.6 }, at(6, 13));

  tl.to({}, { duration: Math.max(0, def.duration - tl.duration()) });
  tl.eventCallback('onUpdate', stage.render);
  stage.render();
  return tl;
}
