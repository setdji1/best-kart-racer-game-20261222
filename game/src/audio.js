// Tiny synthesized sound: engine hum, countdown beeps, item chimes,
// boost whoosh and a finish fanfare. No audio files, no network.
let ctx = null;
let engine = null;
let muted = false;

export function initAudio() {
  if (ctx) { ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = 55;
    gain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    osc.connect(filter).connect(gain).connect(ctx.destination);
    osc.start();
    engine = { osc, gain, filter };
  } catch { ctx = null; }
}

export function setEngine(speedRatio, boosting) {
  if (!ctx || !engine) return;
  const t = ctx.currentTime;
  engine.osc.frequency.setTargetAtTime(52 + speedRatio * 150 + (boosting ? 40 : 0), t, 0.08);
  engine.gain.gain.setTargetAtTime(muted ? 0 : 0.018 + speedRatio * 0.03, t, 0.1);
  engine.filter.frequency.setTargetAtTime(380 + speedRatio * 900, t, 0.1);
}

function tone(freq, dur, type = 'sine', vol = 0.12, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const sfx = {
  count: (go) => tone(go ? 880 : 440, go ? 0.45 : 0.16, 'square', 0.1),
  pickup: () => { tone(660, 0.1, 'sine', 0.12); tone(990, 0.14, 'sine', 0.12, null, 0.08); },
  use: () => tone(520, 0.22, 'triangle', 0.14, 1040),
  boost: () => tone(220, 0.5, 'sawtooth', 0.08, 880),
  hit: () => tone(300, 0.4, 'square', 0.12, 70),
  bump: () => tone(140, 0.12, 'square', 0.1, 90),
  lap: () => { tone(784, 0.12, 'triangle', 0.13); tone(1047, 0.2, 'triangle', 0.13, null, 0.11); },
  fanfare: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.28, 'triangle', 0.14, null, i * 0.14)),
};

export function toggleMute() {
  muted = !muted;
  if (engine) engine.gain.gain.value = 0;
  return muted;
}
export const isMuted = () => muted;
