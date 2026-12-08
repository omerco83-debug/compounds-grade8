/**
 * יצירת קובצי קריינות לסרטונים בקול עברי ממוחשב (Google Cloud Text-to-Speech).
 * הקלט: התסריטים ב-narration/*.txt (שורות עם זמן, למשל "(0:18) זו הנוסחה של מים: H-2-O.").
 * הפלט: public/audio/<id>.mp3. כל משפט נוצר בנפרד ומוצב בדיוק בזמן שכתוב בתסריט,
 * כי האנימציה מתוזמנת לזמנים האלה. משפט ארוך מהזמן שלו מוקרא מעט מהר יותר.
 *
 * הרצה (המפתח נקרא ממשתנה סביבה ולא נשמר בקבצים):
 *   node scripts/tts.mjs [id] [--voice he-IL-Chirp3-HD-Aoede]
 *   node scripts/tts.mjs --list      ← הקולות העבריים הזמינים
 * נשלח לשירות רק טקסט התסריטים. בלי פרטי תלמידים.
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { Mp3Encoder } from '@breezystack/lamejs';

const KEY = process.env.GOOGLE_TTS_KEY;
const args = process.argv.slice(2);
const vi = args.indexOf('--voice');
const VOICE = vi >= 0 ? args[vi + 1] : 'he-IL-Chirp3-HD-Aoede';
const only = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--voice');
if (!KEY) { console.error('חסר מפתח: הגדר GOOGLE_TTS_KEY.'); process.exit(1); }
const HZ = 24000;
const LEAD = 0.25;   // שקט קצר לפני כל משפט, ביחס לזמן בתסריט
const GAP = 0.3;     // מרווח מינימלי בין משפטים

if (args.includes('--list')) {
  const j = await (await fetch('https://texttospeech.googleapis.com/v1/voices?languageCode=he-IL', { headers: { 'x-goog-api-key': KEY } })).json();
  for (const v of j.voices ?? []) console.log(v.name, v.ssmlGender);
  process.exit(0);
}

/**
 * הגייה: בתסריטים נוסחאות וסמלים מאויתים אות אחר אות ("H-2-O", "C-a", "N-a-C-l").
 * כל אות לטינית נקראת בשמה ("סִי", "אֵיי"), וכל ספרה במילה.
 */
const LETTER = {
  a: 'אֵיי', b: 'בִּי', c: 'סִי', d: 'דִּי', e: 'אִי', f: 'אֶף', g: "ג'ִי", h: "אֵייץ'", i: 'אַיי', k: 'קֵיי', l: 'אֶל',
  m: 'אֶם', n: 'אֶן', o: 'אוֹ', p: 'פִּי', s: 'אֶס', u: 'יוּ', z: 'זֶד',
};
const DIGITS = { 1: 'אַחַת', 2: 'שְׁתַּיִם', 3: 'שָׁלוֹשׁ', 4: 'אַרְבַּע', 5: 'חָמֵשׁ', 6: 'שֵׁשׁ' };
const say = (t) => DIGITS[t] ?? t.split('').map((ch) => LETTER[ch.toLowerCase()] ?? ch).join(' ');
export function speakable(line) {
  return line
    .replace(/(?<![A-Za-z])[A-Za-z\d](?:-[A-Za-z\d])+(?![A-Za-z])/g, (m) => m.split('-').map(say).join(' '))
    // סמל או אות שעומדים לבד ("אחרי O", "עם o קטנה", "ולכן K")
    .replace(/(?<![A-Za-z])([A-Za-z]{1,2})(?![A-Za-z])/g, (m) => say(m));
}

function parse(file) {
  const out = [];
  for (const raw of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = raw.match(/^\((\d+):(\d{2})\)\s*(.+)$/);
    if (m) out.push({ t: Number(m[1]) * 60 + Number(m[2]), text: speakable(m[3].trim()) });
  }
  return out;
}

