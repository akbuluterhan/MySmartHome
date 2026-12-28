import test from 'node:test';
import assert from 'node:assert/strict';
import { PROP_NAMES, propScene, adviceScene } from '../docs/js/face/props.js';
import { weatherAdvice } from '../docs/js/advice.js';
import { parseForecast } from '../docs/js/weather.js';
import { eventScenes, preparations, summary } from '../docs/js/agenda.js';

const ADVICE = ['umbrella', 'shield', 'snowman', 'house', 'glass', 'flower', 'fogcar'];
test('eşya sahneleri geçerli, dolu ve ekranda kalır', () => {
  const scenes = [...PROP_NAMES.filter((n) => !ADVICE.includes(n)).map((n) => [n, propScene(n, { day: 28, year: 2027 })]),
    ...ADVICE.flatMap((n) => ['rain', 'clear', 'fog', 'night'].map((k) => [`${n}/${k}`, adviceScene(n, k)]))];
  for (const [name, scene] of scenes) {
    for (const s of [0, 0.7, 3.3, 9]) {
      let lit = 0;
      for (let i = 0; i < 1500; i += 1) {
        const o = {};
        scene(i, 50 + s, { w: 1.2, h: 1.4 }, o, s);
        assert.ok(Number.isFinite(o.x + o.y + o.b + o.size), `${name} ${s}`);
        assert.ok(['ice', 'sun', 'pink', 'steel', 'white', 'leaf'].includes(o.hue), name);
        if (o.b < 0.04) continue;
        lit += 1;
        assert.ok(Math.abs(o.x) < 1.5 && Math.abs(o.y) < 1.65, `${name} ${s}: ${o.x} ${o.y}`);
      }
      assert.ok(lit > 250, `${name} ${s}: ${lit}`);
    }
  }
});

const weather = (now, ahead = {}, day = {}) => ({ kind: 'clear', feels: 18, ...now, ahead, days: [day, { kind: 'clear', max: 20, ...day }] });
const scenes = (...args) => weatherAdvice(weather(...args)).map((a) => a.scene);
test('hava önerileri', () => {
  assert.deepEqual(scenes(), []);
  assert.deepEqual(scenes({ kind: 'rain' }), ['umbrella']);
  assert.deepEqual(scenes({}, { rain: 70 }), ['umbrella']);
  assert.deepEqual(scenes({}, { uv: 8 }), ['shield']);
  assert.deepEqual(scenes({ feels: 37 }, { uv: 9, wind: 60 }), ['shield', 'glass']);
  assert.deepEqual(scenes({ kind: 'snow', feels: -3 }, { rain: 90 }), ['snowman']);
  assert.deepEqual(scenes({ kind: 'storm' }, { wind: 80, rain: 90 }), ['house']);
  assert.deepEqual(weatherAdvice(weather({ kind: 'rain' }, {}, { uv: 7, rain: 10 }), 1).map((a) => a.scene), ['shield']);
});

test('bugün için yalnızca kalan saatlere bakılır', () => {
  const daily = { time: ['2026-06-01'], weather_code: [0], temperature_2m_max: [30], temperature_2m_min: [18], precipitation_probability_max: [90] };
  const w = parseForecast({
    current: { time: '2026-06-01T18:45', temperature_2m: 25, apparent_temperature: 25, wind_speed_10m: 5, relative_humidity_2m: 40, is_day: 1, weather_code: 0 },
    daily,
    hourly: { time: ['2026-06-01T08:00', '2026-06-01T18:00', '2026-06-01T20:00', '2026-06-02T08:00'], precipitation_probability: [90, 5, 10, 95], uv_index: [8, 1, 0, 8], wind_speed_10m: [9, 9, null, 99] },
  });
  assert.deepEqual(w.ahead, { rain: 10, uv: 1, wind: 9 });
  assert.deepEqual(weatherAdvice(w), []);
});

test('etkinlik sahneleri', () => {
  const at = (title, start = '2027-01-09T10:00:00+03:00') => ({ title, start, allDay: false });
  const names = (title) => { const { scene, after } = eventScenes(at(title)); return [scene, after]; };
  assert.deepEqual(names('Matematik sınavı'), ['exam', 'pencilcase']);
  assert.deepEqual(names('Yılbaşı yemeği'), ['fireworks', 'newyear']);
  assert.deepEqual(names('Nişan'), ['rings', 'gift']);
  assert.deepEqual(names('23 Nisan'), ['day', null]);
  assert.deepEqual(names('Kargo'), ['day', null]);
  assert.equal(eventScenes(at('Yılbaşı', '2026-12-31T20:00:00+03:00')).opts.year, 2027);
  assert.equal(eventScenes(at('Yılbaşı', '2027-01-01T00:00:00+03:00')).opts.year, 2027);
  assert.match(preparations(at('Sınav'), [], new Date('2027-01-08T10:00:00+03:00'))[0], /erken yat/);
  assert.match(preparations(at('Sınav'), [], new Date('2027-01-09T08:00:00+03:00'))[0], /Başarılar/);
  for (const r of summary([at('Sınav'), at('Uçuş'), at('Kargo')], [], null, new Date('2027-01-08T10:00:00+03:00')).rows) {
    assert.ok(PROP_NAMES.includes(r.scene) && (!r.after || PROP_NAMES.includes(r.after)));
  }
});
