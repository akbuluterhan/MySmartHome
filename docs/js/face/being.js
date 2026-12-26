// Minçu'nun asıl görünüşü: yüzü olmayan, ışıktan bir küre. İnce ışık telleri küreyi sarar,
// karakterler tellerin üstünde kıvılcım gibi gezer. Ara sıra darbe almış gibi ezilip sünür.
import { noise } from './scenes.js';

const STRANDS = 64;
const STEPS = 60;
const RADIUS = 0.72;
const TURN = Math.PI * 2;
const clamp = (v) => Math.max(0, Math.min(1, v));

/*
 * Esneme: iki yay. stretch > 0 yukarı uzar, < 0 yana yayılır; dent, hit yönündeki çökmedir.
 * İkisi de salınarak sıfıra döner.
 */
export function createBounce(pose, random = Math.random) {
  Object.assign(pose, { stretch: 0, dent: 0, hit: 0 });
  let stretchV = 0;
  let dentV = 0;
  let wait = 2.5;
  return (dt, still = false) => {
    wait -= dt;
    if (wait <= 0 && !still) {
      wait = 4 + random() * 5;
      if (random() < 0.55) {
        // Top çarptı: yandan gelirse yukarı, üstten veya alttan gelirse yana sünür.
        const sideways = random() < 0.5;
        pose.hit = (sideways ? 0 : Math.PI / 2) + (random() < 0.5 ? Math.PI : 0) + (random() - 0.5) * 0.7;
        dentV = 3.4 + random() * 1.4;
        stretchV += (sideways ? 1 : -1) * (1.2 + random() * 0.6);
      } else stretchV += (random() < 0.5 ? 1 : -1) * (1.5 + random() * 0.7); // kendiliğinden sünme
    }
    for (let left = Math.min(dt, 0.1); left > 0; left -= 0.01) {
      const h = Math.min(left, 0.01);
      stretchV += (-26 * pose.stretch - 1.9 * stretchV) * h;
      pose.stretch += stretchV * h;
      dentV += (-60 * pose.dent - 5 * dentV) * h;
      pose.dent += dentV * h;
    }
  };
}

// Her telin değişmeyen özellikleri bir kez hesaplanır.
const TRAITS = Array.from({ length: STRANDS }, (_, k) => {
  const veil = noise(k, 69) > 0.86; // kürenin dışında süzülen soluk teller
  const tilt = Math.acos(1 - 2 * noise(k, 74));
  return {
    own: noise(k, 70),
    dim: veil ? 0.4 : 1,
    speed: (0.1 + noise(k, 72) * 0.16) * (noise(k, 71) > 0.5 ? 1 : -1),
    size: veil ? 1.08 + noise(k, 73) * 0.2 : 0.62 + 0.38 * Math.sqrt(noise(k, 73)),
    warm: 0.3 + noise(k, 78) * 0.62,
    cosT: Math.cos(tilt),
    sinT: Math.sin(tilt),
  };
});

// Küre üzerindeki noktayı ezer: vurulan yan içeri çöker, sonra bütünü sünür.
function squash(x, y, pose, out) {
  const hx = Math.cos(pose.hit);
  const hy = Math.sin(pose.hit);
  const facing = Math.max(0, (x * hx + y * hy) / RADIUS);
  const push = pose.dent * facing * facing * RADIUS;
  out.x = (x - hx * push) * Math.exp(-pose.stretch * 0.75);
  out.y = (y - hy * push) * Math.exp(pose.stretch);
}

/*
 * k. telin u (0..1) noktasındaki yeri. out: { x, y, b, warm }
 * pose: { flow (akışın ilerlemesi), voice (konuşma 0..1), open (dinlerken 1), stretch, dent, hit }
 */
export function strand(k, u, t, pose, out) {
  const { own, dim, speed, size: base, warm, cosT, sinT } = TRAITS[k];
  const a = u * TURN;
  // Eğik bir halka: kendi ekseninde ağır ağır döner, hafifçe dalgalanır.
  const spin = own * TURN + pose.flow * speed;
  const wavy = 0.05 * Math.sin(a * 3 + own * 30 + pose.flow * 0.9) + 0.035 * Math.sin(a * 5 - pose.flow * 0.7 + own * 11);
  const size = base + wavy;
  const cx = Math.cos(a);
  const cy = Math.sin(a);
  const cs = Math.cos(spin);
  const sn = Math.sin(spin);
  const x = cx * cs - cy * cosT * sn;
  const y = cx * sn + cy * cosT * cs;
  const depth = cy * sinT; // 1 önde, -1 arkada
  const flat = Math.hypot(x, y);
  const voice = pose.voice > 0.01 ? pose.voice * 0.07 * Math.sin(Math.atan2(y, x) * 7 - t * 9 + flat * 5) * flat : 0;
  const r = RADIUS * (size + voice) * (1 + 0.025 * Math.sin(t * 0.9) + pose.open * 0.12);
  squash(x * r, y * r, pose, out);
  out.b = (0.3 + 0.35 * (depth + 1)) * (0.72 + 0.28 * Math.sin(a * 2 - pose.flow * 2.4 + own * 20)) * dim;
  out.warm = flat * size < warm;
}

