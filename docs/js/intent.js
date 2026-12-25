// Türkçe cümleyi niyete çevirir. İleride burayı sunucu üzerinden Claude API üstlenecek;
// dönen nesnelerin biçimi aynı kalmalı.
import { normalize } from './text.js';
import { RECIPES } from './recipes.js';
import { CITIES } from './cities.js';

// Tam kelime listesi: "kapatma" veya "açma" gibi olumsuzlar cihazı yanlışlıkla çalıştırmasın.
const ON = new Set(['ac', 'acar', 'acin', 'acsana', 'acabilir', 'acalim', 'yak', 'yakar', 'yakin', 'yaksana', 'calistir', 'calistirir']);
const OFF = new Set(['kapat', 'kapatir', 'kapatin', 'kapatsana', 'kapatabilir', 'kapatalim', 'kapa', 'sondur', 'sondurur', 'durdur']);
const NEGATED = /^(acma|kapatma|kapama|yakma|sondurme|calistirma|durdurma)(yin|sana)?$/;

const LIGHT = /^(isik|isig|lamba)/;
const PLUG = /^priz/;
const ROOMS = {
  salon: /^salon/,
  mutfak: /^mutfa/,
  yatak: /^yatak/,
  tv: /^(tv|televizyon)/,
  kahve: /^kahve/,
  cay: /^cay/,
};
const WEATHER = /^(hava|havayi|havalar|havasi|havadurumu|yagmur|yagmurlu|yagacak|yagiyor|kar|karli|sicaklik|sicakligi|derece|semsiye|ruzgar|ruzgarli)$/;
const CITY_SUFFIX = /^(da|de|ta|te|daki|deki|taki|teki|nin|nun|in|un)?$/;

const cityKeys = CITIES.map((city) => ({ city, key: normalize(city.name) }));

function findCity(words) {
  return cityKeys.find(({ key }) =>
    words.some((w) => w.startsWith(key) && CITY_SUFFIX.test(w.slice(key.length))))?.city;
}

function findRecipe(q) {
  const padded = ` ${q} `;
  return RECIPES.find((r) => r.keys.some((k) => padded.includes(` ${k} `)));
}

function parseDevice(words, devices) {
  const negated = words.some((w) => NEGATED.test(w));
  const on = words.some((w) => ON.has(w));
  const off = words.some((w) => OFF.has(w));
  const light = words.some((w) => LIGHT.test(w));
  const plug = words.some((w) => PLUG.test(w));
  const rooms = Object.keys(ROOMS).filter((r) => words.some((w) => ROOMS[r].test(w)));

  if (!light && !plug && !rooms.length) return null;
  if (negated) return { type: 'device-unclear', reason: 'negated' };
  if (!on && !off) return light || plug ? { type: 'device-unclear', reason: 'no-action' } : null;
  if (on && off) return { type: 'device-unclear', reason: 'both' };

  const all = words.some((w) => /^(tum|butun|hepsi|her)/.test(w));
  const pluralKind = words.some((w) => /^(isiklar|lambalar|prizler)/.test(w));
  const matches = devices.filter((d) =>
    (!rooms.length || rooms.includes(d.room)) &&
    (light === plug || (light ? d.kind === 'light' : d.kind === 'plug')));

  if (!matches.length) return { type: 'device-unclear', reason: 'not-found' };
  if (!rooms.length && !all && !pluralKind) return { type: 'device-unclear', reason: 'which' };
  // Tanımadığımız bir oda söylendiyse ("banyo ışıklarını aç") tüm evi açma.
  if (!rooms.length && words.some((w) => /^(banyo|balkon|koridor|antre|cocuk|calisma|bahce|tuvalet)/.test(w))) {
    return { type: 'device-unclear', reason: 'not-found' };
  }
  return { type: 'device', ids: matches.map((d) => d.id), on };
}

export function parseIntent(text, devices) {
  const q = normalize(text);
  if (!q) return { type: 'empty' };
  const words = q.split(' ');

  if (/^(kapat|geri|geri don|ana ekran|ana sayfa|tamam)$/.test(q)) return { type: 'home' };

  const asksRecipe = /\btarif/.test(q) || /\bnasil (yapilir|yaparim|yapiyoruz|pisirilir)\b/.test(q);
  const recipe = findRecipe(q);
  if (recipe) return { type: 'recipe', id: recipe.id };
  if (asksRecipe) {
    const dish = q.replace(/\b(bana|bir|icin|tarif\w*|nasil|yapilir|yaparim|yapiyoruz|pisirilir|goster|ver|istiyorum|lutfen|yemek)\b/g, ' ').trim();
    return dish ? { type: 'recipe-unknown' } : { type: 'recipe-list' };
  }

  const device = parseDevice(words, devices);
  if (device) return device;

  const city = findCity(words);
  if (words.some((w) => WEATHER.test(w))) {
    return { type: 'weather', day: words.includes('yarin') ? 1 : 0, city: city || null };
  }
  if (/\bsaat\b/.test(q)) return { type: 'time' };
  return { type: 'unknown' };
}

// "Karlı bir masal anlat" hava, "saat neden 24" saat sorusu değildir: sohbet açıksa Claude yanıtlar.
const CHAT = /^(masal|hikaye|fikra|saka|bilmece|siir|sarki|neden|niye|nicin|nedir|kimdir)/;
export const isChat = (text, intent) =>
  ['weather', 'time', 'recipe'].includes(intent.type) && normalize(text).split(' ').some((w) => CHAT.test(w));
