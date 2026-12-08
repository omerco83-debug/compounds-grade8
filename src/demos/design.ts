import { demoShell } from './shell';
import { richText, formulaHTML } from '../chem/formula';
import { ELEMENTS } from '../chem/elements';
import { icon } from '../ui/icons';
import { particleBox } from '../ui/particles';
import { equipmentGallery } from '../engines/virtual-lab/equipment';

const main = demoShell('design.html', 'שלב א · מערכת עיצוב');
(document.querySelector('.app') as HTMLElement).style.height = 'auto';

const sw = (name: string, v: string, dark = false) =>
  `<div class="sw"><span style="background:var(${v})${dark ? ';color:#fff' : ''}"></span><b>${name}</b><code>${v}</code></div>`;

main.innerHTML = `
<div class="ds">
  <section class="card">
    <div class="eyebrow">עקרונות</div>
    <h2>מערכת העיצוב של היחידה</h2>
    <p class="muted">מראה נקי ומקצועי. הצבע משמש רק כדי להעביר משמעות: כחול לפעולה, ירוק להצלחה, אדום כתום לטעות, סגול לרמזים ולניבויים, וכתום לעבודות שהמורה בודק. ההדמיה תופסת את רוב המסך, הפקדים נמצאים בצד, וההנחיות בכרטיס נפרד. הגופן הוא Rubik, ובסיס הריווח הוא 4 פיקסלים.</p>
  </section>

  <section class="card">
    <h3>פלטה</h3>
    <div class="sw-grid">
      ${sw('דיו', '--ink-900', true)}${sw('דיו משני', '--ink-500', true)}${sw('קו', '--line-strong')}${sw('משטח', '--surface')}${sw('רקע', '--canvas')}
      ${sw('פעולה', '--primary', true)}${sw('הצלחה', '--ok', true)}${sw('טעות', '--bad', true)}${sw('רמז/ניבוי', '--hint', true)}${sw('מורה', '--accent', true)}${sw('אנרגיה', '--energy')}
    </div>
    <h3 style="margin-top:24px">צבעי אטומים (CPK)</h3>
    <div class="atoms-row">
      ${ELEMENTS.map((e) => `<div class="atom-sw"><span class="mb-ball" style="--c:${e.color};--t:${e.text}">${e.symbol}</span><small>${e.nameHe}</small></div>`).join('')}
    </div>
  </section>

  <section class="card">
    <h3>טיפוגרפיה ונוסחאות בתוך טקסט עברי</h3>
    <h1>כותרת ראשית: מהי תרכובת?</h1>
    <h2>כותרת משנה: השפה הכימית</h2>
    <p style="font-size:var(--fs-lg)">${richText('כשמימן ({H2}) וחמצן ({O2}) מגיבים, נוצרים מים ({H2O}). בפחמן דו-חמצני ({CO2}) יש אטום פחמן אחד ושני אטומי חמצן.')}</p>
    <p>${richText('מלח בישול ({NaCl}) הוא תרכובת של נתרן וכלור. ההבדל בין {CO} ל-{CO2} הוא אטום חמצן אחד, וזה מספיק כדי ליצור חומר אחר לגמרי.')}</p>
    <p class="muted" style="font-size:var(--fs-sm)">טקסט משני בגודל 15. הנוסחה תמיד מוצגת משמאל לימין, וספרת האינדקס בכתב תחתי: ${formulaHTML('H2O2')}, ${formulaHTML('NH3')}, ${formulaHTML('CH4')}.</p>
  </section>

  <section class="card">
    <h3>כפתורים ותגיות</h3>
    <div class="row">
      <button class="btn btn-primary">${icon('check')} בדוק</button>
      <button class="btn btn-secondary">${icon('replay')} התחל מחדש</button>
      <button class="btn btn-hint">${icon('hint')} רמז</button>
      <button class="btn btn-ghost">המשך ${icon('arrowLeft')}</button>
      <button class="btn btn-primary" disabled>${icon('lock')} נעול עד סוף הסרטון</button>
    </div>
    <div class="row" style="margin-top:12px">
      <span class="tag tag-auto">בדיקה אוטומטית</span>
      <span class="tag tag-action">פעולה בהדמיה</span>
      <span class="tag tag-predict">ניבוי</span>
      <span class="tag tag-teacher">בדיקת מורה</span>
    </div>
  </section>

  <section class="card q-demo">
    <div class="eyebrow">שאלה סגורה · ניסיון 2 מתוך 2</div>
    <h3>${richText('מה אומרת הספרה 2 בנוסחה {CO2}?')}</h3>
    <div class="options">
      <button class="option is-wrong"><span class="bullet">א</span><span>${richText('יש 2 אטומי פחמן ואטום חמצן אחד')}</span></button>
      <button class="option is-correct"><span class="bullet">ב</span><span>${richText('יש 2 אטומי חמצן במולקולה')}</span></button>
      <button class="option"><span class="bullet">ג</span><span>יש 2 מולקולות של חמצן</span></button>
    </div>
    <div class="feedback feedback-bad">${icon('x')}<div>ספרת האינדקס שייכת ליסוד <strong>שלפניה</strong> ולא ליסוד שאחריה. ב-${formulaHTML('CO2')} הספרה 2 נמצאת אחרי ה-O, ולכן יש 2 אטומי חמצן.</div></div>
    <div class="feedback feedback-hint">${icon('hint')}<div><strong>רמז 1:</strong> ${richText('קרא את הנוסחה משמאל לימין: סמל, ואחריו (אם יש) ספרה.')}</div></div>
    <div class="feedback feedback-ok">${icon('check')}<div>נכון. במולקולה של ${formulaHTML('CO2')} יש אטום פחמן אחד ושני אטומי חמצן, ובסך הכול 3 אטומים.</div></div>
  </section>

  <section class="card">
    <div class="eyebrow">תשובה פתוחה <span class="tag tag-teacher" style="margin-inline-start:6px">בדיקת מורה</span></div>
    <h3>הסבר במילים שלך: למה המגנט לא משך את החומר אחרי החימום?</h3>
    <textarea class="textarea" placeholder="כתוב כאן..."></textarea>
    <details open class="sample">
      <summary>תשובה לדוגמה ורשימת בדיקה עצמית</summary>
      <p>בזמן החימום הברזל והגופרית הגיבו ונוצר חומר חדש, ברזל גופרי. לחומר החדש יש תכונות אחרות, והמגנט לא מושך אותו. אי אפשר כבר להפריד ממנו את הברזל במגנט.</p>
      <ul class="checklist">
        <li><span class="cb"></span> כתבתי שנוצר חומר חדש</li>
        <li><span class="cb"></span> כתבתי שלחומר החדש יש תכונות אחרות</li>
        <li><span class="cb"></span> השוויתי לתערובת שלפני החימום</li>
      </ul>
    </details>
  </section>

  <section class="card">
    <h3>סגנון איורי חלקיקים</h3>
    <p class="muted" style="font-size:var(--fs-sm)">עיגולים מוצללים בצבעי CPK, ומולקולות כעיגולים חופפים. כל איור נוצר מזרע קבוע.</p>
    <div class="row boxes">
      <figure>${particleBox([{ mol: 'O2', n: 6 }], { seed: 'el1', title: 'יסוד: חמצן' })}<figcaption>יסוד (${formulaHTML('O2')})</figcaption></figure>
      <figure>${particleBox([{ mol: 'H2O', n: 6 }], { seed: 'c1', title: 'תרכובת: מים' })}<figcaption>תרכובת (${formulaHTML('H2O')})</figcaption></figure>
      <figure>${particleBox([{ mol: 'H2', n: 4 }, { mol: 'O2', n: 3 }], { seed: 'm1', title: 'תערובת של מימן וחמצן' })}<figcaption>תערובת של שני יסודות</figcaption></figure>
      <figure>${particleBox([{ atom: 'He', n: 9 }], { seed: 'he', title: 'יסוד: הליום' })}<figcaption>יסוד שבנוי מאטומים בודדים</figcaption></figure>
      <figure>${particleBox([{ grid: ['Na', 'Cl'], n: 20 }], { seed: 'nacl', title: 'מלח בישול' })}<figcaption>מלח בישול (${formulaHTML('NaCl')})</figcaption></figure>
    </div>
  </section>

  <section class="card">
    <h3>סגנון איורי מעבדה</h3>
    <p class="muted" style="font-size:var(--fs-sm)">סגנון "מציאותי-מסוגנן": קו מתאר כהה ועדין, מילוי במעבר צבע, וברק על זכוכית.</p>
    <div class="lab-gallery">${equipmentGallery()}</div>
  </section>
</div>`;

