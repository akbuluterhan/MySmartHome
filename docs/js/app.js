import { CITIES } from './cities.js';
import { RECIPES } from './recipes.js';
import { listDevices, setDevice } from './devices.js';
import { fetchWeather } from './weather.js';
import { parseIntent } from './intent.js';
import { createSpeech } from './speech.js';
import { afterWakeWord, nameFromLesson, LESSONS } from './wake.js';

const $ = (id) => document.getElementById(id);
const CITY_KEY = 'mincu.city';
const WAKE_KEY = 'mincu.wake';
const NAMES_KEY = 'mincu.names';
const REFRESH_MS = 15 * 60 * 1000;

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function reply(text) {
  $('reply').textContent = text;
  $('reply').classList.add('fresh');
}

/* Saat */
const TZ = 'Europe/Istanbul';
const timeFmt = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
const dateFmt = new Intl.DateTimeFormat('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ });
function tick() {
  const now = new Date();
  $('clock').textContent = timeFmt.format(now);
  $('date').textContent = dateFmt.format(now);
}

/* Panel: tarif, tarif listesi, ayrıntılı hava */
let panelRequest = 0; // Geç gelen hava cevabı, sonradan açılan paneli ezmesin.
function openPanel(title, ...content) {
  panelRequest += 1;
  $('panel-title').textContent = title;
  $('panel-body').replaceChildren(...content);
  $('home').hidden = true;
  $('panel').hidden = false;
  $('panel').scrollTop = 0;
  $('panel').focus({ preventScroll: true });
  return panelRequest;
}
function closePanel() {
  panelRequest += 1;
  $('panel').hidden = true;
  $('home').hidden = false;
}

/* Tarifler */
function showRecipe(id) {
  const r = RECIPES.find((x) => x.id === id);
  openPanel(r.name,
    el('p', { className: 'meta', textContent: `${r.minutes} dakika, ${r.serves} kişilik` }),
    el('h2', { textContent: 'Malzemeler' }),
    el('ul', {}, ...r.ingredients.map((t) => el('li', { textContent: t }))),
    el('h2', { textContent: 'Yapılışı' }),
    el('ol', {}, ...r.steps.map((t) => el('li', { textContent: t }))));
  reply(`${r.name} tarifi ekranda.`);
}
function showRecipeList() {
  openPanel('Tarifler', ...RECIPES.map((r) => {
    const b = el('button', { type: 'button', className: 'choice' }, r.name, el('span', { textContent: `${r.minutes} dk` }));
    b.addEventListener('click', () => showRecipe(r.id));
    return b;
  }));
}

/* Hava */
let city = CITIES.find((c) => c.name === 'İstanbul');
let homeRequest = 0;
try {
  city = CITIES.find((c) => c.name === localStorage.getItem(CITY_KEY)) || city;
} catch { /* saklama kapalıysa varsayılan şehir */ }

async function refreshHome({ reset = false } = {}) {
  const request = ++homeRequest;
  if (reset) {
    $('w-icon').textContent = '';
    $('w-temp').textContent = '--°';
    $('w-text').textContent = 'Yükleniyor…';
  }
  try {
    const w = await fetchWeather(city);
    if (request !== homeRequest) return;
    $('w-icon').textContent = w.icon;
    $('w-temp').textContent = `${w.temp}°`;
    $('w-text').textContent = `${w.text}, en yüksek ${w.days[0].max}°, en düşük ${w.days[0].min}°`;
  } catch {
    if (request !== homeRequest) return;
    $('w-icon').textContent = '';
    $('w-temp').textContent = '--°';
    $('w-text').textContent = 'Hava durumu alınamadı. Yenilemek için dokun.';
  }
}

const dayFmt = new Intl.DateTimeFormat('tr-TR', { weekday: 'long', timeZone: 'UTC' });
const dayName = (date, i) => ['Bugün', 'Yarın'][i] || dayFmt.format(new Date(`${date}T12:00:00Z`));
const rainText = (rain) => (rain == null ? '' : `, yağış ihtimali %${rain}`);

async function showWeather(where, day = 0) {
  const request = openPanel(where.name, el('p', { className: 'meta', textContent: 'Yükleniyor…' }));
  let w;
  try {
    w = await fetchWeather(where);
  } catch {
    if (request !== panelRequest) return;
    $('panel-body').replaceChildren(el('p', { textContent: 'Hava durumu alınamadı. İnternet bağlantısını kontrol edip tekrar dene.' }));
    reply('Hava durumuna ulaşamadım.');
    return;
  }
  if (request !== panelRequest) return;
  const d = w.days[day];
  const tomorrow = day === 1;
  $('panel-body').replaceChildren(
    el('p', { className: 'big' }, el('span', { textContent: tomorrow ? d.icon : w.icon }), `${tomorrow ? d.max : w.temp}°`),
    el('p', { className: 'meta', textContent: tomorrow
      ? `Yarın ${d.text.toLocaleLowerCase('tr')}, en düşük ${d.min}°${rainText(d.rain)}`
      : `${w.text}, hissedilen ${w.feels}°, rüzgâr ${w.wind} km/sa, nem %${w.humidity}` }),
    ...w.days.map((x, i) => el('div', { className: 'day' },
      el('span', { textContent: dayName(x.date, i) }),
      el('span', { textContent: x.icon, title: x.text }),
      el('span', { className: 'rain', textContent: x.rain == null ? '' : `%${x.rain}`, ariaLabel: 'Yağış ihtimali' }),
      el('span', { textContent: `${x.min}° / ${x.max}°` }))),
    el('p', { className: 'meta', style: 'font-size:13px;margin-top:12px', textContent: 'Mavi yüzde: yağış ihtimali. Veri: Open-Meteo.com' }));
  reply(tomorrow
    ? `${where.name}, yarın: ${d.text.toLocaleLowerCase('tr')}, en yüksek ${d.max}°${rainText(d.rain)}.`
    : `${where.name}: ${w.temp}°, ${w.text.toLocaleLowerCase('tr')}${rainText(d.rain)}.`);
}

/* Cihazlar */
function renderDevices() {
  $('devices').replaceChildren(...listDevices().map((d) => {
    const b = el('button', { type: 'button', className: 'device' }, d.name, el('span', { textContent: d.on ? 'Açık' : 'Kapalı' }));
    b.setAttribute('aria-pressed', d.on);
    b.dataset.id = d.id;
    return b;
  }));
}
async function switchDevices(ids, on) {
  await Promise.all(ids.map((id) => setDevice(id, on)));
  renderDevices();
  const names = listDevices().filter((d) => ids.includes(d.id)).map((d) => d.name);
  reply(`${names.join(', ')} ${on ? 'açıldı' : 'kapandı'}.`);
}

/* Adın öğretilen yazımları */
let learned = [];
try {
  const saved = JSON.parse(localStorage.getItem(NAMES_KEY));
  if (Array.isArray(saved)) learned = saved.filter((x) => typeof x === 'string');
} catch { /* bozuk ya da kapalı: boş başla */ }
function saveLearned(names) {
  learned = names;
  try { localStorage.setItem(NAMES_KEY, JSON.stringify(names)); } catch { /* yok say */ }
}
const matchName = (text) => afterWakeWord(text, learned);

/* İstekler */
const UNCLEAR = {
  negated: 'Tamam, dokunmuyorum.',
  both: 'Açma ve kapatmayı ayrı ayrı söyler misin?',
  'no-action': 'Açayım mı, kapatayım mı? Örneğin “salon ışığını aç”.',
  'not-found': 'Bu cihazı bulamadım.',
  which: 'Hangisi? Örneğin “salon ışığı” ya da “bütün ışıklar”.',
};
function handle(raw) {
  const after = matchName(raw);
  if (after === '') { reply('Efendim?'); return; }
  const text = after ?? raw;
  const intent = parseIntent(text, listDevices());
  switch (intent.type) {
    case 'empty': return;
    case 'home': closePanel(); reply('Ana ekrandayız.'); return;
    case 'recipe': showRecipe(intent.id); return;
    case 'recipe-list': showRecipeList(); reply('Hangisini yapalım?'); return;
    case 'recipe-unknown': showRecipeList(); reply('Bu tarif henüz yok. Şimdilik bunlar var:'); return;
    case 'weather': showWeather(intent.city || city, intent.day); return;
    case 'device': closePanel(); switchDevices(intent.ids, intent.on); return;
    case 'device-unclear': reply(UNCLEAR[intent.reason]); return;
    case 'time': reply(`Saat ${timeFmt.format(new Date())}.`); return;
    default: reply(`“${text}” isteğini anlamadım. “Yarın hava nasıl” ya da “salon ışığını aç” diyebilirsin.`);
  }
}

/* Ekran açık kalsın (iOS 16.4+) */
let wakeLock = null;
async function keepAwake() {
  if (!navigator.wakeLock || document.hidden || (wakeLock && !wakeLock.released)) return;
  try {
    wakeLock = await navigator.wakeLock.request('screen');
  } catch { /* düşük güç modu vb.; Otomatik Kilit ayarı yedek */ }
}

/* Bağlantılar */
$('city').append(...CITIES.map((c) => el('option', { value: c.name, textContent: c.name })));
$('city').value = city.name;
$('city').addEventListener('change', (e) => {
  city = CITIES.find((c) => c.name === e.target.value);
  try { localStorage.setItem(CITY_KEY, city.name); } catch { /* yok say */ }
  refreshHome({ reset: true });
});
$('weather-card').addEventListener('click', () => { refreshHome(); showWeather(city); });
$('recipes-btn').addEventListener('click', showRecipeList);
$('panel-close').addEventListener('click', closePanel);
$('devices').addEventListener('click', (e) => {
  const b = e.target.closest('.device');
  if (b) switchDevices([b.dataset.id], b.getAttribute('aria-pressed') !== 'true');
});
$('form').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('input').value.trim();
  $('input').value = '';
  $('input').blur();
  handle(text);
});

