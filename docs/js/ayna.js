import { RECIPES } from './recipes.js';
import { listDevices, setDevice } from './devices.js';
import { fetchWeather } from './weather.js';
import { parseIntent, isChat, understanding } from './intent.js';
import { createSpeech } from './speech.js';
import { afterWakeWord } from './wake.js';
import { currentPlace, MISSED } from './place.js';
import { gemini } from './bridge.js';
import { agenda, shopping, watchNext, linkError } from './agenda.js';
import { createPlay } from './play.js';
import { TZ, UNCLEAR, weatherReply, savedNames, read, write, KIDS_KEY, ANIMAL_KEY } from './shared.js';
import { CHARACTERS, ANIMALS, parseCharacter } from './characters.js';
import { createChat, chatError, sentences } from './chat.js';
import { createAmbience } from './ambience.js';
import { createFace } from './face/face.js';

const $ = (id) => document.getElementById(id);
const el = (tag, textContent, ...children) => {
  const node = document.createElement(tag);
  if (textContent) node.textContent = textContent;
  node.append(...children);
  return node;
};
const WEATHER_MS = 16000;
const AGENDA_MS = 60000;
const QUIET_MS = 6000;
const KIDS_MS = 5 * 60 * 1000; // Bu kadar sessizlikten sonra ciddi yüze döner.

const face = createFace($('face'));
const ambience = createAmbience();
const learned = savedNames();
const chat = createChat(window.claude || gemini);
const play = createPlay();
let chatty = false;
chat.ready.then((on) => {
  chatty = on;
  if (on) $('input').placeholder = 'Bana bir şey sor';
});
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
  ambience.setMode(mode);
}

/* Kimlik: varsayılan ciddi yüz, çocuklar isterse bir hayvan */
let who = 'ciddi';
let kids = savedNames(KIDS_KEY);
let kidsTimer;
function become(name) {
  who = name;
  play.reset();
  if (name !== 'ciddi') write(ANIMAL_KEY, name);
  $('who').value = name;
  $('face').setAttribute('aria-label', `Minçu’nun yüzü: ${CHARACTERS[name].label}`);
  face.setCharacter(name);
  stayAwhile();
}
function stayAwhile() {
  clearTimeout(kidsTimer);
  if (who === 'ciddi') return;
  kidsTimer = setTimeout(() => (document.body.dataset.mode === 'idle' ? become('ciddi') : stayAwhile()), KIDS_MS);
}
// Söz kimlikle ilgiliyse gereğini yapar; başka istek kalmadıysa true döner.
function changeCharacter(text) {
  const wish = parseCharacter(text, kids);
  if (!wish || (wish.type === 'leave' && who === 'ciddi')) return false; // “İyi geceler” o zaman sıradan bir söz
  showFace();
  if (wish.type === 'learn') {
    kids = wish.names;
    write(KIDS_KEY, JSON.stringify(kids));
    say(kids.length ? 'Adları yalnızca bu cihaza kaydettim. “Ben” deyip adını söyleyince hayvan arkadaşı gelir.' : 'Kayıtlı adları sildim.');
    return true;
  }
  if (wish.type === 'leave') {
    become('ciddi');
    say(/gece/i.test(text) ? 'İyi geceler.' : CHARACTERS.ciddi.hello);
    return true;
  }
  const last = read(ANIMAL_KEY);
  become(wish.name || (ANIMALS.includes(last) ? last : 'kopek'));
  if (wish.rest) return false;
  say(CHARACTERS[who].hello);
  return true;
}

