// Karakterleri tuvale çizer; yüzün hâlini ve sahne geçişlerini yönetir.
import { sampleHead } from './head.js';
import { beingScene, createBounce, createLight } from './being.js';
import { faceScene, WEATHER_SCENES, noise } from './scenes.js';
import { propScene, adviceScene } from './props.js';

const GLYPHS = '.:-+=*01MİNÇU#';
const DIM = 5; // ilk 5 karakter sönük noktalar için
const LEVELS = 10;
const COLORS = { ice: [120, 232, 255], sun: [255, 206, 110], pink: [255, 140, 150], steel: [84, 150, 215], white: [225, 240, 255], leaf: [110, 240, 150] };
const FRAME_MS = 1000 / 30; // Raspberry Pi için yeterli ve hafif
const MORPH_S = 1.7;

// pant: dinlenirken ağzın açıklığı; ears: kulakların kalkması; roll: başı yana eğme.
const POSES = {
  idle: { glow: 0.85, lid: 0.92, ears: 0, roll: 0, pant: 0.4 },
  listen: { glow: 1.2, lid: 1.05, ears: 1, roll: 0.2, pant: 0 },
  think: { glow: 0.95, lid: 0.85, ears: 0.45, roll: -0.14, pant: 0 },
  talk: { glow: 1.1, lid: 1, ears: 0.35, roll: 0, pant: 0.2 },
};

const COUNT = 5200; // hava sahnelerinin karakter sayısı
const FLOW = { idle: 0.7, listen: 1.1, think: 3.4, talk: 1.5 }; // ışığın akış hızı