const speech = createSpeech({
  match: matchName,
  onText: (t) => { $('input').value = t; },
  onDone: (t) => { $('input').value = ''; handle(t); },
  onError: reply,
  onState: (state) => {
    const on = state === 'listening';
    $('mic').setAttribute('aria-pressed', on);
    $('mic').classList.toggle('waiting', state === 'waiting'); // Tarif ekranında da görünsün.
    $('mic').setAttribute('aria-label', on ? 'Dinlemeyi bitir' : 'Dokun ve konuş');
    if (on) reply('Dinliyorum…');
  },
  onWake: () => { $('input').value = ''; reply('Efendim?'); },
  onWakeOff: () => showWake(false),
});

/* "Minçu" ile uyanma. Tercih saklanır, ama Safari her açılışta bir dokunuş ister. */
let wakeWanted = false;
function showWake(on) {
  $('wake').setAttribute('aria-pressed', on);
  $('wake').textContent = on ? '“Minçu” dinliyor' : '“Minçu” kapalı';
  const button = $('wake-toggle'); // Yalnızca Minçu paneli açıkken var.
  if (button) button.textContent = on ? 'Sürekli dinlemeyi kapat' : 'Sürekli dinlemeyi aç';
}
function setWake(on) {
  const active = speech.setWake(on);
  showWake(active);
  return active;
}
try {
  wakeWanted = localStorage.getItem(WAKE_KEY) === '1';
} catch { /* saklama kapalı */ }
if (wakeWanted) reply('“Minçu” ile uyanmam için ekrana bir kez dokun.');