const style = document.createElement('style');
style.textContent = `
  .ds { max-width: 1120px; margin: 0 auto; padding: 24px; display: grid; gap: 20px; }
  .sw-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; }
  .sw { display: grid; grid-template-columns: 36px 1fr; column-gap: 10px; align-items: center; font-size: var(--fs-sm); }
  .sw span { grid-row: span 2; width: 36px; height: 36px; border-radius: 10px; border: 1px solid var(--line); }
  .sw code { font-size: 11px; color: var(--ink-500); direction: ltr; text-align: right; }
  .atoms-row { display: flex; flex-wrap: wrap; gap: 14px; }
  .atom-sw { display: grid; justify-items: center; gap: 4px; }
  .atom-sw small { color: var(--ink-500); font-size: 12px; }
  .mb-ball { width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; font-weight: 600; font-size: 15px; color: var(--t);
    background: radial-gradient(circle at 34% 30%, color-mix(in srgb, var(--c) 35%, white) 0%, var(--c) 45%, color-mix(in srgb, var(--c) 70%, black) 100%);
    box-shadow: 0 2px 4px rgba(0,0,0,.18), inset 0 0 0 1px rgba(0,0,0,.08); }
  .row { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
  .boxes figure { margin: 0; display: grid; gap: 6px; justify-items: center; font-size: var(--fs-sm); color: var(--ink-700); }
  .q-demo .option { pointer-events: none; }
  .sample { background: var(--surface-2); border: 1px solid var(--line); border-radius: var(--r-md); padding: 12px 16px; margin-top: 12px; font-size: var(--fs-sm); }
  .sample summary { font-weight: 600; cursor: pointer; margin-bottom: 8px; }
  .checklist { list-style: none; padding: 0; margin: 0; display: grid; gap: 6px; }
  .checklist .cb { display: inline-block; width: 16px; height: 16px; border: 1.5px solid var(--ink-300); border-radius: 4px; vertical-align: -3px; margin-inline-end: 6px; }
  .lab-gallery { display: flex; gap: 18px; align-items: flex-end; flex-wrap: wrap; background: linear-gradient(#F7F9FC, #E9EEF4); border-radius: var(--r-md); padding: 18px; }
  .lab-gallery figure { margin: 0; display: grid; justify-items: center; gap: 6px; font-size: 12px; color: var(--ink-500); }
`;
document.head.appendChild(style);
