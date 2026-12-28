// Hava önerileri ve takvim için eşya sahneleri. Her eşya çizgi ve dolgulardan tarif edilir,
// karakterler bunların üstüne dağıtılır. s: sahne başlayalı geçen saniye.
import { WEATHER_SCENES, noise, wrap, clamp, step } from './scenes.js';

/* Çizim parçaları. o: { hue, b (parlaklık), n (hareket için ad), d (yoğunluk), k (sıra no) } */
const part = (area, at, o) => ({ hue: 'ice', b: 0.8, d: 1, k: 0, ...o, w: area * (o.d ?? 1), at });
function line(pts, width, o = {}) {
  const lens = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
  const total = lens.reduce((a, b) => a + b, 0);
  return part(total * width, (q) => {
    let d = q(0) * total;
    let i = 0;
    while (i < lens.length - 1 && d > lens[i]) { d -= lens[i]; i += 1; }
    const f = Math.min(1, d / (lens[i] || 1));
    const [ax, ay] = pts[i];
    const [bx, by] = pts[i + 1];
    const v = (q(1) - 0.5) * width;
    const nx = -(by - ay) / (lens[i] || 1);
    const ny = (bx - ax) / (lens[i] || 1);
    return { x: ax + (bx - ax) * f + nx * v, y: ay + (by - ay) * f + ny * v, u: (lens.slice(0, i).reduce((a, b) => a + b, 0) + d) / total };
  }, o);
}
const loop = (pts, width, o) => line([...pts, pts[0]], width, o);
function inside(pts, x, y) {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[j];
    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
  }
  return hit;
}
function fill(pts, o = {}) {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs);
  const y0 = Math.min(...ys);
  const w = Math.max(...xs) - x0;
  const h = Math.max(...ys) - y0;
  let area = 0;
  pts.forEach((p, i) => { const r = pts[(i + 1) % pts.length]; area += p[0] * r[1] - r[0] * p[1]; });
  return part(Math.abs(area) / 2, (q) => {
    let x;
    let y;
    for (let k = 0; k < 24; k += 1) {
      x = x0 + q(k * 2) * w;
      y = y0 + q(k * 2 + 1) * h;
      if (inside(pts, x, y)) break;
    }
    return { x, y, u: (x - x0) / (w || 1), v: (y - y0) / (h || 1) };
  }, o);
}
const oval = (cx, cy, rx, ry, a0 = 0, a1 = Math.PI * 2, n = 28) => Array.from({ length: n + 1 }, (_, i) => {
  const a = a0 + ((a1 - a0) * i) / n;
  return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
});
const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const shift = (pts, dx, dy) => pts.map(([x, y]) => [x + dx, y + dy]);
// Dolgu ve parlak kenar birlikte
const solid = (pts, o = {}, edge = 0.03) => [fill(pts, { b: 0.42, ...o }), loop(pts, edge, { ...o, b: 0.95, d: 2 })];

const DIGITS = {
  0: [[[0.1, 0], [0.4, 0], [0.5, 0.15], [0.5, 0.85], [0.4, 1], [0.1, 1], [0, 0.85], [0, 0.15], [0.1, 0]]],
  1: [[[0.08, 0.8], [0.28, 1], [0.28, 0]]],
  2: [[[0, 0.8], [0.12, 1], [0.38, 1], [0.5, 0.82], [0.5, 0.65], [0, 0], [0.5, 0]]],
  3: [[[0, 0.9], [0.12, 1], [0.38, 1], [0.5, 0.86], [0.5, 0.64], [0.36, 0.53], [0.16, 0.53], [0.36, 0.53], [0.5, 0.4], [0.5, 0.15], [0.38, 0], [0.12, 0], [0, 0.1]]],
  4: [[[0.38, 0], [0.38, 1], [0, 0.3], [0.52, 0.3]]],
  5: [[[0.48, 1], [0.06, 1], [0.03, 0.56], [0.35, 0.6], [0.5, 0.44], [0.5, 0.16], [0.37, 0], [0.12, 0], [0, 0.12]]],
  6: [[[0.42, 1], [0.15, 0.8], [0, 0.45], [0, 0.15], [0.12, 0], [0.38, 0], [0.5, 0.15], [0.5, 0.4], [0.38, 0.55], [0.12, 0.55], [0, 0.4]]],
  7: [[[0, 1], [0.5, 1], [0.18, 0]]],
  8: [[[0.25, 0.53], [0.06, 0.66], [0.06, 0.88], [0.16, 1], [0.34, 1], [0.44, 0.88], [0.44, 0.66], [0.25, 0.53], [0, 0.36], [0, 0.14], [0.12, 0], [0.38, 0], [0.5, 0.14], [0.5, 0.36], [0.25, 0.53]]],
  9: [[[0.08, 0], [0.35, 0.2], [0.5, 0.55], [0.5, 0.85], [0.38, 1], [0.12, 1], [0, 0.85], [0, 0.6], [0.12, 0.45], [0.38, 0.45], [0.5, 0.6]]],
  '+': [[[0, 0.5], [0.5, 0.5]], [[0.25, 0.25], [0.25, 0.75]]],
};
function digits(text, cx, cy, h, width, o) {
  const step1 = 0.72 * h;
  const x0 = cx - (step1 * (text.length - 1) + 0.5 * h) / 2;
  return [...text].flatMap((c, i) => (DIGITS[c] || []).map((pts) => line(pts.map(([x, y]) => [x0 + i * step1 + x * h, cy - h / 2 + y * h]), width, { b: 1, d: 3, ...o })));
}

/* Hareket yardımcıları */
function turn(o, cx, cy, a) {
  const x = o.x - cx;
  const y = o.y - cy;
  o.x = cx + x * Math.cos(a) - y * Math.sin(a);
  o.y = cy + x * Math.sin(a) + y * Math.cos(a);
}
// Yukarıdan düşüp hafifçe sekerek yerine oturur; sırası gelmeden görünmez.
function drop(o, s, at, height = 0.9) {
  const k = clamp((s - at) / 0.55);
  if (!k) o.b = 0;
  o.y += height * (1 - k * k) + (k === 1 ? 0.07 * Math.abs(Math.sin((s - at - 0.55) * 9)) * Math.exp(-(s - at - 0.55) * 5) : 0);
  o.b *= step(0, 0.3, k);
}

