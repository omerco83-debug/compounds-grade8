import { demoShell } from './shell';
import { AnimatedVideo } from '../engines/video-player';
import { VIDEOS } from '../videos';
import { icon } from '../ui/icons';

// בחירת סרטון בכתובת: video.html?v=v2-formulas
const id = new URLSearchParams(location.search).get('v') ?? 'v1-symbols';
const { def, build } = VIDEOS[id] ?? VIDEOS['v1-symbols'];

const main = demoShell('video.html', 'שלב א · מנוע: נגן סרטונים');
main.innerHTML = `
  <div class="sim-screen no-controls">
    <section class="card task-card">
      <div class="eyebrow">סרטון הסבר</div>
      <h2 class="card-title">${def.title}</h2>
      <p>צפה בסרטון. אפשר לעצור, לחזור אחורה ולשנות מהירות. אחרי הצפייה יופיעו שתי שאלות קצרות.</p>
      <div class="segmented" role="group" aria-label="בחירת סרטון" style="margin-bottom:12px">
        ${Object.entries(VIDEOS).map(([k], i) => `<button type="button" aria-pressed="${k === id}" onclick="location.search='?v=${k}'">סרטון ${i + 1}</button>`).join('')}
      </div>
      <div id="state" class="feedback feedback-info"></div>
      <div class="task-footer"><button class="btn btn-primary" id="next" disabled>${icon('lock')} לשאלות</button></div>
    </section>
    <section class="stage" id="stage" style="background:#0F1724"></section>
  </div>`;

const $ = (i: string) => document.getElementById(i)!;
const video = new AnimatedVideo($('stage'), def, build, {
  onProgress: (p) => {
    $('state').innerHTML = `${icon('info')}<div>נצפו ${Math.round(p.watchedPct * 100)}% מהסרטון. ${p.unlocked ? 'אפשר להמשיך.' : 'כדי להמשיך צריך לצפות לפחות ב-80%.'}</div>`;
    const b = $('next') as HTMLButtonElement;
    b.disabled = !p.unlocked;
    b.innerHTML = p.unlocked ? `לשאלות ${icon('arrowLeft')}` : `${icon('lock')} לשאלות`;
  },
  onEvent: (e) => console.debug('[video]', e),
});

(window as any).__demo = { video, seek: (t: number) => video.seek(t) };
