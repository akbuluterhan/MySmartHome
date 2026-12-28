import test from 'node:test';
import assert from 'node:assert/strict';
import { parseIntent } from '../docs/js/intent.js';
import { listDevices } from '../docs/js/devices.js';
import { changeItems, preparations, summary, nextLine } from '../docs/js/agenda.js';
import { validAddress } from '../docs/js/bridge.js';
import { createPlay } from '../docs/js/play.js';

const parse = (t) => parseIntent(t, listDevices());
const now = new Date('2027-01-08T10:00:00+03:00');
const dinner = { title: 'Akşam yemeği daveti', start: '2027-01-08T19:00:00+03:00', allDay: false };

test('takvim ve alışveriş sözleri', () => {
  const cases = {
    'takvimimde ne var': { type: 'calendar', day: null },
    'yarın ne var': { type: 'calendar', day: 1 },
    'bugün hangi etkinlikler var': { type: 'calendar', day: 0 },
    'takvime dişçi ekle': { type: 'calendar-edit' },
    'alışveriş listesine süt ve ekmek ekle': { type: 'shopping', op: 'add', items: ['süt', 'ekmek'] },
    'Alışveriş listesine kahve, Çay ekler misin?': { type: 'shopping', op: 'add', items: ['kahve', 'çay'] },
    'listeden ekmeği sil': { type: 'shopping', op: 'remove', items: ['ekmeği'] },
    'alışveriş listesini temizle': { type: 'shopping', op: 'clear', items: [] },
    'alışveriş listemde ne var': { type: 'shopping', op: 'show', items: [] },
    'evde yapılacak etkinlik öner': { type: 'unknown' },
    'yarın hava nasıl': { type: 'weather', day: 1, city: null },
  };
  for (const [text, want] of Object.entries(cases)) assert.deepEqual(parse(text), want, text);
});

test('liste tekrar etmez, yazım farkına takılmaz', () => {
  assert.deepEqual(changeItems(['süt'], { op: 'add', items: ['Süt', 'ekmek', 'ekmek'] }), ['süt', 'ekmek']);
  assert.deepEqual(changeItems(['süt', 'ekmek'], { op: 'remove', items: ['SÜT'] }), ['ekmek']);
  assert.deepEqual(changeItems(['süt', 'ekmek', 'sucuk'], { op: 'remove', items: ['ekmeği', 'sütü'] }), ['sucuk']);
});

test('yemek davetinde alışveriş listesi hatırlatılır', () => {
  assert.match(preparations(dinner, ['süt', 'et'])[0], /süt, et/);
  assert.match(preparations(dinner, [])[0], /boş/);
  assert.match(preparations({ title: 'Diş hekimi' }, [])[0], /Kimliğini/);
  assert.deepEqual(preparations({ title: 'Kargo gelecek' }, ['süt']), []);
});

test('takvim özeti', () => {
  const events = [dinner, { title: 'Tatil', start: '2027-01-09', allDay: true }];
  const all = summary(events, [], null, now);
  assert.equal(all.rows[0].when, 'Bugün 19:00');
  assert.equal(all.rows[1].when, 'Yarın');
  assert.equal(summary(events, [], 1, now).rows.length, 1);
  assert.match(summary([], [], 0, now).parts[0], /^Bugün takviminde bir şey görünmüyor/);
  assert.equal(nextLine(events, now), 'Bugün 19:00: Akşam yemeği daveti');
  assert.equal(nextLine([dinner], new Date('2027-01-08T20:00:00+03:00')), '');
});

test('köprü adresi yalnızca Google olabilir', () => {
  assert.ok(validAddress('https://script.google.com/macros/s/AKfy_c-b/exec'));
  for (const bad of ['http://script.google.com/macros/s/a/exec', 'https://script.google.com.kotu.com/macros/s/a/exec', 'https://script.google.com/macros/s/a/dev']) assert.ok(!validAddress(bad));
});

test('çocuk modu: bilmece, sayı oyunu, bilinmeyen soru', () => {
  const play = createPlay(() => 0);
  assert.match(play.handle('bana bilmece sor').text, /bin tane/);
  assert.match(play.handle('portakal').text, /dene/);
  assert.match(play.handle('nar mı').text, /^Bildin! Nar/);
  play.handle('sayı tahmin oynayalım');
  assert.match(play.handle('on iki').text, /küçük/);
  assert.match(play.handle('1').text, /^Bildin! Hem de 2/);
  assert.match(play.handle('kuantum nedir').text, /büyüğümüze/);
  assert.equal(play.handle('masal anlat').parts.length, 4);
});

test('çıkarken yalnızca bugünün eşyaları hatırlatılır', async () => {
  const { toCarry } = await import('../docs/js/agenda.js');
  const now = new Date('2026-03-10T06:00:00Z');
  const events = [
    { title: 'Matematik sınavı', start: '2026-03-10T07:00:00Z', allDay: false },
    { title: 'Kargo', start: '2026-03-10', allDay: true },
    { title: 'Diş hekimi', start: '2026-03-11T07:00:00Z', allDay: false },
  ];
  assert.deepEqual(toCarry(events, now), [{ item: 'Kalem, silgi', why: 'Matematik sınavı' }]);
});

test('sınav hatırlatması güne göre değişir', async () => {
  const { preparations } = await import('../docs/js/agenda.js');
  const now = new Date('2026-03-10T06:00:00Z');
  const tip = (day) => preparations({ title: 'Matematik sınavı', start: `2026-03-${day}T07:00:00Z` }, [], now)[0];
  assert.equal(tip(10), 'Kalemini, silgini unutma. Başarılar!');
  assert.equal(tip(11), 'Kalemini, silgini unutma. Akşam erken yat, olur mu?');
  assert.equal(tip(13), 'Kalemini, silgini unutma. Bir gün önce de erken yat, olur mu?');
});
