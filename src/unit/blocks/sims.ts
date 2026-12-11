/**
 * בלוקים של במה: השוואת מולקולות, מיון איורי חלקיקים, משחק התאמה שם–סמל.
 */
import type { BlockFactory } from '../ctx';
import { pickPersonal } from '../ctx';
import type { CompareBlock, MatchBlock, SortBlock, SortCard } from '../types';
import { feedback, fill, h, hintLabel, rt } from '../ui';
import { MoleculeBuilder } from '../../engines/molecule-builder';
import { moleculeById } from '../../chem/graph';
import { formulaHTML } from '../../chem/formula';
import { ELEMENTS, el as elInfo } from '../../chem/elements';
import { particleBox } from '../../ui/particles';
import { icon } from '../../ui/icons';
import { MAX_ATTEMPTS } from './questions';

// ---------------------------------------------------------------- השוואה
export const compareBlock: BlockFactory<CompareBlock> = (b, host, ctx) => {
  const stage = host.stage!;
  stage.classList.add('cmp-stage');
  // סצנה אחת עם שתי המולקולות (ולא שני בונים): עובד גם במחשבים בלי כרטיס גרפי
  stage.innerHTML = `
    <div class="cmp-switch segmented" role="tablist">${b.pairs.map((p, i) => `<button type="button" role="tab" data-i="${i}" aria-pressed="${i === 0}">${formulaHTML(p.a)} / ${formulaHTML(p.b)}</button>`).join('')}</div>
    <div class="cmp-view"></div>
    <p class="cmp-tip muted">גרור כדי לסובב את שתי המולקולות יחד.</p>
    <div class="cmp-infos"><div class="cmp-info"></div><div class="cmp-info"></div></div>`;
  const infos = Array.from(stage.querySelectorAll<HTMLElement>('.cmp-info'));
  const builder = new MoleculeBuilder(stage.querySelector<HTMLElement>('.cmp-view')!, { readonly: true, autoRotate: false, showFormula: false });
  const builders = [builder];
  function show(i: number) {
    const p = b.pairs[i];
    builder.loadTemplates([p.a, p.b]);
    builder.setView(0, 14, 20);
    [[p.a, p.infoA], [p.b, p.infoB]].forEach(([f, info], k) => {
      infos[k].innerHTML = `<div class="cmp-formula">${formulaHTML(f)} <span class="muted">${moleculeById(f)?.nameHe ?? ''}</span></div><p>${rt(info)}</p>`;
    });
    stage.querySelectorAll('.cmp-switch button').forEach((btn, k) => btn.setAttribute('aria-pressed', String(k === i)));
    ctx.log('compare-view', { pair: i });
  }
  stage.querySelectorAll<HTMLButtonElement>('.cmp-switch button').forEach((btn) => btn.addEventListener('click', () => show(Number(btn.dataset.i))));
  show(0);
  ctx.expose('comparePair', (i: number) => show(i));
  ctx.expose('compareBuilders', () => builders);
  return { done: () => true, required: false, destroy: () => builders.forEach((x) => x.destroy()) };
};

