// Synthesised WebAudio sounds — no audio files, everything is generated.
// A soft pentatonic pluck for UI, thuds and clangs for combat, a little
// fanfare for victory. All guarded so a blocked AudioContext never breaks
// the game (autoplay policies, headless test browsers).

let ctx = null;
let muted = false;

function ensure() {
  if (ctx) return ctx;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  } catch {
    ctx = null;
  }
  return ctx;
}

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function tone(freq, dur, type = 'sine', gain = 0.12, when = 0, slide = 0) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  if (ac.state === 'suspended') ac.resume().catch(() => {});
  const t = ac.currentTime + when;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise(dur, gain = 0.15, freq = 900, when = 0) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t = ac.currentTime + when;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const amp = ac.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t);
}

export const sfx = {
  select() { tone(660, 0.08, 'triangle', 0.07); },
  move() { noise(0.12, 0.05, 500); tone(220, 0.1, 'triangle', 0.05, 0, 60); },
  cancel() { tone(330, 0.09, 'triangle', 0.06, 0, -80); },
  sword() { noise(0.14, 0.16, 2400); tone(180, 0.16, 'square', 0.06, 0, -90); },
  bow() { tone(900, 0.16, 'sine', 0.08, 0, -520); noise(0.08, 0.05, 3200); },
  cannon() { noise(0.4, 0.3, 160); tone(70, 0.42, 'sine', 0.28, 0, -34); },
  hit() { noise(0.16, 0.2, 700); tone(140, 0.18, 'triangle', 0.14, 0, -60); },
  crit() { noise(0.24, 0.28, 1100); tone(880, 0.2, 'square', 0.1); tone(1320, 0.26, 'square', 0.08, 0.06); },
  miss() { noise(0.14, 0.08, 1800); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.22, 'sine', 0.09, i * 0.09)); },
  death() { tone(320, 0.5, 'triangle', 0.14, 0, -230); noise(0.3, 0.1, 400, 0.05); },
  phase() { tone(392, 0.16, 'triangle', 0.1); tone(587, 0.22, 'triangle', 0.1, 0.13); },
  capture() { [440, 554, 659, 880].forEach((f, i) => tone(f, 0.24, 'triangle', 0.1, i * 0.1)); },
  victory() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.34, 'triangle', 0.12, i * 0.16)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.42, 'triangle', 0.12, i * 0.22)); },
};
