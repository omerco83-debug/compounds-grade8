/**
 * איורי ציוד מעבדה מקוריים (SVG) בסגנון "מציאותי-מסוגנן".
 * כל פונקציה מחזירה <g> שהמקור שלו הוא נקודת עיגון (בדרך כלל אמצע התחתית או אמצע הפתח).
 */

/** הגדרות משותפות: מעברי צבע, דוגמאות חומרים ומסננים. יש לשבץ פעם אחת בכל SVG. */
export function labDefs(): string {
  return `<defs>
  <linearGradient id="lg-glass" x1="0" x2="1">
    <stop offset="0" stop-color="#D9E6F2" stop-opacity=".55"/>
    <stop offset=".18" stop-color="#FFFFFF" stop-opacity=".75"/>
    <stop offset=".35" stop-color="#E8F0F8" stop-opacity=".25"/>
    <stop offset=".85" stop-color="#D3E1EE" stop-opacity=".25"/>
    <stop offset="1" stop-color="#B8CBDD" stop-opacity=".6"/>
  </linearGradient>
  <linearGradient id="lg-metal" x1="0" x2="1">
    <stop offset="0" stop-color="#6E7884"/><stop offset=".3" stop-color="#D5DBE2"/>
    <stop offset=".55" stop-color="#9AA4AF"/><stop offset="1" stop-color="#5D6772"/>
  </linearGradient>
  <linearGradient id="lg-metal-dark" x1="0" x2="1">
    <stop offset="0" stop-color="#3A4148"/><stop offset=".35" stop-color="#7C8690"/><stop offset="1" stop-color="#2E343A"/>
  </linearGradient>
  <linearGradient id="lg-water" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#BFE0F5" stop-opacity=".75"/><stop offset="1" stop-color="#8FC3E8" stop-opacity=".8"/>
  </linearGradient>
  <linearGradient id="lg-magnet" x1="0" x2="1">
    <stop offset="0" stop-color="#9E1F1B"/><stop offset=".35" stop-color="#E2483F"/><stop offset="1" stop-color="#8A1A16"/>
  </linearGradient>
  <linearGradient id="lg-wood" x1="0" x2="1">
    <stop offset="0" stop-color="#C79A5B"/><stop offset=".5" stop-color="#E4C08A"/><stop offset="1" stop-color="#B78846"/>
  </linearGradient>
  <linearGradient id="lg-bench" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#D7DEE6"/><stop offset="1" stop-color="#C2CBD5"/>
  </linearGradient>
  <radialGradient id="rg-flame-outer" cx="50%" cy="80%" r="70%">
    <stop offset="0" stop-color="#9DB8FF" stop-opacity=".95"/><stop offset=".55" stop-color="#5B7CF0" stop-opacity=".55"/><stop offset="1" stop-color="#3A5BD8" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="rg-flame-inner" cx="50%" cy="85%" r="65%">
    <stop offset="0" stop-color="#E9F3FF"/><stop offset=".6" stop-color="#8FD0FF" stop-opacity=".9"/><stop offset="1" stop-color="#6AA8FF" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="rg-fire" cx="50%" cy="85%" r="70%">
    <stop offset="0" stop-color="#FFF6C8"/><stop offset=".35" stop-color="#FFC23A"/><stop offset=".75" stop-color="#F06A1F" stop-opacity=".85"/><stop offset="1" stop-color="#D9381A" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="rg-glow" cx="50%" cy="50%" r="50%">
    <stop offset="0" stop-color="#FFE08A" stop-opacity=".95"/><stop offset=".45" stop-color="#FF8A2A" stop-opacity=".7"/><stop offset="1" stop-color="#E0401A" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="rg-white-flash" cx="50%" cy="50%" r="50%">
    <stop offset="0" stop-color="#FFFFFF"/><stop offset=".3" stop-color="#FFFFFF" stop-opacity=".95"/><stop offset=".7" stop-color="#E8F0FF" stop-opacity=".4"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="rg-ember" cx="50%" cy="50%" r="50%">
    <stop offset="0" stop-color="#FFF1B0"/><stop offset=".4" stop-color="#FF7A1A"/><stop offset="1" stop-color="#B8250F" stop-opacity="0"/>
  </radialGradient>

  <!-- דוגמאות חומרים -->
  <pattern id="pat-iron" width="14" height="10" patternUnits="userSpaceOnUse">
    <rect width="14" height="10" fill="#5F666D"/>
    <path d="M1 2l3 1M7 1l2 2M10 6l3-1M3 7l2 2M6 5l2-1" stroke="#A8B0B8" stroke-width="1.1" stroke-linecap="round"/>
    <path d="M2 5l2-1M9 8l2 1M12 2l1 2" stroke="#3E444A" stroke-width="1" stroke-linecap="round"/>
  </pattern>
  <pattern id="pat-sulfur" width="10" height="10" patternUnits="userSpaceOnUse">
    <rect width="10" height="10" fill="#E5C224"/>
    <circle cx="2" cy="3" r="1.2" fill="#F7E27A"/><circle cx="7" cy="2" r=".9" fill="#C9A512"/>
    <circle cx="5" cy="7" r="1.3" fill="#F3D850"/><circle cx="9" cy="8" r=".8" fill="#B99A10"/>
  </pattern>
  <pattern id="pat-mix" width="14" height="12" patternUnits="userSpaceOnUse">
    <rect width="14" height="12" fill="#B7A653"/>
    <circle cx="2" cy="2" r="1.3" fill="#EED34A"/><circle cx="9" cy="3" r="1.2" fill="#F2DA5E"/>
    <circle cx="5" cy="9" r="1.3" fill="#E9C930"/><circle cx="12" cy="10" r="1.1" fill="#F0D650"/>
    <path d="M5 4l3 1M11 6l2 2M1 7l2 1M8 10l2-1" stroke="#4E555C" stroke-width="1.2" stroke-linecap="round"/>
    <path d="M3 5l1 1M12 1l1 1" stroke="#9BA3AB" stroke-width="1" stroke-linecap="round"/>
  </pattern>
  <pattern id="pat-fes" width="12" height="12" patternUnits="userSpaceOnUse">
    <rect width="12" height="12" fill="#2A2B2E"/>
    <path d="M1 3l3-1 1 2-3 1z" fill="#45474C"/><path d="M7 7l3-1 1 3-3 1z" fill="#3B3D41"/>
    <circle cx="9" cy="2" r=".8" fill="#6C6F76"/><circle cx="3" cy="9" r=".7" fill="#5E6168"/>
  </pattern>
  <pattern id="pat-sugar" width="10" height="10" patternUnits="userSpaceOnUse">
    <rect width="10" height="10" fill="#F3F1EC"/>
    <rect x="1" y="1" width="3" height="3" fill="#FFFFFF" stroke="#DCD8CF" stroke-width=".5"/>
    <rect x="6" y="5" width="3" height="3" fill="#FFFFFF" stroke="#D6D2C8" stroke-width=".5"/>
  </pattern>
  <pattern id="pat-carbon" width="10" height="10" patternUnits="userSpaceOnUse">
    <rect width="10" height="10" fill="#1E1B19"/>
    <circle cx="3" cy="3" r="1.5" fill="#2E2925"/><circle cx="7" cy="7" r="1.8" fill="#2A2522"/><circle cx="8" cy="2" r=".6" fill="#4A433E"/>
  </pattern>
  <pattern id="pat-mgo" width="10" height="10" patternUnits="userSpaceOnUse">
    <rect width="10" height="10" fill="#F1F1ED"/>
    <circle cx="2" cy="3" r="1" fill="#DEDED8"/><circle cx="7" cy="6" r="1.2" fill="#E6E6E0"/><circle cx="5" cy="9" r=".6" fill="#CFCFC8"/>
  </pattern>

  <filter id="f-soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2"/></filter>
  <filter id="f-blur6" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter>
  <filter id="f-shadow" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#1C2738" flood-opacity=".18"/></filter>
</defs>`;
}

