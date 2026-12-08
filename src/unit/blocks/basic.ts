/** בלוקים בסיסיים: טקסט, איור, סרטון מונפש, סרטון חיצוני */
import type { BlockFactory } from '../ctx';
import type { ExternalVideoBlock, IlloBlock, TextBlock, VideoBlock } from '../types';
import { h, rt } from '../ui';
import { particleBox } from '../../ui/particles';
import { icon } from '../../ui/icons';
import { AnimatedVideo } from '../../engines/video-player';
import { VIDEOS } from '../../videos';
import { mountRiddle } from '../illos/riddle';
import slots from '../../../content/external-videos.json';

export const textBlock: BlockFactory<TextBlock> = (b, host) => {
  const el = h('section', `blk blk-text tone-${b.tone ?? 'plain'}`);
  el.innerHTML = `${b.title ? `<h3 class="blk-title">${rt(b.title)}</h3>` : ''}<div class="prose">${paragraphs(b.html)}</div>
    ${b.illo?.particles ? `<figure class="illo">${particleBox(b.illo.particles, { seed: b.illo.seed ?? b.id, width: 260, height: 180 })}</figure>` : ''}`;
  host.main.appendChild(el);
  return { done: () => true, required: false };
};

/** כל שורה בטקסט היא פסקה נפרדת */
export function paragraphs(s: string) {
  return s.split('\n').map((p) => `<p>${rt(p)}</p>`).join('');
}

export const illoBlock: BlockFactory<IlloBlock> = (b, host) => {
  const el = h('figure', 'blk blk-illo');
  host.main.appendChild(el);
  let destroy: (() => void) | undefined;
  if (b.scene === 'riddle') {
    destroy = mountRiddle(el);
  } else if (b.reactants && b.products) {
    // קוראים מימין לשמאל: המגיבים מימין, התוצרים משמאל, והחץ פונה שמאלה
    el.classList.add('illo-reaction');
    el.innerHTML = `
      <div class="rx-side">${particleBox(b.reactants, { seed: b.id + 'r', width: 250, height: 180 })}<div class="rx-label">${rt(b.reactantsLabel ?? '')}</div></div>
      <div class="rx-arrow" aria-hidden="true">${icon('arrowLeft')}</div>
      <div class="rx-side">${particleBox(b.products, { seed: b.id + 'p', width: 250, height: 180 })}<div class="rx-label">${rt(b.productsLabel ?? '')}</div></div>`;
  } else if (b.particles) {
    el.innerHTML = particleBox(b.particles, { seed: b.id, width: 280, height: 190 });
  }
  if (b.caption) el.insertAdjacentHTML('beforeend', `<figcaption>${rt(b.caption)}</figcaption>`);
  return { done: () => true, required: false, destroy };
};

export const videoBlock: BlockFactory<VideoBlock> = (b, host, ctx) => {
  const entry = VIDEOS[b.video];
  const target = host.stage ?? host.main;
  const saved = ctx.store.p.videos[b.video];
  let unlocked = saved?.unlocked ?? false;
  let lastCount = saved?.watched.length ?? 0;
  const wrap = h('div', 'video-wrap');
  target.appendChild(wrap);
  const player = new AnimatedVideo(wrap, entry.def, entry.build, {
    watchedBefore: saved?.watched ?? [],
    onProgress: (p) => {
      // שומרים רק כשנוספה שנייה צפויה, כדי לא לשמור 60 פעמים בשנייה
      if (p.watched.length !== lastCount || p.unlocked !== unlocked) {
        lastCount = p.watched.length;
        ctx.store.p.videos[b.video] = { watched: p.watched, pct: Math.round(p.watchedPct * 100) / 100, unlocked: p.unlocked };
        ctx.store.save();
        if (p.unlocked !== unlocked) { unlocked = p.unlocked; ctx.changed(); }
      }
    },
    onEvent: (e) => ctx.log('video', { ...e }),
  });
  ctx.expose('watchVideo', () => {
    const all = Array.from({ length: Math.ceil(entry.def.duration) }, (_, i) => i);
    ctx.store.p.videos[b.video] = { watched: all, pct: 1, unlocked: true };
    unlocked = true;
    ctx.store.save();
    ctx.changed();
  });
  ctx.expose('seekVideo', (t: number) => player.seek(t));
  return {
    done: () => unlocked,
    required: true,
    todo: 'צפה ברוב הסרטון',
    destroy: () => player.destroy(),
  };
};

interface Slot { id: string; title: string; purpose: string; url: string; start?: number }

export const externalVideoBlock: BlockFactory<ExternalVideoBlock> = (b, host, ctx) => {
  const slot = (slots.slots as Slot[]).find((s) => s.id === b.slot);
  const id = slot?.url ? youtubeId(slot.url) : null;
  if (id && slot) {
    const el = h('section', 'blk blk-ext');
    el.innerHTML = `<h3 class="blk-title">${icon('play')} ${rt(slot.title)}</h3>
      <div class="ext-frame"><iframe src="https://www.youtube-nocookie.com/embed/${id}?rel=0${slot.start ? `&start=${slot.start}` : ''}" title="${slot.title}" loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>`;
    host.main.appendChild(el);
    el.querySelector('iframe')!.addEventListener('load', () => ctx.log('external-video-shown', { slot: b.slot }));
  } else if (ctx.preview && slot) {
    // רק המורה רואה משבצת ריקה, עם הסבר איך למלא אותה
    const el = h('section', 'blk blk-ext is-empty');
    el.innerHTML = `<h3 class="blk-title">${icon('play')} משבצת לסרטון חיצוני (ריקה)</h3>
      <p><strong>${rt(slot.title)}</strong></p>
      <p class="muted">${rt(slot.purpose)}</p>
      <p class="muted">כדי להוסיף סרטון: הדביקו קישור YouTube בשדה url של המשבצת <code dir="ltr">${slot.id}</code> בקובץ <code dir="ltr">content/external-videos.json</code>. תלמידים לא רואים משבצת ריקה.</p>`;
    host.main.appendChild(el);
  }
  return { done: () => true, required: false };
};

export function youtubeId(url: string): string | null {
  const m = url.match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/);
  return m ? m[1] : null;
}
