import test from 'node:test';
import assert from 'node:assert/strict';
import { afterWakeWord, nameFromLesson, LESSONS } from '../docs/js/wake.js';
import { createSpeech } from '../docs/js/speech.js';
import { understanding } from '../docs/js/intent.js';
import { listDevices } from '../docs/js/devices.js';

test('Minçu sözü ve komutu ayrılır', () => {
  assert.equal(afterWakeWord('Minçu salon ışığını aç'), 'salon ışığını aç');
  assert.equal(afterWakeWord('hey Minçu, hava nasıl'), 'hava nasıl');
  assert.equal(afterWakeWord('min çu ışıkları kapat'), 'ışıkları kapat');
  assert.equal(afterWakeWord('MİNÇU'), '');
  assert.equal(afterWakeWord('salon ışığını aç'), null);
  assert.equal(afterWakeWord('minik su bardağı'), null);
});

function setup(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const log = [];
  const sessions = [];
  class Fake {
    constructor() { sessions.push(this); }
    start() { this.live = true; if (!Fake.stuck) this.onstart?.(); }
    stop() { this.end(); }
    abort() { setTimeout(() => this.end(), 0); }
    end(error) {
      if (!this.live) return;
      this.live = false;
      if (error) this.onerror({ error });
      this.onend();
    }
    say(...parts) { this.onresult({ results: parts.map((transcript) => [{ transcript }]) }); }
  }
  globalThis.window = { isSecureContext: true, webkitSpeechRecognition: Fake };
  const speech = createSpeech({
    match: (x) => afterWakeWord(x),
    onText: (x) => log.push(`text:${x}`), onDone: (x) => log.push(`done:${x}`),
    onError: (x) => log.push(`error:${x}`), onState: (x) => log.push(x),
    onWake: () => log.push('wake'), onWakeOff: () => log.push('wakeoff'),
  });
  return { Fake, speech, log, sessions, last: () => sessions.at(-1), tick: (ms) => t.mock.timers.tick(ms),
    live: () => sessions.filter((s) => s.live).length };
}

test('Minçu denmeden söylenen söz hiçbir şey yapmaz', (t) => {
  const { speech, log, last, tick } = setup(t);
  speech.setWake(true);
  last().say('salon ışığını aç');
  tick(5000);
  assert.deepEqual(log, ['waiting']);
});

test('Minçu ile komut bir kez çalışır ve dinleme sürer', (t) => {
  const { speech, log, last, tick, live } = setup(t);
  speech.setWake(true);
  last().say('bugün çok yoruldum', 'Minçu');
  last().say('bugün çok yoruldum', 'Minçu ışıkları aç');
  tick(1800);
  tick(1000);
  assert.deepEqual(log.filter((x) => /^(done|error|wake)/.test(x)), ['wake', 'done:ışıkları aç']);
  assert.equal(log.at(-2), 'waiting');
  assert.equal(live(), 1);
});

test('oturum komuttan önce biterse sonraki oturumda komut beklenir', (t) => {
  const { speech, log, last, tick } = setup(t);
  speech.setWake(true);
  last().say('Minçu');
  last().end();
  tick(1);
  last().say('hava nasıl');
  tick(1800);
  assert.ok(log.includes('done:hava nasıl'));
});

test('sadece Minçu denirse süre dolunca beklemeye döner', (t) => {
  const { speech, log, last, tick, live } = setup(t);
  speech.setWake(true);
  last().say('Minçu');
  tick(8000);
  tick(1000);
  assert.ok(log.includes('waiting'));
  assert.ok(!log.some((x) => x.startsWith('done')));
  assert.equal(live(), 1);
});

test('dokunarak komut, sürekli dinleme açıkken de kapalıyken de çalışır', (t) => {
  const { speech, log, last, tick, live } = setup(t);
  speech.toggle();
  last().say('menemen tarifi');
  tick(1800);
  tick(1000);
  assert.equal(live(), 0);
  speech.setWake(true);
  last().say('eski sohbet');
  speech.toggle();
  tick(1);
  last().say('saat kaç');
  tick(1800);
  tick(1000);
  assert.deepEqual(log.filter((x) => x.startsWith('done')), ['done:menemen tarifi', 'done:saat kaç']);
  assert.equal(live(), 1);
});

