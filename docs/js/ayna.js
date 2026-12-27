import { RECIPES } from './recipes.js';
import { listDevices, setDevice } from './devices.js';
import { fetchWeather } from './weather.js';
import { weatherAdvice } from './advice.js';
import { parseIntent, isChat, understanding } from './intent.js';
import { createSpeech } from './speech.js';
import { afterWakeWord, WAKE_NAME } from './wake.js';
import { currentPlace, MISSED } from './place.js';
import { gemini, call, connected } from './bridge.js';
import { createVoice, samples } from './voice.js';
import { agenda, summary, shopping, watchNext, linkError } from './agenda.js';
import { createPlay } from './play.js';
import { TZ, UNCLEAR, weatherReply, savedNames, read, write, KIDS_KEY, ANIMAL_KEY } from './shared.js';
import { CHARACTERS, ANIMALS, parseCharacter } from './characters.js';
import { createChat, chatError, sentences } from './chat.js';
import { createAmbience, SOUND_KINDS } from './ambience.js';
import { createFace } from './face/face.js';

const $ = (id) => document.getElementById(id);
const el = (tag, textContent, ...children) => {
  const node = document.createElement(tag);
  if (textContent) node.textContent = textContent;
  node.append(...children);
  return node;
};
const WEATHER_MS = 16000;
const STEP_MS = 8500; // bir öneri ya da etkinlik sahnesi en az bu kadar kalır
const EVENTS_SHOWN = 3;
const QUIET_MS = 6000;
const KIDS_MS = 5 * 60 * 1000; // Bu kadar sessizlikten sonra ciddi yüze döner.

