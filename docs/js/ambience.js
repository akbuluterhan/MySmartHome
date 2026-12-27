// Hava animasyonlarının sesleri. Dosya yok: hepsi Web Audio ile o anda üretilir.
import { LIGHTNING_S } from './face/scenes.js';
import { wav } from './voice.js';

const SCENE_S = 40; // Sesler baştan bu süre için sıraya konur; sahne daha kısa sürer.
const LEVEL = { idle: 1, talk: 0.3, think: 0.5, listen: 0 }; // Mikrofon dinlerken sus.
const between = (a, b) => a + Math.random() * (b - a);

const noises = new WeakMap();
function noiseBuffer(ctx, brown) {
  if (!noises.has(ctx)) noises.set(ctx, {});
  const cache = noises.get(ctx);
  const key = brown ? 'brown' : 'white';
  if (!cache[key]) {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let low = 0;
    for (let i = 0; i < data.length; i += 1) {
      const white = Math.random() * 2 - 1;
      low = (low + 0.02 * white) / 1.02;
      data[i] = brown ? low * 3.5 : white;
    }
    // Döngünün başı ile sonu birleşsin, "tık" sesi çıkmasın.
    const blend = Math.floor(ctx.sampleRate * 0.1);
    for (let i = 0; i < blend; i += 1) {
      const k = i / blend;
      const end = data.length - blend + i;
      data[end] = data[end] * (1 - k) + data[i] * k;
    }
    cache[key] = { buffer, loopStart: 0.1 };
  }
  return cache[key];
}

function gain(ctx, value, out) {
  const g = ctx.createGain();
  g.gain.value = value;
  g.connect(out);
  return g;
}
function filter(ctx, type, frequency, q, out) {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = frequency;
  f.Q.value = q;
  f.connect(out);
  return f;
}
function side(ctx, value, out) {
  if (!ctx.createStereoPanner) return out;
  const p = ctx.createStereoPanner();
  p.pan.value = value;
  p.connect(out);
  return p;
}

// Her sahne kaynaklarını "add" ile bildirir ki sahne bitince durdurulabilsinler.
function noise(s, out, { brown = false, at = 0, length = SCENE_S } = {}) {
  const { buffer, loopStart } = noiseBuffer(s.ctx, brown);
  const src = s.ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  src.loopStart = loopStart;
  src.connect(out);
  s.add(src, at, length, between(0, 4));
}
function tone(s, out, at, length, points, type = 'sine') {
  const osc = s.ctx.createOscillator();
  osc.type = type;
  points.forEach(([dt, hz], k) => osc.frequency[k ? 'exponentialRampToValueAtTime' : 'setValueAtTime'](hz, s.t0 + at + dt));
  osc.connect(out);
  s.add(osc, at, length);
}
function blip(s, out, at, length, peak, attack = 0.015) {
  const g = gain(s.ctx, 0, out);
  g.gain.setValueAtTime(0.0001, s.t0 + at);
  g.gain.exponentialRampToValueAtTime(peak, s.t0 + at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, s.t0 + at + length);
  return g;
}

function wind(s, level, hz) {
  const g = gain(s.ctx, level, s.out);
  const f = filter(s.ctx, 'bandpass', hz, 0.6, g);
  for (let t = 0; t < SCENE_S; t += 3) { // esinti kabarıp diner
    g.gain.linearRampToValueAtTime(level * between(0.45, 1.3), s.t0 + t + 3);
    f.frequency.linearRampToValueAtTime(hz * between(0.7, 1.4), s.t0 + t + 3);
  }
  noise(s, f, { brown: true });
}

