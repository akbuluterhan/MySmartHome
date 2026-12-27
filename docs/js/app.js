import { CITIES } from './cities.js';
import { RECIPES } from './recipes.js';
import { listDevices, setDevice } from './devices.js';
import { fetchWeather } from './weather.js';
import { weatherAdvice } from './advice.js';
import { parseIntent, understanding } from './intent.js';
import { createSpeech } from './speech.js';
import { TZ, CITY_KEY, NAMES_KEY, UNCLEAR, rainText, weatherReply, read, write, savedCity, savedNames } from './shared.js';
import { measureMic } from './mictest.js';
import { AUTO, isAuto, currentPlace, MISSED } from './place.js';
import { connect, connected, disconnect, validAddress } from './bridge.js';
import { agenda, shopping, shareList, watchNext, linkError } from './agenda.js';
import { afterWakeWord, nameFromLesson, LESSONS, WAKE_NAME } from './wake.js';

const $ = (id) => document.getElementById(id);
const WAKE_KEY = 'mincu.wake';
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
let city = savedCity();
let homeRequest = 0;

async function refreshHome({ reset = false } = {}) {
  const request = ++homeRequest;
  if (reset) {
    $('w-icon').textContent = '';
    $('w-temp').textContent = '--°';
    $('w-text').textContent = 'Yükleniyor…';
  }
  try {
    const w = await fetchWeather(isAuto() ? (await currentPlace()).place : city);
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

async function showWeather(where, day = 0) {
  const request = openPanel(where?.name || 'Hava durumu', el('p', { className: 'meta', textContent: 'Yükleniyor…' }));
  let w;
  let missed = false;
  try {
    if (!where) {
      const wasAuto = isAuto();
      ({ place: where, missed } = await currentPlace());
      if (!wasAuto && isAuto()) { $('city').value = AUTO; refreshHome(); }
      if (request !== panelRequest) return;
      $('panel-title').textContent = where.name;
    }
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
  reply([(missed ? MISSED : '') + weatherReply(where, w, day), ...weatherAdvice(w, day).map((a) => a.text)].join(' '));
}

/* Takvim ve alışveriş listesi */
async function showAgenda(day) {
  const request = openPanel('Takvim', el('p', { className: 'meta', textContent: 'Yükleniyor…' }));
  try {
    const plan = await agenda(day);
    if (request !== panelRequest) return;
    $('panel-body').replaceChildren(...plan.rows.flatMap((r) => [
      el('h2', { textContent: r.when }),
      el('p', { textContent: [r.title, r.place].filter(Boolean).join(', ') }),
      ...r.tips.map((tip) => el('p', { className: 'meta', textContent: tip })),
    ]));
    reply(plan.parts[0]);
  } catch (e) {
    if (request !== panelRequest) return;
    $('panel-body').replaceChildren(el('p', { textContent: linkError(e) }));
    reply('Takvime ulaşamadım.');
  }
}
async function changeList(intent) {
  const request = openPanel('Alışveriş listesi', el('p', { className: 'meta', textContent: 'Yükleniyor…' }));
  try {
    const { list, text } = await shopping(intent);
    if (request !== panelRequest) return;
    $('panel-body').replaceChildren(...(list.length ? list.map((x) => {
      const b = el('button', { type: 'button', className: 'choice' }, x, el('span', { textContent: 'Aldım' }));
      b.addEventListener('click', () => changeList({ op: 'remove', items: [x] }));
      return b;
    }) : [el('p', { textContent: 'Liste boş. “Alışveriş listesine süt ekle” diyebilirsin.' })]));
    reply(text);
  } catch (e) {
    if (request !== panelRequest) return;
    $('panel-body').replaceChildren(el('p', { textContent: linkError(e) }));
  }
}

/* Google bağlantısı: takvim, ortak liste ve sohbet */
function showBridge(message) {
  const url = el('input', { type: 'url', id: 'b-url', autocomplete: 'off', placeholder: 'https://script.google.com/…/exec' });
  const key = el('input', { type: 'password', id: 'b-key', autocomplete: 'off' });
  const save = el('button', { type: 'button', id: 'b-save', className: 'action', textContent: connected() ? 'Yeniden bağlan' : 'Bağlan' });
  const note = el('p', { textContent: message || (connected() ? 'Bağlı. Takvim, ortak alışveriş listesi ve sohbet açık.' : 'Bağlı değil. Kurulum adımları depodaki kopru klasöründe.') });
  save.addEventListener('click', async () => {
    const address = url.value.trim();
    if (!validAddress(address)) { note.textContent = 'Adres https://script.google.com ile başlayıp /exec ile bitmeli.'; return; }
    save.disabled = true;
    note.textContent = 'Deniyorum…';
    try {
      await connect(address, key.value.trim());
      await shareList().catch(() => { /* yerel liste durur, sonraki bağlanışta katılır */ });
      refreshNext();
      showBridge('Bağlandım. “Takvimimde ne var” diyebilirsin.');
    } catch (e) {
      save.disabled = false;
      note.textContent = e.code === 'bad_key' ? 'Parola yanlış.' : 'Ulaşamadım. Dağıtımda erişimin “Herkes” olduğuna ve adrese bak.';
    }
  });
  const off = el('button', { type: 'button', className: 'action', textContent: 'Bağlantıyı kes' });
  off.addEventListener('click', () => { disconnect(); refreshNext(); showBridge('Bağlantıyı bu cihazdan sildim.'); });
  openPanel('Google bağlantısı', note,
    el('label', { className: 'field' }, 'Köprünün adresi', url),
    el('label', { className: 'field' }, 'Parola', key),
    save, ...(connected() ? [off] : []),
    el('p', { className: 'meta', textContent: 'Adres ve parola yalnızca bu cihazda saklanır.' }));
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
let learned = savedNames();
function saveLearned(names) {
  learned = names;
  write(NAMES_KEY, JSON.stringify(names));
}
const rank = (text) => understanding(text, listDevices());
const matchName = (text) => afterWakeWord(text, learned, (command) => rank(command) === 2);

/* İstekler */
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
    case 'leaving': showWeather(null, 0); return;
    case 'weather': showWeather(intent.city, intent.day); return;
    case 'calendar': showAgenda(intent.day); return;
    case 'calendar-edit': reply('Takvimi yalnızca okuyabiliyorum.'); return;
    case 'shopping': changeList(intent); return;
    case 'device': closePanel(); switchDevices(intent.ids, intent.on); return;
    case 'device-unclear': reply(UNCLEAR[intent.reason]); return;
    case 'time': reply(`Saat ${timeFmt.format(new Date())}.`); return;
    default: reply(`“${text}” isteğini anlamadım. ${connected() ? `Sohbet için “${WAKE_NAME}” yazısından yüzümü aç.` : '“Yarın hava nasıl” ya da “salon ışığını aç” diyebilirsin.'}`);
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
$('city').append(el('option', { value: AUTO, textContent: 'Konumum' }), ...CITIES.map((c) => el('option', { value: c.name, textContent: c.name })));
$('city').value = isAuto() ? AUTO : city.name;
$('city').addEventListener('change', (e) => {
  write(CITY_KEY, e.target.value);
  city = savedCity();
  refreshHome({ reset: true });
});
$('weather-card').addEventListener('click', () => { refreshHome(); showWeather(); });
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
  rank,
  onText: (t) => { $('input').value = t; },
  onDone: (t) => { $('input').value = ''; handle(t); },
  onError: reply,
  onSound: () => reply('Seni duyuyorum…'),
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
let wakeWanted = read(WAKE_KEY) === '1';
function showWake(on) {
  $('wake').setAttribute('aria-pressed', on);
  $('wake').textContent = `“${WAKE_NAME}” ${on ? 'dinliyor' : 'kapalı'}`;
  const button = $('wake-toggle'); // Yalnızca Minçu paneli açıkken var.
  if (button) button.textContent = on ? 'Sürekli dinlemeyi kapat' : 'Sürekli dinlemeyi aç';
}
function setWake(on) {
  const active = speech.setWake(on);
  showWake(active);
  return active;
}
showWake(false);
if (wakeWanted) reply('Seslenince uyanmam için ekrana bir kez dokun.');

function toggleWake() {
  wakeWanted = $('wake').getAttribute('aria-pressed') !== 'true';
  if (setWake(wakeWanted)) reply(`“${WAKE_NAME}, salon ışığını aç” diyebilirsin. Mikrofon açık kalır.`);
  else if (!wakeWanted) reply('Sürekli dinleme kapandı.');
  else wakeWanted = false;
  write(WAKE_KEY, wakeWanted ? '1' : '0');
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
    el('p', { className: 'meta', textContent: 'Açıkken mikrofon sürekli dinler, adımı duyunca uyanırım. Ses, yazıya çevrilmek için Apple’a veya Google’a gidebilir.' }),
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
    ] : []),
    button('mic-test', 'Mikrofonu dene', () => showMicTest()),
    button('bridge', 'Google bağlantısı', () => showBridge()),
    el('a', { className: 'action', href: 'ayna.html', textContent: 'Yüzümü tam ekran aç' }),
    el('a', { className: 'action', href: 'panel.html', textContent: 'Kapı panelini aç' }));
  showWake($('wake').getAttribute('aria-pressed') === 'true');
}
/* Mikrofon denemesi: önce ses geliyor mu, sonra yazıya çevriliyor mu */
const MIC_RESULTS = {
  heard: '1. Ses geliyor: evet.',
  silent: '1. Ses geliyor: hayır. Mikrofon açık ama sessiz. Telefonu kapatıp aç, kılıfın mikrofonu kapatmadığına bak.',
  denied: '1. Mikrofon izni yok. Adres çubuğundaki aA → Web Sitesi Ayarları → Mikrofon → İzin Ver.',
  busy: '1. Mikrofona ulaşılamadı. Başka bir uygulama kullanıyor olabilir.',
};
function showMicTest() {
  if ($('wake').getAttribute('aria-pressed') === 'true') { wakeWanted = false; write(WAKE_KEY, '0'); setWake(false); }
  const bar = el('meter', { min: 0, max: 1, value: 0 });
  const sound = el('p', { id: 'mic-sound', textContent: 'Önce sesin telefona ulaşıyor mu, ona bakalım.' });
  const text = el('p', { id: 'mic-text' });
  const next = el('button', { type: 'button', id: 'mic-go', className: 'action', textContent: '1/2 Dokun ve dört saniye konuş' });
  const hearText = () => {
    text.textContent = '2. Dinliyorum…';
    speech.hear((heard) => { $('input').value = ''; text.textContent = `2. Yazıya çevriliyor: evet, “${heard}” duydum.`; reply('Mikrofon çalışıyor.'); },
      (problem) => { text.textContent = `2. Yazıya çevriliyor: hayır. ${problem}`; reply('Konuşma yazıya çevrilemedi.'); });
  };
  next.addEventListener('click', async () => {
    if (next.dataset.step === '2') { hearText(); return; }
    next.disabled = true;
    sound.textContent = 'Konuş, çubuk oynamalı…';
    const result = await measureMic((level) => { bar.value = level; });
    bar.value = 0;
    sound.textContent = MIC_RESULTS[result];
    next.disabled = false;
    if (result === 'heard') { next.dataset.step = '2'; next.textContent = '2/2 Dokun ve “hava nasıl” de'; }
  });
  openPanel('Mikrofon denemesi', sound, bar, text, next,
    el('p', { className: 'meta', textContent: 'İlk adımda ses kaydedilmez ve gönderilmez. İkinci adımda yazıya çevrilmek için Apple’a veya Google’a gidebilir.' }));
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
    if ($('mic').getAttribute('aria-pressed') !== 'true') reply(`“${WAKE_NAME}” diye seslenebilirsin.`);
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
const refreshNext = watchNext((text) => { $('next').textContent = text; });
keepAwake();
