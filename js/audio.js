// Tiny synthesized sound kit — zero audio files to download.
import { G } from './state.js';

let ctx = null, master = null, noiseBuf = null;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = G.settings.volume;
    // a full lobby firing at once would clip without this
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.18;
    master.connect(comp); comp.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { ctx = null; }
}

export function pauseAudio(on) { if (ctx) (on ? ctx.suspend() : ctx.resume()).catch(() => {}); }
export function setVolume(v) { if (master) master.gain.value = v; }

const SHOT = {
  ar: { f: 1400, dur: 0.16, body: 140, vol: 0.5 },
  smg: { f: 2000, dur: 0.1, body: 180, vol: 0.38 },
  pistol: { f: 1700, dur: 0.14, body: 160, vol: 0.42 },
  shotgun: { f: 700, dur: 0.38, body: 80, vol: 0.75 },
  sniper: { f: 900, dur: 0.6, body: 60, vol: 0.85 },
  pickaxe: { f: 3000, dur: 0.05, body: 400, vol: 0.2 },
};

// pan -1..1, dist metres
export function playShot(type, dist = 0, pan = 0) {
  if (!ctx) return;
  const s = SHOT[type] || SHOT.ar;
  const t = ctx.currentTime;
  const att = Math.max(0, 1 - dist / 260) ** 1.6;
  if (att < 0.01) return;
  const src = ctx.createBufferSource(); src.buffer = noiseBuf;
  const filt = ctx.createBiquadFilter(); filt.type = 'lowpass';
  filt.frequency.setValueAtTime(s.f * (dist > 40 ? 0.5 : 1), t);
  filt.frequency.exponentialRampToValueAtTime(200, t + s.dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(s.vol * att, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + s.dur);
  const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  src.connect(filt); filt.connect(g);
  if (p) { p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(master); } else g.connect(master);
  src.start(t, Math.random() * 0.2, s.dur + 0.05);
  // low thump
  const o = ctx.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(s.body, t); o.frequency.exponentialRampToValueAtTime(40, t + s.dur * 0.6);
  const og = ctx.createGain(); og.gain.setValueAtTime(s.vol * att * 0.8, t); og.gain.exponentialRampToValueAtTime(0.001, t + s.dur * 0.6);
  o.connect(og); og.connect(p || master); o.start(t); o.stop(t + s.dur);
}

function tone(freq, dur, type = 'sine', vol = 0.2, slide = 0) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur);
}

function noiseHit(dur, freq, vol, pan = 0) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource(); src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f); f.connect(g);
  if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(master); } else g.connect(master);
  src.start(t, Math.random() * 0.3, dur + 0.05);
}

export const sfx = {
  hit: () => tone(1800, 0.06, 'square', 0.12),
  head: () => { tone(2600, 0.09, 'square', 0.14); tone(3400, 0.07, 'sine', 0.1); },
  shieldHit: () => tone(1200, 0.08, 'triangle', 0.14, 1.6),
  hurt: () => tone(160, 0.18, 'sawtooth', 0.18, 0.5),
  pickup: () => { tone(660, 0.08, 'triangle', 0.15); setTimeout(() => tone(990, 0.1, 'triangle', 0.15), 60); },
  chest: () => { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.18, 'triangle', 0.14), i * 70)); },
  build: () => tone(300, 0.08, 'square', 0.12, 1.5),
  harvest: () => tone(420 + Math.random() * 80, 0.06, 'square', 0.1, 0.7),
  reload: () => { tone(500, 0.05, 'square', 0.08); setTimeout(() => tone(700, 0.05, 'square', 0.08), 120); },
  elim: () => { tone(880, 0.12, 'triangle', 0.2); setTimeout(() => tone(1320, 0.2, 'triangle', 0.2), 90); },
  click: () => tone(900, 0.03, 'square', 0.06),
  heal: () => tone(520, 0.3, 'sine', 0.12, 1.5),
  storm: () => tone(90, 0.8, 'sawtooth', 0.08, 0.7),
  land: () => { if (!ctx) return; noiseHit(0.12, 400, 0.25); tone(90, 0.15, 'sine', 0.25, 0.5); },
  jump: () => tone(300, 0.1, 'sine', 0.08, 1.8),
  step: () => noiseHit(0.04, 900 + Math.random() * 400, 0.05),
  // someone else's footsteps: louder than your own, panned, gone past 20 m
  stepNear: (k, pan) => noiseHit(0.07, 500 + Math.random() * 250, 0.32 * k * k, pan),
  chestHum: (k, pan) => { noiseHit(0.5, 1800, 0.05 * k, pan); tone(1046 + Math.random() * 40, 0.5, 'sine', 0.035 * k, 1.12); },
  slide: () => { noiseHit(0.55, 900, 0.22); },
  mantle: () => { noiseHit(0.12, 700, 0.2); setTimeout(() => noiseHit(0.1, 500, 0.18), 160); },
  splinter: () => noiseHit(0.18, 1800, 0.2),
  glider: () => { tone(500, 0.25, 'triangle', 0.1, 0.6); noiseHit(0.3, 1500, 0.12); },
  shieldBreak: () => { tone(1800, 0.25, 'triangle', 0.16, 0.4); noiseHit(0.2, 4000, 0.15); },
  llama: () => { [784, 988, 1175, 1568].forEach((f, i) => setTimeout(() => tone(f, 0.2, 'square', 0.08), i * 60)); },
  dropLand: () => { noiseHit(0.4, 300, 0.35); tone(70, 0.4, 'sine', 0.3, 0.6); },
  xp: () => tone(1320, 0.07, 'sine', 0.06, 1.3),
  emote: () => { [523, 659, 784, 659].forEach((f, i) => setTimeout(() => tone(f, 0.12, 'square', 0.05), i * 140)); },
  victory: () => { [523, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.18), i * 120)); },
};