const SONGS = [
  (s, out, at, hz) => { // cik cik cik
    const n = Math.round(between(3, 6));
    for (let i = 0; i < n; i += 1) {
      const t = at + i * 0.15;
      tone(s, blip(s, out, t, 0.1, 0.16), t, 0.11, [[0, hz * 0.85], [0.04, hz * 1.25], [0.1, hz * 0.95]]);
    }
  },
  (s, out, at, hz) => { // iki notalı ıslık
    tone(s, blip(s, out, at, 0.24, 0.13, 0.04), at, 0.25, [[0, hz * 0.9], [0.22, hz * 0.94]]);
    tone(s, blip(s, out, at + 0.28, 0.32, 0.13, 0.04), at + 0.28, 0.33, [[0, hz * 0.72], [0.3, hz * 0.68]]);
  },
  (s, out, at, hz) => { // şakıma
    for (let i = 0; i < 11; i += 1) {
      const t = at + i * 0.065;
      const f = hz * (1 + 0.16 * Math.sin(i * 1.9));
      tone(s, blip(s, out, t, 0.055, 0.1, 0.01), t, 0.06, [[0, f], [0.05, f * 1.12]]);
    }
  },
];
function birds(s, gapMin, gapMax, level) {
  for (let t = 0.7; t < SCENE_S; t += between(gapMin, gapMax)) {
    const out = gain(s.ctx, level * between(0.45, 1), side(s.ctx, between(-0.8, 0.8), s.out));
    SONGS[Math.floor(Math.random() * SONGS.length)](s, out, t, between(2600, 4300));
  }
}

function crickets(s) {
  for (const [pan, hz, gap] of [[-0.5, 4300, 0.62], [0.6, 4700, 0.81]]) {
    const out = gain(s.ctx, 0.5, side(s.ctx, pan, s.out));
    const g = gain(s.ctx, 0, out);
    for (let t = between(0.2, 0.8); t < SCENE_S; t += gap * between(0.95, 1.08)) {
      for (let k = 0; k < 3; k += 1) {
        const a = s.t0 + t + k * 0.055;
        g.gain.setValueAtTime(0, a);
        g.gain.linearRampToValueAtTime(0.11, a + 0.015);
        g.gain.linearRampToValueAtTime(0, a + 0.042);
      }
    }
    tone(s, g, 0, SCENE_S, [[0, hz]]);
  }
}

function rain(s, level) {
  noise(s, filter(s.ctx, 'highpass', 1100, 0.3, filter(s.ctx, 'lowpass', 7500, 0.3, gain(s.ctx, 0.085 * level, s.out))));
  noise(s, filter(s.ctx, 'lowpass', 500, 0.3, gain(s.ctx, 0.22 * level, s.out)), { brown: true });
  for (const pan of [-0.7, 0, 0.7]) { // cama vuran tek tek damlalar
    const out = side(s.ctx, pan, s.out);
    for (let t = between(0, 0.3); t < SCENE_S; t += between(0.08, 0.5)) {
      const hz = between(900, 2600);
      tone(s, blip(s, out, t, 0.045, between(0.015, 0.06) * level, 0.003), t, 0.05, [[0, hz], [0.04, hz * 0.6]]);
    }
  }
}

function thunder(s, at, near) {
  const g = gain(s.ctx, 0, side(s.ctx, between(-0.4, 0.4), s.out));
  const f = filter(s.ctx, 'lowpass', 900, 0.4, g);
  const t = s.t0 + at;
  f.frequency.setValueAtTime(near ? 2200 : 700, t);
  f.frequency.exponentialRampToValueAtTime(near ? 420 : 260, t + 0.7);
  f.frequency.exponentialRampToValueAtTime(140, t + 4);
  const peak = near ? 1.5 : 1;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + (near ? 0.04 : 0.25));
  // Tek patlama değil, yuvarlanan bir gürleme
  let when = 0.4;
  for (const share of [0.45, 0.8, 0.35, 0.55, 0.2, 0.28]) {
    g.gain.linearRampToValueAtTime(peak * share, t + when);
    when += between(0.3, 0.55);
  }
  g.gain.linearRampToValueAtTime(0, t + when + 0.9);
  noise(s, f, { brown: true, at, length: when + 1 });
}

function chimes(s) {
  const notes = [1047, 1175, 1319, 1568, 1760];
  for (let t = 1; t < SCENE_S; t += between(1.1, 2.6)) {
    const hz = notes[Math.floor(Math.random() * notes.length)];
    const out = side(s.ctx, between(-0.7, 0.7), s.out);
    tone(s, blip(s, out, t, 1.6, 0.05, 0.01), t, 1.7, [[0, hz]]);
    tone(s, blip(s, out, t, 0.7, 0.014, 0.01), t, 0.8, [[0, hz * 2.76]]);
  }
}