const STROKE = '#55697F';

/** מבחנה. עיגון: אמצע הפתח. contentHeight = גובה התוכן מהתחתית */
export function testTube(id: string, opts: { h?: number; w?: number; fill?: string; level?: number } = {}): string {
  const h = opts.h ?? 190, w = opts.w ?? 40, r = w / 2;
  const inner = `M${-r + 3} 4 L${-r + 3} ${h - r} A${r - 3} ${r - 3} 0 0 0 ${r - 3} ${h - r} L${r - 3} 4 Z`;
  const outer = `M${-r} 0 L${-r} ${h - r} A${r} ${r} 0 0 0 ${r} ${h - r} L${r} 0`;
  const level = opts.level ?? 0;
  return `<g class="test-tube" data-id="${id}">
    <clipPath id="clip-${id}"><path d="${inner}"/></clipPath>
    <path d="${outer} Z" fill="#F4F8FC" fill-opacity=".35"/>
    <g clip-path="url(#clip-${id})">
      <rect class="tube-content" x="${-r}" y="${h - level}" width="${w}" height="${level + 2}" fill="${opts.fill ?? 'none'}"/>
      <g class="tube-extra"></g>
    </g>
    <path d="${outer}" fill="url(#lg-glass)" stroke="${STROKE}" stroke-width="1.8"/>
    <path d="M${-r + 7} 12 L${-r + 7} ${h - r - 6}" stroke="#FFFFFF" stroke-opacity=".85" stroke-width="3" stroke-linecap="round"/>
    <ellipse cx="0" cy="0" rx="${r + 2}" ry="4" fill="none" stroke="${STROKE}" stroke-width="1.8"/>
  </g>`;
}