const face = createFace($('face'));
const ambience = createAmbience();
const voice = createVoice({ call, connected });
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
let source = ''; // son sözü kim söyledi: düğmede yazar
let trouble = ''; // '' | 'missing' | 'blocked': ses açıkken neden duyulmuyor
let line; // Chrome konuşma bitmeden nesneyi silmesin diye burada tutulur.
const TROUBLE = {
  missing: ['Türkçe ses yok', 'Bu cihazda Türkçe ses yüklü değil. Cihazın ayarlarından Türkçe konuşma sesi ekleyip tarayıcıyı yeniden aç.'],
  blocked: ['Ses çıkmıyor', 'Tarayıcı sesi başlatamadı. Bu düğmeyle sesi kapatıp aç; olmazsa sayfayı Chrome’da aç.'],
};
// Edge'in doğal sesleri listede robotik olandan sonra gelebiliyor.
const isNatural = (v) => /natural|neural|premium|enhanced|geliştirilmiş/i.test(v.name);
// Türkçe ses; liste tümüyle boşsa (bazı telefonlar) seçimi cihaza bırakmak için undefined, yoksa null.
function turkishVoice() {
  if (!window.speechSynthesis) return null;
  const voices = speechSynthesis.getVoices();
  const turkish = voices.filter((v) => /^tr\b|^tr_/i.test(v.lang));
  return turkish.find(isNatural) || turkish[0] || (voices.length ? null : undefined);
}
function showSound(problem = trouble) {
  trouble = problem;
  $('sound').setAttribute('aria-pressed', sound && !trouble);
  $('sound').textContent = !sound ? 'Ses kapalı' : trouble ? TROUBLE[trouble][0] : source ? `Ses: ${source}` : 'Ses açık';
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
// Doğal ses neden kullanılamadı: ses düğmesiyle deneyince ekranda yazar.
let voiceNote = '';
const WHY = {
  not_connected: 'Bu cihaz Google’a bağlı değil. Telefon ekranında “Papatya” yazısına, sonra Google bağlantısı’na dokun.',
  bad_key: 'Google bağlantısının parolası yanlış.',
  unknown_action: 'Google’daki köprü kodu eski. Yeni sürüm olarak dağıtılması gerekiyor.',
  no_gemini_key: 'Köprüde Gemini anahtarı yok.',
  rate_limited: 'Gemini’nin bugünkü ücretsiz ses sınırı doldu.',
  timeout: 'Gemini sesi zamanında gelmedi.',
  empty: 'Gemini ses göndermedi.',
  failed: 'Gemini’nin sesine ulaşamadım.',
  blocked: 'Ses geldi ama telefon çalmaya izin vermedi.',
};
const BRIEF = {
  not_connected: 'Google bağlı değil', bad_key: 'parola yanlış', unknown_action: 'köprü eski', no_gemini_key: 'anahtar yok',
  rate_limited: 'sınır doldu', timeout: 'Gemini gecikti', empty: 'Gemini susuyor', failed: 'Gemini’ye ulaşılamadı', blocked: 'telefon izin vermedi',
};
function testVoice() {
  say(CHARACTERS[who].test, undefined, () => {
    if (who !== 'ciddi') return;
    const note = voiceNote || (voice.maybe() ? '' : WHY[voice.why()]);
    $('say').textContent = note ? `Şu an cihazın sesiyle konuşuyorum. ${note}` : 'Şu an Gemini’nin sesiyle konuşuyorum.';
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => { $('say').textContent = ''; }, 15000);
  });
}
let sayId = 0;
let sayTimer;
let voicing = false; // Kendi sesini "Minçu" sanıp uyanmasın.
// Önce Gemini'nin doğal sesi denenir. local: yapay zekâya gitmeyecek ya da bekletmeyecek sözler.
function say(text, parts = [text], onEnd = null, { local = false, keep = true } = {}) {
  hush();
  const id = sayId;
  const alive = () => id === sayId;
  if (!sound || local || who !== 'ciddi') { sayOnDevice(parts, onEnd); return; }
  if (!voice.maybe()) { sayOnDevice(parts, onEnd, BRIEF[voice.why()] || BRIEF.failed); return; }
  const whole = parts.join(' ');
  setMode('think');
  $('say').textContent = parts[0];
  const finish = () => {
    if (!alive()) return;
    voicing = false;
    clearTimeout(sayTimer);
    setMode('idle');
    sayTimer = setTimeout(() => { if (alive()) $('say').textContent = ''; }, 7000);
    onEnd?.();
  };
  voice.load(whole, keep).then(async (clip) => {
    if (!alive()) return;
    const data = clip && samples(clip.audio);
    if (!data?.length || !(await ambience.speak(clip, data, finish, alive))) {
      const cause = clip ? 'blocked' : voice.why();
      if (alive()) { voiceNote = WHY[cause] || WHY.failed; sayOnDevice(parts, onEnd, BRIEF[cause] || BRIEF.failed); }
      return;
    }
    voiceNote = '';
    source = 'Gemini';
    voicing = true;
    showSound('');
    setMode('talk');
    // Yazı, sesin neresinde olunduğuna göre ilerler.
    const length = (data.length / clip.rate) * 1000;
    let spoken = 0;
    const turnPage = (i) => {
      if (!alive()) return;
      $('say').textContent = parts[i];
      const share = parts[i].length / whole.length;
      spoken += share;
      clearTimeout(sayTimer);
      sayTimer = i + 1 < parts.length
        ? setTimeout(() => turnPage(i + 1), length * share)
        : setTimeout(finish, length * Math.max(0, 1 - spoken + share) + 3000); // bitiş haberi gelmezse
    };
    turnPage(0);
  }).catch(() => { if (alive()) sayOnDevice(parts, onEnd, BRIEF.failed); });
}
// why: Gemini yerine neden cihazın sesi; bilerek cihazla söylenen sözlerde boş.
function sayOnDevice(parts, onEnd, why = '') {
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
      onEnd?.();
      return;
    }
    const part = parts[i];
    $('say').textContent = part;
    let done = false;
    const rest = () => { if (!done) { done = true; next(i + 1); } };
    // Ses motoru bitiş haber vermezse de ağız kapansın.
    const guess = 900 + part.length * 75;
    const device = sound ? turkishVoice() : null;
    voicing = device !== null;
    if (sound && device === null) showSound('missing');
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
    if (device) line.voice = device;
    line.lang = 'tr-TR';
    line.pitch = who === 'ciddi' && device && isNatural(device) ? 1 : CHARACTERS[who].voice.pitch;
    line.rate = CHARACTERS[who].voice.rate;
    line.onstart = () => {
      started = true;
      if (id !== sayId) return;
      source = `cihaz${why ? ` (${why})` : ''}`;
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
  ambience.hush();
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
  $('event').hidden = true;
  document.body.dataset.view = 'face';
  face.showFace();
  ambience.stop();
}
function showScene(kind) {
  face.showWeather(kind);
  ambience.play(kind);
}

