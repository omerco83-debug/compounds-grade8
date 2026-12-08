/** תרגול: כתיבת סמלים (עם משוב לפי סוג הטעות), וטבלת השוואת תכונות */
import type { BlockFactory } from '../ctx';
import { pickPersonal } from '../ctx';
import type { SymbolWriteBlock, TableBlock } from '../types';
import { feedback, fill, h, hintLabel, rt } from '../ui';
import { ELEMENTS, el as elInfo, isKnownSymbol } from '../../chem/elements';
import { icon } from '../../ui/icons';
import { MAX_ATTEMPTS } from './questions';

type Part = { attempts: number; hints: number; correct: boolean | null; final: boolean };

// ---------------------------------------------------------------- כתיבת סמלים
export const symbolWriteBlock: BlockFactory<SymbolWriteBlock> = (b, host, ctx) => {
  const st = ctx.store;
  const syms = pickPersonal(ctx.rng(b.id), b.pool, b.count);
  st.p.personal[b.id] = syms;
  const el = h('section', 'blk blk-q blk-write');
  el.innerHTML = `<div class="q-head"><span class="tag tag-auto">כתיבה</span><span class="muted">${syms.length} יסודות</span></div><div class="write-rows"></div>`;
  host.main.appendChild(el);
  const rows = el.querySelector<HTMLElement>('.write-rows')!;
  const parts = (): Record<string, Part> => (st.item(b.id, 'symbols').parts ??= {});
  const part = (s: string) => (parts()[s] ??= { attempts: 0, hints: 0, correct: null, final: false });

  function check(sym: string, typed: string) {
    const p = part(sym);
    if (p.final || !typed) return;
    const name = elInfo(sym).nameHe;
    p.attempts++;
    let msg = '', tone: 'ok' | 'bad' = 'bad';
    if (typed === sym) { p.correct = true; p.final = true; tone = 'ok'; msg = b.feedback.ok; }
    else {
      if (typed.toLowerCase() === sym.toLowerCase()) {
        msg = typed === typed.toUpperCase() && sym.length > 1 ? b.feedback.allCaps : b.feedback.lowerFirst;
      } else if (isKnownSymbol(typed)) {
        msg = fill(b.feedback.wrong, { name, typed, typedName: elInfo(typed).nameHe });
        // רמז מהשם הלטיני (מהניסיון הראשון): ממנו נגזר הסמל
        if (p.attempts < MAX_ATTEMPTS) msg += ' רמז: השם הלטיני הוא ' + elInfo(sym).latin + '.';
      } else {
        msg = fill(b.feedback.wrongLatin, { name, latin: elInfo(sym).latin });
      }
      if (p.attempts >= MAX_ATTEMPTS) { p.final = true; p.correct = false; msg += ' ' + fill(b.feedback.reveal, { name, sym }); }
    }
    const it = st.item(b.id, 'symbols');
    const all = syms.map(part);
    st.updateItem(b.id, {
      attempts: Math.max(...all.map((x) => x.attempts)),
      answers: [...it.answers, { sym, typed }],
      final: all.every((x) => x.final),
      correct: all.every((x) => x.final) ? all.every((x) => x.correct) : null,
      score: all.filter((x) => x.correct).length / all.length,
    }, 'symbols');
    ctx.log('symbol-write', { sym, typed, ok: typed === sym });
    renderRow(sym, rt(msg), tone);
    ctx.changed();
  }

  function renderRow(sym: string, msgHtml = '', tone: 'ok' | 'bad' = 'bad') {
    let row = rows.querySelector<HTMLElement>(`[data-sym="${sym}"]`);
    const p = part(sym);
    if (!row) {
      row = h('div', 'write-row');
      row.dataset.sym = sym;
      rows.appendChild(row);
    }
    const last = (st.item(b.id).answers as { sym: string; typed: string }[]).filter((a) => a.sym === sym).pop()?.typed ?? '';
    row.className = `write-row ${p.final ? (p.correct ? 'is-ok' : 'is-bad') : ''}`;
    row.innerHTML = `
      <label class="write-label" for="w-${b.id}-${sym}">${rt(fill(b.prompt, { name: elInfo(sym).nameHe }))}</label>
      <input id="w-${b.id}-${sym}" class="input input-formula write-input" maxlength="3" autocomplete="off" spellcheck="false" value="${p.final ? (p.correct ? sym : last) : ''}" ${p.final ? 'readonly' : ''}>
      ${p.final ? `<span class="write-mark">${icon(p.correct ? 'check' : 'x')}${p.correct ? '' : ` <bdi class="chem" dir="ltr">${sym}</bdi>`}</span>` : `<button type="button" class="btn btn-secondary btn-sm">בדוק</button>`}
      <div class="write-fb">${msgHtml ? feedback(tone, msgHtml) : ''}</div>`;
    const input = row.querySelector('input')!;
    const go = () => check(sym, input.value.trim());
    row.querySelector('button')?.addEventListener('click', go);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  }

  syms.forEach((s) => renderRow(s));
  ctx.expose('write:' + b.id, (correct = true) => syms.forEach((s) => { check(s, correct ? s : s.toUpperCase() + 'X'); if (!correct) check(s, 'Zz'); }));
  return { done: () => syms.every((s) => part(s).final), required: true, todo: 'כתוב את כל הסמלים' };
};

