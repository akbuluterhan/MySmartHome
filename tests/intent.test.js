import test from 'node:test';
import assert from 'node:assert/strict';
import { parseIntent } from '../docs/js/intent.js';
import { CITIES } from '../docs/js/cities.js';
import { listDevices } from '../docs/js/devices.js';
import { describe, parseForecast } from '../docs/js/weather.js';

const parse = (t) => parseIntent(t, listDevices());
const cases = {
  'Menemen': { type: 'recipe', id: 'menemen' },
  'MERCİMEK ÇORBASI nasıl yapılır?': { type: 'recipe', id: 'mercimek' },
  'bana karnıyarık tarifi göster': { type: 'recipe', id: 'karniyarik' },
  'lazanya tarifi': { type: 'recipe-unknown' },
  'yemek tarifi ver': { type: 'recipe-list' },
  'Hava nasıl?': { type: 'weather', day: 0, city: null },
  'hava durumunu göster': { type: 'weather', day: 0, city: null },
  'yarın yağmur yağacak mı': { type: 'weather', day: 1, city: null },
  'Salon ışığını aç': { type: 'device', ids: ['salon-isik'], on: true },
  'salon ve mutfak ışıklarını kapatır mısın': { type: 'device', ids: ['salon-isik', 'mutfak-isik'], on: false },
  'bütün ışıkları söndür': { type: 'device', ids: ['salon-isik', 'mutfak-isik', 'yatak-isik'], on: false },
  'ışıkları yak': { type: 'device', ids: ['salon-isik', 'mutfak-isik', 'yatak-isik'], on: true },
  'televizyonun prizini kapat': { type: 'device', ids: ['tv-priz'], on: false },
  'kahve makinesini çalıştır': { type: 'device', ids: ['kahve-priz'], on: true },
  'salon ışığını kapatma': { type: 'device-unclear', reason: 'negated' },
  'ışığı aç': { type: 'device-unclear', reason: 'which' },
  'banyo ışıklarını aç': { type: 'device-unclear', reason: 'not-found' },
  'salon ışığını aç tv prizini kapat': { type: 'device-unclear', reason: 'both' },
  'kapat': { type: 'home' },
  'hepsini kapat': { type: 'device', ids: ['salon-isik', 'mutfak-isik', 'yatak-isik', 'tv-priz', 'kahve-priz', 'cay-priz'], on: false },
  'hepsini kapatma': { type: 'unknown' },
  'Çıkıyorum': { type: 'leaving' },
  'ben evden çıkıyorum': { type: 'leaving' },
  'işten çıkıyorum': { type: 'unknown' },
  'saat kaç': { type: 'time' },
  'bana şaka yap': { type: 'unknown' },
  '  ': { type: 'empty' },
};
for (const [text, expected] of Object.entries(cases)) {
  test(`istek: "${text}"`, () => assert.deepEqual(parse(text), expected));
}

test('cümledeki şehir bulunur', () => {
  assert.equal(parse("İzmir'de hava nasıl").city.name, 'İzmir');
  assert.equal(parse('yarın trabzonda hava nasıl').city.name, 'Trabzon');
  assert.equal(parse("Iğdır'da kar var mı").city.name, 'Iğdır');
});

test('81 il var ve koordinatlar Türkiye içinde', () => {
  assert.equal(CITIES.length, 81);
  for (const c of CITIES) assert.ok(c.lat > 35.8 && c.lat < 42.2 && c.lon > 25.6 && c.lon < 44.9, c.name);
});

test('hava cevabı çevrilir', () => {
  const w = parseForecast({
    current: { temperature_2m: 7.6, apparent_temperature: 5.1, relative_humidity_2m: 80, weather_code: 61, wind_speed_10m: 12.4 },
    daily: { time: ['2026-12-25'], weather_code: [3], temperature_2m_max: [9.2], temperature_2m_min: [3.8], precipitation_probability_max: [70] },
  });
  assert.equal(w.temp, 8);
  assert.equal(w.text, 'Yağmurlu');
  assert.deepEqual(w.days[0], { date: '2026-12-25', max: 9, min: 4, rain: 70, uv: 0, wind: 0, text: 'Kapalı', icon: '☁️', kind: 'cloud' });
  assert.equal(describe(1234).text, 'Bilinmiyor');
});
