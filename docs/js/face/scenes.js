// Sahneler. Her biri aynı karakterleri (i = 0..n-1) t anında bir yere koyar:
// out = { x, y, b (parlaklık 0..1), hue (renk adı, face.js'teki COLORS) }. Sahne değişince karakterler süzülerek yer değiştirir.
import { MODELS } from './head.js';

// Tekrarlanabilir rastgele sayı: karakter hep aynı yolu izler.
export function noise(i, k = 0) {
  const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
const wrap = (v) => v - Math.floor(v);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
// a'dan b'ye giderken 0'dan 1'e yumuşak geçiş (a > b de olabilir).
const step = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/*
 * Yüzler. pose: { yaw, pitch, roll (baş eğme), lookX, lookY, lid (1 açık), mouth (0..1),
 * ears (0 dinlenirken, 1 kalkık), glow }
 */
function eyeLight(u, v, pose, out, slit) {
  // u, v: göz merkezine göre, yarıçap birimi. İri koyu göz, iki ışıltı, altta ince altın halka.
  const r = Math.hypot(u, v);
  if (r > 1.15) return null;
  const top = pose.lid * 2 - 1; // kapağın indiği yer
  if (v > top) return Math.abs(v - Math.max(top, -0.3) - 0.12 * (u * u - 0.5)) < 0.13 ? 0.06 : 0.55;
  if (pose.lid < 0.3) return 0.06;
  const x = u - pose.lookX * 0.16;
  const y = v - pose.lookY * 0.14;
  if (Math.hypot(x + 0.28, y - 0.32) < (slit ? 0.24 : 0.33)) { out.hue = 'ice'; return 1.2; }
  if (Math.hypot(x - 0.32, y + 0.3) < 0.16) return 1;
  if (r > 0.93) return 0.05;
  if (slit) { // renkli göz, dikey göz bebeği
    if ((x / 0.34) ** 2 + (y / 0.78) ** 2 < 1) return 0.02;
    out.hue = slit;
    return 0.75;
  }
  const iris = Math.hypot(x, y);
  if (iris > 0.66 && iris < 0.86 && y < -0.1) { out.hue = 'sun'; return 0.4; }
  return 0.02;
}

// Burundan inen çizgi ve iki yana kıvrılan gülümseme.
function muzzleLine(x, y, mouth, top) {
  const a = Math.abs(x);
  if (a < 0.013 && y < top && y > mouth.y) return true;
  if (a > mouth.w) return false;
  return Math.abs(y - (mouth.y - 0.06 * Math.sin((a / mouth.w) * Math.PI * 1.3))) < 0.02;
}
const muzzle = (p, cy, rx, ry) => 1 - ((p.x / rx) ** 2 + ((p.y - cy) / ry) ** 2);
const shiny = (p, cy, rim) => (Math.hypot(p.x + 0.035, p.y - cy) < 0.032 ? 1.1 : 0.07 + rim * 0.5);

const METAL = 'sun'; // robotun metal rengi

// Her yüzün renkleri. b: ışıktan gelen parlaklık; dönen değer yeni parlaklıktır.
const PAINT = {
  ciddi(p, b, o) {
    const { x, y } = p;
    const a = Math.abs(x);
    const { pose, t, out, rim } = o;
    const { eye, mouth } = MODELS.ciddi;
    if (p.part === 'disc') {
      const r = Math.hypot(y - 0.08, p.z + 0.08);
      out.hue = pose.ears > 0.5 ? 'ice' : METAL;
      return r > 0.1 ? 0.5 + 0.5 * pose.ears : 0.12;
    }
    // Göz: ortada parlak ışık, çevresinde koyu halka ve metal çerçeve. Üstten düz kesik, ciddi bakar.
    const r = Math.hypot(a - eye.x, y - eye.y) / eye.r;
    if (p.z > 0.2 && r < 1.3 && (p.part === 'head' || p.part === 'lens')) {
      if (r > 1) { out.hue = METAL; return 0.95; }
      const v = (y - eye.y) / eye.r;
      const inward = (eye.x - a) / eye.r;
      if (v > Math.min(0.62 - inward * 0.2, pose.lid * 2 - 1) || -v > pose.lid * 1.1) { out.hue = METAL; return 0.3; }
      out.hue = 'ice';
      const q = Math.hypot((x - Math.sign(x) * eye.x) / eye.r - pose.lookX * 0.18, v - pose.lookY * 0.12);
      if (q < 0.26) return 1.3;
      if (q < 0.4) return 0.35;
      return q < 0.74 ? 0.9 : 0.05;
    }
    if (p.part === 'neck') { out.hue = 'steel'; return b * (Math.cos(y * 70) > 0 ? 1.5 : 0.5); }
    if (p.part === 'piston') { out.hue = METAL; return b * 1.2; }
    if (p.part === 'shell') { out.hue = 'steel'; return b * 0.7 + rim * 0.4 + 0.06; }
    out.hue = METAL;
    if (p.part === 'armor') return a < 0.012 || Math.abs(y + 1.22 - a * 0.3) < 0.016 ? 0.04 : b * 1.1 + 0.06;
    // Ağız: dar bir ızgara; konuşurken çubukları ses gibi yükselir.
    if (a < mouth.w && Math.abs(y - mouth.y) < 0.055) {
      const level = 0.012 + pose.mouth * 0.045 * (0.5 + 0.5 * Math.sin(a * 60 - t * 17)) * (1 - 0.5 * (a / mouth.w));
      out.hue = 'ice';
      if (Math.abs(y - mouth.y) < level) return pose.mouth > 0.08 ? 1.2 : 0.55;
      return 0.03;
    }
    if (a < 0.009 && y > 0.36) return 0.08; // alın eki
    if (Math.abs(y + 0.2 - a * 0.25) < 0.01 && a > 0.12) return 0.08; // çene eki
    return b * 1.35 + 0.17;
  },
  kopek(p, b, o) {
    const { pose, out, rim, side } = o;
    if (p.part === 'ear') { out.hue = 'sun'; return b * 0.85; }
    // Koyu, ıslak burun: üstünde parlak nokta.
    if (p.part === 'nose') return shiny(p, -0.012, rim);
    if (p.part !== 'head') return b;
    // Bir gözünün çevresi altın rengi yama.
    if (((p.x - 0.31) / 0.27) ** 2 + ((p.y - 0.19) / 0.31) ** 2 < 1) out.hue = 'sun';
    const white = muzzle(p, -0.24, 0.34, 0.27);
    b = eyeAt('kopek', p, side, pose, out) ?? b;
    if (white > 0) b = b * 1.25 + 0.22 * step(0, 0.35, white);
    return p.z > 0.4 && muzzleLine(p.x, p.y, MODELS.kopek.mouth, -0.13) ? 0.03 : b;
  },
  kedi(p, b, o) {
    const { pose, out, side } = o;
    const a = Math.abs(p.x);
    if (p.part === 'whisker') { out.hue = 'white'; return 0.8 * (1 - p.u * 0.6); }
    if (p.part === 'nose') { out.hue = 'pink'; return 0.55 + b * 0.5; }
    out.hue = 'sun';
    if (p.part === 'ear') {
      if (p.nz > 0.5 && Math.abs(a - 0.47) < 0.07 && p.y > 0.55 && p.y < 0.76) out.hue = 'pink';
      return b;
    }
    if (p.part === 'body') return b;
    const eye = eyeAt('kedi', p, side, pose, out, 'leaf');
    if (eye !== null) return eye;
    const white = muzzle(p, -0.24, 0.3, 0.19);
    if (white > 0) { out.hue = 'white'; b = b * 1.15 + 0.15; }
    if (p.z > 0.3 && muzzleLine(p.x, p.y, MODELS.kedi.mouth, -0.13)) return 0.03;
    // Tekir çizgileri: alında üç, yanaklarda ikişer
    if (p.y > 0.36 && (a < 0.028 || Math.abs(a - 0.12 - (p.y - 0.36) * 0.12) < 0.026)) return b * 0.2;
    if (a > 0.44 && (Math.abs(p.y + 0.02 - (a - 0.44) * 0.3) < 0.025 || Math.abs(p.y + 0.14 - (a - 0.44) * 0.2) < 0.025)) return b * 0.2;
    return b;
  },
  panda(p, b, o) {
    const { pose, out, rim, side } = o;
    const a = Math.abs(p.x);
    out.hue = 'white';
    // Aynada siyah görünmez: siyah yerler koyu mavi kenarla belli olur.
    if (p.part === 'ear') { out.hue = 'steel'; return 0.16 + rim * 0.6; }
    if (p.part === 'nose') return shiny(p, -0.075, rim);
    if (p.part === 'body') { out.hue = 'steel'; return 0.12 + b * 0.35; }
    const eye = eyeAt('panda', p, side, pose, out);
    if (eye !== null) return eye < 0.05 ? 0.03 : eye;
    const u = (a - 0.29) * 0.85 + (p.y - 0.07) * 0.5;
    const v = (p.y - 0.07) * 0.85 - (a - 0.29) * 0.5;
    if ((u / 0.165) ** 2 + (v / 0.225) ** 2 < 1) { out.hue = 'steel'; return 0.2; }
    if (p.z > 0.4 && muzzleLine(p.x, p.y, MODELS.panda.mouth, -0.15)) return 0.03;
    return b * 1.1;
  },
  ejderha(p, b, o) {
    const { pose, out, side, t } = o;
    const a = Math.abs(p.x);
    if (p.part === 'horn' || p.part === 'crest') {
      out.hue = 'sun';
      return p.part === 'horn' && Math.sin(p.y * 48) > 0.6 ? b * 0.45 : b;
    }
    if (p.part === 'ear') { out.hue = 'pink'; return b * 0.9; }
    out.hue = 'leaf';
    if (p.part === 'body') { // karnında açık renkli pullar
      if (a < 0.26) { out.hue = 'sun'; return Math.sin(p.y * 40) > 0.7 ? b * 0.2 : b; }
      return b;
    }
    const eye = eyeAt('ejderha', p, side, pose, out, 'sun');
    if (eye !== null) return eye;
    if (p.z > 0.6 && Math.hypot((a - 0.12) / 0.045, (p.y + 0.055) / 0.03) < 1) return pose.mouth > 0.6 ? 0.5 + 0.5 * Math.sin(t * 20) : 0.03;
    if (p.z > 0.25 && muzzleLine(p.x, p.y, MODELS.ejderha.mouth, -1)) return 0.03;
    const snout = muzzle(p, -0.18, 0.4, 0.26);
    if (snout > 0) b = b * 1.25 + 0.16 * step(0, 0.35, snout);
    const scale = Math.sin(p.x * 42 + Math.floor(p.y * 14) * 1.6) * Math.sin(p.y * 44);
    return p.y > 0.05 && scale > 0.45 ? b * 0.6 : b;
  },
};
function eyeAt(name, p, side, pose, out, slit) {
  const { x, y, r } = MODELS[name].eye;
  if (p.z < 0.1) return null;
  return eyeLight(((Math.abs(p.x) - x) * side) / r, (p.y - y) / r, pose, out, slit);
}

export function faceScene(points, pose, name = 'ciddi') {
  const { mouth, ear } = MODELS[name];
  const paint = PAINT[name];
  const calm = name === 'ciddi';
  return (i, t, view, out) => {
    const p = points[i];
    if (!p) { // Bu yüzde kullanılmayan karakter
      out.x = (noise(i, 50) - 0.5) * 1.6;
      out.y = (noise(i, 51) - 0.5) * 2;
      out.b = 0;
      out.hue = 'ice';
      return;
    }
    let { x, y, z } = p;
    const side = x < 0 ? -1 : 1;
    const open = pose.mouth;
    out.hue = 'ice';
    out.size = p.size;

    if (p.part === 'tongue') {
      y = mouth.y - 0.035 - p.v * open * 0.25;
      z += p.v * 0.06;
    } else if (p.part === 'head' && y < mouth.y - 0.02 && z > 0.25 && (calm || Math.abs(x) < mouth.w + 0.01)) {
      y -= open * (calm ? 0.035 : 0.13); // alt çene
    } else if (p.part === 'ear') {
      // Kulak bağlandığı yerin etrafında kalkar; uçlar hafifçe sallanır.
      const down = clamp(Math.hypot(x - ear.x * side, y - ear.y) / 0.8);
      const lift = (pose.ears * ear.lift + Math.sin(t * 1.7 + side) * 0.03 * down) * side;
      const dx = x - ear.x * side;
      const dy = y - ear.y;
      x = ear.x * side + dx * Math.cos(lift) - dy * Math.sin(lift);
      y = ear.y + dy * Math.cos(lift) + dx * Math.sin(lift);
    }

    const still = p.part === 'body' || p.part === 'collar' || p.part === 'tag' || p.part === 'armor' || p.part === 'neck' || p.part === 'piston';
    const turn = still ? 0.15 : 1; // gövde başla birlikte dönmez
    const cy = Math.cos(pose.yaw * turn);
    const sy = Math.sin(pose.yaw * turn);
    const cp = Math.cos(pose.pitch * turn);
    const sp = Math.sin(pose.pitch * turn);
    const x1 = x * cy + z * sy;
    const z1 = z * cy - x * sy;
    const y1 = y * cp - z1 * sp;
    const far = 4 / (4 - z1 * cp - y * sp);
    const cr = Math.cos(pose.roll * turn);
    const sr = Math.sin(pose.roll * turn);
    const pivot = -0.4;
    out.x = (x1 * cr - (y1 - pivot) * sr) * far * 1.08;
    out.y = ((y1 - pivot) * cr + x1 * sr + pivot) * far * 1.08 + 0.2;

    const nx = p.nx * cy + p.nz * sy;
    const nz = p.nz * cy - p.nx * sy;
    const key = Math.max(0, -nx * 0.4 + p.ny * 0.48 + nz * 0.68);
    const rim = (1 - clamp(nz)) ** 2;
    // Hayvanlarda tüy dokusu, ciddi yüzde düzgün yüzey ve daha sert ışık
    let b = calm
      ? 0.1 + key ** 2.2 * 0.8 + rim * 0.25
      : (0.2 + key ** 1.5 * 0.68 + rim * 0.3) * (0.82 + 0.3 * noise(i, 40));

    if (p.part === 'tongue') {
      out.hue = 'pink';
      b = open < 0.12 ? 0 : (Math.abs(p.u) < 0.16 ? 0.5 : 0.85);
    } else if (p.part === 'collar') {
      out.hue = name === 'kedi' ? 'ice' : 'pink';
      b = 0.45 + key * 0.55;
    } else if (p.part === 'tag') {
      out.hue = 'sun';
      b = 0.75 + 0.25 * Math.sin(t * 2 + p.x * 20);
    } else {
      b = paint(p, b, { pose, t, out, rim, side });
    }
    if (p.part === 'body') b *= 0.12 + 0.88 * step(-0.4, -0.72, p.y); // çene altı gölge
    const scan = 0.92 + 0.08 * Math.sin(p.y * 9 - t * 2.4); // eski ekran taraması
    out.b = b * scan * pose.glow * step(-1.42, -1, p.y);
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

export const LIGHTNING_S = 2.7; // şimşek aralığı; gök gürültüsü de buna uyar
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
    const flash = wrap(t / LIGHTNING_S) < 0.09 || (wrap(t / LIGHTNING_S) > 0.14 && wrap(t / LIGHTNING_S) < 0.2);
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
  out.size = noise(i, 60) < 0.45 ? 0.62 : 1;
  scene(i, t, view, out);
  out.x *= 0.9;
  out.y = out.y * 0.88 - 0.26;
}]));