// ---------------------------------------------------------------- טבלת תכונות
export const tableBlock: BlockFactory<TableBlock> = (b, host, ctx) => {
  const st = ctx.store;
  const el = h('section', 'blk blk-q blk-table');
  host.main.appendChild(el);
  const choice = () => st.getData<Record<string, string[]>>(b.id + ':cells') ?? {};
  const item = () => st.item(b.id, 'table');
  const rowOk = (r: TableBlock['rows'][number]) => r.answers.every((a, c) => choice()[r.id]?.[c] === a);

  function render() {
    const it = item();
    const ch = choice();
    const checked = it.attempts > 0;
    el.innerHTML = `
      <div class="q-head"><span class="tag tag-auto">טבלה</span><span class="q-attempts">${it.final ? '' : `ניסיון ${Math.min(it.attempts + 1, MAX_ATTEMPTS)} מתוך ${MAX_ATTEMPTS}`}</span></div>
      <div class="q-prompt">${rt(b.title)}</div>
      <div class="table-wrap"><table class="ptable">
        <thead><tr><th>חומר</th>${b.columns.map((c) => `<th>${rt(c.title)}</th>`).join('')}</tr></thead>
        <tbody>${b.rows.map((r) => `<tr>
          <th scope="row">${rt(r.label)}</th>
          ${b.columns.map((c, ci) => {
            const v = ch[r.id]?.[ci] ?? '';
            const state = !checked || !v ? '' : v === r.answers[ci] ? 'is-ok' : 'is-bad';
            const lock = it.final || state === 'is-ok';
            return `<td class="${state}"><select class="select" data-r="${r.id}" data-c="${ci}" ${lock ? 'disabled' : ''} aria-label="${r.label}: ${c.title}">
              <option value="">בחר...</option>${c.options.map((o) => `<option ${o === v ? 'selected' : ''}>${o}</option>`).join('')}</select></td>`;
          }).join('')}
        </tr>`).join('')}</tbody>
      </table></div>
      <div class="q-feedback">${feedbackHtml()}</div>
      <div class="q-tools">
        ${it.final ? '' : `<button type="button" class="btn btn-primary btn-sm t-check">${icon('check')} בדוק</button>
        <button type="button" class="btn btn-hint btn-sm t-hint" ${it.hints >= b.hints.length ? 'disabled' : ''}>${hintLabel(it.hints, b.hints.length)}</button>`}
      </div>`;
    el.querySelectorAll<HTMLSelectElement>('select').forEach((s) => s.addEventListener('change', () => {
      const c = { ...choice() };
      const arr = [...(c[s.dataset.r!] ?? [])];
      arr[Number(s.dataset.c)] = s.value;
      c[s.dataset.r!] = arr;
      st.setData(b.id + ':cells', c);
      ctx.log('table-cell', { item: b.id, row: s.dataset.r, col: Number(s.dataset.c), v: s.value });
    }));
    el.querySelector('.t-check')?.addEventListener('click', check);
    el.querySelector('.t-hint')?.addEventListener('click', () => {
      if (item().hints >= b.hints.length) return;
      st.updateItem(b.id, { hints: item().hints + 1 }, 'table');
      ctx.log('hint', { item: b.id });
      render();
    });
  }

  function feedbackHtml() {
    const it = item();
    let html = '';
    for (let i = 0; i < it.hints; i++) html += feedback('hint', rt(b.hints[i]), `רמז ${i + 1}:`);
    if (!it.attempts) return html;
    const okRows = b.rows.filter(rowOk).length;
    if (it.correct) html = feedback('ok', 'כל התאים נכונים.', 'מצוין!') + html;
    else if (!it.final) html = feedback('bad', `${okRows} מתוך ${b.rows.length} שורות נכונות. התאים באדום לא נכונים: תקן אותם ובדוק שוב.`) + html;
    else html = feedback('info', b.rows.map((r) => rt(r.explain)).join('<br>'), 'הסבר מלא:') + html;
    return html;
  }

  function check() {
    const it = item();
    const ch = choice();
    const empty = b.rows.some((r) => b.columns.some((_, ci) => !ch[r.id]?.[ci]));
    if (empty) { el.querySelector('.q-feedback')!.innerHTML = feedback('hint', 'יש תאים ריקים. בחר תכונה בכל תא.'); return; }
    const attempts = it.attempts + 1;
    const all = b.rows.every(rowOk);
    const parts: Record<string, Part> = {};
    b.rows.forEach((r) => (parts[r.id] = { attempts, hints: 0, correct: rowOk(r), final: true }));
    st.updateItem(b.id, { attempts, answers: [...it.answers, ch], correct: all ? true : attempts >= MAX_ATTEMPTS ? false : null, final: all || attempts >= MAX_ATTEMPTS, score: b.rows.filter(rowOk).length / b.rows.length, parts }, 'table');
    ctx.log('table-check', { item: b.id, ok: all, attempt: attempts });
    render();
    ctx.changed();
  }

  render();
  ctx.expose('table:' + b.id, () => {
    const c: Record<string, string[]> = {};
    b.rows.forEach((r) => (c[r.id] = [...r.answers]));
    st.setData(b.id + ':cells', c);
    check();
  });
  return { done: () => item().final, required: true, todo: 'מלא ובדוק את הטבלה' };
};

export { ELEMENTS };