// Tellerin üstünde gezen karakterler.
export function beingScene(pose) {
  const s = {};
  const sparks = [];
  const spark = (i) => (sparks[i] ??= {
    k: Math.floor(noise(i, 75) * STRANDS),
    u: noise(i, 76),
    speed: 0.008 + noise(i, 77) * 0.02,
    loose: 1 + noise(i, 78) ** 8 * 0.35, // birkaçı küreden uzağa savrulur
    dx: (noise(i, 79) - 0.5) * 0.02,
    dy: (noise(i, 81) - 0.5) * 0.02,
    b: noise(i, 80) > 0.93 ? 1.1 : noise(i, 80) * 0.6,
  });
  return (i, t, view, out) => {
    const p = spark(i);
    strand(p.k, p.u + pose.flow * p.speed, t, pose, s);
    out.x = s.x * p.loose + p.dx;
    out.y = s.y * p.loose + p.dy;
    out.size = 0.5;
    out.hue = s.warm ? 'sun' : 'ice';
    out.b = s.b * pose.glow * p.b;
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
  const s = {};
  const LEVELS = 7;
  // Tellerin parıltısı küçük bir tuvalde çizilip büyütülür: zaten bulanık, ama çok daha hızlı.
  const small = document.createElement('canvas');
  const dim = small.getContext('2d');
  const SHRINK = 5;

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
    const wide = Math.exp(-pose.stretch * 0.75) * (1 + pose.open * 0.12);
    const tall = Math.exp(pose.stretch) * (1 + pose.open * 0.12);
    // Işığın merkezi darbeyle birlikte geri kaçar.
    const cx = -Math.cos(pose.hit) * pose.dent * 0.16;
    const cy = -Math.sin(pose.hit) * pose.dent * 0.16;
    ctx.save();
    ctx.translate(ctx.canvas.width / 2, ctx.canvas.height / 2);
    ctx.scale(scale, scale);
    ctx.globalCompositeOperation = 'lighter';

    // Hale ve kürenin çevresinde yavaşça dönen ışınlar
    blob(blue, cx, cy, 1.2 * wide, 1.2 * tall, 0.34 * power);
    for (let k = 0; k < 22; k += 1) {
      const long = 0.16 + 0.2 * noise(k, 82) * (0.7 + 0.3 * Math.sin(t * 0.5 + k * 2)) + pose.open * 0.08;
      const turn = ((k + noise(k, 83) * 0.6) / 22) * TURN + pose.flow * 0.05;
      const far = RADIUS * 0.98 * (1 + pose.open * 0.12);
      squash(Math.sin(turn) * far, Math.cos(turn) * far, pose, s);
      blob(k % 3 ? blue : gold, s.x, s.y, 0.012, long, 0.4 * power, Math.atan2(s.x, s.y));
    }

    // Işık telleri: parlaklığa göre kümelenip az sayıda çizgide toplanır.
    ctx.lineJoin = 'round';
    const w = Math.ceil(ctx.canvas.width / SHRINK);
    const h = Math.ceil(ctx.canvas.height / SHRINK);
    if (small.width !== w || small.height !== h) { small.width = w; small.height = h; }
    dim.setTransform(1, 0, 0, 1, 0, 0);
    dim.clearRect(0, 0, w, h);
    dim.setTransform(scale / SHRINK, 0, 0, scale / SHRINK, ctx.canvas.width / 2 / SHRINK, ctx.canvas.height / 2 / SHRINK);
    dim.globalCompositeOperation = 'lighter';
    dim.lineWidth = 0.024;
    for (let group = 0; group < 8; group += 1) {
      const paths = {};
      for (let k = group; k < STRANDS; k += 8) {
        let px = 0;
        let py = 0;
        let before = null;
        for (let n = 0; n <= STEPS; n += 1) {
          strand(k, n / STEPS, t, pose, s);
          const level = Math.min(LEVELS, Math.round(s.b * LEVELS));
          if (n && level > 0) {
            const key = level + (s.warm ? 10 : 0);
            paths[key] ??= new Path2D();
            if (key !== before) paths[key].moveTo(px, -py);
            paths[key].lineTo(s.x, -s.y);
            before = key;
          } else before = null;
          px = s.x;
          py = s.y;
        }
      }
      for (const [key, path] of Object.entries(paths)) {
        const warm = key > 10;
        const b = ((key % 10) / LEVELS) * power;
        ctx.strokeStyle = warm ? 'rgb(255,214,140)' : 'rgb(120,205,255)';
        dim.strokeStyle = ctx.strokeStyle;
        dim.globalAlpha = clamp(b * 0.09);
        dim.stroke(path);
        ctx.globalAlpha = clamp(b * 0.42);
        ctx.lineWidth = 0.0045;
        ctx.stroke(path);
      }
    }

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(small, 0, 0, w * SHRINK, h * SHRINK);
    ctx.restore();

    // Kalp: en parlak yer
    blob(gold, cx, cy, 0.5 * pulse * wide, 0.5 * pulse * tall, 0.55 * power);
    blob(white, cx, cy, 0.19 * pulse * wide, 0.19 * pulse * tall, 0.95 * power);
    ctx.restore();
  };
}