export function createFace(canvas) {
  const ctx = canvas.getContext('2d');
  let count = COUNT;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pose = { yaw: 0, pitch: 0, lookX: 0, lookY: 0, mouth: 0, voice: 0, open: 0, flow: 0, ...POSES.idle };
  const light = createLight(ctx);
  const bounce = createBounce(pose);
  const being = beingScene(pose);
  const faces = { ciddi: being }; // İlk istendiğinde hesaplanır, sonra saklanır.
  let who = 'ciddi';
  function faceOf(name) {
    if (!faces[name]) {
      const points = sampleHead(name);
      count = Math.max(count, points.length);
      faces[name] = faceScene(points, pose, name);
    }
    return faces[name];
  }
  let mode = 'idle';
  let from = null;
  let to = faceOf(who);
  let morphStart = 0;
  let blinkAt = 2;
  let gaze = { x: 0, y: 0, until: 0 };
  let atlas = {};
  let cell = 10;
  let last = 0;
  const view = { w: 1, h: 1 };

  function buildAtlas() {
    atlas = {};
    for (const [hue, rgb] of Object.entries(COLORS)) {
      const sheet = document.createElement('canvas');
      sheet.width = cell * GLYPHS.length;
      sheet.height = cell * LEVELS;
      const c = sheet.getContext('2d');
      c.font = `700 ${Math.round(cell * 0.82)}px ui-monospace, Menlo, "DejaVu Sans Mono", monospace`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      for (let l = 0; l < LEVELS; l += 1) {
        const a = (l + 1) / LEVELS;
        const white = Math.max(0, a - 0.75) * 2.4; // en parlaklar beyaza kayar
        c.fillStyle = `rgba(${rgb.map((v) => Math.round(v + (255 - v) * white)).join(',')},${a})`;
        [...GLYPHS].forEach((g, k) => c.fillText(g, (k + 0.5) * cell, (l + 0.5) * cell));
      }
      atlas[hue] = sheet;
    }
  }

  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    canvas.width = Math.round(box.width * ratio);
    canvas.height = Math.round(box.height * ratio);
    view.scale = Math.min(canvas.width / 2.5, canvas.height / 2.6);
    view.w = canvas.width / view.scale / 2;
    view.h = canvas.height / view.scale / 2;
    cell = Math.max(6, Math.round(view.scale * 0.046));
    buildAtlas();
  }

  function animatePose(t, dt) {
    const ease = 1 - Math.exp(-dt * 6);
    const target = POSES[mode];
    pose.glow += (target.glow - pose.glow) * ease;
    pose.ears += (target.ears - pose.ears) * ease;
    pose.roll += (target.roll + (calm ? 0 : Math.sin(t * 0.43) * 0.035) - pose.roll) * ease * 0.6;
    if (t > gaze.until) {
      const wander = mode === 'listen' ? 0.15 : 1;
      gaze = { x: (Math.random() * 2 - 1) * wander, y: (Math.random() * 1.2 - 0.6) * wander, until: t + 1.2 + Math.random() * 3 };
      if (mode === 'think') gaze.y = 0.9;
    }
    pose.lookX += (gaze.x - pose.lookX) * ease;
    pose.lookY += (gaze.y - pose.lookY) * ease;
    const sway = calm ? 0 : 1;
    const turn = mode === 'listen' ? 0.05 : 0.24;
    pose.yaw += ((Math.sin(t * 0.5) * turn + gaze.x * 0.12) * sway - pose.yaw) * ease * 0.4;
    pose.pitch += ((Math.sin(t * 0.37) * 0.05 + (mode === 'listen' ? 0.07 : 0)) * sway - pose.pitch) * ease * 0.4;
    if (t > blinkAt + 0.16) blinkAt = t + 2 + Math.random() * 4;
    const closed = t > blinkAt ? 1 : 0;
    pose.lid += (target.lid * (1 - closed) - pose.lid) * (1 - Math.exp(-dt * 28));
    const speaking = mode === 'talk' ? Math.abs(Math.sin(t * 9) * 0.6 + Math.sin(t * 14.3) * 0.4) : 0;
    const pant = target.pant * (calm ? 1 : 0.8 + 0.2 * Math.sin(t * 5));
    pose.flow += dt * (calm ? 0.15 : FLOW[mode]);
    bounce(dt, calm);
    pose.voice += (speaking - pose.voice) * (1 - Math.exp(-dt * 12));
    pose.open += ((mode === 'listen' ? 1 : 0) - pose.open) * ease * 0.5;
    pose.mouth += (Math.max(speaking, pant) - pose.mouth) * (1 - Math.exp(-dt * 20));
  }

  const a = { x: 0, y: 0, b: 0, hue: 'ice', size: 1 };
  const b = { x: 0, y: 0, b: 0, hue: 'ice', size: 1 };
  function draw(t) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const progress = from ? (t - morphStart) / MORPH_S : 1;
    if (progress >= 1) from = null;
    const fade = Math.max(0, Math.min(1, to === being ? progress : (from === being ? 1 - progress : 0)));
    light(t, pose, fade * fade * (3 - 2 * fade), view.scale);
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    for (let i = 0; i < count; i += 1) {
      to(i, t, view, b);
      let { x, y, hue, size: scale } = b;
      let shine = b.b;
      if (from) {
        const delay = noise(i, 30) * 0.4;
        const k = Math.max(0, Math.min(1, (progress - delay) / 0.6));
        const e = k * k * (3 - 2 * k);
        from(i, t, view, a);
        const drift = Math.sin(e * Math.PI) * (calm ? 0 : 0.35);
        const angle = noise(i, 31) * Math.PI * 2 + e * 2;
        x = a.x + (x - a.x) * e + Math.cos(angle) * drift;
        y = a.y + (y - a.y) * e + Math.sin(angle) * drift;
        shine = a.b + (shine - a.b) * e;
        if (e < 0.5) { hue = a.hue; scale = a.size; }
      }
      if (shine < 0.04) continue;
      const level = Math.min(LEVELS - 1, Math.floor(shine * LEVELS));
      const flicker = Math.floor(t * (mode === 'think' ? 9 : 0.6) + noise(i, 32) * 10);
      const pick = noise(i, 33 + (flicker % 50));
      const size = Math.round(cell * scale);
      const glyph = shine < 0.28 ? Math.floor(pick * DIM) : DIM + Math.floor(pick * (GLYPHS.length - DIM));
      ctx.drawImage(atlas[hue], glyph * cell, level * cell, cell, cell,
        Math.round(cx + x * view.scale - size / 2), Math.round(cy - y * view.scale - size / 2), size, size);
    }
  }

  function frame(ms) {
    requestAnimationFrame(frame);
    if (ms - last < FRAME_MS - 2) return;
    const dt = Math.min(0.1, (ms - last) / 1000);
    last = ms;
    animatePose(ms / 1000, dt);
    if (view.scale) draw(ms / 1000);
  }

  function show(next) {
    if (next === to) return;
    from = to;
    to = next;
    morphStart = performance.now() / 1000;
  }

  // Eşya sahnesi kendi başından itibaren oynar.
  function timed(scene) {
    const start = performance.now() / 1000;
    return (i, t, v, out) => scene(i, t, v, out, Math.max(0, t - start));
  }

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  requestAnimationFrame(frame);

  return {
    setMode(next) { mode = next; gaze.until = 0; },
    showFace: () => show(faceOf(who)),
    // Hava ekrandaysa yalnızca sonraki yüzü değiştirir.
    setCharacter(name) {
      const visible = to === faces[who];
      who = name;
      if (visible) show(faceOf(who));
    },
    showProp: (name, opts) => show(timed(propScene(name, opts))),
    showAdvice: (name, kind) => show(timed(adviceScene(name, kind))),
    showWeather: (kind) => show(WEATHER_SCENES[kind] || WEATHER_SCENES.cloud),
  };
}
