// Minçu'nun asıl görünüşü: yüzü olmayan, ışıktan bir varlık. İnce ışık telleri yukarı akar ve
// belli belirsiz bir siluet örer; karakterler tellerin üstünde kıvılcım gibi yükselir.
import { noise } from './scenes.js';

const STRANDS = 72;
const STEPS = 72;
const BOTTOM = -1.3;
const TOP = 1.3;
const HEART = 0.16;
const HEAD = 0.74;
const bump = (y, at, r) => Math.exp(-(((y - at) / r) ** 2));
const clamp = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };

// Siluetin yarı genişliği: üstte ince hüzme, baş, omuzlar, aşağı doğru açılan etek.
const width = (y) => 0.03 + 0.14 * bump(y, HEAD - 0.02, 0.17) + 0.43 * bump(y, 0.3, y > 0.3 ? 0.17 : 0.62)
  + 0.55 * smooth(-0.35, -1.4, y);

/*
 * k. telin y yüksekliğindeki yeri. out: { x, b, warm }
 * pose: { flow (akışın ilerlemesi), voice (konuşma 0..1), open (dinlerken 1), glow }
 */
export function strand(k, y, t, pose, out) {
  const own = noise(k, 70);
  const angle = own * Math.PI * 2 + y * (1.1 + noise(k, 71) * 1.3) - pose.flow * (0.35 + noise(k, 72) * 0.4);
  const depth = Math.cos(angle); // 1 önde, -1 arkada
  const veil = noise(k, 69) > 0.8; // gövdenin dışında süzülen soluk tüller
  const radius = veil ? 1.2 + noise(k, 73) * 0.7 : 0.25 + 0.75 * Math.sqrt(noise(k, 73));
  const breath = 1 + 0.05 * Math.sin(t * 0.9 + y * 2) + pose.open * 0.16;
  // Konuşurken kalpten yukarı ve aşağı dalga yayılır.
  const away = Math.abs(y - HEART);
  const wave = pose.voice * 0.075 * Math.sin(away * 17 - t * 13 + own * 1.5) * Math.exp(-away * 1.3);
  const drift = 0.05 * Math.sin(y * 2.3 + pose.flow * 0.8 + own * 5) * smooth(0.2, -1.2, y);
  out.x = Math.sin(angle) * width(y) * radius * breath + wave + drift;
  const ends = smooth(BOTTOM, -0.5, y) * (veil ? 0.45 * smooth(0.95, 0.4, y) : 1);
  out.b = ends * (0.3 + 0.35 * (depth + 1)) * (0.75 + 0.25 * Math.sin(y * 5 - pose.flow * 2.4 + own * 20));
  out.warm = bump(y, HEART, 0.38) + 0.7 * bump(y, HEAD, 0.2) > 0.08 + noise(k, 74) * 0.85;
}

// Tellerin üstünde yükselen karakterler.
export function beingScene(pose) {
  const s = {};
  return (i, t, view, out) => {
    const k = Math.floor(noise(i, 75) * STRANDS);
    const u = noise(i, 76) + pose.flow * (0.012 + noise(i, 77) * 0.03);
    const y = BOTTOM + (u - Math.floor(u)) * (TOP - BOTTOM);
    strand(k, y, t, pose, s);
    const loose = noise(i, 78) ** 6; // birkaçı silüetten uzağa savrulur
    out.x = s.x + (noise(i, 79) - 0.5) * (0.02 + loose * 0.9);
    out.y = y;
    out.size = 0.5;
    out.hue = s.warm ? 'sun' : 'ice';
    const spark = noise(i, 80);
    out.b = s.b * pose.glow * smooth(1.27, 0.85, y) * (spark > 0.93 ? 1.1 : spark * 0.6) * (1 - loose * 0.5);
  };
}

function glowSprite(rgb) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const fill = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (let k = 0; k <= 8; k += 1) fill.addColorStop(k / 8, `rgba(${rgb},${(1 - k / 8) ** 2.6})`);
  g.fillStyle = fill;
  g.fillRect(0, 0, 128, 128);
  return c;
}

