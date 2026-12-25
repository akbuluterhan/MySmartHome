import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCharacter, CHARACTERS } from '../docs/js/characters.js';
import { MODELS } from '../docs/js/face/head.js';

const kids = ['Deniz', 'Umut'];
const parse = (t) => parseCharacter(t, kids);

test('her kimliğin bir yüzü var', () => assert.deepEqual(Object.keys(CHARACTERS).sort(), Object.keys(MODELS).sort()));

test('hayvan çağırma', () => {
  assert.equal(parse('köpek ol').name, 'kopek');
  assert.equal(parse('Ejderha gelsin').name, 'ejderha');
  assert.equal(parse('panda').name, 'panda');
  assert.equal(parse('kediyle konuşmak istiyorum').name, 'kedi');
  assert.deepEqual(parse('çocuk modu'), { type: 'animal', name: null, rest: false });
});

test('hayvanlarla ilgili sorular yüzü değiştirmez', () => {
  for (const t of ['köpekler neden havlar', 'bana kedi masalı anlat', 'ejderha gerçek mi', 'pandalar ne yer', 'hava nasıl', 'robot süpürge ne işe yarar', 'salon ışığını aç']) assert.equal(parse(t), null, t);
});

test('çocuk adını söyleyince', () => {
  assert.deepEqual(parse('Ben Deniz'), { type: 'animal', name: null, rest: false });
  assert.deepEqual(parse('Umut geldi'), { type: 'animal', name: null, rest: false });
  assert.deepEqual(parse('ben Umut bana bir masal anlat'), { type: 'animal', name: null, rest: true });
  assert.equal(parse('deniz suyu neden tuzlu'), null);
  assert.equal(parseCharacter('Ben Deniz', []), null);
});

test('ad kaydetme ve ciddi yüze dönme', () => {
  assert.deepEqual(parse('Çocuklar: Deniz, Umut ve Ege'), { type: 'learn', names: ['Deniz', 'Umut', 'Ege'] });
  assert.deepEqual(parse('çocuklar:'), { type: 'learn', names: [] });
  assert.equal(parse('çocuklar uyudu mu'), null);
  for (const t of ['ciddi ol', 'robot ol', 'normal yüzüne dön', 'görüşürüz', 'ciddi']) assert.equal(parse(t).type, 'leave', t);
  assert.equal(parse('büyük salon ışığını aç'), null);
});