// Kalem: ucu (0,0), gövdesi a açısıyla uzanır.
function pencil(length, a, hue, n, k = 0) {
  const at = (d, v) => [Math.cos(a) * d - Math.sin(a) * v, Math.sin(a) * d + Math.cos(a) * v];
  const r = 0.05;
  return [
    fill([at(0, 0), at(0.13, r), at(0.13, -r)], { hue: 'white', b: 0.9, d: 2.5, n, k }),
    fill([at(0.13, r), at(length, r), at(length, -r), at(0.13, -r)], { hue, b: 0.75, d: 2, n, k }),
    line([at(0.13, r), at(length, r)], 0.02, { hue, b: 1, d: 2, n, k }),
    fill([at(length, r), at(length + 0.09, r), at(length + 0.09, -r), at(length, -r)], { hue: 'pink', b: 0.95, d: 2.5, n, k }),
  ];
}

const CASE_TOP = -0.14;
const CASE = [...oval(0.76, -0.28, 0.14, 0.14, Math.PI / 2, 0, 6), ...oval(0.74, -0.68, 0.16, 0.16, 0, -Math.PI / 2, 6),
  ...oval(-0.74, -0.68, 0.16, 0.16, -Math.PI / 2, -Math.PI, 6), ...oval(-0.76, -0.28, 0.14, 0.14, Math.PI, Math.PI / 2, 6)];
const ROW_S = 1.8;
const ROWS = [0.42, 0.16, -0.1, -0.36];
const CANOPY = { y: -0.62, rx: 0.72, ry: 0.42 };
const shieldTop = -0.02;
const SHIELD = [[0, shieldTop + 0.08], [0.2, shieldTop - 0.02], [0.52, shieldTop - 0.05], [0.52, -0.5], [0.4, -0.8], [0.2, -1.02], [0, -1.14], [-0.2, -1.02], [-0.4, -0.8], [-0.52, -0.5], [-0.52, shieldTop - 0.05], [-0.2, shieldTop - 0.02]];
const HOUSE = [[-0.5, -1.1], [-0.5, -0.55], [0, -0.15], [0.5, -0.55], [0.5, -1.1]];
const GLASS = [[-0.27, -1.08], [0.27, -1.08], [0.35, -0.2], [-0.35, -0.2]];
const HEART = Array.from({ length: 41 }, (_, i) => {
  const a = (i / 40) * Math.PI * 2;
  return [0.047 * 16 * Math.sin(a) ** 3, 0.047 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) + 0.08];
});
const CAR = [[-0.72, -0.22], [-0.72, 0.02], [-0.5, 0.08], [-0.3, 0.32], [0.2, 0.32], [0.44, 0.06], [0.72, 0], [0.74, -0.22]];
const carParts = (dy) => [
  ...solid(shift(CAR, 0, dy), { hue: 'ice', n: 'car' }),
  fill(shift([[-0.4, 0.08], [-0.25, 0.26], [-0.07, 0.26], [-0.07, 0.08]], 0, dy), { hue: 'sun', b: 0.7, d: 2, n: 'car' }),
  fill(shift([[0, 0.08], [0, 0.26], [0.16, 0.26], [0.33, 0.08]], 0, dy), { hue: 'sun', b: 0.7, d: 2, n: 'car' }),
  ...[-0.4, 0.42].flatMap((x) => [loop(oval(x, -0.24 + dy, 0.15, 0.15), 0.05, { hue: 'white', d: 2, n: 'wheel', cx: x, cy: -0.24 + dy }), line([[x - 0.1, -0.24 + dy], [x + 0.1, -0.24 + dy]], 0.03, { hue: 'steel', b: 1, d: 2, n: 'wheel', cx: x, cy: -0.24 + dy })]),
];
const page = (hue = 'ice') => [fill(box(-0.62, -0.8, 0.62, 0.75), { hue: 'steel', b: 0.16, d: 0.4 }), loop(box(-0.62, -0.8, 0.62, 0.75), 0.03, { hue, b: 0.8, d: 2 })];