// ---------------------------------------------------------------- מיון
type Bin = 'element' | 'compound' | 'mixture';
export const sortBlock: BlockFactory<SortBlock> = (b, host, ctx) => {
  const st = ctx.store;
  const rng = ctx.rng(b.id);
  // סט אישי: מכל סוג הכרטיסים הקבועים ועוד אקראיים, עד perKind
  const kinds: Bin[] = b.bins.map((x) => x.id); // הקבוצות נקבעות בתוכן (היום: יסוד ותרכובת)
  const cards: SortCard[] = rng.shuffle(kinds.flatMap((k) => {
    const all = b.cards.filter((c) => c.kind === k);
    return pickPersonal(rng, all, b.perKind, all.filter((c) => c.fixed));
  }));
  st.p.personal[b.id] = cards.map((c) => c.id);
  const item = () => st.item(b.id, 'sort');
  const place = (): Record<string, Bin | ''> => st.getData(b.id + ':place') ?? {};
  const locked = (): Record<string, boolean> => st.getData(b.id + ':locked') ?? {};
  let selected: string | null = null;
  let moves = 0;

  const stage = host.stage!;
  stage.classList.add('sort-stage');
  stage.innerHTML = `
    <div class="sort-deck" data-bin="" aria-label="איורים למיון"></div>
    <div class="sort-bins">${b.bins.map((bin) => `
      <div class="sort-bin" data-bin="${bin.id}" role="button" tabindex="0" aria-label="${bin.title}">
        <div class="bin-head"><strong>${rt(bin.title)}</strong><span>${rt(bin.sub)}</span></div>
        <div class="bin-cards"></div>
      </div>`).join('')}</div>`;
  const deck = stage.querySelector<HTMLElement>('.sort-deck')!;
  const cardEl = new Map<string, HTMLElement>();
  cards.forEach((c, i) => {
    const e = h('button', 'sort-card');
    e.type = 'button';
    e.dataset.id = c.id;
    e.innerHTML = `<span class="sort-num">${i + 1}</span>${particleBox(c.particles, { seed: b.id + c.id, width: 168, height: 118, title: `איור ${i + 1}` })}`;
    cardEl.set(c.id, e);
    bindDrag(e, c.id);
  });

  const side = h('div', 'sort-side');
  host.main.appendChild(side);

  function layout() {
    const pl = place();
    const lk = locked();
    cards.forEach((c) => {
      const e = cardEl.get(c.id)!;
      const bin = pl[c.id] ?? '';
      const parent = bin ? stage.querySelector<HTMLElement>(`.sort-bin[data-bin="${bin}"] .bin-cards`)! : deck;
      if (e.parentElement !== parent) parent.appendChild(e);
      e.classList.toggle('is-selected', selected === c.id);
      e.classList.toggle('is-ok', !!lk[c.id]);
      const wrong = item().attempts > 0 && !lk[c.id] && bin !== '' && bin !== c.kind && lastChecked()[c.id] === bin;
      e.classList.toggle('is-bad', wrong);
      (e as HTMLButtonElement).disabled = !!lk[c.id] || item().final;
    });
    deck.classList.toggle('is-empty', cards.every((c) => pl[c.id]));
  }

  function lastChecked(): Record<string, Bin | ''> {
    const a = item().answers;
    return (a[a.length - 1] as Record<string, Bin | ''>) ?? {};
  }

  function move(id: string, bin: Bin | '') {
    if (locked()[id] || item().final) return;
    st.setData(b.id + ':place', { ...place(), [id]: bin });
    moves++;
    selected = null;
    ctx.log('sort-move', { item: b.id, card: id, bin });
    layout();
    renderSide();
  }

  function bindDrag(e: HTMLElement, id: string) {
    let ghost: HTMLElement | null = null;
    let start = { x: 0, y: 0 };
    let dragging = false;
    e.addEventListener('pointerdown', (ev) => {
      if (e.hasAttribute('disabled')) return;
      start = { x: ev.clientX, y: ev.clientY };
      dragging = false;
      e.setPointerCapture(ev.pointerId);
    });
    e.addEventListener('pointermove', (ev) => {
      if (!e.hasPointerCapture(ev.pointerId)) return;
      if (!dragging && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) > 6) {
        dragging = true;
        const r = e.getBoundingClientRect();
        ghost = e.cloneNode(true) as HTMLElement;
        ghost.classList.add('sort-ghost');
        ghost.style.width = r.width + 'px';
        document.body.appendChild(ghost);
        e.classList.add('is-dragging');
      }
      if (ghost) {
        ghost.style.left = ev.clientX - ghost.offsetWidth / 2 + 'px';
        ghost.style.top = ev.clientY - ghost.offsetHeight / 2 + 'px';
        stage.querySelectorAll('.sort-bin, .sort-deck').forEach((z) => z.classList.remove('is-hot'));
        hit(ev.clientX, ev.clientY)?.classList.add('is-hot');
      }
    });
    e.addEventListener('pointerup', (ev) => {
      if (dragging) {
        const zone = hit(ev.clientX, ev.clientY);
        ghost?.remove(); ghost = null;
        e.classList.remove('is-dragging');
        stage.querySelectorAll('.is-hot').forEach((z) => z.classList.remove('is-hot'));
        if (zone) move(id, (zone.dataset.bin ?? '') as Bin | '');
      } else {
        selected = selected === id ? null : id;
        layout();
        renderSide();
      }
      dragging = false;
    });
  }

  function hit(x: number, y: number): HTMLElement | null {
    const under = document.elementsFromPoint(x, y).find((n) => (n as HTMLElement).closest?.('.sort-bin, .sort-deck')) as HTMLElement | undefined;
    return under?.closest<HTMLElement>('.sort-bin, .sort-deck') ?? null;
  }

  stage.querySelectorAll<HTMLElement>('.sort-bin, .sort-deck').forEach((z) => {
    const act = () => { if (selected) move(selected, (z.dataset.bin ?? '') as Bin | ''); };
    z.addEventListener('click', (ev) => { if ((ev.target as HTMLElement).closest('.sort-card')) return; act(); });
    z.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); act(); } });
  });

  function renderSide() {
    const it = item();
    const pl = place();
    const placed = cards.filter((c) => pl[c.id]).length;
    const last = lastChecked();
    const wrongList = it.attempts ? cards.filter((c) => last[c.id] && last[c.id] !== c.kind) : [];
    let fbHtml = '';
    for (let i = 0; i < it.hints; i++) fbHtml += feedback('hint', rt(b.hints[i]), `רמז ${i + 1}:`);
    if (it.attempts) {
      if (it.correct) fbHtml = feedback('ok', 'כל האיורים במקום הנכון.', 'מצוין!') + fbHtml;
      else {
        const items = wrongList.map((c) => `<li><strong>איור ${cards.indexOf(c) + 1}:</strong> ${rt(c.feedback[last[c.id] as Bin] ?? '')}</li>`).join('');
        fbHtml = feedback('bad', `<ul class="fb-list">${items}</ul>${it.final ? '' : '<p>האיורים הנכונים ננעלו בירוק. העבר את האחרים ובדוק שוב.</p>'}`, it.final ? 'אלה האיורים שמוינו לא נכון:' : `${wrongList.length} איורים לא במקום:`) + (it.final ? feedback('info', rt(b.explanation) + ' האיורים הועברו עכשיו למקום הנכון.', 'הסבר מלא:') : '') + fbHtml;
      }
    }
    side.innerHTML = `
      <p class="bt-intro">${rt(b.intro)}</p>
      <div class="sort-progress"><span>מוינו ${placed} מתוך ${cards.length}</span><div class="progress"><span style="width:${(placed / cards.length) * 100}%"></span></div></div>
      ${selected ? `<p class="muted">נבחר איור ${cards.findIndex((c) => c.id === selected) + 1}. לחץ על קבוצה כדי להעביר אותו.</p>` : ''}
      <div class="q-feedback">${fbHtml}</div>
      <div class="q-tools">${it.final ? '' : `
        <button type="button" class="btn btn-primary s-check" ${placed < cards.length ? 'disabled' : ''}>${icon('check')} בדוק</button>
        <button type="button" class="btn btn-hint s-hint" ${it.hints >= b.hints.length ? 'disabled' : ''}>${hintLabel(it.hints, b.hints.length)}</button>
        <span class="q-attempts">ניסיון ${Math.min(it.attempts + 1, MAX_ATTEMPTS)} מתוך ${MAX_ATTEMPTS}</span>`}</div>`;
    side.querySelector('.s-check')?.addEventListener('click', check);
    side.querySelector('.s-hint')?.addEventListener('click', () => {
      if (item().hints >= b.hints.length) return;
      st.updateItem(b.id, { hints: item().hints + 1 }, 'sort');
      ctx.log('hint', { item: b.id });
      renderSide();
    });
  }

  function check() {
    const it = item();
    const pl = place();
    if (cards.some((c) => !pl[c.id])) return;
    const attempts = it.attempts + 1;
    const lk = { ...locked() };
    cards.forEach((c) => {
      if (pl[c.id] === c.kind) lk[c.id] = true;
      else st.addMisconception(b.id, c.misconception);
    });
    const okCount = cards.filter((c) => pl[c.id] === c.kind).length;
    const all = okCount === cards.length;
    const final = all || attempts >= MAX_ATTEMPTS;
    st.setData(b.id + ':locked', lk);
    st.updateItem(b.id, { attempts, answers: [...it.answers, { ...pl }], correct: all ? true : final ? false : null, final, score: okCount / cards.length, actions: (it.actions ?? 0) + moves }, 'sort');
    moves = 0;
    ctx.log('sort-check', { item: b.id, ok: okCount, total: cards.length, attempt: attempts });
    if (final && !all) {
      // בסוף: כל איור עובר למקום הנכון, כדי שהתלמיד יראה את המיון הנכון
      const fixed: Record<string, Bin> = {};
      cards.forEach((c) => (fixed[c.id] = c.kind));
      st.setData(b.id + ':place', fixed);
    }
    layout();
    renderSide();
    ctx.changed();
  }

  layout();
  renderSide();
  ctx.expose('sort:' + b.id, (correct = true) => {
    const pl: Record<string, Bin> = {};
    cards.forEach((c, i) => (pl[c.id] = correct || i % 3 ? c.kind : (c.kind === 'element' ? 'compound' : 'element')));
    st.setData(b.id + ':place', pl);
    moves += cards.length;
    layout(); renderSide();
  });
  ctx.expose('sortCheck', () => check());
  return { done: () => item().final, required: true, todo: 'מיין את כל האיורים ובדוק' };
};

