// Minçu'nun kafası: birkaç yumuşak birleşmiş hacim. Önden ışın atıp yüzey noktalarını çıkarırız;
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
const carve = (a, b, k) => -join(-a, b, k);

export const EYE = { x: 0.25, y: 0.1, r: 0.165 };
export const MOUTH = { y: -0.4, w: 0.23 };

export function headDistance(px, y, z) {
  const x = Math.abs(px); // yüz simetrik
  let d = egg(x, y, z, 0, 0.3, -0.05, 0.66, 0.66, 0.68);
  d = join(d, egg(x, y, z, 0, -0.2, 0.08, 0.5, 0.58, 0.5), 0.25);
  d = join(d, ball(x, y, z, 0, -0.62, 0.3, 0.15), 0.2);
  d = join(d, ball(x, y, z, 0.3, -0.16, 0.36, 0.17), 0.15);
  d = join(d, rod(x, y, z, [0, 0.36, 0.56], [0.32, 0.33, 0.46], 0.06), 0.12);
  d = carve(d, ball(x, y, z, EYE.x, EYE.y, 0.7, 0.17), 0.1);
  d = join(d, rod(x, y, z, [0, 0.14, 0.56], [0, -0.13, 0.68], 0.055), 0.1);
  d = join(d, ball(x, y, z, 0, -0.15, 0.68, 0.085), 0.06);
  d = join(d, egg(x, y, z, 0.66, 0.05, -0.08, 0.08, 0.18, 0.12), 0.05);
  d = join(d, rod(x, y, z, [0, -0.7, -0.15], [0, -1.4, -0.2], 0.27), 0.12);
  return join(d, egg(x, y, z, 0, -1.55, -0.25, 1, 0.3, 0.35), 0.25);
}

export function sampleHead(stepX = 0.027, stepY = 0.036) {
  const points = [];
  const e = 0.002;
  const inEye = (x, y) => Math.hypot(Math.abs(x) - EYE.x, y - EYE.y) < EYE.r * 1.12;
  const inMouth = (x, y) => (x / 0.26) ** 2 + ((y - MOUTH.y + 0.02) / 0.15) ** 2 < 1;
  const detail = (x, y) => inEye(x, y) || inMouth(x, y);
  scan(stepX, stepY, false);
  scan(stepX * 0.55, stepY * 0.55, true); // göz ve ağız daha ince karakterlerle
  return points;

  function scan(dx, dy, fine) {
    for (let y = 1; y > -1.5; y -= dy) {
      for (let x = -1; x <= 1; x += dx) {
        if (detail(x, y) !== fine) continue;
        let z = 1;
        let d = 1;
        for (let i = 0; i < 80 && d > 0.002 && z > -0.7; i += 1) {
          d = headDistance(x, y, z);
          z -= d * 0.8;
        }
        if (d > 0.004) continue;
        const n = [
          headDistance(x + e, y, z) - headDistance(x - e, y, z),
          headDistance(x, y + e, z) - headDistance(x, y - e, z),
          headDistance(x, y, z + e) - headDistance(x, y, z - e),
        ];
        const l = len(...n) || 1;
        points.push({ x, y, z, nx: n[0] / l, ny: n[1] / l, nz: n[2] / l, size: fine ? 0.62 : 1 });
      }
    }
  }
}