/** מבער בונזן. עיגון: אמצע הבסיס. הלהבה בקבוצה .flame (מוסתרת כש-on=false) */
export function bunsenBurner(on = false): string {
  return `<g class="bunsen">
    <ellipse cx="0" cy="-2" rx="52" ry="7" fill="#1C2738" opacity=".15"/>
    <path d="M-46 0 L-38 -16 L38 -16 L46 0 Z" fill="url(#lg-metal-dark)" stroke="#2A3138" stroke-width="1.5"/>
    <rect x="-11" y="-112" width="22" height="98" rx="3" fill="url(#lg-metal)" stroke="#4D5761" stroke-width="1.5"/>
    <rect x="-14" y="-54" width="28" height="14" rx="3" fill="url(#lg-metal-dark)" stroke="#2A3138" stroke-width="1.2"/>
    <circle cx="0" cy="-47" r="3.2" fill="#1C2228"/>
    <path d="M38 -9 h34 a6 6 0 0 1 6 6 v4" fill="none" stroke="#C0392B" stroke-width="7" stroke-linecap="round"/>
    <rect x="-13" y="-116" width="26" height="7" rx="2" fill="url(#lg-metal-dark)"/>
    <g class="flame" style="display:${on ? 'inline' : 'none'}">
      <path class="flame-outer" d="M0 -230 C 16 -190 22 -150 14 -124 C 9 -114 -9 -114 -14 -124 C -22 -150 -16 -190 0 -230 Z" fill="url(#rg-flame-outer)"/>
      <path class="flame-inner" d="M0 -168 C 8 -150 10 -134 7 -122 C 4 -116 -4 -116 -7 -122 C -10 -134 -8 -150 0 -168 Z" fill="url(#rg-flame-inner)"/>
    </g>
  </g>`;
}

/** מגנט פרסה. עיגון: אמצע התחתית של הקטבים */
export function horseshoeMagnet(): string {
  return `<g class="magnet" filter="url(#f-shadow)">
    <path d="M-46 0 L-46 -70 A46 46 0 0 1 46 -70 L46 0 L20 0 L20 -70 A20 20 0 0 0 -20 -70 L-20 0 Z" fill="url(#lg-magnet)" stroke="#6E1411" stroke-width="1.5"/>
    <rect x="-46" y="-18" width="26" height="18" fill="url(#lg-metal)" stroke="#4D5761" stroke-width="1.2"/>
    <rect x="20" y="-18" width="26" height="18" fill="url(#lg-metal)" stroke="#4D5761" stroke-width="1.2"/>
    <path d="M-38 -60 A38 38 0 0 1 -8 -108" stroke="#FFB3AE" stroke-opacity=".6" stroke-width="4" fill="none" stroke-linecap="round"/>
  </g>`;
}

/** מאזניים דיגיטליים. עיגון: אמצע התחתית. התצוגה ב-.scale-reading */
export function digitalBalance(reading = '0.0'): string {
  return `<g class="balance">
    <ellipse cx="0" cy="0" rx="92" ry="7" fill="#1C2738" opacity=".14"/>
    <path d="M-88 0 L-80 -46 L80 -46 L88 0 Z" fill="#E7EBF0" stroke="#8C99A8" stroke-width="1.5"/>
    <path d="M-80 -46 L80 -46 L78 -40 L-78 -40 Z" fill="#F7F9FB"/>
    <rect x="-46" y="-34" width="92" height="26" rx="4" fill="#1F2A24" stroke="#56606B"/>
    <text class="scale-reading" x="38" y="-15" text-anchor="end" font-family="'Courier New', monospace" font-size="17" font-weight="700" fill="#8CF5A8" direction="ltr">${reading}</text>
    <text x="42" y="-14" font-size="11" fill="#8CF5A8" font-family="Arial" direction="ltr">g</text>
    <rect x="-62" y="-54" width="124" height="8" rx="2" fill="url(#lg-metal)" stroke="#6E7884"/>
    <rect x="-5" y="-58" width="10" height="5" fill="#8C99A8"/>
  </g>`;
}

/** זכוכית שעון / צלוחית. עיגון: אמצע. התוכן בקבוצה .dish-content */
export function watchGlass(id: string): string {
  return `<g class="dish" data-id="${id}">
    <ellipse cx="0" cy="10" rx="84" ry="10" fill="#1C2738" opacity=".1"/>
    <clipPath id="clip-${id}"><path d="M-76 -4 Q0 34 76 -4 Z"/></clipPath>
    <g class="dish-content" clip-path="url(#clip-${id})"></g>
    <path d="M-80 -6 Q0 40 80 -6" fill="url(#lg-glass)" stroke="${STROKE}" stroke-width="1.8"/>
    <path d="M-60 4 Q-30 16 -6 18" stroke="#fff" stroke-width="2.5" stroke-linecap="round" fill="none" opacity=".8"/>
  </g>`;
}