const SOUNDS = {
  clear: (s) => { birds(s, 0.9, 2.2, 2.2); wind(s, 0.12, 420); },
  night: (s) => { crickets(s); wind(s, 0.12, 300); },
  partly: (s) => { birds(s, 2, 4.2, 1.7); wind(s, 0.3, 420); },
  cloud: (s) => wind(s, 0.6, 380),
  fog: (s) => wind(s, 0.45, 220),
  rain: (s) => rain(s, 1),
  snow: (s) => { wind(s, 0.4, 520); chimes(s); },
  storm: (s, flashIn) => {
    rain(s, 1.15);
    wind(s, 0.5, 300);
    // İki şimşekten birinde gürler; ışık sesten önce gelir.
    for (let t = flashIn + 0.35, k = 0; t < SCENE_S; t += LIGHTNING_S * 2, k += 1) thunder(s, t, k % 2 === 0);
  },
};
// Kâğıtta gezen kalem: exam sahnesindeki satırlarla birlikte
function scribble(s) {
  const g = gain(s.ctx, 0, s.out);
  for (let row = 0; row < 4; row += 1) {
    for (let t = 1.2 + row * 1.8; t < 1.2 + row * 1.8 + 1.5; t += between(0.08, 0.16)) {
      g.gain.setTargetAtTime(between(0.15, 0.5), s.t0 + t, 0.015);
      g.gain.setTargetAtTime(0.04, s.t0 + t + 0.06, 0.02);
    }
    g.gain.setTargetAtTime(0, s.t0 + 1.2 + row * 1.8 + 1.55, 0.03);
  }
  noise(s, filter(s.ctx, 'bandpass', 3200, 0.8, g), { length: 9 });
}
function fireworks(s) {
  for (let t = 0.6; t < 20; t += between(0.4, 1)) {
    const out = side(s.ctx, between(-0.8, 0.8), s.out);
    tone(s, blip(s, out, t, 0.5, 0.025, 0.1), t, 0.55, [[0, 700], [0.5, 1900]]);
    noise(s, filter(s.ctx, 'lowpass', between(500, 1100), 0.4, blip(s, out, t + 0.6, 0.9, 0.9, 0.01)), { brown: true, at: t + 0.6, length: 1 });
    noise(s, filter(s.ctx, 'highpass', 3000, 0.4, blip(s, out, t + 0.75, 0.8, 0.05, 0.05)), { at: t + 0.75, length: 0.9 });
  }
}
Object.assign(SOUNDS, { exam: scribble, fireworks, newyear: fireworks });
export const SOUND_KINDS = Object.keys(SOUNDS);

// Sahneyi ctx'e kurar, durdurulacak kaynakları döndürür.
export function buildSound(ctx, out, kind, flashIn = 1) {
  const t0 = ctx.currentTime + 0.05;
  const sources = [];
  const add = (src, at, length, offset) => {
    if (offset === undefined) src.start(t0 + at);
    else src.start(t0 + at, offset);
    src.stop(t0 + at + length);
    sources.push(src);
  };
  (SOUNDS[kind] || SOUNDS.cloud)({ ctx, out, t0, add }, flashIn);
  return sources;
}