test('kapatınca yeniden başlamaz, hızlı kapat-aç tek oturum bırakır', (t) => {
  const { speech, tick, live } = setup(t);
  speech.setWake(true);
  speech.setWake(false);
  tick(5000);
  assert.equal(live(), 0);
  speech.setWake(true);
  speech.setWake(false);
  speech.setWake(true);
  tick(1); // eski oturum kapanır
  tick(300); // yenisi açılır
  assert.equal(live(), 1);
});

test('izin yoksa kapanır, internet yoksa seyrekleşerek dener', (t) => {
  const { speech, log, sessions, last, tick } = setup(t);
  speech.setWake(true);
  last().end('network');
  tick(300);
  assert.equal(sessions.length, 1);
  tick(300);
  assert.equal(sessions.length, 2);
  last().end('not-allowed');
  tick(60000);
  assert.equal(sessions.length, 2);
  assert.ok(log.includes('wakeoff'));
});

test('benzer yazımlar tanınır, günlük sözler uyandırmaz', () => {
  for (const x of ['Mincu', 'minço', 'Minju', 'minşu', 'münçu', 'inçu', 'mini çu', 'Min su', 'pinçu']) {
    assert.equal(afterWakeWord(`${x} hava nasıl`), 'hava nasıl', x);
  }
  for (const x of ['minik su bardağı', 'ince bulgur', 'inci küpe', 'menü ne', 'mumcu geldi', 'minibüs geç kaldı',
    'bugün hava durumu nasıl', 'mutfak ışığını aç', 'bunu sonra yaparız', 'onuncu kat', 'Mine su istedi', 'annem su içti', 'bin lira', 'boncuk dizdim']) {
    assert.equal(afterWakeWord(x), null, x);
  }
});

test('ad dersi: duyulan yazım cümleden çıkarılır ve sonra tanınır', () => {
  assert.equal(nameFromLesson('Bim çok', LESSONS[0]), 'bim cok');
  assert.equal(nameFromLesson('ilk çift hava nasıl', LESSONS[1]), 'ilk cift');
  assert.equal(nameFromLesson('hava nasıl', LESSONS[1]), null);
  assert.equal(nameFromLesson('tamam', LESSONS[0]), null);
  assert.equal(nameFromLesson('bir iki üç dört beş', LESSONS[0]), null);
  assert.equal(afterWakeWord('İlk çift salon ışığını aç', ['ilk cift']), 'salon ışığını aç');
  assert.equal(afterWakeWord('ilk çifte bak', ['ilk cift']), null);
});

test('ad ikinci tahminde geçse de uyanır', (t) => {
  const { speech, log, last, tick } = setup(t);
  speech.setWake(true);
  last().onresult({ results: [[{ transcript: 'bim çok saat kaç' }, { transcript: 'minçu saat kaç' }]] });
  tick(1800);
  assert.ok(log.includes('done:saat kaç'));
});

test('ad dersinde duyulan söz komut olarak çalışmaz', (t) => {
  const { speech, log, last, tick, live } = setup(t);
  speech.setWake(true);
  let heard;
  speech.hear((x) => { heard = x; });
  tick(1);
  last().say('minçu ışıkları aç');
  tick(1800);
  tick(1000);
  assert.equal(heard, 'minçu ışıkları aç');
  assert.ok(!log.some((x) => x.startsWith('done')));
  assert.equal(live(), 1);
});

function ranked(t) {
  const s = setup(t);
  const done = [];
  const rank = (x) => understanding(x, listDevices());
  const speech = createSpeech({ match: (x) => afterWakeWord(x, [], (c) => rank(c) === 2), rank,
    onText() {}, onDone: (x) => done.push(x), onError() {}, onState() {}, onWake() {}, onWakeOff() {} });
  return { ...s, speech, done };
}
const guess = (s, ...alts) => s.onresult({ results: [alts.map((transcript) => ({ transcript }))] });