/** משפט אחד כ-PCM ‏16 ביט מונו, בלי השקט שבקצוות */
async function speak(text, rate = 1) {
  for (let tries = 0; tries < 4; tries++) {
    const r = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', {
      method: 'POST',
      headers: { 'x-goog-api-key': KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: { text }, voice: { languageCode: 'he-IL', name: VOICE }, audioConfig: { audioEncoding: 'LINEAR16', sampleRateHertz: HZ, speakingRate: rate } }),
    });
    if (r.ok) {
      const buf = Buffer.from((await r.json()).audioContent, 'base64');
      const pcm = new Int16Array(buf.buffer.slice(buf.byteOffset + 44, buf.byteOffset + buf.length - ((buf.length - 44) % 2)));
      return trim(pcm);
    }
    if (r.status === 429 || r.status >= 500) { await new Promise((x) => setTimeout(x, 1500 * (tries + 1))); continue; }
    throw new Error(`Google ${r.status}: ${(await r.text()).slice(0, 300)}`);
  }
  throw new Error('השירות לא זמין כרגע');
}

function trim(pcm, thr = 300) {
  let a = 0, b = pcm.length - 1;
  while (a < b && Math.abs(pcm[a]) < thr) a++;
  while (b > a && Math.abs(pcm[b]) < thr) b--;
  return pcm.subarray(Math.max(0, a - HZ * 0.03), Math.min(pcm.length, b + HZ * 0.08));
}

function mp3(pcm) {
  const enc = new Mp3Encoder(1, HZ, 64);
  const parts = [];
  for (let i = 0; i < pcm.length; i += 1152) { const d = enc.encodeBuffer(pcm.subarray(i, i + 1152)); if (d.length) parts.push(Buffer.from(d)); }
  const end = enc.flush(); if (end.length) parts.push(Buffer.from(end));
  return Buffer.concat(parts);
}

async function build(id) {
  const lines = parse(`narration/${id}.txt`);
  const def = JSON.parse(readFileSync(`content/videos/${id}.json`, 'utf8'));
  const out = new Int16Array(Math.ceil(def.duration * HZ));
  let maxRate = 1;
  let prevEnd = 0;
  for (let i = 0; i < lines.length; i++) {
    // משפט שהקודם לו התארך מתחיל מעט אחר כך, ולא נחתך
    const start = Math.max(lines[i].t + (lines[i].t === 0 ? 0.5 : LEAD), prevEnd + GAP);
    if (start - lines[i].t > 1.5) console.log(`  שימו לב: המשפט ב-${lines[i].t} שניות מתחיל באיחור של ${(start - lines[i].t).toFixed(1)} שניות`);
    const slot = Math.max(1, (lines[i + 1]?.t ?? def.duration) + LEAD - start - GAP);
    let pcm = await speak(lines[i].text);
    let len = pcm.length / HZ;
    if (len > slot) {
      const rate = Math.min(1.35, (len / slot) * 1.03);
      pcm = await speak(lines[i].text, rate);
      len = pcm.length / HZ;
      maxRate = Math.max(maxRate, rate);
      if (len > slot) console.log(`  שימו לב: המשפט ב-${lines[i].t} שניות ארוך מהזמן שלו (${len.toFixed(1)} מתוך ${slot.toFixed(1)} שניות)`);
    }
    const at = Math.round(start * HZ);
    out.set(pcm.subarray(0, Math.max(0, out.length - at)), at);
    prevEnd = start + len;
    if (prevEnd > def.duration) console.log(`  שימו לב: הקריינות חורגת מסוף הסרטון ב-${(prevEnd - def.duration).toFixed(1)} שניות`);
  }
  mkdirSync('public/audio', { recursive: true });
  writeFileSync(`public/audio/${id}.mp3`, mp3(out));
  console.log(`✓ ${id}: ${def.duration} שניות, ${lines.length} משפטים, קול ${VOICE}${maxRate > 1 ? `, האצה מרבית פי ${maxRate.toFixed(2)}` : ''}`);
}

const ids = readdirSync('narration').filter((f) => f.endsWith('.txt')).map((f) => f.replace(/\.txt$/, '')).filter((id) => !only || id === only);
for (const id of ids) await build(id);