/* Her eşya: parts ve isteğe bağlı move(p, s, o). hide: hava sahnesinin bu eşyanın arkasında kalan yeri. */
const PROPS = {
  /* Hava önerileri (ekranın alt yarısı) */
  umbrella: () => {
    const { y, rx, ry } = CANOPY;
    const top = oval(0, y, rx, ry, 0, Math.PI);
    const scallop = [-3, -1, 1, 3].flatMap((k) => oval((k * rx) / 4, y, rx / 4, 0.07, Math.PI, 0, 8));
    const open = (s) => 0.12 + 0.88 * step(0.9, 1.9, s);
    return {
      parts: [
        fill(top, { hue: 'pink', b: 0.5, n: 'top', d: 1.3 }),
        line(top, 0.04, { hue: 'pink', b: 1, n: 'top', d: 2 }),
        line(scallop, 0.03, { hue: 'white', b: 0.9, n: 'top', d: 2 }),
        ...[-0.5, 0, 0.5].map((k) => line(Array.from({ length: 9 }, (_, i) => [k * rx * Math.sin((i / 8) * Math.PI / 2), y + ry * Math.cos((i / 8) * Math.PI / 2)]), 0.02, { hue: 'white', b: 0.8, n: 'top', d: 2 })),
        line([[0, y + ry], [0, y + ry + 0.08]], 0.03, { hue: 'white', d: 3 }),
        line([[0, y], [0, -1.1], ...oval(0.08, -1.1, 0.08, 0.08, Math.PI, Math.PI * 2, 8)], 0.035, { hue: 'white', b: 0.9, d: 2.5 }),
        // Şemsiyeden seken damlalar
        part(0.22, (q) => ({ x: q(0) * 2 - 1, y: 0, u: q(1), v: q(2) }), { hue: 'ice', n: 'drop', b: 1 }),
      ],
      move(p, s, o) {
        const k = open(s);
        if (p.n === 'top') o.x *= k;
        if (p.n === 'drop') {
          const f = wrap(p.u + s * 1.5);
          const side = p.x < 0 ? -1 : 1;
          o.x = p.x * rx * k + side * f * (0.1 + p.v * 0.16);
          o.y = y + ry * Math.sqrt(1 - p.x * p.x) + f * 0.22 - f * f * 0.42;
          o.b = k > 0.9 ? 0.95 * (1 - f) : 0;
        }
      },
      hide: (x, yy, s) => { const u = x / (rx * open(s)); return Math.abs(u) < 1 && yy < y + ry * Math.sqrt(1 - u * u); },
    };
  },
  shield: () => ({
    parts: [
      fill(SHIELD, { hue: 'steel', b: 0.3, d: 0.7 }), loop(SHIELD, 0.05, { hue: 'ice', b: 0.9, d: 2, n: 'rim' }),
      ...digits('50+', 0, -0.47, 0.42, 0.06, { hue: 'white' }),
    ],
    move(p, s, o) { // kenarından ışık dolaşır
      if (p.n === 'rim' && wrap(p.u - s * 0.35) < 0.18) { o.hue = 'sun'; o.b = 1; }
    },
    hide: (x, y) => inside(SHIELD, x, y),
  }),
  snowman: () => ({
    parts: [
      fill(oval(0, -0.88, 0.38, 0.3), { hue: 'white', b: 0.55 }), loop(oval(0, -0.88, 0.38, 0.3), 0.03, { hue: 'white', d: 2 }),
      fill(oval(0, -0.38, 0.26, 0.25), { hue: 'white', b: 0.6, n: 'head' }), loop(oval(0, -0.38, 0.26, 0.25), 0.03, { hue: 'white', d: 2, n: 'head' }),
      ...[-0.1, 0.1].map((x) => fill(oval(x, -0.32, 0.035, 0.045), { hue: 'steel', b: 1, d: 12, n: 'head' })),
      fill([[0, -0.36], [0.24, -0.42], [0, -0.44]], { hue: 'sun', b: 1, d: 4, n: 'head' }),
      fill([...oval(0, -0.21, 0.27, 0.27, 0, Math.PI), [-0.27, -0.21]], { hue: 'pink', b: 0.8, d: 2, n: 'hat' }),
      fill(box(-0.29, -0.26, 0.29, -0.17), { hue: 'white', b: 0.95, d: 2.5, n: 'hat' }),
      fill(oval(0, 0.1, 0.07, 0.07), { hue: 'white', b: 1, d: 3, n: 'hat' }),
      fill(box(-0.27, -0.67, 0.27, -0.57), { hue: 'pink', b: 0.9, d: 2.5, n: 'scarf' }),
      fill(box(0.08, -0.98, 0.2, -0.65), { hue: 'pink', b: 0.75, d: 2.5, n: 'tail' }),
      ...[-0.82, -0.95].map((y) => fill(oval(-0.05, y, 0.03, 0.03), { hue: 'steel', b: 1, d: 9 })),
    ],
    move(p, s, o) {
      if (p.n === 'hat') drop(o, s, 1.2);
      if (p.n === 'scarf' || p.n === 'tail') o.b *= step(2, 2.6, s);
      if (p.n === 'tail') o.x += Math.sin(s * 3 + p.v * 3) * 0.06 * (1 - p.v);
      if (p.n === 'head' || p.n === 'hat') turn(o, 0, -0.62, Math.sin(s * 1.6) * 0.07);
    },
    hide: (x, y) => (x / 0.42) ** 2 + ((y + 0.5) / 0.72) ** 2 < 1,
  }),
  house: () => ({
    parts: [
      ...solid(HOUSE, { hue: 'ice', b: 0.22 }), line([[-0.64, -0.62], [0, -0.1], [0.64, -0.62]], 0.07, { hue: 'pink', b: 0.95, d: 2 }),
      fill(box(-0.35, -0.82, -0.1, -0.6), { hue: 'sun', b: 0.95, d: 2.5, n: 'lamp' }),
      fill(box(0.1, -0.82, 0.35, -0.6), { hue: 'sun', b: 0.95, d: 2.5, n: 'lamp' }),
      ...solid(box(-0.1, -1.1, 0.1, -0.88), { hue: 'sun', d: 1.5 }),
    ],
    move(p, s, o) { if (p.n === 'lamp') o.b *= step(1.4, 1.9, s) * (0.92 + 0.08 * Math.sin(s * 6)); },
    hide: (x, y) => Math.abs(x) < 0.62 && y < -0.1 - Math.abs(x) * 0.8,
  }),
  glass: () => ({
    parts: [
      line([GLASS[3], GLASS[0], GLASS[1], GLASS[2]], 0.04, { hue: 'white', b: 0.95, d: 2 }),
      fill([[-0.26, -1.05], [0.26, -1.05], [0.32, -0.36], [-0.32, -0.36]], { hue: 'ice', b: 0.6, n: 'water', d: 1.3 }),
      part(0.08, (q) => ({ x: (q(0) - 0.5) * 0.44, y: -1.02, u: q(1) }), { hue: 'white', b: 1, n: 'bubble' }),
      line([[0.05, -0.95], [0.24, 0.02], [0.42, 0.08]], 0.05, { hue: 'pink', b: 0.95, d: 2 }),
    ],
    move(p, s, o) {
      const level = -1.05 + 0.7 * step(0.8, 3, s);
      if (p.n === 'water') { if (p.y > level + Math.sin(p.x * 14 + s * 4) * 0.015) o.b = 0; }
      if (p.n === 'bubble') { o.y += wrap(p.u + s * 0.4) * 0.68; if (o.y > level) o.b = 0; }
    },
    hide: (x, y) => Math.abs(x) < 0.38 && y < -0.2,
  }),
  flower: () => ({
    parts: [
      fill([[-0.2, -1.1], [0.2, -1.1], [0.27, -0.78], [-0.27, -0.78]], { hue: 'pink', b: 0.6, d: 1.5 }),
      fill(box(-0.31, -0.82, 0.31, -0.72), { hue: 'pink', b: 0.95, d: 2 }),
      line([[0, -0.74], [0, -0.2]], 0.035, { hue: 'leaf', b: 0.9, d: 2, n: 'sway' }),
      fill(oval(0.11, -0.5, 0.11, 0.05), { hue: 'leaf', b: 0.8, d: 2, n: 'sway' }),
      ...Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * Math.PI * 2; return fill(oval(Math.cos(a) * 0.19, -0.1 + Math.sin(a) * 0.19, 0.075, 0.075, 0, Math.PI * 2, 12), { hue: 'white', b: 0.9, d: 2, n: 'sway' }); }),
      fill(oval(0, -0.1, 0.1, 0.1), { hue: 'sun', b: 1, d: 2.5, n: 'sway' }),
      // Rüzgâr çizgileri
      ...[0.18, -0.35, -0.6].map((y, k) => line([[-0.45, y], [0.45, y]], 0.02, { hue: 'ice', b: 0.8, d: 2, n: 'wind', k })),
    ],
    move(p, s, o) {
      if (p.n === 'sway') turn(o, 0, -0.74, (-0.28 - 0.16 * Math.sin(s * 3.1) - 0.06 * Math.sin(s * 7)) * clamp((p.y + 0.74) / 0.4));
      if (p.n === 'wind') { const f = wrap(s * 0.55 + p.k * 0.37); o.x += (f - 0.5) * 2; o.y += Math.sin(p.u * 6 + s * 3) * 0.03; o.b *= Math.sin(f * Math.PI); }
    },
    hide: (x, y) => Math.hypot(x - 0.12, y + 0.08) < 0.36,
  }),
  fogcar: () => ({
    parts: [...carParts(-0.72), fill([[0.72, -0.76], [1.25, -0.6], [1.25, -1.05], [0.72, -0.86]], { hue: 'sun', b: 0.7, d: 1.6, n: 'beam' })],
    move(p, s, o) {
      o.x -= 0.25;
      if (p.n === 'wheel') turn(o, p.cx - 0.25, p.cy, -s * 2);
      if (p.n === 'beam') o.b *= (1 - p.u * 0.8) * step(1.2, 1.6, s);
      else o.y += Math.sin(s * 9) * 0.006;
    },
    hide: (x, y) => x > -1 && x < 0.52 && y < -0.36,
  }),

  /* Takvim */
  exam: () => ({
    parts: [
      ...page(),
      line([[-0.48, 0.61], [-0.1, 0.61]], 0.04, { hue: 'sun', b: 0.8, d: 2 }),
      ...ROWS.map((y) => line([[-0.52, y - 0.06], [0.52, y - 0.06]], 0.012, { hue: 'steel', b: 0.4 })),
      ...ROWS.map((y, k) => part(0.1, (q) => { const u = q(0); return { x: -0.5 + u, y: y + 0.035 * Math.sin(u * 70 + k) + 0.022 * Math.sin(u * 113) + (q(1) - 0.5) * 0.014, u }; }, { hue: 'white', b: 1, n: 'ink', k })),
      ...pencil(0.62, 0.95, 'sun', 'pen'),
    ],
    move(p, s, o) {
      const at = clamp((s - 1.2) / ROW_S, 0, ROWS.length);
      const row = Math.min(ROWS.length - 1, Math.floor(at));
      const f = at - row;
      const u = clamp(f / 0.86); // satırın sonunda kalem başa döner
      if (p.n === 'ink') {
        if (p.k > row || (p.k === row && p.u > u) || Math.sin(p.u * 24 + p.k * 2) > 0.9) o.b = 0;
      } else if (p.n === 'pen') {
        const back = row < ROWS.length - 1 ? step(0.86, 1, f) : 0;
        const busy = u < 1 && at > 0;
        o.x += -0.5 + u * (1 - back);
        o.y += ROWS[row] - 0.26 * back + (busy ? 0.035 * Math.sin(u * 70 + row) : 0.03) + Math.sin(back * Math.PI) * 0.08;
      }
    },
  }),
  // Fermuarlı kalemlik: kalemler ve silgi içine düşer, sonra fermuar çekilir.
  pencilcase: () => ({
    parts: [
      ...pencil(0.95, 0.16, 'sun', 'item', 0).map((x) => moved(x, -0.6, 0.12)),
      ...pencil(0.95, Math.PI - 0.16, 'leaf', 'item', 1).map((x) => moved(x, 0.55, 0.12)),
      ...solid(box(-0.17, 0.08, 0.17, 0.28), { hue: 'pink', b: 0.75, d: 1.8, n: 'item', k: 2 }), fill(box(-0.05, 0.08, 0.05, 0.28), { hue: 'white', b: 0.95, d: 2, n: 'item', k: 2 }),
      ...solid(CASE, { hue: 'ice', b: 0.34, d: 1.1 }, 0.04),
      line([[-0.9, -0.52], [0.9, -0.52]], 0.09, { hue: 'sun', b: 0.8, d: 1.6 }),
      loop(oval(0.98, -0.42, 0.09, 0.13), 0.035, { hue: 'ice', b: 0.9, d: 2 }),
      ...['front', 'back'].flatMap((n) => [
        line([[-0.8, CASE_TOP], [0.8, CASE_TOP]], 0.025, { hue: 'ice', b: 0.8, d: 2.2, n }),
        ...Array.from({ length: 23 }, (_, i) => line([[-0.77 + i * 0.07, CASE_TOP], [-0.77 + i * 0.07, CASE_TOP + (n === 'back' ? -0.05 : 0.05)]], 0.028, { hue: 'white', b: 1, d: 3, n })),
      ]),
      ...solid(box(-0.06, CASE_TOP - 0.05, 0.06, CASE_TOP + 0.07), { hue: 'sun', b: 0.95, d: 3, n: 'zip' }),
      loop(oval(0, CASE_TOP - 0.17, 0.05, 0.11), 0.035, { hue: 'sun', b: 1, d: 3, n: 'zip', k: 1 }),
    ],
    move(p, s, o) {
      const at = -0.76 + 1.52 * step(3.3, 4.4, s); // fermuarın yeri
      if (p.n === 'back') {
        o.y += 0.24 * step(0, 0.35, p.x - at) * Math.sqrt(Math.max(0, 1 - (p.x / 0.82) ** 2));
      } else if (p.n === 'zip') {
        if (p.k) turn(o, 0, CASE_TOP - 0.05, Math.sin(s * 9) * 0.35 * step(3.2, 3.4, s) * (1 - step(4.4, 5.2, s)));
        o.x += at;
      } else if (p.n === 'item') {
        const t = s - 0.3 - p.k * 0.85;
        o.b *= step(0, 0.25, t);
        o.y += 0.45 - 1.15 * clamp((t - 0.35) / 0.6) ** 2;
        if (o.y < CASE_TOP) o.b = 0;
      }
    },
  }),
  fireworks: () => ({ parts: [], free: (i, s, o) => firework(i, s, o) }),
  newyear: ({ year = '' }) => ({
    parts: digits(String(year), 0, -0.05, 0.62, 0.07, { hue: 'sun', n: 'year' }),
    share: 0.55,
    move(p, s, o) { o.b = 0.75 + 0.35 * Math.sin(s * 5 + p.x * 9 + p.y * 7); },
    free: (i, s, o) => { firework(i, s, o); o.b *= 0.8; },
  }),
  cake: () => ({
    parts: [
      ...solid(box(-0.62, -0.75, 0.62, -0.3), { hue: 'pink' }), ...solid(box(-0.42, -0.3, 0.42, 0.08), { hue: 'pink' }),
      line(Array.from({ length: 50 }, (_, i) => [-0.62 + i * 0.0253, -0.36 - 0.05 * Math.abs(Math.sin(i * 0.5))]), 0.06, { hue: 'white', b: 0.95, d: 2 }),
      line(Array.from({ length: 34 }, (_, i) => [-0.42 + i * 0.0255, 0.03 - 0.05 * Math.abs(Math.sin(i * 0.5))]), 0.06, { hue: 'white', b: 0.95, d: 2 }),
      line([[-0.8, -0.78], [0.8, -0.78]], 0.04, { hue: 'ice', d: 2 }),
      ...[-0.25, 0, 0.25].flatMap((x, k) => [line([[x, 0.08], [x, 0.32]], 0.045, { hue: ['ice', 'leaf', 'ice'][k], d: 2.5 }), fill(oval(x, 0.42, 0.045, 0.085), { hue: 'sun', b: 1, d: 5, n: 'flame', k })]),
    ],
    move(p, s, o) { if (p.n === 'flame') { o.b *= step(1.1 + p.k * 0.4, 1.4 + p.k * 0.4, s) * (0.85 + 0.15 * Math.sin(s * 17 + p.k)); o.x += Math.sin(s * 8 + p.k * 2) * 0.022 * p.v; } },
  }),
  gift: () => ({
    parts: [
      ...solid(box(-0.5, -0.8, 0.5, -0.05), { hue: 'ice' }), fill(box(-0.08, -0.8, 0.08, -0.05), { hue: 'pink', b: 0.95, d: 2 }),
      ...solid(box(-0.57, -0.05, 0.57, 0.14), { hue: 'ice', n: 'lid', b: 0.6 }), fill(box(-0.08, -0.05, 0.08, 0.14), { hue: 'pink', b: 1, d: 2, n: 'lid' }),
      loop(oval(-0.17, 0.27, 0.17, 0.11), 0.05, { hue: 'pink', b: 1, d: 2, n: 'lid' }), loop(oval(0.17, 0.27, 0.17, 0.11), 0.05, { hue: 'pink', b: 1, d: 2, n: 'lid' }),
      part(0.25, (q) => ({ x: (q(0) - 0.5) * 0.9, y: 0, u: q(1), v: q(2) }), { hue: 'sun', b: 1, n: 'spark' }),
    ],
    move(p, s, o) {
      const hop = Math.max(0, Math.sin(s * 2.2 - 2.6)) ** 3;
      if (p.n === 'lid') { o.y += hop * 0.2; turn(o, 0, 0, Math.sin(s * 13) * 0.05 * hop); }
      if (p.n === 'spark') { const f = wrap(p.u + s * 0.7); o.x *= 1 + f * 0.9; o.y += f * (0.5 + p.v * 0.3); o.b = hop > 0.05 ? (1 - f) * Math.min(1, hop * 3) : 0; }
    },
  }),
  rings: () => ({
    parts: [
      loop(oval(-0.24, -0.15, 0.38, 0.38), 0.08, { hue: 'sun', d: 2, n: 'a' }), loop(oval(0.24, -0.15, 0.38, 0.38), 0.08, { hue: 'sun', d: 2, n: 'b' }),
      ...solid([[0.24, 0.22], [0.09, 0.4], [0.16, 0.5], [0.32, 0.5], [0.39, 0.4]], { hue: 'white', b: 0.85, d: 2, n: 'b' }),
    ],
    move(p, s, o) {
      o.x += (p.n === 'a' ? -1 : 1) * 0.5 * (1 - step(0.6, 1.8, s));
      if (wrap(p.u - s * 0.3) < 0.1) { o.hue = 'white'; o.b = 1.1; }
      turn(o, 0, -0.1, Math.sin(s) * 0.06);
    },
  }),
  dinner: () => ({
    parts: [
      ...solid([[-0.55, 0], [0.55, 0], [0.52, -0.55], [0.4, -0.7], [-0.4, -0.7], [-0.52, -0.55]], { hue: 'ice' }, 0.04),
      ...[-1, 1].map((k) => loop(oval(k * 0.66, -0.15, 0.1, 0.06), 0.04, { hue: 'sun', d: 2 })),
      ...solid([...oval(0, 0.03, 0.57, 0.18, 0, Math.PI), [-0.57, 0.03]], { hue: 'pink', b: 0.55, n: 'lid' }), fill(oval(0, 0.26, 0.06, 0.05), { hue: 'sun', b: 1, d: 3, n: 'lid' }),
      ...[-0.32, 0, 0.32].map((x, k) => part(0.16, (q) => ({ x: x + (q(1) - 0.5) * 0.06, y: 0.3, u: q(0) }), { hue: 'white', n: 'steam', k })),
      ...[-0.35, -0.12, 0.12, 0.35].map((x, k) => fill([[x - 0.08, -0.93], [x + 0.08, -0.93], [x, -0.74]], { hue: 'sun', b: 0.9, d: 3, n: 'fire', k })),
    ],
    move(p, s, o) {
      if (p.n === 'steam') { const f = wrap(p.u + s * 0.22); o.y += f * 0.55; o.x += Math.sin(f * 8 + p.k * 2 + s) * 0.06 * (0.4 + f); o.b = 0.8 * Math.sin(f * Math.PI); }
      if (p.n === 'lid') { const j = Math.max(0, Math.sin(s * 9)) * 0.03; o.y += j; }
      if (p.n === 'fire') { o.b *= 0.7 + 0.3 * Math.sin(s * 14 + p.k * 2); o.x += Math.sin(s * 11 + p.k) * 0.02 * p.v; }
    },
  }),
  bag: () => ({
    parts: [
      ...solid([[-0.36, -0.3], [-0.24, -0.35], [-0.1, 0.42], [-0.16, 0.5], [-0.26, 0.46]], { hue: 'sun', b: 0.75, d: 1.6, n: 'item', k: 0 }),
      ...[-0.1, 0, 0.1].map((x) => fill(oval(0.08 + x, 0.2 - Math.abs(x), 0.07, 0.24), { hue: 'leaf', b: 0.75, d: 1.8, n: 'item', k: 1 })),
      ...solid(oval(0.3, 0.02, 0.13, 0.13), { hue: 'pink', b: 0.8, d: 1.8, n: 'item', k: 2 }),
      ...solid([[-0.46, -0.85], [0.46, -0.85], [0.5, -0.08], [-0.5, -0.08]], { hue: 'ice', b: 0.36 }, 0.04),
      line(oval(0, -0.36, 0.17, 0.16, Math.PI, Math.PI * 2), 0.04, { hue: 'white', d: 2 }),
    ],
    move(p, s, o) { if (p.n === 'item') { drop(o, s, 1.1 + p.k * 0.8); if (o.y < -0.06) o.b = 0; } },
  }),
  health: () => ({
    parts: [
      fill(HEART, { hue: 'pink', b: 0.5, n: 'heart' }), loop(HEART, 0.04, { hue: 'pink', b: 1, d: 2, n: 'heart' }),
      line([[-1.05, -0.1], [-0.35, -0.1], [-0.24, 0.06], [-0.14, -0.1], [-0.06, -0.1], [0.03, 0.34], [0.14, -0.42], [0.22, -0.1], [0.36, 0], [0.46, -0.1], [1.05, -0.1]], 0.035, { hue: 'white', d: 3, n: 'pulse' }),
    ],
    move(p, s, o) {
      if (p.n === 'heart') { const k = 1 + 0.07 * Math.max(0, Math.sin(s * 6.5)) ** 4; o.x *= k; o.y *= k; }
      else o.b = 0.12 + 0.95 * (1 - wrap(s * 0.55 - (p.x + 1.05) / 2.1)) ** 2;
    },
  }),
  card: () => ({
    parts: [
      ...solid(box(-0.8, -0.55, 0.8, 0.45), { hue: 'ice', b: 0.18, d: 0.8 }, 0.04), fill(box(-0.8, 0.25, 0.8, 0.45), { hue: 'pink', b: 0.7, d: 1.3 }),
      fill(oval(-0.48, 0, 0.12, 0.13), { hue: 'sun', b: 0.9, d: 2 }), fill([...oval(-0.48, -0.42, 0.2, 0.22, 0, Math.PI)], { hue: 'sun', b: 0.7, d: 2 }),
      ...[0.08, -0.12, -0.32].map((y, k) => line([[-0.12, y], [0.62 - k * 0.2, y]], 0.05, { hue: 'white', b: 0.8, d: 2 })),
      line([[0.4, -0.42], [0.54, -0.6], [0.88, -0.14]], 0.09, { hue: 'leaf', b: 1, d: 3, n: 'tick' }),
    ],
    move(p, s, o) { if (p.n === 'tick' && p.u > step(1.5, 2.2, s)) o.b = 0; turn(o, 0, 0, Math.sin(s * 1.1) * 0.04); },
  }),
  plane: () => ({
    parts: [
      ...solid([[-0.62, 0.04], [0.45, 0.06], [0.62, 0], [0.68, -0.08], [0.55, -0.15], [-0.4, -0.13]], { hue: 'white', b: 0.6, n: 'fly' }),
      ...solid([[-0.62, 0.04], [-0.72, 0.34], [-0.58, 0.34], [-0.36, 0.05]], { hue: 'pink', b: 0.75, n: 'fly' }),
      ...solid([[0.16, -0.07], [-0.12, -0.07], [-0.42, -0.46], [-0.28, -0.46]], { hue: 'ice', b: 0.75, n: 'fly' }),
      ...[-0.25, -0.1, 0.05, 0.2, 0.35].map((x) => fill(oval(x, 0, 0.03, 0.03), { hue: 'steel', b: 0.5, d: 5, n: 'fly' })),
      ...[0, 1, 2].map((k) => part(0.3, (q) => { const a = q(1) * Math.PI * 2; const c = Math.floor(q(0) * 3); return { x: (c - 1) * 0.15 + Math.cos(a) * 0.14 * Math.sqrt(q(2)), y: [0.45, -0.7, -0.2][k] + (c === 1 ? 0.05 : 0) + Math.sin(a) * 0.08 * Math.sqrt(q(2)) }; }, { hue: 'ice', b: 0.4, n: 'cloud', k })),
      part(0.12, (q) => ({ x: -0.7 - q(0) * 0.42, y: -0.05 + (q(1) - 0.5) * 0.05, u: q(0) }), { hue: 'white', b: 0.8, n: 'trail' }),
    ],
    move(p, s, o) {
      if (p.n === 'cloud') { const f = wrap(p.k * 0.37 - s * (0.12 + p.k * 0.03)); o.x += (f - 0.5) * 2.3; o.b *= Math.sin(f * Math.PI); return; }
      if (p.n === 'trail') o.b *= (1 - p.u) * (0.6 + 0.4 * Math.sin(s * 12 + p.u * 30));
      turn(o, 0, 0, 0.14 + Math.sin(s * 1.3) * 0.05);
      o.y += Math.sin(s * 1.7) * 0.05;
      o.x -= 0.9 * (1 - step(0.2, 2, s)) * 0.4;
    },
  }),
  suitcase: () => ({
    parts: [
      ...solid(box(-0.6, -0.7, 0.6, 0.15), { hue: 'pink', b: 0.45 }, 0.045),
      line([[-0.2, 0.15], [-0.2, 0.36], [0.2, 0.36], [0.2, 0.15]], 0.05, { hue: 'white', b: 0.95, d: 2 }),
      ...[-0.35, 0.35].map((x) => fill(box(x - 0.04, -0.7, x + 0.04, 0.15), { hue: 'sun', b: 0.9, d: 2 })),
      ...solid(box(-0.2, -0.45, 0.2, -0.1), { hue: 'ice', b: 0.8, d: 2, n: 'tag' }),
      ...[-0.42, 0.42].map((x) => fill(oval(x, -0.77, 0.06, 0.06), { hue: 'white', b: 0.9, d: 3 })),
    ],
    move(p, s, o) {
      if (p.n === 'tag') o.b *= step(1.4, 1.9, s);
      o.y += 0.09 * Math.abs(Math.sin(s * 3)) * Math.max(0, Math.sin(s * 0.9));
    },
  }),
  car: () => ({
    parts: [...carParts(-0.1), ...[0, 1, 2, 3].map((k) => line([[-0.14, -0.55], [0.14, -0.55]], 0.04, { hue: 'white', b: 0.8, d: 2, n: 'road', k }))],
    move(p, s, o) {
      if (p.n === 'road') { const f = wrap(p.k / 4 - s * 0.45); o.x += (f - 0.5) * 2.5; o.b *= Math.sin(f * Math.PI); return; }
      if (p.n === 'wheel') turn(o, p.cx, p.cy, -s * 7);
      else o.y += Math.sin(s * 9) * 0.01;
    },
  }),
  meeting: () => {
    const bubble = (x, y, tail, hue, k) => [
      ...solid([...oval(x, y, 0.5, 0.29, 0, Math.PI * 2, 24)], { hue, b: 0.3, n: 'say', k }, 0.04),
      fill([[x + tail * 0.2, y - 0.24], [x + tail * 0.42, y - 0.17], [x + tail * 0.46, y - 0.45]], { hue, b: 0.9, d: 2, n: 'say', k }),
      ...[-0.2, 0, 0.2].map((d, j) => fill(oval(x + d, y, 0.055, 0.055), { hue: 'white', b: 1, d: 3, n: 'dot', k: k * 3 + j })),
    ];
    return {
      parts: [...bubble(-0.38, 0.28, -1, 'ice', 0), ...bubble(0.38, -0.36, 1, 'sun', 1)],
      move(p, s, o) {
        const who = p.n === 'dot' ? Math.floor(p.k / 3) : p.k;
        const talks = Math.floor(s / 1.8) % 2 === who;
        if (p.n === 'dot') { o.b = talks ? 0.4 + 0.6 * Math.max(0, Math.sin(s * 7 - (p.k % 3) * 0.9)) : 0.3; o.y += talks ? 0.04 * Math.max(0, Math.sin(s * 7 - (p.k % 3) * 0.9)) : 0; } else if (!talks) o.b *= 0.55;
      },
    };
  },
  checklist: () => ({
    parts: [
      ...page(), fill(box(-0.18, 0.68, 0.18, 0.84), { hue: 'sun', b: 0.9, d: 2 }),
      ...[0.35, -0.05, -0.45].flatMap((y, k) => [loop(box(-0.45, y - 0.1, -0.25, y + 0.1), 0.03, { hue: 'ice', d: 2 }), line([[-0.12, y], [0.45, y]], 0.05, { hue: 'white', b: 0.65, d: 2 }), line([[-0.44, y], [-0.35, y - 0.09], [-0.17, y + 0.17]], 0.055, { hue: 'leaf', b: 1, d: 3, n: 'tick', k })]),
    ],
    move(p, s, o) { if (p.n === 'tick' && p.u > step(1.2 + p.k, 1.7 + p.k, s)) o.b = 0; },
  }),
  book: () => ({
    parts: [
      ...solid([[0, -0.45], [-0.8, -0.32], [-0.8, 0.4], [0, 0.27]], { hue: 'ice', b: 0.2 }), ...solid([[0, -0.45], [0.8, -0.32], [0.8, 0.4], [0, 0.27]], { hue: 'ice', b: 0.2 }),
      ...[0.2, 0.02, -0.16].flatMap((y) => [-1, 1].map((k) => line([[k * 0.12, y - 0.03], [k * 0.68, y + 0.07]], 0.03, { hue: 'white', b: 0.6 }))),
      line([[-0.85, -0.42], [0, -0.55], [0.85, -0.42]], 0.05, { hue: 'pink', d: 2 }),
      fill([[0, -0.45], [0.8, -0.32], [0.8, 0.4], [0, 0.27]], { hue: 'white', b: 0.7, d: 0.9, n: 'leaf' }),
    ],
    move(p, s, o) { // çevrilen sayfa
      if (p.n !== 'leaf') return;
      const a = step(0.2, 0.75, wrap((s - 1) / 2.6)) * Math.PI;
      if (s < 1) { o.b = 0; return; }
      o.x = p.x * Math.cos(a);
      o.y += Math.sin(a) * p.x * 0.35;
      o.b *= Math.sin(a) ** 0.5 || 0;
    },
  }),
  backpack: () => ({
    parts: [
      ...solid(box(-0.28, 0.05, 0.02, 0.6), { hue: 'leaf', b: 0.7, d: 1.6, n: 'item', k: 0 }),
      ...solid(oval(0.2, 0.42, 0.15, 0.15), { hue: 'sun', b: 0.8, d: 1.6, n: 'item', k: 1 }),
      ...solid([[-0.5, -0.85], [0.5, -0.85], [0.54, -0.2], [0.46, 0.2], [-0.46, 0.2], [-0.54, -0.2]], { hue: 'ice', b: 0.36 }, 0.045),
      ...solid(box(-0.34, -0.75, 0.34, -0.32), { hue: 'pink', b: 0.6, d: 1.3 }), line([[-0.46, -0.05], [0.46, -0.05]], 0.035, { hue: 'white', d: 2 }),
      ...[-1, 1].map((k) => line([[k * 0.54, -0.1], [k * 0.7, -0.35], [k * 0.55, -0.75]], 0.05, { hue: 'steel', b: 0.95, d: 2 })),
    ],
    move(p, s, o) { if (p.n === 'item') { drop(o, s, 1.2 + p.k * 0.9); if (o.y < 0.22) o.b = 0; } },
  }),
  ball: () => ({
    parts: [
      fill(oval(0, 0, 0.36, 0.36), { hue: 'white', b: 0.45, n: 'ball' }), loop(oval(0, 0, 0.36, 0.36), 0.04, { hue: 'white', d: 2, n: 'ball' }),
      fill(oval(0, 0, 0.12, 0.12, 0, Math.PI * 2, 5), { hue: 'steel', b: 0.9, d: 3, n: 'ball' }),
      ...Array.from({ length: 5 }, (_, i) => { const a = (i / 5) * Math.PI * 2; return line([[Math.cos(a) * 0.12, Math.sin(a) * 0.12], [Math.cos(a) * 0.34, Math.sin(a) * 0.34]], 0.04, { hue: 'steel', b: 0.95, d: 3, n: 'ball' }); }),
      line([[-0.4, -0.86], [0.4, -0.86]], 0.05, { hue: 'steel', b: 0.6, n: 'shadow' }),
    ],
    move(p, s, o) {
      const h = Math.abs(Math.sin(s * 2.6));
      const x = Math.sin(s * 0.7) * 0.6;
      if (p.n === 'shadow') { o.x = p.x * (1 - h * 0.5) + x; return; }
      const flat = h < 0.15 ? 1 - (0.15 - h) * 1.3 : 1;
      turn(o, 0, 0, -s * 1.4);
      o.x = o.x * (2 - flat) + x;
      o.y = o.y * flat - 0.45 + h * 0.85;
    },
  }),
  day: ({ day = '' }) => ({
    parts: [
      ...page(), fill(box(-0.62, 0.45, 0.62, 0.75), { hue: 'pink', b: 0.8, d: 1.5 }),
      ...[-0.32, 0.32].map((x) => line([[x, 0.62], [x, 0.9]], 0.06, { hue: 'white', b: 1, d: 3 })),
      ...digits(String(day), 0, -0.18, 0.72, 0.09, { hue: 'white', n: 'number' }),
    ],
    move(p, s, o) { if (p.n === 'number') o.b *= 0.85 + 0.25 * Math.sin(s * 2.5); },
  }),
};
export const PROP_NAMES = Object.keys(PROPS);

