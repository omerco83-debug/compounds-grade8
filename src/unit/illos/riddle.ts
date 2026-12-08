/**
 * איור החידה בפתיחה: שלושה חלונות, מימין לשמאל.
 * גז א: גפרור בוער מתקרב, "פופ". גז ב: קיסם לוחש נדלק מחדש. הנוזל: נשפך על אש ומכבה אותה.
 * בלי לחשוף את שמות החומרים.
 */
import gsap from 'gsap';

const W = 960, H = 330;

function tube(x: number, label: string) {
  return `<g transform="translate(${x} 0)">
    <rect x="-30" y="96" width="60" height="170" rx="6" fill="rgba(233,241,248,.55)" stroke="#55697F" stroke-width="2.5"/>
    <path d="M-30 236 Q-30 268 0 268 Q30 268 30 236" fill="rgba(233,241,248,.55)" stroke="#55697F" stroke-width="2.5"/>
    <rect x="-34" y="90" width="68" height="10" rx="4" fill="#9AA6B5"/>
    <path d="M-20 112 L-20 240" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".8"/>
    <text x="0" y="306" text-anchor="middle" font-family="Rubik, Arial" font-size="22" font-weight="600" fill="#142032">${label}</text>
  </g>`;
}

function flame(cls: string, s = 1) {
  return `<g class="${cls}"><path d="M0 0 C ${-10 * s} ${-10 * s}, ${-8 * s} ${-26 * s}, 0 ${-38 * s} C ${8 * s} ${-26 * s}, ${10 * s} ${-10 * s}, 0 0 Z" fill="#F7A531"/>
    <path d="M0 0 C ${-5 * s} ${-6 * s}, ${-4 * s} ${-15 * s}, 0 ${-22 * s} C ${4 * s} ${-15 * s}, ${5 * s} ${-6 * s}, 0 0 Z" fill="#FFE27A"/></g>`;
}

