// Minçu'nun yüzleri: varsayılan ciddi yüz ve çocuklar için hayvanlar. Her biri birkaç yumuşak birleşmiş hacim. Önden ışın atıp yüzey noktalarını çıkarırız;
// her nokta ekranda bir karakter olur. x sağ, y yukarı, z izleyiciye doğru.
const len = Math.hypot;
const ball = (x, y, z, cx, cy, cz, r) => len(x - cx, y - cy, z - cz) - r;
function egg(x, y, z, cx, cy, cz, rx, ry, rz) {
  const a = (x - cx) / rx;
  const b = (y - cy) / ry;
  const c = (z - cz) / rz;
  return (len(a, b, c) - 1) * Math.min(rx, ry, rz);
}
function rod(x, y, z, a, b, r) {
  const d = b.map((v, i) => v - a[i]);
  const p = [x - a[0], y - a[1], z - a[2]];
  const t = Math.max(0, Math.min(1, (p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2)));
  return len(p[0] - d[0] * t, p[1] - d[1] * t, p[2] - d[2] * t) - r;
}
function join(a, b, k) {
  const h = Math.max(0, k - Math.abs(a - b)) / k;
  return Math.min(a, b) - (h * h * k) / 4;
}

const cut = (a, b, k) => -join(-a, b, k); // a'dan b'yi yumuşakça oyar

/* Ortak gövde */
function body(x, y, z) {
  const neck = rod(x, y, z, [0, -0.4, -0.2], [0, -1.2, -0.2], 0.36);
  return join(neck, egg(x, y, z, 0, -1.45, -0.2, 0.78, 0.5, 0.45), 0.3);
}
const collar = (x, y, z) => Math.max(rod(x, y, z, [0, -0.4, -0.2], [0, -1.2, -0.2], 0.42), Math.abs(y + 0.68) - 0.055);
const tag = (x, y, z) => egg(x, y, z, 0, -0.82, 0.27, 0.1, 0.1, 0.04);

/* Ciddi yüz: keskin hatlı bir yüz, alnı ve yanları saran miğfer, kulaklarda halkalar. */
function calmFace(x, y, z) {
  let d = egg(x, y, z, 0, 0.24, -0.06, 0.5, 0.62, 0.58);
  d = join(d, egg(x, y, z, 0, -0.3, 0.08, 0.36, 0.34, 0.42), 0.16);
  d = join(d, egg(x, y, z, 0, -0.56, 0.36, 0.13, 0.09, 0.12), 0.12);
  d = join(d, ball(x, y, z, 0.29, 0, 0.27, 0.13), 0.14);
  d = cut(d, egg(x, y, z, 0.2, 0.11, 0.6, 0.15, 0.09, 0.13), 0.07);
  d = join(d, rod(x, y, z, [0.07, 0.2, 0.53], [0.35, 0.27, 0.34], 0.045), 0.06);
  d = join(d, rod(x, y, z, [0, 0.2, 0.5], [0, -0.08, 0.62], 0.035), 0.08);
  d = join(d, egg(x, y, z, 0, -0.1, 0.61, 0.075, 0.045, 0.07), 0.05);
  return join(d, egg(x, y, z, 0, -0.32, 0.46, 0.14, 0.05, 0.05), 0.06);
}
function helmet(x, y, z) {
  const shell = join(egg(x, y, z, 0, 0.23, -0.08, 0.57, 0.68, 0.66), rod(x, y, z, [0, 0.62, 0.42], [0, 0.88, -0.1], 0.05), 0.08);
  const jaw = egg(x, y, z, 0, -0.26, -0.02, 0.47, 0.42, 0.44);
  // Yüz açıklığı: üstte ortası aşağı inen bir alın çizgisi, yanlarda çeneye daralan kenar.
  const opening = Math.max(y - 0.33 - x * 0.62, x - 0.41 - Math.min(0, y + 0.05) * 0.35);
  return Math.max(join(shell, jaw, 0.1), -opening);
}
const disc = (x, y, z) => Math.max(len(y - 0.08, z + 0.02) - 0.2, Math.abs(x - 0.6) - 0.07);
function armor(x, y, z) {
  const neck = rod(x, y, z, [0, -0.4, -0.16], [0, -1.2, -0.2], 0.27);
  return join(neck, egg(x, y, z, 0, -1.5, -0.2, 1.02, 0.55, 0.42), 0.16);
}

/* Köpek */
const EAR = { x: 0.5, y: 0.56 }; // kulağın başa bağlandığı, etrafında döndüğü yer
const EAR_TILT = 0.38;