/* Konuşma: cihazda Türkçe ses varsa sesli, yoksa yalnızca ağız ve yazı. */
let sound = true;
let trouble = ''; // '' | 'missing' | 'blocked': ses açıkken neden duyulmuyor
let line; // Chrome konuşma bitmeden nesneyi silmesin diye burada tutulur.
const TROUBLE = {
  missing: ['Türkçe ses yok', 'Bu cihazda Türkçe ses yüklü değil. Cihazın ayarlarından Türkçe konuşma sesi ekleyip tarayıcıyı yeniden aç.'],
  blocked: ['Ses çıkmıyor', 'Tarayıcı sesi başlatamadı. Bu düğmeyle sesi kapatıp aç; olmazsa sayfayı Chrome’da aç.'],
};
// Türkçe ses; liste tümüyle boşsa (bazı telefonlar) seçimi cihaza bırakmak için undefined, yoksa null.
function turkishVoice() {
  if (!window.speechSynthesis) return null;
  const voices = speechSynthesis.getVoices();
  return voices.find((v) => /^tr\b|^tr_/i.test(v.lang)) || (voices.length ? null : undefined);
}
function showSound(problem = trouble) {
  trouble = problem;
  $('sound').setAttribute('aria-pressed', sound && !trouble);
  $('sound').textContent = !sound ? 'Ses kapalı' : trouble ? TROUBLE[trouble][0] : 'Ses açık';
}
// iPhone ilk sözü yalnızca dokunuş sırasında başlatır: sessiz bir sözle izni baştan al.
if (/iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1)) {
  document.addEventListener('click', () => {
    if (!window.speechSynthesis) return;
    const opener = new SpeechSynthesisUtterance(' ');
    opener.volume = 0;
    speechSynthesis.speak(opener);
  }, { capture: true, once: true });
}
let sayId = 0;
let sayTimer;
let voicing = false; // Kendi sesini "Minçu" sanıp uyanmasın.
function say(text, parts = [text]) {
  hush();
  const id = sayId;
  const synth = window.speechSynthesis;
  setMode('talk');
  const next = (i) => {
    if (id !== sayId) return;
    clearTimeout(sayTimer);
    if (i === parts.length) {
      voicing = false;
      setMode('idle');
      sayTimer = setTimeout(() => { if (id === sayId) $('say').textContent = ''; }, 7000);
      return;
    }
    const part = parts[i];
    $('say').textContent = part;
    let done = false;
    const rest = () => { if (!done) { done = true; next(i + 1); } };
    // Ses motoru bitiş haber vermezse de ağız kapansın.
    const guess = 900 + part.length * 75;
    const voice = sound ? turkishVoice() : null;
    voicing = voice !== null;
    if (sound && voice === null) showSound('missing');
    if (!voicing) {
      sayTimer = setTimeout(rest, guess);
      return;
    }
    let started = false;
    const silent = () => { // Ses çıkmadı: yazı okunacak kadar ekranda kalsın.
      if (id !== sayId || done) return;
      showSound('blocked');
      voicing = false;
      clearTimeout(sayTimer);
      sayTimer = setTimeout(rest, guess);
    };
    line = new SpeechSynthesisUtterance(part.replace(/°/g, ' derece').replace(/%(\d+)/g, 'yüzde $1'));
    if (voice) line.voice = voice;
    line.lang = 'tr-TR';
    line.pitch = CHARACTERS[who].voice.pitch;
    line.rate = CHARACTERS[who].voice.rate;
    line.onstart = () => {
      started = true;
      if (id !== sayId) return;
      showSound('');
      clearTimeout(sayTimer);
      sayTimer = setTimeout(rest, guess * 2 + 2000);
    };
    line.onend = () => (started ? rest() : silent());
    line.onerror = silent;
    synth.speak(line);
    sayTimer = setTimeout(() => { synth.cancel(); silent(); }, 4000);
  };
  next(0);
}
function hush() {
  sayId += 1;
  voicing = false;
  clearTimeout(sayTimer);
  // Boşken iptal etmek, Chrome'da hemen ardından gelen sözü düşürebiliyor.
  const synth = window.speechSynthesis;
  if (synth?.speaking || synth?.pending) synth.cancel();
}

/* Görünümler */
function showFace() {
  request += 1;
  chat.stop();
  clearTimeout(backTimer);
  $('weather').hidden = true;
  $('recipe').hidden = true;
  document.body.dataset.view = 'face';
  face.showFace();
  ambience.stop();
}
function showScene(kind) {
  face.showWeather(kind);
  ambience.play(kind);
}

