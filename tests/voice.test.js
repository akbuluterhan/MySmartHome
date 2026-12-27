import test from 'node:test';
import assert from 'node:assert/strict';
import { createVoice, samples, unwrap, wav } from '../docs/js/voice.js';
import { weatherReply } from '../docs/js/shared.js';

function setup(reply) {
  const saved = new Map();
  const sent = [];
  let time = 0;
  const voice = createVoice({
    connected: () => true,
    now: () => time,
    store: { get: async (k) => saved.get(k) || null, put: async (k, v) => { saved.set(k, v); } },
    call: async (action, { text }) => { sent.push(text); return reply(text); },
  });
  return { voice, sent, later: (ms) => { time += ms; } };
}
const clip = { audio: 'AAAA', rate: 24000 };

test('sabit söz bir kez istenir, sohbet yanıtı saklanmaz', async () => {
  const { voice, sent } = setup(() => clip);
  await Promise.all([voice.load('a', true), voice.load('a', true)]);
  assert.deepEqual(await voice.load('a', true), clip);
  assert.equal(sent.length, 1);
  await voice.load('b');
  await voice.load('b');
  assert.equal(sent.length, 3);
});

test('sınır dolunca ara verir, eski köprüde bir daha denemez', async () => {
  const fail = (code) => () => { throw Object.assign(new Error(code), { code }); };
  const full = setup(fail('rate_limited'));
  assert.equal(await full.voice.load('a'), null);
  await full.voice.load('b');
  assert.equal(full.sent.length, 1);
  full.later(16 * 60 * 1000);
  await full.voice.load('c');
  assert.equal(full.sent.length, 2);
  const old = setup(fail('unknown_action'));
  await old.voice.load('a');
  assert.equal(old.voice.maybe(), false);
  assert.equal(old.voice.why(), 'unknown_action');
});

test('ham ses sayılara çevrilir', () => {
  const out = samples(Buffer.from([0, 0, 0, 0x40, 0, 0x80]).toString('base64'));
  assert.deepEqual([...out], [0, 0.5, -1]);
});

test('hava cevabı günlük dille', () => {
  const w = { temp: 11, feels: 7, text: 'Yağmurlu', kind: 'rain', days: [{ rain: 85 }, { max: 9, text: 'Kapalı' }] };
  assert.equal(weatherReply({ name: 'İstanbul' }, w, 0), 'Şu an İstanbul 11 derece, yağmur yağıyor. Hissedilen 7.');
  assert.equal(weatherReply({ name: 'Bulunduğun yer' }, w, 1), 'Yarın burası en fazla 9 derece, hava kapalı olacak.');
});

test('ham ses, dosya olarak da doğru başlıkla verilir', () => {
  const b = Buffer.from(wav({ audio: Buffer.from([1, 2, 3, 4]).toString('base64'), rate: 24000 }));
  assert.equal(b.toString('latin1', 0, 4) + b.toString('latin1', 8, 16), 'RIFFWAVEfmt ');
  assert.deepEqual([b.readUInt32LE(4), b.readUInt32LE(24), b.readUInt32LE(40), b.length], [40, 24000, 4, 48]);
});

test('geç gelen ses atılmaz: sonraki sefer hazırdır', async () => {
  const saved = new Map();
  let finish;
  let sent = 0;
  const voice = createVoice({
    connected: () => true,
    wait: () => 5,
    store: { get: async (k) => saved.get(k) || null, put: async (k, v) => { saved.set(k, v); } },
    call: () => { sent += 1; return new Promise((r) => { finish = r; }); },
  });
  assert.equal(await voice.load('a', true), null);
  assert.equal(voice.why(), 'timeout');
  finish(clip);
  await new Promise((r) => { setTimeout(r, 5); });
  assert.deepEqual(await voice.load('a', true), clip);
  assert.equal(sent, 1);
});

test('WAV gelen ses de açılır', () => {
  const raw = { audio: Buffer.from([1, 2, 3, 4]).toString('base64'), rate: 16000 };
  assert.deepEqual(unwrap({ audio: Buffer.from(wav(raw)).toString('base64'), rate: 24000 }), raw);
  assert.deepEqual(unwrap(raw), raw);
  assert.equal(unwrap({ audio: Buffer.from('RIFFxxxxWAVE').toString('base64'), rate: 24000 }), null);
});
