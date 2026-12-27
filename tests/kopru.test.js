// Köprüyü (Apps Script) taklit Google hizmetleriyle çalıştırır.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function load(props = {}, reply = () => [200, { candidates: [{ content: { parts: [{ text: 'gizli', thought: true }, { text: 'Merhaba' }] } }] }]) {
  const sent = [];
  const event = (title, start, extra = {}) => ({ getMyStatus: () => null, isAllDayEvent: () => false, getTitle: () => title, getLocation: () => '', getStartTime: () => new Date(start), ...extra });
  const calendar = (selected, events) => ({ isSelected: () => selected, isHidden: () => false, getEvents: () => events });
  const ctx = vm.createContext({
    console: { log() {}, warn() {}, error() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = v; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: { formatDate: (d) => d.toISOString().slice(0, 10), getUuid: () => 'aa-bb' },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ setMimeType: () => t }) },
    CalendarApp: { GuestStatus: { NO: 'no' }, getAllCalendars: () => [
      calendar(true, [event('Geç', '2027-01-09T10:00:00Z'), event('Reddedilen', '2027-01-08T10:00:00Z', { getMyStatus: () => 'no' })]),
      calendar(true, [event('Erken', '2027-01-08T09:00:00Z')]),
      calendar(false, [event('Kapalı takvim', '2027-01-08T09:00:00Z')]),
    ] },
    UrlFetchApp: { fetch: (url, opts) => { sent.push({ url, opts }); const [code, body] = reply(url); return { getResponseCode: () => code, getContentText: () => JSON.stringify(body) }; } },
  });
  vm.runInContext(readFileSync(new URL('../kopru/Kod.gs', import.meta.url), 'utf8'), ctx);
  return { props, sent, ask: (body) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } })) };
}

test('parola olmadan hiçbir şey vermez', () => {
  assert.deepEqual(load({}).ask({ action: 'calendar' }), { error: 'bad_key' });
  assert.deepEqual(load({ PAROLA: 'x' }).ask({ action: 'calendar', key: 'y' }), { error: 'bad_key' });
});

test('takvim sıralı gelir; reddedilen ve kapalı olanlar gelmez', () => {
  const { events } = load({ PAROLA: 'x' }).ask({ action: 'calendar', key: 'x' });
  assert.deepEqual(events.map((e) => e.title), ['Erken', 'Geç']);
});

test('liste saklanır', () => {
  const b = load({ PAROLA: 'x' });
  assert.deepEqual(b.ask({ action: 'list', key: 'x' }).items, []);
  b.ask({ action: 'list', key: 'x', items: ['süt'] });
  assert.deepEqual(b.ask({ action: 'list', key: 'x' }).items, ['süt']);
});

test('Gemini: anahtar başlıkta gider, düşünceler atılır, dolu modelde ikinciye geçer', () => {
  const messages = [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }];
  const b = load({ PAROLA: 'x', GEMINI_KEY: 'k' });
  assert.equal(b.ask({ action: 'chat', key: 'x', messages }).text, 'Merhaba');
  assert.equal(b.sent[0].opts.headers['x-goog-api-key'], 'k');
  assert.ok(!b.sent[0].url.includes('k='));
  assert.deepEqual(JSON.parse(b.sent[0].opts.payload).contents.map((c) => c.role), ['user', 'model']);
  const busy = load({ PAROLA: 'x', GEMINI_KEY: 'k' }, () => [429, {}]);
  assert.equal(busy.ask({ action: 'chat', key: 'x', messages }).error, 'rate_limited');
  assert.equal(busy.sent.length, 2);
  assert.equal(load({ PAROLA: 'x' }).ask({ action: 'chat', key: 'x', messages }).error, 'no_gemini_key');
});

test('günlük soru sınırı', () => {
  const today = new Date().toISOString().slice(0, 10);
  const b = load({ PAROLA: 'x', GEMINI_KEY: 'k', SAYAC: `${today} 200` });
  assert.equal(b.ask({ action: 'chat', key: 'x', messages: [] }).error, 'rate_limited');
  assert.equal(b.sent.length, 0);
});

test('ses: tek istekte ham ses döner, dolu modelde sıradakine geçer', () => {
  const pcm = { candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16;codec=pcm;rate=24000', data: 'AAAA' } }] } }] };
  const b = load({ PAROLA: 'x', GEMINI_KEY: 'k' }, (url) => (url.includes('3.8-flash-tts') ? [429, {}] : [200, pcm]));
  const { audio, rate } = b.ask({ action: 'speak', key: 'x', text: 'Merhaba' });
  assert.deepEqual([audio, rate, b.sent.length], ['AAAA', 24000, 2]);
  const body = JSON.parse(b.sent[1].opts.payload);
  assert.deepEqual(body.generationConfig.responseModalities, ['AUDIO']);
  assert.match(body.contents[0].parts[0].text, /Merhaba$/);
  const full = load({ PAROLA: 'x', GEMINI_KEY: 'k' }, () => [429, {}]);
  assert.equal(full.ask({ action: 'speak', key: 'x', text: 'a' }).error, 'rate_limited');
  assert.equal(full.sent.length, 3);
});

test('ses: ilk model WAV verirse ikinci modele hak harcanmaz', () => {
  const wav = { candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/wav', data: 'UklGRg==' } }] } }] };
  const b = load({ PAROLA: 'x', GEMINI_KEY: 'k' }, () => [200, wav]);
  assert.equal(b.ask({ action: 'speak', key: 'x', text: 'Merhaba' }).audio, 'UklGRg==');
  assert.equal(b.sent.length, 1);
});
