// Lapangan Senja — sound: everything is synthesised with WebAudio.
// Whistle, kick thump, crowd swell, click. No audio files, no network.
// All calls are safe before any user gesture: the context is created lazily
// and every function no-ops while muted or unavailable.

export function createAudio() {
  return {
    ctx: null,
    muted: false,
    crowdGain: null,
    crowdSrc: null,
  };
}

function ensureCtx(audio) {
  if (audio.ctx) {
    if (audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {});
    return audio.ctx;
  }
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audio.ctx = new Ctx();
    return audio.ctx;
  } catch {
    return null;
  }
}

/** Short filtered noise burst, the crowd bed under the match. */
function startCrowd(audio, ctx) {
  if (audio.crowdSrc) return;
  const len = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 480;
  filter.Q.value = 0.6;
  const gain = ctx.createGain();
  gain.gain.value = 0.018;
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start();
  audio.crowdSrc = src;
  audio.crowdGain = gain;
}

/** Call once on the first user gesture so later sounds are allowed. */
export function unlockAudio(audio) {
  const ctx = ensureCtx(audio);
  if (!ctx) return;
  startCrowd(audio, ctx);
}

/** Crowd excitement 0..1 raises the bed and adds a cheer swell. */
export function setCrowd(audio, excitement) {
  if (audio.muted || !audio.crowdGain || !audio.ctx) return;
  const target = 0.018 + excitement * 0.05;
  audio.crowdGain.gain.setTargetAtTime(target, audio.ctx.currentTime, 0.4);
}

function tone(audio, freq, seconds, type, volume, when = 0) {
  if (audio.muted) return;
  const ctx = ensureCtx(audio);
  if (!ctx) return;
  const t0 = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(volume, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + seconds + 0.05);
}

function noiseBurst(audio, seconds, volume, filterFreq) {
  if (audio.muted) return;
  const ctx = ensureCtx(audio);
  if (!ctx) return;
  const len = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.value = volume;
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start();
}

/** Boot thump when a pass or shot is struck. */
export function playKick(audio, hard = false) {
  tone(audio, hard ? 110 : 150, 0.09, 'sine', hard ? 0.5 : 0.32);
  noiseBurst(audio, 0.06, hard ? 0.3 : 0.18, 900);
}

/** The referee's whistle: one blast, or two for full time. */
export function playWhistle(audio, blasts = 1) {
  for (let i = 0; i < blasts; i++) {
    tone(audio, 2350, 0.32, 'square', 0.12, i * 0.42);
    tone(audio, 2510, 0.32, 'square', 0.08, i * 0.42);
  }
}

/** Goal roar: crowd swell plus a rising chime. */
export function playGoalCheer(audio) {
  noiseBurst(audio, 1.4, 0.5, 1400);
  tone(audio, 523, 0.5, 'triangle', 0.2);
  tone(audio, 659, 0.5, 'triangle', 0.2, 0.12);
  tone(audio, 784, 0.7, 'triangle', 0.22, 0.24);
}

/** Soft tick for a successful trap / UI click. */
export function playTick(audio) {
  tone(audio, 880, 0.05, 'triangle', 0.12);
}

export function toggleMute(audio) {
  audio.muted = !audio.muted;
  if (audio.crowdGain && audio.ctx) {
    audio.crowdGain.gain.setTargetAtTime(audio.muted ? 0 : 0.018, audio.ctx.currentTime, 0.1);
  }
  return audio.muted;
}