export function mountRiddle(host: HTMLElement): () => void {
  host.classList.add('riddle');
  host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="גז א בוער, גז ב עוזר לבעירה, והנוזל שנוצר מכבה אש">
    <defs>
      <radialGradient id="rd-pop"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".4" stop-color="#FFE27A"/><stop offset="1" stop-color="#FFB547" stop-opacity="0"/></radialGradient>
      <linearGradient id="rd-water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#BFE0F5"/><stop offset="1" stop-color="#7DB8E0"/></linearGradient>
    </defs>
    <rect width="${W}" height="${H}" rx="18" fill="#F6F8FB"/>
    ${[0, 1, 2].map((i) => `<rect x="${16 + i * 312}" y="16" width="304" height="${H - 32}" rx="14" fill="#FFFFFF" stroke="#DCE3EC"/>`).join('')}

    <!-- גז א (ימין) -->
    <g class="pA">${tube(792, 'גז א: בוער')}
      <g transform="translate(700 70)"><g class="matchA"><g transform="rotate(35)">
        <rect x="-3" y="0" width="6" height="70" rx="2" fill="#D9B27A"/><circle cx="0" cy="0" r="6" fill="#B23A2B"/>
        <g transform="translate(0 -4)">${flame('mf', 0.6)}</g>
      </g></g></g>
      <g class="popA" opacity="0"><circle cx="792" cy="88" r="44" fill="url(#rd-pop)"/>
        <text x="860" y="70" font-family="Rubik, Arial" font-size="26" font-weight="700" fill="#D9822B" text-anchor="middle">פופ!</text></g>
    </g>

    <!-- גז ב (אמצע) -->
    <g class="pB">${tube(480, 'גז ב: עוזר לבעירה')}
      <g class="splintB" transform="translate(480 -40)">
        <rect x="-3.5" y="0" width="7" height="140" rx="2" fill="#C99A5B"/>
        <circle class="ember" cx="0" cy="140" r="6" fill="#E2552C"/>
        <g class="sflame" opacity="0" transform="translate(0 146) scale(1 -1)">${flame('sf', 0.7)}</g>
      </g>
    </g>

    <!-- הנוזל (שמאל) -->
    <g class="pC">
      <path d="M100 262 L230 262 L218 276 L112 276 Z" fill="#7C8796"/>
      <g class="fire" transform="translate(165 262)">${flame('f1', 1.4)}<g transform="translate(-26 0)">${flame('f2', 1)}</g><g transform="translate(26 0)">${flame('f3', 1.1)}</g></g>
      <g class="steam" opacity="0">${[0, 1, 2].map((i) => `<circle cx="${140 + i * 25}" cy="${230 - i * 8}" r="${12 + i * 3}" fill="#E6ECF2"/>`).join('')}</g>
      <g class="beaker" transform="translate(250 70) rotate(0)">
        <path d="M-30 0 L-26 80 Q-26 88 -18 88 L18 88 Q26 88 26 80 L30 0" fill="rgba(233,241,248,.6)" stroke="#55697F" stroke-width="2.5"/>
        <rect class="liq" x="-25" y="30" width="50" height="54" rx="4" fill="url(#rd-water)"/>
      </g>
      <path class="stream" d="M222 92 Q200 160 172 240" stroke="#7DB8E0" stroke-width="7" fill="none" stroke-linecap="round" opacity="0"/>
      <text x="168" y="306" text-anchor="middle" font-family="Rubik, Arial" font-size="22" font-weight="600" fill="#142032">הנוזל: מכבה אש</text>
    </g>
  </svg>`;
  const q = (s: string) => host.querySelector(s)!;
  const flicker = gsap.to(host.querySelectorAll('.mf, .sf, .f1, .f2, .f3'), { scaleY: 1.12, scaleX: 0.92, transformOrigin: '50% 100%', duration: 0.14, repeat: -1, yoyo: true, ease: 'sine.inOut' });
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tl = gsap.timeline({ repeat: reduce ? 0 : -1, repeatDelay: 1.2 });
  tl.set(q('.matchA'), { x: 0, y: 0 })
    .to(q('.matchA'), { x: 70, y: 18, duration: 1.2, ease: 'power2.inOut' }, 0.3)
    .to(q('.popA'), { opacity: 1, duration: 0.08 }, 1.55)
    .fromTo(q('.popA circle'), { scale: 0.3, transformOrigin: '50% 50%' }, { scale: 1.2, duration: 0.35, ease: 'power2.out' }, 1.55)
    .to(q('.popA'), { opacity: 0, duration: 0.6 }, 2.4)
    .to(q('.matchA'), { x: 0, y: 0, duration: 0.8 }, 2.6)
    // גז ב: קיסם לוחש נכנס ונדלק
    .set(q('.sflame'), { opacity: 0 }, 0)
    .to(q('.splintB'), { y: 120, duration: 1.2, ease: 'power2.inOut' }, 1.2)
    .to(q('.ember'), { attr: { r: 7.5 }, duration: 0.3, repeat: 1, yoyo: true }, 2.3)
    .to(q('.sflame'), { opacity: 1, duration: 0.3 }, 2.9)
    .to(q('.splintB'), { y: 0, duration: 1, ease: 'power2.inOut' }, 4.4)
    .to(q('.sflame'), { opacity: 0, duration: 0.4 }, 5.6)
    // הנוזל: נשפך על האש
    .set(q('.fire'), { opacity: 1, scale: 1, transformOrigin: '50% 100%' }, 0)
    .set(q('.liq'), { attr: { y: 30, height: 54 } }, 0)
    .to(q('.beaker'), { rotation: -55, svgOrigin: '250 70', duration: 0.9, ease: 'power2.inOut' }, 2.6)
    .to(q('.stream'), { opacity: 1, duration: 0.2 }, 3.4)
    .to(q('.liq'), { attr: { y: 70, height: 14 }, duration: 1.4 }, 3.4)
    .to(q('.fire'), { scale: 0.05, opacity: 0, duration: 1.2 }, 3.8)
    .to(q('.steam'), { opacity: 0.9, y: -20, duration: 1.2 }, 4.2)
    .to(q('.stream'), { opacity: 0, duration: 0.3 }, 4.9)
    .to(q('.steam'), { opacity: 0, y: -40, duration: 0.8 }, 5.6)
    .to(q('.beaker'), { rotation: 0, svgOrigin: '250 70', duration: 0.8 }, 5.4)
    .set(q('.steam'), { y: 0 }, 6.5);
  if (reduce) tl.progress(0.62).pause();
  return () => { tl.kill(); flicker.kill(); };
}