export function createAmbience() {
  const Context = window.AudioContext || window.webkitAudioContext;
  let ctx;
  let bus; // Minçu konuşurken kısılan ortak ses
  let scene = null;
  let enabled = true;
  let speaking = null; // Gemini'nin seslendirdiği söz
  let limiter;
  let mode = 'idle';

  const applyLevel = () => ctx && bus.gain.setTargetAtTime(enabled ? LEVEL[mode] ?? 1 : 0, ctx.currentTime, mode === 'listen' ? 0.04 : 0.25);
  function stop() {
    if (!scene) return;
    const { out, sources } = scene;
    scene = null;
    session();
    out.gain.setTargetAtTime(0, ctx.currentTime, 0.3);
    setTimeout(() => {
      for (const src of sources) src.stop();
      out.disconnect();
    }, 1500);
  }
  function open() {
    if (!Context) return;
    if (!ctx) {
      ctx = new Context();
      limiter = ctx.createDynamicsCompressor();
      limiter.connect(ctx.destination);
      bus = gain(ctx, enabled ? LEVEL[mode] : 0, limiter);
    }
    // iPhone, mikrofondan sonra "interrupted" durumunda da kalabiliyor.
    if (ctx.state !== 'running' && (scene || speaking || !mic)) ctx.resume().catch(() => {});
  }
  // Telefonlar sesi yalnızca dokunuş tamamlanırken açtırır; hava bilgisi gelince geç kalınmış olur.
  for (const type of ['click', 'touchend', 'keydown']) document.addEventListener(type, open, { capture: true, passive: true });
  let mic = false;
  // iPhone'un sessiz anahtarı hava seslerini kesmesin; mikrofon açıkken karışma.
  const session = () => {
    try { if (navigator.audioSession) navigator.audioSession.type = (scene || speaking) && !mic ? 'playback' : 'auto'; } catch { /* eski Safari */ }
  };

  // iPhone Web Audio'yu geri vermezse yedek: ilk dokunuşta izni alınmış tek bir <audio>.
  let player;
  document.addEventListener('click', () => {
    player = new Audio(URL.createObjectURL(new Blob([wav({ audio: btoa('\0'.repeat(960)), rate: 24000 })], { type: 'audio/wav' })));
    player.play().catch(() => {});
  }, { capture: true, once: true });
  async function speakFile(bytes, onEnd, alive) {
    if (!player) return false;
    const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
    const me = { stop() { player.pause(); URL.revokeObjectURL(url); } };
    player.src = url;
    speaking = me;
    session();
    player.onended = () => { if (speaking === me) { speaking = null; session(); URL.revokeObjectURL(url); onEnd(); } };
    try {
      await player.play();
    } catch {
      if (speaking === me) hush();
      return false;
    }
    if (!alive()) { if (speaking === me) hush(); return false; }
    return true;
  }
  function hush() {
    const src = speaking;
    speaking = null;
    session();
    if (!src) return;
    src.onended = null;
    src.stop();
  }
  return {
    stop,
    hush,
    // Sözü çalar; çalamazsa false döner. alive: bu arada başka söz başladıysa vazgeç.
    async speak(clip, data, onEnd, alive) {
      const { rate } = clip;
      open();
      if (!ctx) return speakFile(wav(clip), onEnd, alive);
      if (ctx.state !== 'running') {
        await Promise.race([ctx.resume().catch(() => {}), new Promise((r) => { setTimeout(r, 1200); })]);
        if (!alive()) return false;
        if (ctx.state !== 'running') return speakFile(wav(clip), onEnd, alive);
      }
      hush();
      const buffer = ctx.createBuffer(1, data.length, rate);
      buffer.getChannelData(0).set(data);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(limiter);
      src.onended = () => { speaking = null; session(); onEnd(); };
      speaking = src;
      session();
      src.start();
      return true;
    },
    setMic(on) {
      mic = on;
      session();
      // Çalan bir şey yokken hoparlörü bırak: iPhone'da mikrofonla çakışmasın.
      if (on && !scene && !speaking && ctx?.state === 'running') ctx.suspend().catch(() => {});
    },
    setMode(next) { mode = next; applyLevel(); },
    setEnabled(on) { enabled = on; applyLevel(); },
    play(kind) {
      stop();
      open();
      if (!ctx) return;
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
      const out = gain(ctx, 0, bus);
      out.gain.setTargetAtTime(0.8, ctx.currentTime, 0.5);
      // Çizim de performance.now() ile ilerler: köpek dağıldıktan sonraki ilk şimşek.
      const now = performance.now() / 1000;
      const flashIn = Math.ceil((now + 1.5) / LIGHTNING_S) * LIGHTNING_S - now;
      scene = { out, sources: buildSound(ctx, out, kind, flashIn) };
      session();
    },
  };
}