// Sahneleri sırayla oynatır: söz bitmeden ve süre dolmadan sonrakine geçmez. steps: { show, text, ms }
function playSteps(steps) {
  const mine = request;
  const run = (i) => {
    if (mine !== request) return;
    if (i === steps.length) { showFace(); return; }
    const { show, text, ms = STEP_MS, local } = steps[i];
    let waiting = 2;
    const done = () => { waiting -= 1; if (!waiting) run(i + 1); };
    show();
    clearTimeout(backTimer);
    backTimer = setTimeout(done, ms);
    say(text, [text], done, { local });
    // Sıradaki söz hazır beklesin
    const later = steps[i + 1];
    if (sound && who === 'ciddi' && later && !later.local) voice.load(later.text, true);
  };
  run(0);
}
// Araya söz girerse sıra durur; ekrandaki sahne bir süre sonra kapanır.
function interrupt() {
  request += 1;
  if (!['weather', 'event'].includes(document.body.dataset.view)) return;
  clearTimeout(backTimer);
  backTimer = setTimeout(showFace, WEATHER_MS);
}
const adviceSteps = (list) => list.map(({ scene, over, text }) => ({ text, show: () => face.showAdvice(scene, over) }));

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
  fillWeather(where, w, day);
  const kind = day ? w.days[day].kind : w.kind;
  const advice = adviceSteps(weatherAdvice(w, day));
  playSteps([{
    text: (missed ? MISSED : '') + weatherReply(where, w, day),
    ms: advice.length ? STEP_MS : WEATHER_MS,
    show: () => showScene(!day && w.night && kind === 'clear' ? 'night' : kind),
  }, ...advice]);
}
function fillWeather(where, w, day) {
  const d = w.days[day];
  $('w-temp').textContent = `${day ? d.max : w.temp}°`;
  $('w-text').textContent = `${where.name}${day ? ', yarın' : ''}`;
  $('w-days').replaceChildren(...w.days.slice(0, 4).map((x, i) => el('li', `${dayName(x.date, i)}  ${x.min}° / ${x.max}°`)));
  $('event').hidden = true;
  $('weather').hidden = false;
  document.body.dataset.view = 'weather';
}

