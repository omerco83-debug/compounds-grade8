import data from '../../content/elements.json';

export interface ElementInfo {
  symbol: string;
  nameHe: string;
  latin: string;
  color: string;
  text: string;
  covalent: number;
  vdw: number;
  maxBonds?: number;
  lonePairs?: number;
}

export const ELEMENTS: ElementInfo[] = data.elements as ElementInfo[];
const bySymbol = new Map(ELEMENTS.map((e) => [e.symbol, e]));

export function el(symbol: string): ElementInfo {
  const e = bySymbol.get(symbol);
  if (!e) throw new Error(`Unknown element: ${symbol}`);
  return e;
}

export function isKnownSymbol(symbol: string): boolean {
  return bySymbol.has(symbol);
}

/** סדר הכתיבה המקובל בבית הספר: מתכות קודם, אחר כך C, N, H, O ... (NaCl, CH4, NH3, H2O, HCl) */
export const WRITE_ORDER = ['Na', 'K', 'Mg', 'Ca', 'Al', 'Zn', 'Fe', 'Cu', 'C', 'N', 'H', 'O', 'S', 'Cl', 'He'];
