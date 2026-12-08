/** צלילים קצרים שמסונתזים בדפדפן (בלי קבצים) */
let ctx: AudioContext | null = null;
let muted = false;
export const setMuted = (m: boolean) => { muted = m; };

function ac() {
  if (muted) return null;
  try { ctx ??= new AudioContext(); } catch { return null; }
  return ctx;
}

/** "פופ" של מימן: פרץ רעש קצר עם דעיכה מהירה */
export function pop() {
  const a = ac(); if (!a) return;
  const len = a.sampleRate * 0.25;
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 6);
  const src = a.createBufferSource(); src.buffer = buf;
  const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400;
  const g = a.createGain(); g.gain.value = 0.9;
  src.connect(f).connect(g).connect(a.destination);
  src.start();
}

/** רחש של להבה שמתלקחת */
export function whoosh() {
  const a = ac(); if (!a) return;
  const len = a.sampleRate * 0.6;
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((Math.PI * i) / len) * 0.5;
  const src = a.createBufferSource(); src.buffer = buf;
  const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 600;
  src.connect(f).connect(a.destination);
  src.start();
}
