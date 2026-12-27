// Kapı yanındaki panelin sağ tarafı: çıkarken alınacaklar, cihazlar, takvim ve alışveriş. Minçu'nun kendisi ayna.js'te.
import { CITIES } from './cities.js';
import { listDevices, setDevice, watchDevices } from './devices.js';
import { fetchWeather } from './weather.js';
import { AUTO, isAuto, currentPlace } from './place.js';
import { call, connected } from './bridge.js';
import { weatherAdvice } from './advice.js';
import { summary, toCarry, getList, shopping, watchList } from './agenda.js';
import { CITY_KEY, savedCity, write } from './shared.js';

const $ = (id) => document.getElementById(id);
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
const ask = (text) => document.dispatchEvent(new CustomEvent('mincu-ask', { detail: text }));

/* Yanına al: havaya ve bugünkü etkinliklere göre */
const TICK_MS = 60 * 60 * 1000; // İşaret bir saat durur; sonra çıkan için liste baştan başlar.
const ticks = new Map();
let carryWeather = [];
let carryEvents = [];
function showCarry() {
  const seen = new Set();
  const things = [...carryWeather, ...carryEvents].filter(({ item }) => !seen.has(item) && seen.add(item));
  $('p-carry').replaceChildren(...(things.length ? things.map(({ item, why }) => {
    const b = el('button', { type: 'button', className: 'item' }, el('span', {}, item, el('small', { textContent: why })));
    b.setAttribute('aria-pressed', Date.now() - (ticks.get(item) ?? -TICK_MS) < TICK_MS);
    b.addEventListener('click', () => {
      if (b.getAttribute('aria-pressed') === 'true') ticks.delete(item);
      else ticks.set(item, Date.now());
      showCarry();
    });
    return el('li', {}, b);
  }) : [el('li', { textContent: 'Bugün için özel bir şey görünmüyor.' })]));
}
$('p-leave').addEventListener('click', () => ask('çıkıyorum'));

/* Hava */
let weatherRequest = 0;
async function showWeather() {
  const mine = ++weatherRequest;
  try {
    const w = await fetchWeather(isAuto() ? (await currentPlace()).place : savedCity());
    if (mine !== weatherRequest) return;
    $('p-icon').textContent = w.icon;
    $('p-temp').textContent = `${w.temp}°`;
    $('p-text').textContent = `${w.text}, hissedilen ${w.feels}°, bugün en yüksek ${w.days[0].max}°`;
    carryWeather = weatherAdvice(w).filter((x) => x.carry).map((x) => ({ item: x.carry, why: 'Hava' }));
    showCarry();
  } catch {
    if (mine !== weatherRequest) return;
    $('p-icon').textContent = '';
    $('p-temp').textContent = '--°';
    $('p-text').textContent = 'Hava durumu alınamadı.';
  }
}
$('p-city').append(el('option', { value: AUTO, textContent: 'Konumum' }), ...CITIES.map((c) => el('option', { value: c.name, textContent: c.name })));
$('p-city').value = isAuto() ? AUTO : savedCity().name;
$('p-city').addEventListener('change', (e) => { write(CITY_KEY, e.target.value); showWeather(); });
$('p-weather').addEventListener('click', () => ask('hava nasıl'));

/* Cihazlar */
function showDevices() {
  const devices = listDevices();
  if ($('p-devices').children.length !== devices.length) {
    $('p-devices').replaceChildren(...devices.map((d) => {
      const b = el('button', { type: 'button', className: 'device' }, d.name, el('span'));
      b.addEventListener('click', () => setDevice(d.id, b.getAttribute('aria-pressed') !== 'true'));
      return b;
    }));
  }
  devices.forEach((d, i) => {
    const b = $('p-devices').children[i];
    b.setAttribute('aria-pressed', d.on);
    b.lastChild.textContent = d.on ? 'Açık' : 'Kapalı';
  });
  const on = devices.filter((d) => d.on).length;
  $('p-count').textContent = on ? `${on} açık` : '';
  $('p-off').disabled = !on;
}
watchDevices(showDevices);
$('p-off').addEventListener('click', () => listDevices().filter((d) => d.on).forEach((d) => setDevice(d.id, false)));

/* Takvim */
async function showAgenda() {
  $('p-tell').hidden = !connected();
  if (!connected()) {
    $('p-agenda').replaceChildren(el('li', {}, 'Takvim için ', el('a', { href: 'index.html', textContent: 'Ayarlar' }), '’dan Google bağlantısını kur.'));
    return;
  }
  try {
    const { events } = await call('calendar');
    const { rows } = summary(events, []);
    carryEvents = toCarry(events);
    showCarry();
    $('p-agenda').replaceChildren(...(rows.length ? rows.map((r) => el('li', { className: r.when.startsWith('Bugün') ? 'today' : '' }, el('span', { className: 'w', textContent: r.when }), r.title))
      : [el('li', { textContent: 'Önümüzdeki yedi gün boş.' })]));
  } catch {
    // Eski etkinlikler dursun; hiç yoksa nedenini yaz.
    if (!$('p-agenda').querySelector('.w')) $('p-agenda').replaceChildren(el('li', { textContent: 'Takvime ulaşamadım, birazdan yine denerim.' }));
  }
}
$('p-tell').addEventListener('click', () => ask('takvimimde ne var'));

/* Alışveriş: dokunulan şey listeden çıkar, bir süre geri alınabilir. */
let queue = Promise.resolve(); // Art arda dokunuşlar birbirinin listesini ezmesin.
let removed = null;
let undoTimer;
let changing = 0;
function showList(items) {
  $('p-list').replaceChildren(...items.map((x) => {
    const b = el('button', { type: 'button', className: 'item', textContent: x, title: 'Aldım' });
    b.addEventListener('click', () => {
      b.disabled = true;
      change({ op: 'remove', items: [x] }).then((ok) => { if (ok) offerUndo(x); else b.disabled = false; });
    });
    return el('li', {}, b);
  }));
  $('p-note').textContent = items.length ? '' : 'Liste boş.';
}
function change(intent) {
  changing += 1;
  const work = queue.then(() => shopping(intent)).then(() => true, () => {
    $('p-note').textContent = 'Kaydedemedim, tekrar dener misin?';
    return false;
  }).finally(() => { changing -= 1; });
  queue = work;
  return work;
}
function offerUndo(item) {
  removed = item;
  $('p-undo').hidden = false;
  clearTimeout(undoTimer);
  undoTimer = setTimeout(() => { $('p-undo').hidden = true; }, 10000);
}
$('p-undo').addEventListener('click', () => {
  $('p-undo').hidden = true;
  change({ op: 'add', items: [removed] });
});
$('p-add').addEventListener('submit', async (e) => {
  e.preventDefault();
  const typed = $('p-item').value;
  const items = typed.split(',').map((x) => x.trim()).filter(Boolean);
  if (!items.length) return;
  $('p-item').value = '';
  if (!(await change({ op: 'add', items })) && !$('p-item').value) $('p-item').value = typed;
});
watchList(showList);
async function loadList() {
  try {
    const items = await getList();
    if (!changing) showList(items);
  } catch {
    if (!$('p-list').children.length) $('p-note').textContent = 'Listeye ulaşamadım, birazdan yine denerim.';
  }
}

/* Yenileme: ekran sürekli açık durur. */
function refresh() { showCarry(); showAgenda(); loadList(); }
showDevices();
showWeather();
refresh();
setInterval(() => { if (!document.hidden) showWeather(); }, 15 * 60 * 1000);
setInterval(() => { if (!document.hidden) refresh(); }, 5 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { showWeather(); refresh(); } });