// Karakterlerin altındaki yumuşak ışık. amount: 0 görünmez, 1 tam. Kenarlar tam siyah kalır.
export function createLight(ctx) {
  const white = glowSprite('255,250,238');
  const gold = glowSprite('255,190,90');
  const blue = glowSprite('90,190,255');
  const veil = ctx.createLinearGradient(0, -1.28, 0, -0.84);
  veil.addColorStop(0, 'rgba(0,0,0,1)');
  veil.addColorStop(1, 'rgba(0,0,0,0)');
  const s = {};
  const LEVELS = 7;

  function blob(sprite, x, y, rx, ry, alpha, turn = 0) {
    ctx.save();
    ctx.globalAlpha = clamp(alpha);
    ctx.translate(x, -y);
    ctx.rotate(turn);
    ctx.drawImage(sprite, -rx, -ry, rx * 2, ry * 2);
    ctx.restore();
  }

  return (t, pose, amount, scale) => {
    if (amount < 0.01) return;
    const power = amount * pose.glow;
    const pulse = 1 + 0.06 * Math.sin(t * 0.9) + pose.voice * 0.35;
    ctx.save();
    ctx.translate(ctx.canvas.width / 2, ctx.canvas.height / 2);
    ctx.scale(scale, scale);
    ctx.globalCompositeOperation = 'lighter';

    // Hale, yukarıdan inen hüzme ve gövdenin ışığı
    blob(blue, 0, 0.1, 0.95, 1.25, 0.26 * power);
    blob(blue, 0, HEAD, 0.6 + pose.open * 0.12, 0.6 + pose.open * 0.12, 0.3 * power);
    blob(white, 0, 0.35, 0.06, 0.92, 0.4 * power);
    // Başın çevresinde yavaşça dönen ışınlar
    for (let k = 0; k < 18; k += 1) {
      const long = 0.42 + 0.3 * noise(k, 81) * (0.7 + 0.3 * Math.sin(t * 0.5 + k * 2)) + pose.open * 0.12;
      const turn = (k / 18) * Math.PI * 2 + pose.flow * 0.05;
      blob(k % 3 ? blue : gold, Math.sin(turn) * long * 0.62, HEAD + Math.cos(turn) * long * 0.62, 0.014, long * 0.55, 0.42 * power, turn);
    }

    // Işık telleri: parlaklığa göre kümelenip az sayıda çizgide toplanır.
    ctx.lineJoin = 'round';
    for (let group = 0; group < 8; group += 1) {
      const paths = {};
      for (let k = group; k < STRANDS; k += 8) {
        let px = 0;
        let before = null;
        for (let n = 0; n <= STEPS; n += 1) {
          const y = BOTTOM + (n / STEPS) * (TOP - BOTTOM);
          strand(k, y, t, pose, s);
          const level = Math.min(LEVELS, Math.round(s.b * LEVELS));
          if (n && level > 0) {
            const key = level + (s.warm ? 10 : 0);
            paths[key] ??= new Path2D();
            if (key !== before) paths[key].moveTo(px, -(y - (TOP - BOTTOM) / STEPS));
            paths[key].lineTo(s.x, -y);
            before = key;
          } else before = null;
          px = s.x;
        }
      }
      for (const [key, path] of Object.entries(paths)) {
        const warm = key > 10;
        const b = ((key % 10) / LEVELS) * power;
        ctx.strokeStyle = warm ? 'rgb(255,214,140)' : 'rgb(120,205,255)';
        ctx.globalAlpha = clamp(b * 0.09);
        ctx.lineWidth = 0.026;
        ctx.stroke(path);
        ctx.globalAlpha = clamp(b * 0.42);
        ctx.lineWidth = 0.0045;
        ctx.stroke(path);
      }
    }

    // Hüzme yukarı doğru yumuşakça söner
    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = 1;
    ctx.fillStyle = veil;
    ctx.fillRect(-1, -1.32, 2, 0.5);
    ctx.globalCompositeOperation = 'lighter';

    // Kalp ve baş: en parlak yerler
    blob(gold, 0, HEART, 0.42 * pulse, 0.5 * pulse, 0.55 * power);
    blob(white, 0, HEART, 0.15 * pulse, 0.2 * pulse, 0.95 * power);
    blob(gold, 0, HEAD, 0.27, 0.32, 0.5 * power);
    blob(white, 0, HEAD, 0.13, 0.17, 0.85 * power);
    ctx.restore();
  };
}
