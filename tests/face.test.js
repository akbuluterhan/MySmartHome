import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleHead, MODELS } from '../docs/js/face/head.js';
import { beingScene, createBounce } from '../docs/js/face/being.js';
import { faceScene, WEATHER_SCENES } from '../docs/js/face/scenes.js';
import { describe } from '../docs/js/weather.js';

const points = sampleHead('kopek', 0.06, 0.08);
const view = { w: 1.2, h: 1.4 };

test('yüzler simetrik ve yeterince dolu', () => {
  for (const name of Object.keys(MODELS)) {
    const points = sampleHead(name, 0.06, 0.08);
  assert.ok(points.length > 300);
  const left = points.filter((p) => p.x < -0.01).length;
  const right = points.filter((p) => p.x > 0.01).length;
  assert.ok(Math.abs(left - right) / points.length < 0.05, name);
  }
});

test('bütün sahneler geçerli ve ekranda kalan noktalar üretir', () => {
  const pose = { yaw: 0.2, pitch: 0.05, lookX: 0.5, lookY: 0, roll: 0.2, lid: 1, mouth: 1, ears: 1, glow: 1, flow: 3, voice: 1, open: 1, stretch: 0.3, dent: 0.4, hit: 1 };
  const all = Object.fromEntries(Object.keys(MODELS).map((name) => [name, sampleHead(name, 0.06, 0.08)]));
  const scenes = { ...Object.fromEntries(Object.entries(all).map(([name, pts]) => [name, faceScene(pts, pose, name)])), ışık: beingScene(pose), ...WEATHER_SCENES };
  for (const [name, scene] of Object.entries(scenes)) {
    const points = all[name] || all.kopek;
    for (const t of [0, 1.3, 77.7]) {
      let lit = 0;
      for (let i = 0; i < points.length; i += 1) {
        const o = {};
        scene(i, t, view, o);
        assert.ok(Number.isFinite(o.x + o.y + o.b), name);
        assert.ok(Math.abs(o.x) < 1.5 && Math.abs(o.y) < 1.65, `${name} ${o.x} ${o.y}`);
        assert.ok(['ice', 'sun', 'pink', 'steel', 'white', 'leaf'].includes(o.hue), name);
        if (o.b > 0.1) lit += 1;
      }
      assert.ok(lit > points.length * 0.25, `${name}: ${lit}`);
    }
  }
});

test('her hava kodunun bir sahnesi var', () => {
  for (const code of [0, 1, 2, 3, 45, 51, 61, 71, 80, 85, 95, 1234]) assert.ok(WEATHER_SCENES[describe(code).kind], code);
});

test('küre hem yukarı hem yana sünür, taşmaz ve toparlanır', () => {
  const pose = {};
  let seed = 7;
  const bounce = createBounce(pose, () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; });
  let tall = 0;
  let wide = 0;
  let dent = 0;
  for (let i = 0; i < 30 * 120; i += 1) {
    bounce(1 / 30);
    tall = Math.max(tall, pose.stretch);
    wide = Math.min(wide, pose.stretch);
    dent = Math.max(dent, pose.dent);
  }
  assert.ok(tall > 0.2 && tall < 0.6, tall);
  assert.ok(wide < -0.2 && wide > -0.6, wide);
  assert.ok(dent > 0.2 && dent < 0.7, dent);
  for (let i = 0; i < 30 * 8; i += 1) bounce(1 / 30, true);
  assert.ok(Math.abs(pose.stretch) < 0.01 && Math.abs(pose.dent) < 0.01);
});
