import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { listDevices, setDevice, watchDevices } from '../docs/js/devices.js';

const docs = (f) => readFileSync(new URL(`../docs/${f}`, import.meta.url), 'utf8');
const wanted = (...files) => new Set(files.flatMap((f) => [...docs(f).matchAll(/\$\('([\w-]+)'\)/g)].map((m) => m[1])));

test('ayna.js ve panel.js aradığı her parçayı sayfada bulur', () => {
  for (const [page, ids] of [['ayna.html', wanted('js/ayna.js')], ['panel.html', wanted('js/ayna.js', 'js/panel.js')]]) {
    const html = docs(page);
    for (const id of ids) assert.equal(html.split(`id="${id}"`).length, 2, `${page}: ${id}`);
  }
});

test('cihaz nereden değişirse değişsin panel haber alır', async () => {
  let seen = 0;
  watchDevices(() => { seen += 1; });
  await setDevice('salon-isik', true);
  assert.equal(seen, 1);
  assert.equal(listDevices()[0].on, true);
});