function moved(piece, dx, dy) {
  const { at } = piece;
  return { ...piece, at: (q) => { const p = at(q); return { ...p, x: p.x + dx, y: p.y + dy }; } };
}

const SPARKS = ['sun', 'pink', 'ice', 'leaf', 'white', 'sun'];
function firework(i, s, o) {
  const g = Math.floor(noise(i, 80) * SPARKS.length);
  const time = s / 2.7 + g / SPARKS.length;
  const turnNo = Math.floor(time);
  const f = time - turnNo;
  const x = (noise(g * 13 + turnNo, 81) - 0.5) * 1.5;
  const y = 0.05 + noise(g * 7 + turnNo, 82) * 0.6;
  o.hue = SPARKS[(g + turnNo) % SPARKS.length];
  if (f < 0.24) { // yükselen kuyruk
    const k = f / 0.24;
    const lag = noise(i, 83) * 0.25;
    o.x = x + (noise(i, 84) - 0.5) * 0.03;
    o.y = -1 + (y + 1) * Math.max(0, k - lag) ** 0.7;
    o.b = noise(i, 85) < 0.3 && k > lag ? 0.9 * (1 - lag * 3) : 0;
    return;
  }
  const k = (f - 0.24) / 0.76;
  const a = noise(i, 86) * Math.PI * 2;
  const r = 0.62 * (1 - (1 - k) ** 3) * (noise(i, 87) < 0.7 ? 0.8 + 0.2 * noise(i, 88) : noise(i, 88) * 0.75);
  o.x = x + Math.cos(a) * r;
  o.y = y + Math.sin(a) * r - k * k * 0.28;
  o.b = 1.1 * (1 - k) ** 0.8 * (k > 0.5 ? 0.5 + 0.5 * Math.sin(s * 25 + i) : 1);
}