const dayName = (date, i) => ['Bugün', 'Yarın'][i] || dayFmt.format(new Date(`${date}T12:00:00Z`));
async function showWeather(where, day) {
  showFace();
  const mine = request;
  setMode('think');
  $('say').textContent = 'Bakıyorum…';
  let w;
  let missed = false;
  try {
    if (!where) ({ place: where, missed } = await currentPlace());
    if (mine !== request) return;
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
  showScene(!day && w.night && kind === 'clear' ? 'night' : kind);
  say((missed ? MISSED : '') + weatherReply(where, w, day));
  backTimer = setTimeout(showFace, WEATHER_MS);
}

function showRecipe(r) {
  showFace();
  $('recipe').replaceChildren(
    el('h1', r.name),
    el('p', [r.minutes && `${r.minutes} dakika`, r.serves && `${r.serves} kişilik`].filter(Boolean).join(', ')),
    el('h2', 'Malzemeler'),
    el('p', r.ingredients.join(', ')),
    el('h2', 'Yapılışı'),
    el('ol', '', ...r.steps.map((s) => el('li', s))));
  $('recipe').hidden = false;
  $('recipe').scrollTop = 0;
  document.body.dataset.view = 'recipe';
  say(`${r.name} tarifi ekranda. Kapatmak için “kapat” de.`);
}

/* Takvim ve alışveriş listesi */
async function showAgenda(day) {
  showFace();
  const mine = request;
  setMode('think');
  $('say').textContent = 'Takvimine bakıyorum…';
  let plan;
  try {
    plan = await agenda(day);
  } catch (e) {
    if (mine === request) say(linkError(e));
    return;
  }
  if (mine !== request) return;
  if (plan.rows.length) {
    $('recipe').replaceChildren(el('h1', 'Takvim'), ...plan.rows.flatMap((r) => [
      el('h2', r.when),
      el('p', [r.title, r.place].filter(Boolean).join(', ')),
      ...r.tips.map((tip) => { const p = el('p', tip); p.className = 'tip'; return p; }),
    ]));
    $('recipe').hidden = false;
    $('recipe').scrollTop = 0;
    document.body.dataset.view = 'recipe';
    backTimer = setTimeout(showFace, AGENDA_MS); // Evdekilerin planı ekranda asılı kalmasın.
  }
  say(plan.parts.join(' '), plan.parts);
}
async function changeList(intent) {
  showFace();
  const mine = request;
  setMode('think');
  try {
    const { text } = await shopping(intent);
    if (mine === request) say(text);
  } catch (e) {
    if (mine === request) say(linkError(e));
  }
}

/* Sohbet */
async function talk(text, wantsRecipe) {
  showFace();
  hush();
  const mine = request;
  setMode('think');
  $('say').textContent = wantsRecipe ? 'Tarif düşünüyorum…' : 'Düşünüyorum…';
  try {
    if (wantsRecipe) {
      const recipe = await chat.recipe(text);
      if (mine !== request) return;
      if (recipe) showRecipe(recipe);
      else say('Bunun tarifini bulamadım. Yemeğin adını tekrar söyler misin?');
      return;
    }
    const answer = await chat.ask(text, `Şu an ${dateFmt.format(new Date())}, saat ${timeFmt.format(new Date())}.`);
    if (mine === request) say(answer, sentences(answer));
  } catch (e) {
    if (mine === request) say(chatError(e));
  }
}

/* İstekler */
const rank = (text) => (parseCharacter(text, kids) ? 2 : understanding(text, listDevices()));
const matchName = (text) => afterWakeWord(text, learned, (command) => rank(command) === 2);
async function handle(raw) {
  const after = matchName(raw);
  const text = after ?? raw;
  stayAwhile();
  if (changeCharacter(text)) return;
  const intent = parseIntent(text, listDevices());
  if (intent.type === 'shopping') { changeList(intent); return; }
  if (intent.type === 'calendar') { showAgenda(intent.day); return; }
  if (who !== 'ciddi' && (intent.type === 'unknown' || isChat(text, intent))) {
    showFace();
    const answer = play.handle(text);
    say(answer.text, answer.parts);
    return;
  }
  if (chatty && who === 'ciddi' && (intent.type === 'unknown' || intent.type === 'recipe-unknown' || isChat(text, intent))) {
    talk(text, intent.type === 'recipe-unknown');
    return;
  }
  if (intent.type === 'weather') { showWeather(intent.city, intent.day); return; }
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
    'calendar-edit': 'Takvimi yalnızca okuyabiliyorum. Değişikliği telefonundaki takvimden yapar mısın?',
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
  match: (t) => (voicing ? null : matchName(t)),
  rank,
  onText: (t) => { $('say').textContent = t; },
  onDone: handle,
  onError: say,
  onState: (state) => {
    ambience.setMic(state !== 'off');
    const on = state === 'listening';
    $('mic').setAttribute('aria-pressed', on);
    if (on) {
      request += 1; // Bekleyen cevap, yeni söze karışmasın.
      chat.stop();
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
$('wake').addEventListener('click', () => {
  const on = speech.setWake($('wake').getAttribute('aria-pressed') !== 'true');
  showWake(on);
  if (on) $('say').textContent = learned.length ? '“Minçu, hava nasıl?” de.' : '“Minçu, hava nasıl?” de. Duymazsam telefon ekranında adımı öğret.';
});
$('sound').addEventListener('click', () => {
  sound = !sound;
  ambience.setEnabled(sound);
  hush();
  if (!sound) {
    setMode('idle');
    $('say').textContent = '';
    showSound();
    return;
  }
  showSound(turkishVoice() === null ? 'missing' : '');
  say(trouble ? TROUBLE[trouble][1] : CHARACTERS[who].test);
});
$('controls').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('input').value.trim();
  $('input').value = '';
  $('input').blur();
  handle(text);
});
$('who').addEventListener('change', (e) => {
  e.target.blur();
  showFace();
  become(e.target.value);
  say(CHARACTERS[who].hello);
});
$('demo').addEventListener('change', (e) => {
  const { value } = e.target;
  const label = e.target.selectedOptions[0].textContent;
  e.target.value = '';
  e.target.blur();
  showFace();
  showScene(value);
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

// Chrome ses listesini ilk istekten sonra yükler.
window.speechSynthesis?.getVoices();
window.speechSynthesis?.addEventListener?.('voiceschanged', () => showSound(turkishVoice() === null ? 'missing' : ''));
setTimeout(() => { if (turkishVoice() === null) showSound('missing'); }, 1500);
tick();
setInterval(tick, 1000);
watchNext((text) => { $('next').textContent = text; });
showFace();
stir();
keepAwake();
