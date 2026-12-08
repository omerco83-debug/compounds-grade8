/**
 * בונה המולקולות: רכיב עצמאי (Three.js).
 * גוררים אטומים מהמגש, מקרבים אטום לאטום כדי לקשר, ומרחיקים כדי לשבור קשר.
 * הנוסחה מתעדכנת בזמן אמת. אפשר לעבור בין "כדור-מקל" ל"מילוי מרחבי".
 *
 * שימוש:
 *   const b = new MoleculeBuilder(el, { palette: ['H','O','C'], onChange, onEvent });
 *   b.getState(); b.loadTemplate('H2O', { readonly: true }); b.destroy();
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { el as elInfo } from '../../chem/elements';
import { components, identify, fragmentFormula, moleculeById, type MolGraph } from '../../chem/graph';
import { formulaHTML } from '../../chem/formula';
import { icon } from '../../ui/icons';
import './builder.css';

export type BuilderStyle = 'ball' | 'fill';

export interface BuilderEvent { type: string; t: number; [k: string]: unknown }

export interface FragmentInfo { formula: string; templateId?: string; nameHe?: string; kind?: string; size: number }

export interface BuilderState { graph: MolGraph; fragments: FragmentInfo[] }

export interface BuilderSnapshot { atoms: { s: string; p: [number, number, number] }[]; bonds: [number, number][] }

export interface BuilderOptions {
  palette?: string[];
  maxAtoms?: number;
  /** מגבלה לכל יסוד (למשל ערכת אטומים אישית). בלי מגבלה = ללא הגבלה */
  limits?: Record<string, number>;
  readonly?: boolean;
  showFormula?: boolean;
  showNames?: boolean;
  autoRotate?: boolean;
  style?: BuilderStyle;
  onChange?: (s: BuilderState) => void;
  onEvent?: (e: BuilderEvent) => void;
}

const SCALE = 2.0;          // יחידות סצנה לאנגסטרם
const BOND_STRETCH = 1.15;  // הגדלה קלה של אורך הקשר לנראות
const BREAK_FACTOR = 1.85;  // מתיחה מעבר לזה שוברת קשר
const SNAP_FACTOR = 1.22;   // קירוב בטווח זה יוצר קשר
const WORLD_R = 9.5;

interface Atom {
  id: number;
  symbol: string;
  pos: THREE.Vector3;
  mesh: THREE.Mesh;
  label: THREE.Sprite;
  rBall: number;
  rFill: number;
  cov: number;
  maxBonds: number;
  lonePairs: number;
  pulse: number;
}

interface Bond { a: Atom; b: Atom; order: number; group: THREE.Group }

interface Fx { sprite: THREE.Sprite; t: number; dur: number; maxScale: number }

let atomSeq = 1;

export class MoleculeBuilder {
  readonly root: HTMLElement;
  private opts: Required<Omit<BuilderOptions, 'onChange' | 'onEvent' | 'limits'>> & Pick<BuilderOptions, 'onChange' | 'onEvent' | 'limits'>;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private raycaster = new THREE.Raycaster();
  private atoms: Atom[] = [];
  private bonds: Bond[] = [];
  private fx: Fx[] = [];
  private style: BuilderStyle;
  private styleMix = 0; // 0 = כדור-מקל, 1 = מילוי מרחבי (מונפש)
  private sphereGeo = new THREE.SphereGeometry(1, 48, 32);
  private cylGeo = new THREE.CylinderGeometry(1, 1, 1, 20, 1, false);
  private materials = new Map<string, THREE.MeshPhysicalMaterial>();
  private labelTex = new Map<string, THREE.Texture>();
  private flashTex: THREE.Texture;
  private ringMesh: THREE.Mesh;
  /** בזמן גרירה שאר המולקולה נשארת במקומה, כך שהקשר נמתח (ונשבר אם מושכים רחוק) */
  private dragging: { atom: Atom; plane: THREE.Plane; offset: THREE.Vector3; candidate: Atom | null; pinned: Set<Atom> } | null = null;
  private pendingAdd: { symbol: string; startX: number; startY: number; created: boolean } | null = null;
  private raf = 0;
  private ro: ResizeObserver;
  private els: Record<string, HTMLElement> = {};
  private lastFormulaKey = '';
  private destroyed = false;