// ---------------------------------------------------------------- משחק התאמה
export const matchBlock: BlockFactory<MatchBlock> = (b, host, ctx) => {
  const st = ctx.store;
  const rng = ctx.rng(b.id);
  const syms = pickPersonal(rng, ELEMENTS.map((e) => e.symbol), b.total, b.must);
  const names = rng.shuffle([...syms]);
  const symOrder = rng.shuffle([...syms]);
  st.p.personal[b.id] = syms;
  const item = () => st.item(b.id, 'match');
  const matched = (): string[] => st.getData(b.id + ':matched') ?? [];
  let pickName: string | null = null;
  let pickSym: string | null = null;
  let last = '';

  const stage = host.stage!;
  stage.classList.add('match-stage');
  const side = h('div', 'match-side');
  host.main.appendChild(side);

  function render() {
    const m = matched();
    stage.innerHTML = `
      <div class="match-col match-names"><h4>שם היסוד</h4>${names.map((s) => `<button type="button" class="m-name ${m.includes(s) ? 'is-ok' : ''} ${pickName === s ? 'is-selected' : ''}" data-s="${s}" ${m.includes(s) ? 'disabled' : ''}>${elInfo(s).nameHe}</button>`).join('')}</div>
      <div class="match-col match-syms"><h4>סמל</h4><div class="m-grid">${symOrder.map((s) => `<button type="button" class="m-sym ${m.includes(s) ? 'is-ok' : ''} ${pickSym === s ? 'is-selected' : ''}" data-s="${s}" ${m.includes(s) ? 'disabled' : ''} style="--c:${elInfo(s).color}"><bdi dir="ltr">${s}</bdi></button>`).join('')}</div></div>`;
    stage.querySelectorAll<HTMLButtonElement>('.m-name').forEach((btn) => btn.addEventListener('click', () => { pickName = btn.dataset.s!; tryPair(); }));
    stage.querySelectorAll<HTMLButtonElement>('.m-sym').forEach((btn) => btn.addEventListener('click', () => { pickSym = btn.dataset.s!; tryPair(); }));
    const it = item();
    const mistakes = it.answers.filter((a: any) => !a.ok).length;
    side.innerHTML = `
      <p class="bt-intro">${rt(b.intro)}</p>
      <div class="sort-progress"><span>הותאמו ${m.length} מתוך ${syms.length}</span><div class="progress"><span style="width:${(m.length / syms.length) * 100}%"></span></div></div>
      <p class="muted">טעויות: ${mistakes}</p>
      <div class="q-feedback">${last}</div>
      ${it.final ? feedback('ok', rt(fill(b.feedback.done, { mistakes })), 'סיימת!') : ''}`;
  }

  function tryPair() {
    if (!pickName || !pickSym) { render(); return; }
    const ok = pickName === pickSym;
    const it = item();
    const answers = [...it.answers, { name: pickName, sym: pickSym, ok }];
    if (ok) {
      const m = [...matched(), pickName];
      st.setData(b.id + ':matched', m);
      last = feedback('ok', `${elInfo(pickName).nameHe}: ${formulaHTML(pickName)}`);
    } else {
      const name = elInfo(pickName).nameHe;
      last = feedback('bad', rt(fill(b.feedback.wrong, { sym: pickSym, name, symName: elInfo(pickSym).nameHe })) + '<br>' + rt(fill(b.feedback.latin, { name, latin: elInfo(pickName).latin })));
      const bad = stage.querySelectorAll(`[data-s="${pickName}"].m-name, [data-s="${pickSym}"].m-sym`);
      bad.forEach((x) => x.classList.add('shake'));
    }
    const done = matched().length === syms.length;
    const mistakes = answers.filter((a: any) => !a.ok).length;
    st.updateItem(b.id, { attempts: answers.length, answers, final: done, correct: done ? true : null, score: Math.max(0, 1 - mistakes / syms.length), actions: answers.length }, 'match');
    ctx.log('match', { item: b.id, name: pickName, sym: pickSym, ok });
    pickName = pickSym = null;
    if (ok) render(); else setTimeout(render, 450);
    ctx.changed();
  }

  render();
  ctx.expose('match:' + b.id, (withMistake = false) => {
    if (withMistake) { pickName = syms[0]; pickSym = syms[1]; tryPair(); }
    syms.forEach((s) => { if (!matched().includes(s)) { pickName = s; pickSym = s; tryPair(); } });
  });
  return { done: () => item().final, required: true, todo: 'התאם את כל הזוגות' };
};