test('Safari yanlış düzeltirse anlaşılan tahmin seçilir', (t) => {
  const { speech, done, last, tick } = ranked(t);
  speech.toggle();
  guess(last(), 'salon aşığını at', 'salon ışığını aç');
  tick(1800);
  assert.deepEqual(done, ['salon ışığını aç']);
});

test('son anda düzeltilen söz, düzeltmeden önceki hâliyle anlaşılır', (t) => {
  const { speech, done, last, tick } = ranked(t);
  speech.setWake(true);
  guess(last(), 'Minçu mutfak ışığını aç');
  guess(last(), 'Minçu mutfak aşığını at');
  tick(1800);
  assert.deepEqual(done, ['mutfak ışığını aç']);
});

test('uzun bir soru, yarım hâlindeki komuta dönüşmez', (t) => {
  const { speech, done, last, tick } = ranked(t);
  speech.toggle();
  guess(last(), 'ışığı kapat');
  guess(last(), 'gökkuşağının renkleri nasıl oluşur');
  tick(1800);
  assert.deepEqual(done, ['gökkuşağının renkleri nasıl oluşur']);
});

test('"Minçu" önce "beni çok", sonra "çünkü" yazılsa da uyanır', (t) => {
  const { speech, done, last, tick } = ranked(t);
  speech.setWake(true);
  guess(last(), 'beni çok');
  guess(last(), 'beni çok hava nasıl');
  guess(last(), 'Çünkü hava nasıl');
  tick(1800);
  tick(1000);
  assert.deepEqual(done, ['hava nasıl']);
  guess(last(), 'çünkü ışıkları kapat');
  tick(1800);
  assert.deepEqual(done, ['hava nasıl', 'ışıkları kapat']);
});

test('gündelik konuşmadaki "çünkü" ve "beni çok" uyandırmaz', (t) => {
  const { speech, done, last, tick } = ranked(t);
  speech.setWake(true);
  for (const x of ['çünkü', 'çünkü çok yoruldum', 'beni çok mutlu ettin', 'ceketini al çünkü hava soğuk']) {
    guess(last(), x);
    tick(9000);
  }
  assert.deepEqual(done, []);
});

test('konuşma sürerken yeni sözün başındaki ad tanınır', (t) => {
  const { speech, done, last, tick } = ranked(t);
  speech.setWake(true);
  last().say('bugün çok yoruldum', 'çünkü hava nasıl');
  tick(1800);
  assert.deepEqual(done, ['hava nasıl']);
});

test('geçici ad Papatya uyandırır, papatya çayı uyandırmaz', () => {
  assert.equal(afterWakeWord('Papatya hava nasıl'), 'hava nasıl');
  assert.equal(afterWakeWord('Papatya, yağmur neden yağar'), 'yağmur neden yağar');
  assert.equal(afterWakeWord('papatya'), '');
  assert.equal(afterWakeWord('alışveriş listesine papatya çayı ekle'), null);
  assert.equal(afterWakeWord('Papatya alışveriş listesine papatya çayı ekle'), 'alışveriş listesine papatya çayı ekle');
});

test('kapandığını haber vermeyen oturum mikrofonu kilitlemez', (t) => {
  const { Fake, speech, log, last, tick, sessions } = setup(t);
  speech.setWake(true);
  Fake.prototype.abort = () => {}; // iPhone: onend hiç gelmez
  speech.toggle();
  tick(1300);
  assert.equal(sessions.length, 2);
  last().say('saat kaç');
  tick(1800);
  assert.ok(log.includes('done:saat kaç'));
});

test('açılmayan mikrofon yeniden denenir, olmazsa nedeni söylenir', (t) => {
  const { Fake, speech, log, tick, sessions } = setup(t);
  Fake.stuck = true;
  speech.toggle();
  tick(5100);
  tick(100);
  assert.equal(sessions.length, 2);
  tick(10000);
  assert.match(log.find((x) => x.startsWith('error:')), /açılamadı/);
});

test('uzun sessizlikte sürekli dinleme oturumu yenilenir', (t) => {
  const { speech, tick, sessions, live, log } = setup(t);
  speech.setWake(true);
  tick(55000);
  tick(400);
  assert.equal(sessions.length, 2);
  assert.equal(live(), 1);
  assert.deepEqual(log, ['waiting']);
});
