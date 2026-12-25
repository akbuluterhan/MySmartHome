// Sahneler. Her biri aynı karakterleri (i = 0..n-1) t anında bir yere koyar:
// out = { x, y, b (parlaklık 0..1), hue ('ice' | 'sun') }. Sahne değişince karakterler süzülerek yer değiştirir.
import { EYE, MOUTH } from './head.js';

// Tekrarlanabilir rastgele sayı: karakter hep aynı yolu izler.
export function noise(i, k = 0) {
  const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
const wrap = (v) => v - Math.floor(v);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const step = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/* Yüz. pose: { yaw, pitch, lookX, lookY, lid (1 açık), mouth (0..1), smile, glow } */
function eyeLight(u, v, pose) {
  // u, v: göz merkezine göre, yarıçap birimi.
  const r = Math.hypot(u, v);
  if (r > 1.12) return null;
  const top = pose.lid * Math.sqrt(Math.max(0, 1 - u * u));
  if (v > top * 0.95 || v < -top * 0.8) {
    return Math.abs(v - (pose.lid < 0.15 ? -0.25 * (1 - u * u) : top)) < 0.2 ? 0.85 : 0.22;
  }
  const iris = Math.hypot(u - pose.lookX * 0.4, v - pose.lookY * 0.35);
  if (Math.hypot(u - pose.lookX * 0.4 + 0.2, v - pose.lookY * 0.35 - 0.24) < 0.15) return 1.1; // ışıltı
  if (iris < 0.36) return 0; // göz bebeği
  if (iris < 0.74) return 0.95;
  return 0.3;
}

function mouthLight(x, y, pose) {
  const u = x / MOUTH.w;
  if (Math.abs(u) > 1.05) return null;
  const line = MOUTH.y + pose.smile * 0.075 * (u * u - 0.35);
  const gap = pose.mouth * 0.12 * Math.sqrt(Math.max(0, 1 - u * u));
  const d = Math.abs(y - line);
  if (d < gap - 0.018) return 0.03;
  if (d < gap + 0.026) return 0.95;
  return null;
}

export function faceScene(points, pose) {
  const cy = Math.cos(pose.yaw);
  const sy = Math.sin(pose.yaw);
  const cp = Math.cos(pose.pitch);
  const sp = Math.sin(pose.pitch);
  return (i, t, view, out) => {
    const p = points[i];
    const y0 = p.y < MOUTH.y ? p.y - pose.mouth * 0.05 * step(-1, -0.75, p.y) : p.y;
    const body = step(-1.05, -0.7, p.y); // omuzlar dönmez
    const x1 = p.x * cy + p.z * sy;
    const z1 = p.z * cy - p.x * sy;
    const y1 = y0 * cp - z1 * sp;
    const z2 = z1 * cp + y0 * sp;
    const far = 4 / (4 - z2);
    out.x = (p.x + (x1 - p.x) * body) * far;
    out.y = (y0 + (y1 - y0) * body) * far + 0.12;

    const nx = p.nx * cy + p.nz * sy;
    const nz = p.nz * cy - p.nx * sy;
    const key = Math.max(0, -nx * 0.45 + p.ny * 0.5 + nz * 0.62);
    const rim = (1 - clamp(nz)) ** 2;
    let b = 0.17 + key ** 1.6 * 0.72 + rim * 0.38;
    if (p.z > 0.2) {
      const eye = eyeLight((Math.abs(p.x) - EYE.x) * Math.sign(p.x || 1) / EYE.r, (p.y - EYE.y) / EYE.r, pose);
      const lips = p.y < -0.2 ? mouthLight(p.x, p.y, pose) : null;
      b = eye ?? lips ?? b;
    }
    const scan = 0.9 + 0.1 * Math.sin(p.y * 9 - t * 2.4); // eski ekran taraması
    out.b = b * scan * pose.glow * step(-1.5, -1.05, p.y);
    out.hue = 'ice';
  };
}

/* Hava. view: { w, h } yarı genişlik ve yükseklik. */
const PUFFS = [[-0.62, -0.02, 0.3], [-0.25, 0.16, 0.4], [0.22, 0.2, 0.44], [0.6, 0, 0.32], [0, -0.08, 0.42]];
function cloud(i, t, out, cy, size = 1) {
  const p = PUFFS[Math.floor(noise(i, 1) * PUFFS.length)];
  const a = noise(i, 2) * Math.PI * 2;
  const r = Math.sqrt(noise(i, 3));
  const lx = Math.cos(a) * r;
  const ly = Math.sin(a) * r;
  out.x = (p[0] + lx * p[2] + Math.sin(t * 0.35) * 0.06) * 1.25 * size;
  out.y = cy + Math.max(-0.22, p[1] + ly * p[2] * (1 + 0.04 * Math.sin(t * 0.8 + p[0] * 5))) * size;
  const under = p[1] + ly * p[2] < -0.22; // bulutun altı düz
  out.b = under ? 0 : 0.25 + 0.75 * clamp(0.45 + ly * 0.5 - lx * 0.25);
  out.hue = 'ice';
}
function sun(i, t, out, cx, cy, size = 1) {
  const a = noise(i, 4) * Math.PI * 2;
  if (noise(i, 5) < 0.62) {
    const r = Math.sqrt(noise(i, 6)) * 0.46 * size;
    out.x = cx + Math.cos(a + t * 0.05) * r;
    out.y = cy + Math.sin(a + t * 0.05) * r;
    out.b = 0.65 + 0.35 * Math.sin(t * 1.3 + r * 14) ** 2;
  } else {
    const ray = (Math.floor(noise(i, 4) * 12) / 12) * Math.PI * 2 + t * 0.12;
    const out01 = wrap(noise(i, 7) + t * 0.12);
    const r = (0.58 + out01 * 0.42) * size;
    const side = (noise(i, 8) - 0.5) * 0.07 * size;
    out.x = cx + Math.cos(ray) * r - Math.sin(ray) * side;
    out.y = cy + Math.sin(ray) * r + Math.cos(ray) * side;
    out.b = 0.9 * (1 - out01);
  }
  out.hue = 'sun';
}
function moon(i, t, out) {
  if (noise(i, 5) > 0.8) { // yıldızlar
    out.x = (noise(i, 6) - 0.5) * 2.6;
    out.y = 0.35 + (noise(i, 7) - 0.5) * 1.9;
    out.b = noise(i, 9) > 0.35 ? 0 : 0.35 + 0.5 * Math.sin(t * (0.5 + noise(i, 8)) + i) ** 2;
  } else {
    // Hilal: diskin, kaydırılmış ikinci diskin dışında kalan kısmı.
    const y = (noise(i, 6) * 2 - 1) * 0.96;
    const left = -Math.sqrt(1 - y * y);
    const inner = 0.42 - Math.sqrt(Math.max(0, 0.92 - y * y));
    const x = left + (Math.max(inner, left) - left) * noise(i, 7);
    out.x = 0.12 + x * 0.62;
    out.y = 0.4 + y * 0.62;
    out.b = 0.95 - 0.5 * noise(i, 7);
  }
  out.hue = 'ice';
}
function rain(i, t, view, out, speed) {
  const fall = wrap(noise(i, 10) + t * speed * (0.8 + noise(i, 11) * 0.4));
  const lane = Math.floor(noise(i, 12) * 46) / 46;
  const top = 0.42;
  out.x = (lane - 0.5) * 2.1 - fall * 0.16;
  out.y = top - fall * (top + 1.05);
  out.b = 0.25 + 0.65 * wrap(noise(i, 10) * 7) * (1 - step(0.85, 1, fall));
  out.hue = 'ice';
}
function snow(i, t, view, out) {
  const fall = wrap(noise(i, 10) + t * 0.09 * (0.7 + noise(i, 11) * 0.6));
  out.x = (noise(i, 12) - 0.5) * 2.3 + Math.sin(t * 0.9 + i) * 0.07;
  out.y = 0.42 - fall * 1.47;
  out.b = noise(i, 13) > 0.45 ? 0 : 0.95 * (1 - step(0.85, 1, fall));
  out.hue = 'ice';
}
const share = (i, limit) => noise(i, 20) < limit;
function sunBehindCloud(i, t, out) {
  sun(i, t, out, 0.45, 0.72, 0.72);
  if (out.y < 0.5 && out.x < 0.95) out.b = 0;
}

const SCENES = {
  clear: (i, t, view, out) => sun(i, t, out, 0, 0.4, 1.05),
  night: (i, t, view, out) => moon(i, t, out),
  partly: (i, t, view, out) => (share(i, 0.4) ? sunBehindCloud(i, t, out) : cloud(i, t, out, 0.25)),
  cloud: (i, t, view, out) => cloud(i, t, out, 0.4, 1.1),
  fog: (i, t, view, out) => {
    const row = Math.floor(noise(i, 1) * 11);
    const u = wrap(noise(i, 2) + t * (row % 2 ? 0.02 : -0.016));
    out.x = (u - 0.5) * 2.5;
    out.y = 1.05 - row * 0.15 + Math.sin(u * 9 + t * 0.6 + row) * 0.04;
    out.b = (0.25 + 0.4 * Math.sin(u * Math.PI * 3 + row * 1.7) ** 2) * Math.sin(u * Math.PI);
    out.hue = 'ice';
  },
  rain: (i, t, view, out) => (share(i, 0.55) ? cloud(i, t, out, 0.68) : rain(i, t, view, out, 0.75)),
  snow: (i, t, view, out) => (share(i, 0.55) ? cloud(i, t, out, 0.68) : snow(i, t, view, out)),
  storm: (i, t, view, out) => {
    const flash = wrap(t / 2.7) < 0.09 || (wrap(t / 2.7) > 0.14 && wrap(t / 2.7) < 0.2);
    if (share(i, 0.5)) {
      cloud(i, t, out, 0.68);
      out.b *= flash ? 1.3 : 0.6;
    } else if (share(i, 0.62)) { // şimşek: köşeli yol
      const path = [[0.1, 0.5], [-0.12, 0.02], [0.08, 0.02], [-0.2, -0.75]];
      const s = noise(i, 14) * 3;
      const k = Math.floor(s);
      const f = s - k;
      out.x = path[k][0] + (path[k + 1][0] - path[k][0]) * f + (noise(i, 15) - 0.5) * 0.05;
      out.y = path[k][1] + (path[k + 1][1] - path[k][1]) * f;
      out.b = flash ? 1 : 0.05;
      out.hue = 'sun';
    } else rain(i, t, view, out, 1);
  },
};

// Üstteki derece yazısına yer açmak için hepsi biraz küçük ve aşağıda.
export const WEATHER_SCENES = Object.fromEntries(Object.entries(SCENES).map(([kind, scene]) => [kind, (i, t, view, out) => {
  scene(i, t, view, out);
  out.x *= 0.9;
  out.y = out.y * 0.88 - 0.26;
}]));
