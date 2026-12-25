import test from 'node:test';
import assert from 'node:assert/strict';
import { createChat, plain, sentences, readRecipe, chatError } from '../docs/js/chat.js';
import { parseIntent, isChat } from '../docs/js/intent.js';

const fake = (reply) => {
  const calls = [];
  const sample = async (input, opts) => { calls.push({ input, opts }); return { text: await reply(input, opts) }; };
  return { calls, claude: { use: async (n) => (n === 'sample' ? sample : null) } };
};

test('Claude yoksa sohbet kapalı', async () => {
  assert.equal(await createChat(undefined).ready, false);
  assert.equal(await createChat({ use: async () => null }).ready, false);
  assert.equal(await createChat({ use: () => { throw new Error('x'); } }).ready, false);
});

test('konuşmayı hatırlar, uzun aradan sonra unutur', async () => {
  let time = 1e9;
  const { calls, claude } = fake(() => 'Hav!');
  const chat = createChat(claude, () => time);
  await chat.ask('merhaba');
  await chat.ask('az önce ne dedim');
  assert.deepEqual(calls[1].input.map((m) => m.role), ['user', 'assistant', 'user']);
  assert.match(calls[1].input[0].content, /merhaba$/);
  assert.equal(calls[1].opts.cache, false);
  time += 11 * 60 * 1000;
  await chat.ask('selam');
  assert.equal(calls[2].input.length, 1);
});

test('uzun sohbette kişilik korunur, istek kısa kalır ve soruyla başlar', async () => {
  const { calls, claude } = fake(() => 'Hav!');
  const chat = createChat(claude);
  for (let i = 0; i < 20; i++) await chat.ask(`soru ${i}`);
  const { input } = calls.at(-1);
  assert.ok(input.length <= 13);
  assert.match(input[0].content, /^Sen Minçu.*asistanı/);
  input.forEach((m, i) => assert.equal(m.role, i % 2 ? 'assistant' : 'user'));
});

test('hatalı soru hafızaya girmez, durdurma isteği iptal eder', async () => {
  let fail = true;
  const { calls, claude } = fake((_, { signal }) => {
    if (fail) return new Promise((_ok, no) => signal.addEventListener('abort', () => no(new Error('iptal'))));
    return 'Hav!';
  });
  const chat = createChat(claude);
  const pending = chat.ask('bir');
  await new Promise((r) => setTimeout(r, 5));
  chat.stop();
  await assert.rejects(pending);
  fail = false;
  await chat.ask('iki');
  assert.equal(calls[1].input.length, 1);
});

test('yanıt sesli okumaya uygun temizlenir ve bölünür', () => {
  assert.equal(plain('**Merhaba** 🐶\n\n# Nasılsın?'), 'Merhaba Nasılsın?');
  const text = 'Bir varmış bir yokmuş. Uzak bir ormanda minik bir köpek yaşarmış. Hava 3.5 derece olunca çok üşümüş ve eve koşmuş.';
  const parts = sentences(text);
  assert.ok(parts.length > 1);
  assert.equal(parts.join(' '), text);
  assert.ok(sentences('kelime '.repeat(100)).every((p) => p.length <= 210));
});

test('tarif yanıtı doğrulanır', () => {
  const r = readRecipe('```json\n{"name":"Omlet","minutes":10,"serves":2,"ingredients":["2 yumurta",3],"steps":["Çırp"]}\n```');
  assert.deepEqual(r, { name: 'Omlet', minutes: 10, serves: 2, ingredients: ['2 yumurta'], steps: ['Çırp'] });
  assert.equal(readRecipe('{"name":""}'), null);
  assert.throws(() => readRecipe('olmadı'));
});

test('hata sözleri', () => {
  assert.match(chatError({ code: 'not_granted' }), /izin/);
  assert.match(chatError({ code: 'rate_limited' }), /yoruldum/);
  assert.match(chatError(new Error()), /cevap veremiyorum/);
});

test('masal ve neden soruları sohbete, komutlar yerine gider', () => {
  const devices = [{ id: 's', name: 'Salon ışığı', room: 'salon', kind: 'light' }];
  const chatty = (t) => isChat(t, parseIntent(t, devices));
  assert.ok(chatty('bana kar hakkında bir masal anlat'));
  assert.ok(chatty('yağmur neden yağar'));
  assert.ok(!chatty('hava nasıl'));
  assert.ok(!chatty('yarın yağmur var mı'));
  assert.ok(!chatty('menemen tarifi'));
  assert.ok(!chatty('salon ışığını aç'));
  assert.equal(parseIntent('evde yumurta ve patates var ne yapayım', devices).type, 'unknown');
});

test('kimlik değişince kişilik değişir, eski konuşma taşınmaz', async () => {
  const { calls, claude } = fake(() => 'Tamam.');
  const chat = createChat(claude);
  await chat.ask('merhaba');
  await chat.ask('masal anlat', '', 'panda');
  assert.equal(calls[1].input.length, 1);
  assert.match(calls[1].input[0].content, /pandasın.*çocukla/);
});