function dogHead(x, y, z) {
  let d = egg(x, y, z, 0, 0.22, -0.05, 0.64, 0.56, 0.58);
  d = join(d, ball(x, y, z, 0.27, -0.1, 0.18, 0.31), 0.2);
  d = join(d, ball(x, y, z, 0.2, 0.36, 0.38, 0.12), 0.15);
  d = join(d, egg(x, y, z, 0, -0.18, 0.48, 0.27, 0.2, 0.34), 0.14);
  d = join(d, ball(x, y, z, 0.12, -0.24, 0.64, 0.155), 0.08);
  return join(d, ball(x, y, z, 0, -0.4, 0.5, 0.11), 0.1);
}
const dogNose = (x, y, z) => egg(x, y, z, 0, -0.045, 0.84, 0.125, 0.088, 0.09);
function dogEar(x, y, z) {
  // Yukarıdan dışa doğru sarkan yassı damla.
  const dx = x - EAR.x;
  const dy = y - EAR.y;
  const u = dx * Math.cos(EAR_TILT) + dy * Math.sin(EAR_TILT);
  const v = dy * Math.cos(EAR_TILT) - dx * Math.sin(EAR_TILT);
  return join(egg(u, v, z, 0, -0.48, 0.06, 0.2, 0.3, 0.11), egg(u, v, z, 0, -0.16, 0, 0.13, 0.26, 0.12), 0.15);
}

/* Kedi */
function catHead(x, y, z) {
  let d = egg(x, y, z, 0, 0.12, -0.05, 0.68, 0.56, 0.56);
  d = join(d, ball(x, y, z, 0.3, -0.12, 0.16, 0.3), 0.16);
  d = join(d, ball(x, y, z, 0.1, -0.2, 0.5, 0.13), 0.1);
  return join(d, ball(x, y, z, 0, -0.34, 0.42, 0.11), 0.1);
}
const catNose = (x, y, z) => egg(x, y, z, 0, -0.1, 0.62, 0.065, 0.045, 0.05);
function spike(x, y, z, a, b, r0, r1) { // a'dan b'ye incelen koni
  const d = b.map((v, i) => v - a[i]);
  const p = [x - a[0], y - a[1], z - a[2]];
  const t = Math.max(0, Math.min(1, (p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2)));
  return (len(p[0] - d[0] * t, p[1] - d[1] * t, p[2] - d[2] * t) - r0 - (r1 - r0) * t) * 0.8;
}
const catEar = (x, y, z) => spike(x, y, z, [0.4, 0.46, 0], [0.56, 0.93, 0], 0.21, 0.02);

/* Panda */
function pandaHead(x, y, z) {
  let d = egg(x, y, z, 0, 0.12, -0.05, 0.74, 0.62, 0.6);
  d = join(d, ball(x, y, z, 0.32, -0.14, 0.16, 0.34), 0.18);
  return join(d, egg(x, y, z, 0, -0.2, 0.48, 0.24, 0.17, 0.2), 0.14);
}
const pandaNose = (x, y, z) => egg(x, y, z, 0, -0.1, 0.67, 0.1, 0.062, 0.06);
const pandaEar = (x, y, z) => egg(x, y, z, 0.54, 0.62, -0.08, 0.21, 0.21, 0.12);

/* Ejderha */
function dragonHead(x, y, z) {
  let d = egg(x, y, z, 0, 0.18, -0.08, 0.56, 0.54, 0.54);
  d = join(d, ball(x, y, z, 0.27, 0.27, 0.27, 0.18), 0.1);
  d = join(d, ball(x, y, z, 0.3, -0.12, 0.12, 0.26), 0.16);
  d = join(d, egg(x, y, z, 0, -0.17, 0.45, 0.33, 0.21, 0.36), 0.16);
  d = join(d, ball(x, y, z, 0.13, -0.07, 0.72, 0.09), 0.08);
  return join(d, egg(x, y, z, 0, -0.38, 0.42, 0.22, 0.1, 0.26), 0.08);
}
const horn = (x, y, z) => join(
  spike(x, y, z, [0.27, 0.6, -0.05], [0.42, 0.78, -0.1], 0.1, 0.07),
  spike(x, y, z, [0.42, 0.78, -0.1], [0.4, 0.95, -0.05], 0.07, 0.015), 0.04);
const crest = (x, y, z) => Math.min(
  spike(x, y, z, [0, 0.66, 0.1], [0, 0.88, 0.05], 0.09, 0.015),
  spike(x, y, z, [0, 0.5, 0.36], [0, 0.66, 0.42], 0.06, 0.012));
const fin = (x, y, z) => Math.min(
  spike(x, y, z, [0.5, 0.18, -0.05], [0.95, 0.42, -0.12], 0.13, 0.015),
  spike(x, y, z, [0.5, 0.06, -0.05], [0.93, 0.1, -0.12], 0.11, 0.015),
  spike(x, y, z, [0.48, -0.04, -0.05], [0.82, -0.18, -0.12], 0.09, 0.015));

const near = (x, y, cx, cy, r) => len(Math.abs(x) - cx, y - cy) < r;
const oval = (x, y, cy, rx, ry) => (x / rx) ** 2 + ((y - cy) / ry) ** 2 < 1;

/*
 * eye: gözün yeri ve yarıçapı; mouth: ağız çizgisi, tongueZ: dilin derinliği (yoksa dil yok);
 * ear: kulağın etrafında döndüğü yer, lift: ne kadar kalktığı; detail: ince karakterle çizilen yerler
 */
