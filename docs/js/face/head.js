// Minçu'nun kafası, sevimli bir köpek: birkaç yumuşak birleşmiş hacim. Önden ışın atıp yüzey noktalarını çıkarırız;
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

export const EYE = { x: 0.27, y: 0.12, r: 0.15 };
export const MOUTH = { y: -0.29, w: 0.23 };
export const EAR = { x: 0.5, y: 0.56 }; // kulağın başa bağlandığı, etrafında döndüğü yer
const EAR_TILT = 0.38;

function skull(x, y, z) {
  let d = egg(x, y, z, 0, 0.22, -0.05, 0.64, 0.56, 0.58);
  d = join(d, ball(x, y, z, 0.27, -0.1, 0.18, 0.31), 0.2);
  d = join(d, ball(x, y, z, 0.2, 0.36, 0.38, 0.12), 0.15);
  d = join(d, egg(x, y, z, 0, -0.18, 0.48, 0.27, 0.2, 0.34), 0.14);
  d = join(d, ball(x, y, z, 0.12, -0.24, 0.64, 0.155), 0.08);
  return join(d, ball(x, y, z, 0, -0.4, 0.5, 0.11), 0.1);
}
const nose = (x, y, z) => egg(x, y, z, 0, -0.045, 0.84, 0.125, 0.088, 0.09);
function body(x, y, z) {
  const neck = rod(x, y, z, [0, -0.4, -0.2], [0, -1.2, -0.2], 0.36);
  return join(neck, egg(x, y, z, 0, -1.45, -0.2, 0.78, 0.5, 0.45), 0.3);
}
const collar = (x, y, z) => Math.max(rod(x, y, z, [0, -0.4, -0.2], [0, -1.2, -0.2], 0.42), Math.abs(y + 0.68) - 0.055);
const tag = (x, y, z) => egg(x, y, z, 0, -0.82, 0.27, 0.1, 0.1, 0.04);
function ear(x, y, z) {
  // Yukarıdan dışa doğru sarkan yassı damla.
  const dx = x - EAR.x;
  const dy = y - EAR.y;
  const u = dx * Math.cos(EAR_TILT) + dy * Math.sin(EAR_TILT);
  const v = dy * Math.cos(EAR_TILT) - dx * Math.sin(EAR_TILT);
  return join(egg(u, v, z, 0, -0.48, 0.06, 0.2, 0.3, 0.11), egg(u, v, z, 0, -0.16, 0, 0.13, 0.26, 0.12), 0.15);
}
const PARTS = { head: skull, nose, ear, body, collar, tag };

function surface(px, y, z) {
  const x = Math.abs(px); // köpek simetrik
  let part = 'head';
  let d = Infinity;
  for (const [name, shape] of Object.entries(PARTS)) {
    const v = shape(x, y, z);
    if (v < d) { d = v; part = name; }
  }
  return { d, part };
}

const near = (x, y, cx, cy, r) => len(Math.abs(x) - cx, y - cy) < r;
// Göz, burun, ağız ve künye daha ince karakterlerle çizilir.
const isDetail = (x, y) => near(x, y, EYE.x, EYE.y, EYE.r * 1.15)
  || (x / 0.3) ** 2 + ((y + 0.22) / 0.27) ** 2 < 1 || near(x, y, 0, -0.82, 0.12);

export function sampleHead(stepX = 0.027, stepY = 0.036) {
  const points = [];
  scan(stepX, stepY, false);
  scan(stepX * 0.55, stepY * 0.55, true);
  // Dil: ağız açılınca uzayan küçük bir yama; u, v kendi içindeki yeri.
  for (let v = 0; v <= 1; v += stepY * 2.2) {
    for (let u = -1; u <= 1; u += stepX * 5) {
      if (v > 0.6 && len(u, (v - 0.6) / 0.4) > 1) continue;
      points.push({ x: u * (0.075 + 0.02 * Math.sin(v * Math.PI)), y: MOUTH.y, z: 0.72, nx: u * 0.5, ny: 0, nz: 0.85, part: 'tongue', u, v, size: 0.62 });
    }
  }
  return points;

  function scan(dx, dy, fine) {
    const e = 0.002;
    for (let y = 1; y > -1.5; y -= dy) {
      for (let k = -Math.floor(1.1 / dx); k * dx <= 1.1; k += 1) {
        const x = k * dx;
        if (isDetail(x, y) !== fine) continue;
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
