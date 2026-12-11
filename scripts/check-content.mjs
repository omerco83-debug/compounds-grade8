/**
 * בדיקת גבולות הנושא: מחפש מילים אסורות וניסוחים עם מספרים לפני נוסחה,
 * בכל קובצי התוכן, בתסריטי הקריינות ובקוד הממשק.
 * מילים שלמות בלבד (כולל תחיליות ו/ה/ב/כ/ל/מ/ש), כדי ש"ציון" או "ניסיון" לא ייחשבו "יון".
 * הרצה: npm run check-content
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

const ROOTS = ['content', 'narration', 'src', 'index.html', 'dashboard.html', 'apps-script'];
const EXT = new Set(['.json', '.txt', '.ts', '.html', '.gs', '.md']);
const HE = '\\u0590-\\u05FF';
const PRE = '(?:[ובכלמשה]{0,3})';
const word = (w) => new RegExp(`(?<![${HE}])${PRE}${w}(?![${HE}])`, 'g');

const RULES = [
  { name: 'יון / יונים', re: word('(?:יון|יונים|יוני|יונית|יוניות|יוניים)') },
  { name: 'סריג', re: word('(?:סריג|סריגים|סריגי)') },
  { name: 'מקדם', re: word('(?:מקדם|מקדמים|מקדמי)') },
  { name: 'איזון', re: word('(?:איזון|לאזן|מאוזן|מאוזנת|איזונים)') },
  { name: 'תערובת (לא נלמד ביחידה)', re: word('(?:תערובת|תערובות|תערובתה)') },
  { name: 'מולקולת מלח', re: new RegExp(`מולקול(?:ת|ות|ה)\\s+(?:של\\s+)?(?:ה?מלח|\\{?NaCl\\}?|נתרן כלורי)`, 'g') },
  // מספר לפני נוסחה (למשל 2H2O או {2H2O} או "2 H₂O")
  { name: 'מקדם בניסוח', re: /(?:^|[\s{(+=→←])\d+\s?(?:H|O|C|N|Na|Cl|Fe|S|Mg|Cu)[A-Za-z]?[₀-₉\d]*(?![֐-׿%])/gm },
];

// מקומות שבהם מספר ואחריו סמל הם לא ניסוח (למשל "12 V", "5 g")
const ALLOW_LINE = [/\d+\s?V\b/, /\d+\s?g\b/];
// מילים עבריות תקינות שנראות כמו "יון" + תחילית: מיון (למיין), מיונים
const ALLOW_WORDS = /^[ובכלשה]{0,2}מיונ?(?:ים|י)?$|^[ובכלשה]{0,2}מיון$/;
const isComment = (line) => /^\s*(\/\/|\/\*|\*)/.test(line);

function* walk(p) {
  let st;
  try { st = statSync(p); } catch { return; }
  if (st.isDirectory()) { for (const f of readdirSync(p)) yield* walk(join(p, f)); }
  else if (EXT.has(extname(p))) yield p;
}

let problems = 0, files = 0;
for (const root of ROOTS) {
  for (const file of walk(root)) {
    if (file.includes('check-content')) continue;
    files++;
    const lines = readFileSync(file, 'utf8').split(/\r?\n/);
    lines.forEach((line, i) => {
      for (const r of RULES) {
        r.re.lastIndex = 0;
        let m;
        while ((m = r.re.exec(line))) {
          if (r.name.startsWith('יון') && ALLOW_WORDS.test(m[0].trim())) continue;
          if (r.name === 'מקדם בניסוח') {
            // בקוד: מתעלמים מביטויים מתמטיים/מזהים ומהערות; בודקים רק מחרוזות בעברית
            if (file.endsWith('.ts') && (!/[֐-׿]/.test(line) || isComment(line))) continue;
            if (ALLOW_LINE.some((a) => a.test(m[0]))) continue;
          }
          problems++;
          console.log(`✗ ${file}:${i + 1}  [${r.name}]  "${m[0].trim()}"  ←  ${line.trim().slice(0, 110)}`);
        }
      }
    });
  }
}
console.log(`\nנבדקו ${files} קבצים.`);
if (problems) { console.log(`נמצאו ${problems} בעיות.`); process.exit(1); }
console.log('לא נמצאו מילים אסורות או ניסוחים עם מספרים לפני נוסחה.');