  constructor(container: HTMLElement, options: BuilderOptions = {}) {
    this.opts = {
      palette: options.palette ?? ['H', 'O', 'C', 'N'],
      maxAtoms: options.maxAtoms ?? 12,
      limits: options.limits,
      readonly: options.readonly ?? false,
      showFormula: options.showFormula ?? true,
      showNames: options.showNames ?? true,
      autoRotate: options.autoRotate ?? false,
      style: options.style ?? 'ball',
      onChange: options.onChange,
      onEvent: options.onEvent,
    };
    this.style = this.opts.style;
    this.styleMix = this.style === 'fill' ? 1 : 0;

    this.root = document.createElement('div');
    this.root.className = 'mb-root' + (this.opts.readonly ? ' is-readonly' : '');
    container.appendChild(this.root);
    this.buildDOM();

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.els.viewport.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
    this.camera.position.set(0, 2.5, 19);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    const key = new THREE.DirectionalLight(0xffffff, 1.1);
    key.position.set(6, 10, 8);
    this.scene.add(key, new THREE.HemisphereLight(0xffffff, 0x8899aa, 0.55));

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.enablePan = false;
    this.controls.minDistance = 10;
    this.controls.maxDistance = 45;
    this.controls.rotateSpeed = 0.8;
    this.controls.autoRotate = this.opts.autoRotate;
    this.controls.autoRotateSpeed = 1.2;

    this.flashTex = makeGlowTexture();
    this.ringMesh = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.06, 12, 48),
      new THREE.MeshBasicMaterial({ color: 0xffc93c, transparent: true, opacity: 0.9 }),
    );
    this.ringMesh.visible = false;
    this.scene.add(this.ringMesh);

    this.bindPointer();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(this.els.viewport);
    this.resize();
    this.loop();
    this.emitChange(true);
  }

  // ------------------------------------------------------------------ DOM
  private buildDOM() {
    const r = this.root;
    r.innerHTML = `
      <div class="mb-viewport" data-el="viewport"></div>
      <div class="mb-formula" data-el="formula" aria-live="polite"></div>
      <div class="mb-tray" data-el="tray" role="toolbar" aria-label="מגש אטומים"></div>
      <div class="mb-toolbar" data-el="toolbar">
        <div class="segmented" role="group" aria-label="סוג המודל">
          <button type="button" data-style="ball" aria-pressed="${this.style === 'ball'}">${icon('ballstick')} כדור-מקל</button>
          <button type="button" data-style="fill" aria-pressed="${this.style === 'fill'}">${icon('spacefill')} מילוי מרחבי</button>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" data-act="clear">${icon('trash')} נקה</button>
      </div>
      <div class="mb-trash" data-el="trash">${icon('trash')} שחרר כאן כדי להסיר את האטום</div>
      <div class="mb-help" data-el="help">גרור אטום מהמגש. קרב אטום לאטום כדי לחבר ביניהם. הרחק כדי לנתק. גרור את הרקע כדי לסובב.</div>
      <div class="toast" data-el="toast" role="status"></div>`;
    r.querySelectorAll<HTMLElement>('[data-el]').forEach((e) => (this.els[e.dataset.el!] = e));

    if (!this.opts.showFormula) this.els.formula.hidden = true;
    if (this.opts.readonly) {
      this.els.tray.hidden = true;
      this.els.help.hidden = true;
      (r.querySelector('[data-act="clear"]') as HTMLElement).hidden = true;
    }
    this.renderTray();

    r.querySelectorAll<HTMLButtonElement>('[data-style]').forEach((b) =>
      b.addEventListener('click', () => this.setStyle(b.dataset.style as BuilderStyle)),
    );
    r.querySelector('[data-act="clear"]')!.addEventListener('click', () => {
      this.clear();
      this.log({ type: 'clear' });
    });
  }

  private renderTray() {
    const tray = this.els.tray;
    tray.innerHTML = this.opts.palette
      .map((s) => {
        const e = elInfo(s);
        return `<button type="button" class="mb-chip" data-symbol="${s}" aria-label="הוסף אטום ${e.nameHe} (${s})">
          <span class="mb-ball" style="--c:${e.color};--t:${e.text}">${s}</span>
          <span class="mb-chip-name">${e.nameHe}</span>
          <span class="mb-chip-count" data-count="${s}"></span>
        </button>`;
      })
      .join('');
    tray.querySelectorAll<HTMLButtonElement>('.mb-chip').forEach((chip) => {
      chip.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        this.pendingAdd = { symbol: chip.dataset.symbol!, startX: ev.clientX, startY: ev.clientY, created: false };
      });
      chip.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          const a = this.tryAddAtom(chip.dataset.symbol!, this.freeSpot());
          if (a) this.log({ type: 'add', symbol: a.symbol, via: 'keyboard' });
        }
      });
    });
    this.updateTrayCounts();
  }

  private updateTrayCounts() {
    if (!this.opts.limits) return;
    for (const s of this.opts.palette) {
      const left = (this.opts.limits[s] ?? 0) - this.atoms.filter((a) => a.symbol === s).length;
      const c = this.els.tray.querySelector<HTMLElement>(`[data-count="${s}"]`);
      if (c) c.textContent = `נותרו ${left}`;
      c?.closest('.mb-chip')?.classList.toggle('is-empty', left <= 0);
    }
  }

  private toast(msg: string) {
    const t = this.els.toast;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout((t as any)._h);
    (t as any)._h = setTimeout(() => t.classList.remove('show'), 2200);
  }

  // ------------------------------------------------------------------ public API
  setStyle(s: BuilderStyle) {
    if (s === this.style) return;
    this.style = s;
    this.root.querySelectorAll<HTMLButtonElement>('[data-style]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.style === s)));
    this.log({ type: 'style', style: s });
  }

  getStyle() { return this.style; }

  getGraph(): MolGraph {
    const idx = new Map(this.atoms.map((a, i) => [a, i]));
    return { atoms: this.atoms.map((a) => a.symbol), bonds: this.bonds.map((b) => [idx.get(b.a)!, idx.get(b.b)!]) };
  }

  getState(): BuilderState {
    const g = this.getGraph();
    const fragments = components(g).map((c) => {
      const id = identify(c.graph);
      return {
        formula: id ? id.template.formula : fragmentFormula(c.graph),
        templateId: id?.template.id,
        nameHe: id?.template.nameHe,
        kind: id?.template.kind,
        size: c.graph.atoms.length,
      };
    });
    return { graph: g, fragments };
  }

  snapshot(): BuilderSnapshot {
    const g = this.getGraph();
    return { atoms: this.atoms.map((a) => ({ s: a.symbol, p: [round(a.pos.x), round(a.pos.y), round(a.pos.z)] })), bonds: g.bonds };
  }

  restore(snap: BuilderSnapshot) {
    this.clear(true);
    const list = snap.atoms.map((a) => this.addAtom(a.s, new THREE.Vector3(...a.p)));
    for (const [i, j] of snap.bonds) this.addBond(list[i], list[j], false);
    this.emitChange(true);
  }

  /** טוען מולקולה מוכנה (למשל למשימת "כתוב נוסחה לפי מודל") */
  loadTemplate(id: string, opts: { readonly?: boolean } = {}) {
    const t = moleculeById(id);
    if (!t) throw new Error('Unknown molecule ' + id);
    this.clear(true);
    const k = SCALE * BOND_STRETCH;
    const list = t.atoms.map(([s, x, y, z]) => this.addAtom(s, new THREE.Vector3(x * k, y * k, z * k)));
    for (const [i, j] of t.bonds) this.addBond(list[i], list[j], false);
    if (opts.readonly !== undefined) this.root.classList.toggle('is-readonly', opts.readonly);
    this.emitChange(true);
  }

  /**
   * כמה מולקולות זו לצד זו באותה סצנה (להשוואה). הראשונה מימין, כמו בקריאה בעברית.
   * סצנה אחת בלבד: דפדפנים בלי כרטיס גרפי מתקשים בכמה הקשרי WebGL באותו עמוד.
   */
  loadTemplates(ids: string[], spacing = 5.4) {
    this.clear(true);
    const k = SCALE * BOND_STRETCH;
    ids.forEach((id, i) => {
      const t = moleculeById(id);
      if (!t) throw new Error('Unknown molecule ' + id);
      const c = t.atoms.reduce((s, [, x, y, z]) => s.add(new THREE.Vector3(x, y, z)), new THREE.Vector3()).multiplyScalar(1 / t.atoms.length);
      const dx = spacing * (ids.length - 1 - 2 * i);
      const list = t.atoms.map(([s, x, y, z]) => this.addAtom(s, new THREE.Vector3((x - c.x) * k + dx, (y - c.y) * k, (z - c.z) * k)));
      for (const [a, b] of t.bonds) this.addBond(list[a], list[b], false);
    });
    this.emitChange(true);
  }

  clear(silent = false) {
    for (const b of [...this.bonds]) this.removeBond(b, false);
    for (const a of [...this.atoms]) this.removeAtom(a, false);
    if (!silent) this.emitChange(true);
  }

  /** סיבוב המצלמה לזווית קבועה (לצילומי מסך ולמשימות) */
  setView(azimuthDeg: number, elevationDeg = 10, distance = 19) {
    const az = (azimuthDeg * Math.PI) / 180, el = (elevationDeg * Math.PI) / 180;
    this.camera.position.set(distance * Math.sin(az) * Math.cos(el), distance * Math.sin(el), distance * Math.cos(az) * Math.cos(el));
    this.camera.lookAt(0, 0, 0);
    this.controls.update();
  }

  /** מיקומי האטומים על המסך (לבדיקות אוטומטיות ולהדגשות בממשק) */
  atomScreenPositions(): { symbol: string; x: number; y: number }[] {
    const r = this.renderer.domElement.getBoundingClientRect();
    return this.atoms.map((a) => {
      const v = a.pos.clone().project(this.camera);
      return { symbol: a.symbol, x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
    });
  }

  /** מריץ את הסימולציה הפיזיקלית כמה צעדים (מסדר מבנה מיד) */
  settle(steps = 300) { for (let i = 0; i < steps; i++) this.physics(); }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.controls.dispose();
    for (const t of this.labelTex.values()) t.dispose();
    this.renderer.dispose();
    // משחררים את הקשר ה-WebGL מיד: בכל מסך נוצר בונה חדש, ולדפדפן יש מכסה של הקשרים
    this.renderer.forceContextLoss();
    this.root.remove();
    window.removeEventListener('pointermove', this.onWinMove);
    window.removeEventListener('pointerup', this.onWinUp);
  }

  // ------------------------------------------------------------------ atoms & bonds
  private material(symbol: string) {
    let m = this.materials.get(symbol);
    if (!m) {
      const e = elInfo(symbol);
      m = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(e.color), roughness: 0.42, metalness: 0.0, clearcoat: 0.25, clearcoatRoughness: 0.45 });
      this.materials.set(symbol, m);
    }
    return m;
  }

  private label(symbol: string) {
    let t = this.labelTex.get(symbol);
    if (!t) {
      const e = elInfo(symbol);
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d')!;
      g.font = `600 ${symbol.length > 1 ? 58 : 68}px Rubik, Arial, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      if (e.text === '#FFFFFF') {
        // קו מתאר עדין כדי שהתווית תהיה קריאה גם על אטום בהיר-מואר
        g.lineWidth = 7;
        g.strokeStyle = 'rgba(0,0,0,.35)';
        g.lineJoin = 'round';
        g.strokeText(symbol, 64, 68);
      }
      g.fillStyle = e.text;
      g.fillText(symbol, 64, 68);
      t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      this.labelTex.set(symbol, t);
    }
    return t;
  }

  private addAtom(symbol: string, pos: THREE.Vector3): Atom {
    const e = elInfo(symbol);
    const mesh = new THREE.Mesh(this.sphereGeo, this.material(symbol));
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.label(symbol), transparent: true, depthWrite: false }));
    const a: Atom = {
      id: atomSeq++, symbol, pos: pos.clone(), mesh, label,
      rBall: e.vdw * 0.42, rFill: e.vdw * SCALE * 0.78, cov: e.covalent,
      maxBonds: e.maxBonds ?? 0, lonePairs: e.lonePairs ?? 0, pulse: 0,
    };
    mesh.userData.atom = a;
    this.scene.add(mesh, label);
    this.atoms.push(a);
    this.updateTrayCounts();
    return a;
  }

  private tryAddAtom(symbol: string, pos: THREE.Vector3): Atom | null {
    if (this.atoms.length >= this.opts.maxAtoms) { this.toast('הגעת למספר האטומים המרבי'); return null; }
    if (this.opts.limits) {
      const used = this.atoms.filter((a) => a.symbol === symbol).length;
      if (used >= (this.opts.limits[symbol] ?? 0)) { this.toast(`אין עוד אטומי ${elInfo(symbol).nameHe} בערכה שלך`); return null; }
    }
    const a = this.addAtom(symbol, pos);
    a.pulse = 1;
    this.emitChange();
    return a;
  }

  private removeAtom(a: Atom, emit = true) {
    for (const b of this.bonds.filter((b) => b.a === a || b.b === a)) this.removeBond(b, false);
    this.scene.remove(a.mesh, a.label);
    (a.label.material as THREE.SpriteMaterial).dispose();
    this.atoms = this.atoms.filter((x) => x !== a);
    this.updateTrayCounts();
    if (emit) this.emitChange();
  }

  private bondCount(a: Atom) { return this.bonds.filter((b) => b.a === a || b.b === a).length; }
  private bonded(a: Atom, b: Atom) { return this.bonds.some((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a)); }
  private neighbors(a: Atom) { return this.bonds.filter((b) => b.a === a || b.b === a).map((b) => (b.a === a ? b.b : b.a)); }
  private restLen(a: Atom, b: Atom) { return (a.cov + b.cov) * SCALE * BOND_STRETCH; }

  private sameFragment(a: Atom, b: Atom) {
    const seen = new Set<Atom>([a]); const st = [a];
    while (st.length) { const v = st.pop()!; if (v === b) return true; for (const w of this.neighbors(v)) if (!seen.has(w)) { seen.add(w); st.push(w); } }
    return false;
  }

  private canBond(a: Atom, b: Atom) {
    return a !== b && !this.bonded(a, b) && !this.sameFragment(a, b)
      && this.bondCount(a) < a.maxBonds && this.bondCount(b) < b.maxBonds;
  }

  private addBond(a: Atom, b: Atom, effects = true): Bond {
    const group = new THREE.Group();
    this.scene.add(group);
    const bond: Bond = { a, b, order: 1, group };
    this.bonds.push(bond);
    if (effects) this.flash(a.pos.clone().add(b.pos).multiplyScalar(0.5));
    return bond;
  }

  private removeBond(b: Bond, effects = true) {
    this.scene.remove(b.group);
    b.group.clear();
    this.bonds = this.bonds.filter((x) => x !== b);
    if (effects) this.flash(b.a.pos.clone().add(b.b.pos).multiplyScalar(0.5));
  }

  /** סדר הקשרים לתצוגה (כפול/משולש) נלקח מהתבנית המזוהה; אחרת קשר יחיד */
  private refreshBondOrders() {
    const g = this.getGraph();
    for (const b of this.bonds) b.order = 1;
    for (const c of components(g)) {
      const id = identify(c.graph);
      if (!id) continue;
      for (const [ti, tj, order] of id.template.bonds) {
        const li = id.map.indexOf(ti), lj = id.map.indexOf(tj);
        const ai = this.atoms[c.indices[li]], aj = this.atoms[c.indices[lj]];
        const bond = this.bonds.find((x) => (x.a === ai && x.b === aj) || (x.a === aj && x.b === ai));
        if (bond) bond.order = order;
      }
    }
  }

  private emitChange(force = false) {
    this.refreshBondOrders();
    const state = this.getState();
    const key = JSON.stringify(state.fragments.map((f) => f.formula + ':' + f.templateId)) + state.graph.bonds.length;
    if (!force && key === this.lastFormulaKey) return;
    this.lastFormulaKey = key;
    this.renderFormula(state);
    this.opts.onChange?.(state);
  }

  private renderFormula(state: BuilderState) {
    const f = this.els.formula;
    if (!state.fragments.length) {
      f.innerHTML = `<span class="mb-formula-empty">${this.opts.readonly ? '' : 'גרור אטומים מהמגש אל הבמה'}</span>`;
      return;
    }
    const multi = state.fragments.length > 1;
    f.innerHTML = state.fragments
      .slice()
      .sort((a, b) => b.size - a.size)
      .map((fr) => `<span class="mb-frag${multi ? ' is-multi' : ''}">${formulaHTML(fr.formula)}${this.opts.showNames && fr.nameHe ? `<span class="mb-frag-name">${fr.nameHe}</span>` : ''}</span>`)
      .join('<span class="mb-plus" aria-hidden="true">·</span>');
    if (multi) f.insertAdjacentHTML('afterbegin', `<span class="mb-formula-note">${state.fragments.length} חלקים נפרדים</span>`);
  }

  private log(e: Omit<BuilderEvent, 't'>) {
    this.opts.onEvent?.({ ...e, t: Date.now() } as BuilderEvent);
  }

  // ------------------------------------------------------------------ pointer
  private ndc(clientX: number, clientY: number) {
    const r = this.renderer.domElement.getBoundingClientRect();
    return new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
  }

  private insideViewport(x: number, y: number) {
    const r = this.renderer.domElement.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }

  private pick(clientX: number, clientY: number): Atom | null {
    this.raycaster.setFromCamera(this.ndc(clientX, clientY), this.camera);
    const hit = this.raycaster.intersectObjects(this.atoms.map((a) => a.mesh), false)[0];
    return hit ? (hit.object.userData.atom as Atom) : null;
  }

  private planeAt(p: THREE.Vector3) {
    const n = new THREE.Vector3();
    this.camera.getWorldDirection(n);
    return new THREE.Plane().setFromNormalAndCoplanarPoint(n.negate(), p);
  }

  private hitPlane(plane: THREE.Plane, clientX: number, clientY: number) {
    this.raycaster.setFromCamera(this.ndc(clientX, clientY), this.camera);
    const out = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(plane, out) ? out : null;
  }

  private startDrag(a: Atom, clientX: number, clientY: number) {
    const plane = this.planeAt(a.pos);
    const hit = this.hitPlane(plane, clientX, clientY) ?? a.pos.clone();
    const pinned = new Set<Atom>([a]);
    const st = [a];
    while (st.length) { const v = st.pop()!; for (const w of this.neighbors(v)) if (!pinned.has(w)) { pinned.add(w); st.push(w); } }
    this.dragging = { atom: a, plane, offset: a.pos.clone().sub(hit), candidate: null, pinned };
    this.controls.enabled = false;
    this.root.classList.add('is-dragging');
  }

  private bindPointer() {
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', (ev) => {
      if (this.opts.readonly) return;
      const a = this.pick(ev.clientX, ev.clientY);
      if (a) {
        ev.preventDefault();
        this.startDrag(a, ev.clientX, ev.clientY);
      }
    });
    canvas.addEventListener('dblclick', (ev) => {
      if (this.opts.readonly) return;
      const a = this.pick(ev.clientX, ev.clientY);
      if (a && this.bondCount(a)) {
        for (const b of this.bonds.filter((b) => b.a === a || b.b === a)) this.removeBond(b);
        a.pos.add(new THREE.Vector3(0.8, 0.8, 0));
        this.log({ type: 'break', symbol: a.symbol, via: 'dblclick' });
        this.emitChange();
      }
    });
    canvas.addEventListener('pointermove', (ev) => {
      if (this.dragging || this.pendingAdd) return;
      canvas.style.cursor = this.pick(ev.clientX, ev.clientY) && !this.opts.readonly ? 'grab' : '';
    });
    window.addEventListener('pointermove', this.onWinMove);
    window.addEventListener('pointerup', this.onWinUp);
  }

  private onWinMove = (ev: PointerEvent) => {
    if (this.pendingAdd && !this.pendingAdd.created && this.insideViewport(ev.clientX, ev.clientY)) {
      const p = this.hitPlane(this.planeAt(new THREE.Vector3()), ev.clientX, ev.clientY);
      if (p) {
        const a = this.tryAddAtom(this.pendingAdd.symbol, p);
        this.pendingAdd.created = true;
        if (a) { this.log({ type: 'add', symbol: a.symbol, via: 'drag' }); this.startDrag(a, ev.clientX, ev.clientY); }
      }
    }
    const d = this.dragging;
    if (!d) return;
    const p = this.hitPlane(d.plane, ev.clientX, ev.clientY);
    if (!p) return;
    d.atom.pos.copy(p.add(d.offset)).clampLength(0, WORLD_R + 2);

    // שבירת קשר במתיחה
    for (const b of this.bonds.filter((b) => b.a === d.atom || b.b === d.atom)) {
      const other = b.a === d.atom ? b.b : b.a;
      if (other.pos.distanceTo(d.atom.pos) > this.restLen(b.a, b.b) * BREAK_FACTOR) {
        this.removeBond(b);
        this.log({ type: 'break', a: b.a.symbol, b: b.b.symbol });
        this.emitChange();
      }
    }
    // מועמד לקשר
    let best: Atom | null = null, bestD = Infinity;
    for (const o of this.atoms) {
      if (o === d.atom) continue;
      const dist = o.pos.distanceTo(d.atom.pos);
      if (dist < this.restLen(o, d.atom) * SNAP_FACTOR && dist < bestD && this.canBond(o, d.atom)) { best = o; bestD = dist; }
    }
    d.candidate = best;
    const overTrash = this.overTrash(ev.clientX, ev.clientY);
    this.els.trash.classList.toggle('is-hot', overTrash);
  };

  private onWinUp = (ev: PointerEvent) => {
    if (this.pendingAdd) {
      const pa = this.pendingAdd;
      this.pendingAdd = null;
      const moved = Math.hypot(ev.clientX - pa.startX, ev.clientY - pa.startY) > 6;
      if (!pa.created && !moved) {
        const a = this.tryAddAtom(pa.symbol, this.freeSpot());
        if (a) this.log({ type: 'add', symbol: a.symbol, via: 'click' });
      }
    }
    const d = this.dragging;
    if (!d) return;
    this.dragging = null;
    this.controls.enabled = true;
    this.root.classList.remove('is-dragging');
    this.els.trash.classList.remove('is-hot');
    if (this.overTrash(ev.clientX, ev.clientY)) {
      this.log({ type: 'remove', symbol: d.atom.symbol });
      this.removeAtom(d.atom);
      return;
    }
    if (d.candidate) {
      this.addBond(d.atom, d.candidate);
      d.atom.pulse = d.candidate.pulse = 1;
      this.log({ type: 'bond', a: d.atom.symbol, b: d.candidate.symbol });
      this.emitChange();
    } else if (!this.bondCount(d.atom)) {
      // ניסיון לחבר לאטום מלא: משוב עדין
      const near = this.atoms.find((o) => o !== d.atom && o.pos.distanceTo(d.atom.pos) < this.restLen(o, d.atom) * SNAP_FACTOR);
      if (near && !this.canBond(near, d.atom)) {
        const full = this.bondCount(near) >= near.maxBonds ? near : d.atom;
        this.toast(`לאטום ה${elInfo(full.symbol).nameHe} הזה אין מקום לקשר נוסף`);
      }
    }
    this.emitChange();
  };

  private overTrash(x: number, y: number) {
    const r = this.els.trash.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }

  private freeSpot() {
    for (let i = 0; i < 40; i++) {
      const ang = Math.random() * Math.PI * 2, rad = 2.5 + Math.random() * 4.5;
      const v = new THREE.Vector3(Math.cos(ang) * rad, Math.sin(ang) * rad * 0.7, (Math.random() - 0.5) * 2);
      v.applyQuaternion(this.camera.quaternion);
      if (this.atoms.every((a) => a.pos.distanceTo(v) > 2.6)) return v;
    }
    return new THREE.Vector3((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 6, 0);
  }

  // ------------------------------------------------------------------ physics
  private physics() {
    const fixed = this.dragging?.atom;
    const pinned = this.dragging?.pinned;
    const move = (a: Atom, v: THREE.Vector3, s: number) => { if (a !== fixed && !pinned?.has(a)) a.pos.addScaledVector(v, s); };
    const tmp = new THREE.Vector3();

    // קשרים: קפיץ לאורך המנוחה
    for (const b of this.bonds) {
      tmp.subVectors(b.b.pos, b.a.pos);
      const d = tmp.length() || 0.001;
      const diff = ((d - this.restLen(b.a, b.b)) / d) * 0.35;
      if (b.a === fixed) move(b.b, tmp, -diff);
      else if (b.b === fixed) move(b.a, tmp, diff);
      else { move(b.a, tmp, diff * 0.5); move(b.b, tmp, -diff * 0.5); }
    }

    // זוויות: מרחק 1-3 לפי מספר "כיווני" האטום המרכזי
    for (const c of this.atoms) {
      const nb = this.neighbors(c);
      if (nb.length < 2) continue;
      const domains = Math.min(4, nb.length + c.lonePairs);
      let theta = domains === 2 ? 180 : domains === 3 ? 120 : 109.5;
      if (domains === 4 && c.lonePairs === 1 && nb.length === 3) theta = 107;
      if (domains === 4 && c.lonePairs >= 2 && nb.length === 2) theta = 104.5;
      const th = (theta * Math.PI) / 180;
      for (let i = 0; i < nb.length; i++) for (let j = i + 1; j < nb.length; j++) {
        const A = nb[i], B = nb[j];
        const la = this.restLen(c, A), lb = this.restLen(c, B);
        const target = Math.sqrt(la * la + lb * lb - 2 * la * lb * Math.cos(th));
        tmp.subVectors(B.pos, A.pos);
        const d = tmp.length() || 0.001;
        const diff = ((d - target) / d) * 0.12;
        move(A, tmp, diff);
        move(B, tmp, -diff);
      }
    }

    // דחייה בין אטומים שאינם קשורים
    for (let i = 0; i < this.atoms.length; i++) for (let j = i + 1; j < this.atoms.length; j++) {
      const A = this.atoms[i], B = this.atoms[j];
      // אטום שנגרר לא "דוחף" אטומים אחרים בדרך
      if (this.bonded(A, B) || A === fixed || B === fixed) continue;
      tmp.subVectors(B.pos, A.pos);
      const d = tmp.length() || 0.001;
      const minD = (A.rBall + B.rBall) * 1.9 + 0.4;
      if (d < minD) {
        const k = ((minD - d) / d) * 0.12;
        if (d < 0.01) tmp.set(Math.random() - 0.5, Math.random() - 0.5, 0);
        move(A, tmp, -k);
        move(B, tmp, k);
      }
    }

    // גבולות העולם
    for (const a of this.atoms) {
      const l = a.pos.length();
      if (l > WORLD_R) move(a, a.pos, -((l - WORLD_R) / l) * 0.1);
    }
  }

  // ------------------------------------------------------------------ render
  private flash(p: THREE.Vector3) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.flashTex, color: 0xffc93c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    sprite.position.copy(p);
    this.scene.add(sprite);
    this.fx.push({ sprite, t: 0, dur: 0.55, maxScale: 4.2 });
  }

  private updateMeshes(dt: number) {
    const target = this.style === 'fill' ? 1 : 0;
    this.styleMix += (target - this.styleMix) * Math.min(1, dt * 8);
    const mix = this.styleMix;
    const camPos = this.camera.position;
    const dir = new THREE.Vector3();

    for (const a of this.atoms) {
      a.pulse = Math.max(0, a.pulse - dt * 2.5);
      const r = (a.rBall * (1 - mix) + a.rFill * mix) * (1 + 0.15 * Math.sin(a.pulse * Math.PI));
      a.mesh.position.copy(a.pos);
      a.mesh.scale.setScalar(r);
      dir.subVectors(camPos, a.pos).normalize();
      // מעט מעל פני הכדור: כך גם תווית של אטום רחוק ממרכז התמונה לא "שוקעת" בכדור
      a.label.position.copy(a.pos).addScaledVector(dir, r * 1.22);
      const ls = Math.max(0.55, a.rBall * 1.25);
      a.label.scale.set(ls, ls, 1);
    }

    const stickAlpha = 1 - mix;
    const viewDir = new THREE.Vector3();
    this.camera.getWorldDirection(viewDir);
    for (const b of this.bonds) {
      b.group.visible = stickAlpha > 0.05;
      const n = b.order * 2;
      while (b.group.children.length < n) {
        const m = new THREE.Mesh(this.cylGeo, this.material('H').clone());
        b.group.add(m);
      }
      while (b.group.children.length > n) b.group.remove(b.group.children[b.group.children.length - 1]);
      const A = b.a.pos, B = b.b.pos;
      const axis = new THREE.Vector3().subVectors(B, A);
      const len = axis.length();
      axis.normalize();
      const perp = new THREE.Vector3().crossVectors(axis, viewDir).normalize();
      const radius = b.order === 1 ? 0.16 : 0.11;
      const spacing = b.order === 1 ? 0 : 0.3;
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
      for (let k = 0; k < b.order; k++) {
        const off = perp.clone().multiplyScalar((k - (b.order - 1) / 2) * spacing);
        for (let h = 0; h < 2; h++) {
          const m = b.group.children[k * 2 + h] as THREE.Mesh;
          const atom = h === 0 ? b.a : b.b;
          const mat = m.material as THREE.MeshPhysicalMaterial;
          mat.color.set(elInfo(atom.symbol).color);
          mat.transparent = stickAlpha < 1;
          mat.opacity = stickAlpha;
          const center = A.clone().addScaledVector(axis, len * (h === 0 ? 0.25 : 0.75)).add(off);
          m.position.copy(center);
          m.quaternion.copy(q);
          m.scale.set(radius, len / 2, radius);
        }
      }
    }

    // טבעת מועמד לקשר
    const c = this.dragging?.candidate;
    this.ringMesh.visible = !!c;
    if (c) {
      this.ringMesh.position.copy(c.pos);
      this.ringMesh.quaternion.copy(this.camera.quaternion);
      const s = (c.rBall * (1 - mix) + c.rFill * mix) * 1.35;
      this.ringMesh.scale.setScalar(s);
    }

    // הבזקים
    for (const f of this.fx) {
      f.t += dt;
      const k = Math.min(1, f.t / f.dur);
      f.sprite.scale.setScalar(0.5 + f.maxScale * easeOut(k));
      (f.sprite.material as THREE.SpriteMaterial).opacity = 1 - k;
    }
    this.fx = this.fx.filter((f) => {
      if (f.t < f.dur) return true;
      this.scene.remove(f.sprite);
      (f.sprite.material as THREE.SpriteMaterial).dispose();
      return false;
    });
  }

  private prev = performance.now();
  private loop = () => {
    if (this.destroyed) return;
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.prev) / 1000);
    this.prev = now;
    for (let i = 0; i < 3; i++) this.physics();
    this.controls.update();
    this.updateMeshes(dt);
    this.renderer.render(this.scene, this.camera);
  };

  private resize() {
    const r = this.els.viewport.getBoundingClientRect();
    const w = Math.max(1, r.width), h = Math.max(1, r.height);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // מרכז ההטלה זז הצידה בחצי רוחב המגש, כדי שהמולקולה תשב במרכז השטח הפנוי ולא מאחורי המגש
    const tray = this.els.tray;
    let shift = 0;
    if (!tray.hidden) {
      const t = tray.getBoundingClientRect();
      if (t.width > 0) shift = (t.left + t.width / 2 > r.left + w / 2 ? 1 : -1) * (t.width + 16) / 2;
    }
    if (shift) this.camera.setViewOffset(w, h, shift, 0, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }
}

function round(n: number) { return Math.round(n * 100) / 100; }
function easeOut(t: number) { return 1 - Math.pow(1 - t, 3); }

function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.25, 'rgba(255,230,150,.9)');
  grd.addColorStop(0.6, 'rgba(255,190,60,.3)');
  grd.addColorStop(1, 'rgba(255,190,60,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
