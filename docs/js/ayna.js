import { RECIPES } from './recipes.js';
import { listDevices, setDevice } from './devices.js';
import { fetchWeather } from './weather.js';
import { parseIntent } from './intent.js';
import { createSpeech } from './speech.js';
import { afterWakeWord } from './wake.js';
import { TZ, UNCLEAR, weatherReply, savedCity, savedNames } from './shared.js';
import { createFace } from './face/face.js';

const $ = (id) => document.getElementById(id);
const el = (tag, textContent, ...children) => {
  const node = document.createElement(tag);
  if (textContent) node.textContent = textContent;
  node.append(...children);
  return node;
};
const WEATHER_MS = 16000;
const QUIET_MS = 6000;

const face = createFace($('face'));
const learned = savedNames();
let request = 0; // Geç gelen cevap yeni isteği ezmesin.
let backTimer;

const timeFmt = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
const dateFmt = new Intl.DateTimeFormat('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ });
const dayFmt = new Intl.DateTimeFormat('tr-TR', { weekday: 'long', timeZone: 'UTC' });
function tick() {
  const now = new Date();
  $('clock').textContent = timeFmt.format(now);
  $('date').textContent = dateFmt.format(now);
}

/* Yüzün hâli */
function setMode(mode) {
  document.body.dataset.mode = mode;
  face.setMode(mode);
}

/* Konuşma: cihazda Türkçe ses varsa sesli, yoksa yalnızca ağız ve yazı. */
let sound = true;
let sayId = 0;
let sayTimer;
function say(text) {
  sayId += 1;
  const id = sayId;
  $('say').textContent = text;
  setMode('talk');
  clearTimeout(sayTimer);
  const rest = () => {
    if (id !== sayId) return;
    clearTimeout(sayTimer);
    setMode('idle');
    sayTimer = setTimeout(() => { if (id === sayId) $('say').textContent = ''; }, 7000);
  };
  // Ses motoru bitiş haber vermezse de ağız kapansın.
  const guess = 900 + text.length * 75;
  const synth = window.speechSynthesis;
  const voice = synth?.getVoices().find((v) => v.lang.toLowerCase().startsWith('tr'));
  synth?.cancel();
  if (sound && voice) {
    const line = new SpeechSynthesisUtterance(text.replace(/°/g, ' derece').replace(/%(\d+)/g, 'yüzde $1'));
    line.voice = voice;
    line.lang = 'tr-TR';
    line.onend = rest;
    line.onerror = rest;
    synth.speak(line);
    sayTimer = setTimeout(rest, guess * 2 + 2000);
  } else {
    sayTimer = setTimeout(rest, guess);
  }
}
function hush() {
  sayId += 1;
  clearTimeout(sayTimer);
  window.speechSynthesis?.cancel();
}

/* Görünümler */
function showFace() {
  request += 1;
  clearTimeout(backTimer);
  $('weather').hidden = true;
  $('recipe').hidden = true;
  document.body.dataset.view = 'face';
  face.showFace();
}

const dayName = (date, i) => ['Bugün', 'Yarın'][i] || dayFmt.format(new Date(`${date}T12:00:00Z`));
async function showWeather(where, day) {
  showFace();
  const mine = request;
  setMode('think');
  $('say').textContent = 'Bakıyorum…';
  let w;
  try {
    w = await fetchWeather(where);
  } catch {
    if (mine === request) say('Hava durumuna ulaşamadım. İnternet bağlantısını kontrol eder misin?');
    return;
  }
  if (mine !== request) return;
  const d = w.days[day];
  const kind = day ? d.kind : w.kind;
  $('w-temp').textContent = `${day ? d.max : w.temp}°`;
  $('w-text').textContent = `${where.name}${day ? ', yarın' : ''}`;
  $('w-days').replaceChildren(...w.days.slice(0, 4).map((x, i) => el('li', `${dayName(x.date, i)}  ${x.min}° / ${x.max}°`)));
  $('weather').hidden = false;
  document.body.dataset.view = 'weather';
  face.showWeather(!day && w.night && kind === 'clear' ? 'night' : kind);
  say(weatherReply(where, w, day));
  backTimer = setTimeout(showFace, WEATHER_MS);
}

function showRecipe(r) {
  showFace();
  $('recipe').replaceChildren(
    el('h1', r.name),
    el('p', `${r.minutes} dakika, ${r.serves} kişilik`),
    el('h2', 'Malzemeler'),
    el('p', r.ingredients.join(', ')),
    el('h2', 'Yapılışı'),
    el('ol', '', ...r.steps.map((s) => el('li', s))));
  $('recipe').hidden = false;
  $('recipe').scrollTop = 0;
  document.body.dataset.view = 'recipe';
  say(`${r.name} tarifi ekranda. Kapatmak için “kapat” de.`);
}

/* İstekler */
async function handle(raw) {
  const after = afterWakeWord(raw, learned);
  const text = after ?? raw;
  const intent = parseIntent(text, listDevices());
  if (intent.type === 'weather') { showWeather(intent.city || savedCity(), intent.day); return; }
  if (intent.type === 'recipe') { showRecipe(RECIPES.find((r) => r.id === intent.id)); return; }
  if (intent.type === 'home') { showFace(); say('Buradayım.'); return; }
  if (intent.type === 'device') {
    showFace();
    await Promise.all(intent.ids.map((id) => setDevice(id, intent.on)));
    const names = listDevices().filter((d) => intent.ids.includes(d.id)).map((d) => d.name);
    say(`${names.join(', ')} ${intent.on ? 'açıldı' : 'kapandı'}.`);
    return;
  }
  const answers = {
    empty: 'Efendim?',
    time: `Saat ${timeFmt.format(new Date())}.`,
    'recipe-list': `Bildiğim tarifler: ${RECIPES.map((r) => r.name).join(', ')}.`,
    'recipe-unknown': `Bu tarif henüz yok. Bildiklerim: ${RECIPES.map((r) => r.name).join(', ')}.`,
    'device-unclear': UNCLEAR[intent.reason],
  };
  say(answers[intent.type] || `“${text}” isteğini anlamadım.`);
}

/* Ses girişi */
function showWake(on) {
  $('wake').setAttribute('aria-pressed', on);
  $('wake').textContent = on ? '“Minçu” dinliyor' : '“Minçu” kapalı';
  document.body.classList.toggle('waking', on);
}
const speech = createSpeech({
  match: (t) => afterWakeWord(t, learned),
  onText: (t) => { $('say').textContent = t; },
  onDone: handle,
  onError: say,
  onState: (state) => {
    const on = state === 'listening';
    $('mic').setAttribute('aria-pressed', on);
    if (on) {
      hush();
      setMode('listen');
      $('say').textContent = 'Dinliyorum…';
    } else if (document.body.dataset.mode === 'listen') setMode('idle');
  },
  onWake: () => { $('say').textContent = 'Efendim?'; },
  onWakeOff: () => showWake(false),
});

/* Düğmeler */
let quietTimer;
function stir() {
  document.body.classList.remove('quiet');
  clearTimeout(quietTimer);
  quietTimer = setTimeout(() => {
    if ($('controls').contains(document.activeElement) && document.activeElement.matches('input, select')) stir();
    else document.body.classList.add('quiet');
  }, QUIET_MS);
}
for (const type of ['pointermove', 'pointerdown', 'keydown', 'focusin']) document.addEventListener(type, stir);

$('mic').addEventListener('click', () => speech.toggle());
$('wake').addEventListener('click', () => showWake(speech.setWake($('wake').getAttribute('aria-pressed') !== 'true')));
$('sound').addEventListener('click', () => {
  sound = !sound;
  if (!sound) window.speechSynthesis?.cancel();
  $('sound').setAttribute('aria-pressed', sound);
  $('sound').textContent = sound ? 'Ses açık' : 'Ses kapalı';
});
$('controls').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('input').value.trim();
  $('input').value = '';
  $('input').blur();
  handle(text);
});
$('demo').addEventListener('change', (e) => {
  const { value } = e.target;
  const label = e.target.selectedOptions[0].textContent;
  e.target.value = '';
  e.target.blur();
  showFace();
  face.showWeather(value);
  $('say').textContent = `Örnek: ${label}`;
  hush();
  setMode('idle');
  backTimer = setTimeout(() => { $('say').textContent = ''; showFace(); }, WEATHER_MS);
});

/* Ekran açık kalsın */
async function keepAwake() {
  if (document.hidden) return;
  try { await navigator.wakeLock?.request('screen'); } catch { /* ayardan açık tutulabilir */ }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) showWake(speech.setWake(false));
  else keepAwake();
});

window.speechSynthesis?.getVoices(); // Chrome listeyi ilk istekten sonra yükler.
tick();
setInterval(tick, 1000);
showFace();
stir();
keepAwake();
