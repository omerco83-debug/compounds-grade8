import '../styles/base.css';
import '../styles/layout.css';
import { icon } from '../ui/icons';

const PAGES = [
  ['design.html', 'מערכת עיצוב'],
  ['builder.html', 'בונה מולקולות'],
  ['reaction.html', 'הדמיית תגובה'],
  ['lab.html', 'מעבדה וירטואלית'],
  ['video.html', 'נגן סרטונים'],
];

/** מעטפת לעמודי ההדגמה של שלב א' */
export function demoShell(current: string, crumbs: string): HTMLElement {
  document.documentElement.lang = 'he';
  document.documentElement.dir = 'rtl';
  const app = document.createElement('div');
  app.className = 'app';
  app.innerHTML = `
    <header class="app-header">
      <div class="brand"><span class="brand-mark">${icon('atom')}</span> תרכובות · כיתה ח'</div>
      <span class="crumbs">${crumbs}</span>
      <span class="spacer"></span>
      <nav class="demo-nav" aria-label="עמודי הדגמה">
        ${PAGES.map(([href, t]) => `<a href="./${href}" ${href === current ? 'aria-current="page"' : ''}>${t}</a>`).join('')}
      </nav>
    </header>
    <main class="app-main"></main>`;
  document.body.appendChild(app);
  const style = document.createElement('style');
  style.textContent = `
    .demo-nav { display:flex; gap:4px; }
    .demo-nav a { padding:6px 12px; border-radius:8px; color:var(--ink-700); text-decoration:none; font-size:var(--fs-sm); }
    .demo-nav a:hover { background:var(--surface-2); }
    .demo-nav a[aria-current] { background:var(--primary-050); color:var(--primary); font-weight:500; }
    .app-main { min-height:0; display:grid; }
    .app-header .brand-mark svg { width:20px; height:20px; }`;
  document.head.appendChild(style);
  return app.querySelector('main')!;
}