export const MODELS = {
  ciddi: {
    parts: { head: calmFace, helmet, disc, armor },
    eye: { x: 0.2, y: 0.115, r: 0.125 },
    mouth: { y: -0.32, w: 0.15 },
    detail: (x, y) => Math.abs(x) < 0.42 && y < 0.5 && y > -0.62,
  },
  kopek: {
    parts: { head: dogHead, nose: dogNose, ear: dogEar, body, collar, tag },
    eye: { x: 0.27, y: 0.12, r: 0.15 },
    mouth: { y: -0.29, w: 0.23, tongueZ: 0.72 },
    ear: { ...EAR, lift: 0.42 },
    detail: (x, y) => near(x, y, 0.27, 0.12, 0.173) || oval(x, y, -0.22, 0.3, 0.27) || near(x, y, 0, -0.82, 0.12),
  },
  kedi: {
    parts: { head: catHead, nose: catNose, ear: catEar, body, collar, tag },
    eye: { x: 0.28, y: 0.12, r: 0.16 },
    mouth: { y: -0.25, w: 0.17, tongueZ: 0.56 },
    ear: { x: 0.4, y: 0.5, lift: 0.12 },
    whiskers: true,
    detail: (x, y) => near(x, y, 0.28, 0.12, 0.185) || oval(x, y, -0.2, 0.26, 0.2) || near(x, y, 0, -0.82, 0.12),
  },
  panda: {
    parts: { head: pandaHead, nose: pandaNose, ear: pandaEar, body },
    eye: { x: 0.27, y: 0.1, r: 0.115 },
    mouth: { y: -0.25, w: 0.16, tongueZ: 0.62 },
    ear: { x: 0.5, y: 0.5, lift: 0.08 },
    detail: (x, y) => near(x, y, 0.28, 0.08, 0.24) || oval(x, y, -0.18, 0.26, 0.2),
  },
  ejderha: {
    parts: { head: dragonHead, horn, crest, ear: fin, body },
    eye: { x: 0.27, y: 0.25, r: 0.145 },
    mouth: { y: -0.27, w: 0.29, tongueZ: 0.7 },
    ear: { x: 0.45, y: 0.1, lift: 0.3 },
    detail: (x, y) => near(x, y, 0.27, 0.25, 0.17) || oval(x, y, -0.2, 0.36, 0.24),
  },
};

export function sampleHead(name = 'ciddi', stepX = 0.027, stepY = 0.036) {
  const { parts, detail, mouth, whiskers } = MODELS[name];
  const shapes = Object.entries(parts);
  const points = [];
  function surface(px, y, z) {
    const x = Math.abs(px); // yüzler simetrik
    let part = '';
    let d = Infinity;
    for (const [key, shape] of shapes) {
      const v = shape(x, y, z);
      if (v < d) { d = v; part = key; }
    }
    return { d, part };
  }
  scan(stepX, stepY, false);
  scan(stepX * 0.55, stepY * 0.55, true);
  // Dil: ağız açılınca uzayan küçük bir yama; u, v kendi içindeki yeri.
  for (let v = 0; mouth.tongueZ && v <= 1; v += stepY * 2.2) {
    for (let u = -1; u <= 1; u += stepX * 5) {
      if (v > 0.6 && len(u, (v - 0.6) / 0.4) > 1) continue;
      points.push({ x: u * (0.075 + 0.02 * Math.sin(v * Math.PI)), y: mouth.y, z: mouth.tongueZ, nx: u * 0.5, ny: 0, nz: 0.85, part: 'tongue', u, v, size: 0.62 });
    }
  }
  for (const side of whiskers ? [-1, 1] : []) {
    for (const slope of [0.16, 0, -0.16]) {
      for (let k = 0; k <= 1; k += stepX) {
        points.push({ x: side * (0.2 + k * 0.68), y: -0.17 + slope * (0.25 + k), z: 0.5 - k * 0.3, nx: 0, ny: 0, nz: 1, part: 'whisker', u: k, size: 0.62 });
      }
    }
  }
  return points;

  function scan(dx, dy, fine) {
    const e = 0.002;
    for (let y = 1; y > -1.5; y -= dy) {
      for (let k = -Math.floor(1.1 / dx); k * dx <= 1.1; k += 1) {
        const x = k * dx;
        if (detail(x, y) !== fine) continue;
        let z = 1.1;
        let hit = { d: 1 };
        for (let i = 0; i < 90 && hit.d > 0.002 && z > -0.7; i += 1) {
          hit = surface(x, y, z);
          z -= hit.d * 0.75;
        }
        if (hit.d > 0.004) continue;
        const n = [
          surface(x + e, y, z).d - surface(x - e, y, z).d,
          surface(x, y + e, z).d - surface(x, y - e, z).d,
          surface(x, y, z + e).d - surface(x, y, z - e).d,
        ];
        const l = len(...n) || 1;
        points.push({ x, y, z, nx: n[0] / l, ny: n[1] / l, nz: n[2] / l, part: hit.part, size: fine ? 0.62 : 1 });
      }
    }
  }
}