function toggleWake() {
  wakeWanted = $('wake').getAttribute('aria-pressed') !== 'true';
  if (setWake(wakeWanted)) reply('“Minçu, salon ışığını aç” diyebilirsin. Mikrofon açık kalır.');
  else if (!wakeWanted) reply('Sürekli dinleme kapandı.');
  else wakeWanted = false;
  try { localStorage.setItem(WAKE_KEY, wakeWanted ? '1' : '0'); } catch { /* yok say */ }
  keepAwake();
}

/* Minçu paneli: sürekli dinleme ve ad dersi */
let lesson = 0;
function showWakePanel(message) {
  const step = LESSONS[lesson];
  const button = (id, textContent, onClick) => {
    const b = el('button', { type: 'button', id, className: 'action', textContent });
    b.addEventListener('click', onClick);
    return b;
  };
  openPanel('Minçu',
    el('p', { className: 'meta', textContent: 'Açıkken mikrofon sürekli dinler, adını duyunca uyanır. Ses, yazıya çevrilmek için Apple’a veya Google’a gidebilir.' }),
    button('wake-toggle', '', toggleWake),
    el('h2', { textContent: 'Adımı öğret' }),
    el('p', { textContent: message || 'Beni duymuyorsa adımı sesinle öğret. Üç kısa söz yeter.' }),
    button('teach', `${lesson + 1}/${LESSONS.length} Dokun ve de: “${step.say}”`, () => {
      $('input').value = '';
      speech.hear((heard) => teach(step, heard));
    }),
    ...(learned.length ? [
      el('p', { className: 'meta', textContent: `Öğrendiğim yazımlar: ${learned.join(', ')}` }),
      button('forget', 'Öğrendiklerini unut', () => { saveLearned([]); lesson = 0; showWakePanel('Unuttum. Baştan öğretebilirsin.'); }),
    ] : []));
  showWake($('wake').getAttribute('aria-pressed') === 'true');
}
function teach(step, heard) {
  $('input').value = '';
  const name = nameFromLesson(heard, step);
  if (!name) {
    showWakePanel(`“${heard}” duydum, adımı ayıramadım. Aynı sözü tekrar dener misin?`);
    reply('Olmadı, bir daha deneyelim.');
    return;
  }
  const known = afterWakeWord(name, learned) !== null;
  if (!known) saveLearned([...learned, name]);
  lesson = (lesson + 1) % LESSONS.length;
  const result = `“${name}” duydum, ${known ? 'zaten tanıyorum' : 'artık bu da benim adım'}.`;
  showWakePanel(lesson ? `${result} Sıradaki:` : `${result} Ders bitti, şimdi sürekli dinlemeyi açıp dene.`);
  reply(result);
}
$('wake').addEventListener('click', () => showWakePanel());
// Önce çalışır (capture): dokunulan düğmenin kendi cevabı bu mesajın üstüne yazılır.
document.addEventListener('click', (e) => {
  if (e.target.closest('#wake-toggle')) return;
  if (wakeWanted && $('wake').getAttribute('aria-pressed') !== 'true' && setWake(true)) {
    if ($('mic').getAttribute('aria-pressed') !== 'true') reply('“Minçu” diye seslenebilirsin.');
  }
}, true);
$('mic').addEventListener('click', () => { $('input').blur(); speech.toggle(); });

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (wakeWanted) setWake(false);
    return;
  }
  tick();
  refreshHome();
  keepAwake();
  if (wakeWanted) setWake(true);
});
document.addEventListener('click', keepAwake);

tick();
setInterval(tick, 1000);
renderDevices();
refreshHome({ reset: true });
setInterval(refreshHome, REFRESH_MS);
keepAwake();