function compile(name, opts) {
  const { parts, share = 1, ...rest } = PROPS[name](opts);
  const total = parts.reduce((sum, p) => sum + p.w, 0);
  const cache = [];
  const point = (i) => {
    if (cache[i]) return cache[i];
    let left = noise(i, 71) * total;
    let k = 0;
    while (k < parts.length - 1 && left > parts[k].w) { left -= parts[k].w; k += 1; }
    const { at, w, d, ...look } = parts[k];
    cache[i] = { u: 0, v: 0, ...look, ...at((j) => noise(i, 90 + j)) };
    return cache[i];
  };
  return { ...rest, place(i, t, s, o) {
    o.size = noise(i, 60) < 0.5 ? 0.6 : 0.85;
    if (!parts.length || (rest.free && noise(i, 70) > share)) { rest.free(i, s, o); return; }
    const p = point(i);
    o.x = p.x;
    o.y = p.y;
    o.hue = p.hue;
    o.b = p.b * (0.88 + 0.12 * Math.sin(t * 2 + i));
    rest.move?.(p, s, o);
  } };
}

// Takvim sahnesi: eşya tek başına. Üstteki yazıya yer kalsın diye biraz aşağıda.
export function propScene(name, opts = {}) {
  const prop = compile(PROPS[name] ? name : 'day', opts);
  return (i, t, view, out, s = t) => {
    prop.place(i, t, s, out);
    out.y = out.y * 0.95 - 0.2;
  };
}

// Hava önerisi: hava sürerken karakterlerin bir kısmı eşyaya dönüşür; eşya, arkasındaki havayı keser.
const SHARE = 0.45;
export function adviceScene(name, kind) {
  const prop = compile(name, {});
  const weather = WEATHER_SCENES[kind] || WEATHER_SCENES.cloud;
  const rise = kind === 'clear' || kind === 'night' || kind === 'partly' ? 0.3 : 0;
  return (i, t, view, out, s = t) => {
    if (noise(i, 70) < SHARE) { prop.place(i, t, s, out); return; }
    weather(i, t, view, out);
    out.y += rise * step(0, 1.7, s);
    if (prop.hide(out.x, out.y, s)) out.b = 0;
  };
}