/** מתקן החזקה (סטטיב) עם תפסנית. עיגון: אמצע הבסיס. הזרוע בגובה armY */
export function clampStand(armY = -260, armLen = 120): string {
  return `<g class="stand">
    <rect x="-70" y="-10" width="140" height="10" rx="3" fill="url(#lg-metal-dark)"/>
    <rect x="-50" y="${armY - 40}" width="8" height="${-armY + 32}" fill="url(#lg-metal)" stroke="#5D6772" stroke-width=".8"/>
    <rect x="-56" y="${armY - 8}" width="18" height="16" rx="3" fill="url(#lg-metal-dark)"/>
    <rect x="-42" y="${armY - 3}" width="${armLen}" height="6" fill="url(#lg-metal)" stroke="#5D6772" stroke-width=".6"/>
  </g>`;
}

/** קיסם עץ. lit: 'none' | 'flame' | 'ember'. עיגון: הקצה הבוער */
export function splint(lit: 'none' | 'flame' | 'ember' = 'none'): string {
  return `<g class="splint">
    <rect x="0" y="-3" width="150" height="6" rx="2" fill="url(#lg-wood)" stroke="#8A6330" stroke-width=".8"/>
    <rect x="-2" y="-3.5" width="10" height="7" rx="2" fill="#2A211A"/>
    <g class="splint-ember" style="display:${lit === 'ember' ? 'inline' : 'none'}">
      <circle cx="0" cy="0" r="9" fill="url(#rg-ember)"/>
      <circle cx="0" cy="0" r="3" fill="#FFD27A"/>
    </g>
    <g class="splint-flame" style="display:${lit === 'flame' ? 'inline' : 'none'}">
      <path d="M-2 0 C -10 -8 -24 -9 -44 0 C -24 9 -10 8 -2 0 Z" fill="url(#rg-fire)"/>
    </g>
  </g>`;
}

/** מוליך חשמלי / סוללה. עיגון: אמצע התחתית */
export function battery(): string {
  return `<g class="battery" filter="url(#f-shadow)">
    <rect x="-46" y="-96" width="92" height="96" rx="8" fill="#2C3440" stroke="#1A2029" stroke-width="1.5"/>
    <rect x="-46" y="-96" width="92" height="28" rx="8" fill="#E0912F"/>
    <rect x="-46" y="-76" width="92" height="8" fill="#E0912F"/>
    <rect x="-30" y="-108" width="16" height="12" rx="2" fill="url(#lg-metal)"/>
    <rect x="14" y="-108" width="16" height="12" rx="2" fill="url(#lg-metal)"/>
    <text x="-22" y="-112" text-anchor="middle" font-size="16" font-weight="700" fill="#C0442A" font-family="Arial">+</text>
    <text x="22" y="-112" text-anchor="middle" font-size="18" font-weight="700" fill="#1C2738" font-family="Arial">−</text>
    <text x="0" y="-34" text-anchor="middle" font-size="18" font-weight="700" fill="#FFFFFF" font-family="Arial" direction="ltr">12 V</text>
  </g>`;
}

/** גלריית ציוד לעמוד מערכת העיצוב */
export function equipmentGallery(): string {
  const item = (label: string, w: number, h: number, body: string) =>
    `<figure><svg width="${w}" height="${h}" viewBox="${-w / 2} ${-h + 10} ${w} ${h}">${labDefs()}${body}</svg><figcaption>${label}</figcaption></figure>`;
  return [
    item('מבחנה עם ברזל', 70, 230, `<g transform="translate(0 -200)">${testTube('g1', { fill: 'url(#pat-iron)', level: 50 })}</g>`),
    item('מבחנה עם גופרית', 70, 230, `<g transform="translate(0 -200)">${testTube('g2', { fill: 'url(#pat-sulfur)', level: 50 })}</g>`),
    item('ברזל גופרי', 70, 230, `<g transform="translate(0 -200)">${testTube('g3', { fill: 'url(#pat-fes)', level: 44 })}</g>`),
    item('מבער בונזן', 130, 250, bunsenBurner(true)),
    item('מגנט', 120, 140, `<g transform="translate(0 -8)">${horseshoeMagnet()}</g>`),
    item('מאזניים', 200, 90, digitalBalance('5.6')),
    item('סוללה', 120, 140, battery()),
    item('קיסם לוחש', 190, 60, `<g transform="translate(-70 -24)">${splint('ember')}</g>`),
  ].join('');
}