/* Evden çıkarken: açık kalanlar, hava ve bugünün etkinlikleri, kısa kısa */
const LEAVE_MS = 4000;
async function leave() {
  showFace();
  hush();
  const mine = request;
  setMode('think');
  $('say').textContent = 'Çıkmadan bir bakayım…';
  const [sky, plan] = await Promise.all([
    currentPlace().then(async ({ place }) => ({ place, w: await fetchWeather(place) })).catch(() => null),
    connected() ? agenda(0).catch(() => null) : null,
  ]);
  if (mine !== request) return;
  const on = listDevices().filter((d) => d.on).map((d) => d.name);
  const house = () => {
    $('weather').hidden = true;
    $('event').hidden = true;
    document.body.dataset.view = 'event';
    face.showProp('house');
  };
  const steps = on.length ? [{ text: `${on.join(', ')} açık kaldı. Kapatmamı istersen “hepsini kapat” de.`, show: house }] : [];
  if (sky) {
    const { place, w } = sky;
    steps.push({ text: weatherReply(place, w, 0), show: () => { fillWeather(place, w, 0); showScene(w.night && w.kind === 'clear' ? 'night' : w.kind); } },
      ...adviceSteps(weatherAdvice(w, 0)));
  }
  if (plan?.rows.length) steps.push(...agendaSteps(plan));
  if (!on.length) steps.push({ text: 'Işıklar ve prizler kapalı.', show: house });
  steps.at(-1).text += ' İyi günler!';
  playSteps(steps.map((step) => ({ ...step, ms: LEAVE_MS })));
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
  say(`${r.name} tarifi ekranda. Kapatmak için “kapat” de.`, undefined, null, { keep: false });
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
  if (plan.rows.length) playSteps(agendaSteps(plan));
  else say(plan.parts[0], undefined, null, { local: true });
}
function showEvent(row, scene) {
  $('e-when').textContent = row.when;
  $('e-title').textContent = row.title;
  $('e-place').textContent = row.place;
  $('weather').hidden = true;
  $('event').hidden = false;
  document.body.dataset.view = 'event';
  face.showProp(scene, row.opts);
  if (SOUND_KINDS.includes(scene)) ambience.play(scene);
  else ambience.stop();
}
function agendaSteps({ rows, parts }) {
  const steps = rows.slice(0, EVENTS_SHOWN).flatMap((row, i) => [
    { text: `${i === 0 && rows.length > 1 ? `${parts[0]} ` : ''}${row.when}: ${row.title}.`, show: () => showEvent(row, row.scene) },
    ...(row.after ? [{ text: row.tips.join(' '), show: () => showEvent(row, row.after) }] : []),
  ]);
  const rest = rows.slice(EVENTS_SHOWN);
  if (rest.length) {
    const names = rest.map((r) => `${r.when}: ${r.title}`).join(', ');
    steps.push({ text: `Sonrasında ${names}.`, show: () => showEvent({ ...rest[0], title: `${rest.length} etkinlik daha`, when: 'Sonrası', place: '' }, 'day') });
  }
  return steps.map((step) => ({ ...step, local: true })); // Takvim yapay zekâya gönderilmez.
}
async function changeList(intent) {
  showFace();
  const mine = request;
  setMode('think');
  try {
    const { text } = await shopping(intent);
    if (mine === request) say(text, undefined, null, { keep: false });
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
    if (mine === request) say(answer, sentences(answer), null, { keep: false });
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
  interrupt();
  stayAwhile();
  if (changeCharacter(text)) return;
  const intent = parseIntent(text, listDevices());
  if (intent.type === 'shopping') { changeList(intent); return; }
  if (intent.type === 'leaving') { leave(); return; }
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
  const answer = answers[intent.type];
  say(answer || `“${text}” isteğini anlamadım.`, undefined, null, { local: !answer || intent.type === 'time' });
}

/* Ses girişi */
function showWake(on) {
  $('wake').setAttribute('aria-pressed', on);
  $('wake').textContent = `“${WAKE_NAME}” ${on ? 'dinliyor' : 'kapalı'}`;
  document.body.classList.toggle('waking', on);
}
const speech = createSpeech({
  match: (t) => (voicing ? null : matchName(t)),
  rank,
  onText: (t) => { $('say').textContent = t; },
  onDone: handle,
  onError: say,
  onSound: () => { $('say').textContent = 'Seni duyuyorum…'; },
  onState: (state) => {
    ambience.setMic(state !== 'off');
    const on = state === 'listening';
    $('mic').setAttribute('aria-pressed', on);
    if (on) {
      interrupt(); // Bekleyen cevap, yeni söze karışmasın.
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
  if (on) $('say').textContent = `“${WAKE_NAME}, hava nasıl?” de.`;
});
$('sound').addEventListener('click', () => {
  sound = !sound;
  interrupt();
  ambience.setEnabled(sound);
  hush();
  if (!sound) {
    setMode('idle');
    $('say').textContent = '';
    showSound();
    return;
  }
  showSound(turkishVoice() === null && !voice.maybe() ? 'missing' : '');
  if (trouble) say(TROUBLE[trouble][1]);
  else testVoice();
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
  if (value.startsWith('event:')) { // örnek etkinlik, yarına
    const start = new Date(Date.now() + 864e5).toISOString();
    playSteps(agendaSteps(summary([{ title: value.slice(6), start, allDay: false }], [])));
    return;
  }
  $('w-days').replaceChildren();
  document.body.dataset.view = 'weather';
  const [kind, extra] = value.split('+');
  const example = { kind, feels: 18, ahead: { uv: extra === 'uv' ? 9 : 0, wind: extra === 'wind' ? 60 : 0 }, days: [{}] };
  if (extra === 'cold') example.feels = 0;
  if (extra === 'hot') example.feels = 38;
  const advice = adviceSteps(weatherAdvice(example));
  playSteps([{ text: `Örnek: ${label}.`, ms: advice.length ? 5500 : WEATHER_MS, show: () => showScene(kind) }, ...advice]);
});

// Tablet panelindeki kartlar da Minçu'ya soru sorabilir.
document.addEventListener('mincu-ask', (e) => handle(e.detail));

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
window.speechSynthesis?.addEventListener?.('voiceschanged', () => showSound(turkishVoice() === null && !voice.maybe() ? 'missing' : ''));
setTimeout(() => { if (turkishVoice() === null && !voice.maybe()) showSound('missing'); }, 1500);
tick();
setInterval(tick, 1000);
watchNext((text) => { $('next').textContent = text; });
showFace();
stir();
keepAwake();
