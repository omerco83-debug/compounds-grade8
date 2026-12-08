/**
 * זיהוי מולקולות לפי מבנה: אילו אטומים קשורים לאילו (בלי סוגי קשרים).
 * משמש את בונה המולקולות כדי לבדוק משימות "בנה לפי נוסחה".
 */
import moleculesData from '../../content/molecules.json';
import { type Counts, formulaFromCounts, sameCounts } from './formula';

export interface MolGraph {
  atoms: string[];               // סמל לכל אטום
  bonds: [number, number][];     // זוגות אינדקסים
}

export interface MoleculeTemplate {
  id: string;
  formula: string;
  nameHe: string;
  kind: 'element' | 'compound';
  atoms: [string, number, number, number][];
  bonds: [number, number, number][];
}

export const MOLECULES: MoleculeTemplate[] = moleculesData.molecules as MoleculeTemplate[];
export const moleculeById = (id: string) => MOLECULES.find((m) => m.id === id);

export function templateGraph(t: MoleculeTemplate): MolGraph {
  return { atoms: t.atoms.map((a) => a[0]), bonds: t.bonds.map((b) => [b[0], b[1]]) };
}

export function graphCounts(g: MolGraph): Counts {
  const c: Counts = {};
  for (const a of g.atoms) c[a] = (c[a] ?? 0) + 1;
  return c;
}

function adjacency(g: MolGraph): number[][] {
  const adj: number[][] = g.atoms.map(() => []);
  for (const [a, b] of g.bonds) { adj[a].push(b); adj[b].push(a); }
  return adj;
}

/** מפצל את הסצנה לחלקים מחוברים (כל חלק = מולקולה או אטום בודד) */
export function components(g: MolGraph): { graph: MolGraph; indices: number[] }[] {
  const adj = adjacency(g);
  const seen = new Array(g.atoms.length).fill(false);
  const out: { graph: MolGraph; indices: number[] }[] = [];
  for (let s = 0; s < g.atoms.length; s++) {
    if (seen[s]) continue;
    const stack = [s]; seen[s] = true; const idx: number[] = [];
    while (stack.length) {
      const v = stack.pop()!; idx.push(v);
      for (const w of adj[v]) if (!seen[w]) { seen[w] = true; stack.push(w); }
    }
    idx.sort((a, b) => a - b);
    const local = new Map(idx.map((v, i) => [v, i]));
    out.push({
      indices: idx,
      graph: {
        atoms: idx.map((v) => g.atoms[v]),
        bonds: g.bonds.filter(([a]) => local.has(a)).map(([a, b]) => [local.get(a)!, local.get(b)!]),
      },
    });
  }
  return out;
}

/**
 * בדיקת איזומורפיזם בין שני גרפים קטנים (עד כ-12 אטומים).
 * מחזיר מיפוי מאטומי a לאטומי b, או null.
 */
export function isomorphism(a: MolGraph, b: MolGraph): number[] | null {
  const n = a.atoms.length;
  if (n !== b.atoms.length || a.bonds.length !== b.bonds.length) return null;
  if (!sameCounts(graphCounts(a), graphCounts(b))) return null;
  const adjA = adjacency(a), adjB = adjacency(b);
  const setB = adjB.map((l) => new Set(l));
  const map = new Array(n).fill(-1);
  const used = new Array(n).fill(false);
  // סדר: אטומים עם הכי הרבה שכנים קודם, כדי לגזום מוקדם
  const order = [...Array(n).keys()].sort((x, y) => adjA[y].length - adjA[x].length);

  const tryMap = (k: number): boolean => {
    if (k === n) return true;
    const v = order[k];
    for (let w = 0; w < n; w++) {
      if (used[w] || a.atoms[v] !== b.atoms[w] || adjA[v].length !== adjB[w].length) continue;
      let ok = true;
      for (const u of adjA[v]) if (map[u] >= 0 && !setB[w].has(map[u])) { ok = false; break; }
      if (!ok) continue;
      map[v] = w; used[w] = true;
      if (tryMap(k + 1)) return true;
      map[v] = -1; used[w] = false;
    }
    return false;
  };
  return tryMap(0) ? map : null;
}

/** מזהה מולקולה מוכרת. מחזיר את התבנית ואת המיפוי מאטומי הגרף לאטומי התבנית. */
export function identify(g: MolGraph): { template: MoleculeTemplate; map: number[] } | null {
  for (const t of MOLECULES) {
    const map = isomorphism(g, templateGraph(t));
    if (map) return { template: t, map };
  }
  return null;
}

export function fragmentFormula(g: MolGraph): string {
  const id = identify(g);
  return id ? id.template.formula : formulaFromCounts(graphCounts(g));
}

export type DiagnosisCode =
  | 'ok'               // בדיוק המולקולה המבוקשת
  | 'empty'            // אין כלום
  | 'extra-parts'      // המולקולה קיימת, אבל יש עוד אטומים או מולקולות בסצנה
  | 'split'            // יש בדיוק האטומים הנכונים, אבל הם לא מחוברים יחד (למשל H2 ועוד O)
  | 'too-many'         // יש יותר מדי אטומים מסוג מסוים
  | 'too-few'          // חסרים אטומים מסוג מסוים
  | 'wrong-element'    // יש יסוד שלא שייך לנוסחה
  | 'connectivity';    // אותם אטומים, אבל מחוברים אחרת

export interface Diagnosis {
  code: DiagnosisCode;
  element?: string;    // היסוד שבעייתי (אם רלוונטי)
  built?: string;      // נוסחת מה שנבנה
}

/** בודק את מה שנבנה מול תבנית המטרה ומחזיר אבחון שמכוון למשוב */
export function diagnose(scene: MolGraph, target: MoleculeTemplate): Diagnosis {
  if (scene.atoms.length === 0) return { code: 'empty' };
  const tg = templateGraph(target);
  const tc = graphCounts(tg);
  const sc = graphCounts(scene);
  const parts = components(scene);
  const built = parts.map((p) => fragmentFormula(p.graph)).join(' + ');

  const match = parts.find((p) => isomorphism(p.graph, tg));
  if (match) return parts.length === 1 ? { code: 'ok', built } : { code: 'extra-parts', built };

  for (const s of Object.keys(sc)) if (!(s in tc)) return { code: 'wrong-element', element: s, built };
  for (const s of Object.keys(tc)) {
    if ((sc[s] ?? 0) > tc[s]) return { code: 'too-many', element: s, built };
    if ((sc[s] ?? 0) < tc[s]) return { code: 'too-few', element: s, built };
  }
  if (parts.length > 1) return { code: 'split', built };
  return { code: 'connectivity', built };
}
