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

  if (!light && !plug && !rooms.length) {
    // "hepsini kapat": kapıdan çıkarken evin tamamı
    return off && !on && !negated && /\b(hepsini|her seyi)\b/.test(words.join(' ')) && words.length <= 4
      ? { type: 'device', ids: devices.map((d) => d.id), on: false } : null;
  }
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

// "alışveriş listesine süt ve ekmek ekle"
const LIST_WORD = /^(alisveris\w*|liste(m|mi|me|mde|de|den|ye|yi|si|sine|sini|sinde|sinden)?)$/;
const LIST_NOISE = /^(ekle|ekler|eklesene|yaz|yazar|sil|siler|cikar|cikarir|aldim|aldik|temizle|bosalt|sifirla|goster|oku|soyle|ne|neler|var|lutfen|bana|mi|misin|musun)$/;
function parseShopping(text, words) {
  if (!words.some((w) => LIST_WORD.test(w))) return null;
  const op = words.some((w) => /^(temizle|bosalt|sifirla)$/.test(w)) ? 'clear'
    : words.some((w) => /^(sil|siler|cikar|cikarir|aldim|aldik)$/.test(w)) ? 'remove'
      : words.some((w) => /^(ekle|ekler|eklesene|yaz|yazar)$/.test(w)) ? 'add' : 'show';
  if (op === 'show' && !/^(alisveris|liste)/.test(words[0]) && words.length > 4) return null;
  const items = op === 'add' || op === 'remove'
    ? text.replace(/[.!?]/g, ' ').split(/,|\sve\s/i).map((part) => part.trim().split(/\s+/)
      .filter((w) => !LIST_WORD.test(normalize(w)) && !LIST_NOISE.test(normalize(w))).join(' ').toLocaleLowerCase('tr')).filter(Boolean)
    : [];
  return { type: 'shopping', op, items };
}
function parseCalendar(q, words) {
  const named = words.some((w) => /^(takvim|etkinlik|randevu|ajanda|programim)/.test(w));
  const asked = /\b(bugun|yarin|bu hafta)( (benim|bizim))? (ne|neler|nelerim|neyim|neyimiz) (var|yapiyoruz|yapacagiz)\b/.test(q);
  if ((!named && !asked) || /\b(oner|fikir|fikri)/.test(q)) return null;
  if (/\b(ekle|kaydet|olustur|sil|iptal)\b/.test(q)) return { type: 'calendar-edit' };
  return { type: 'calendar', day: words.includes('yarin') ? 1 : words.includes('bugun') ? 0 : null };
}

export function parseIntent(text, devices) {
  const q = normalize(text);
  if (!q) return { type: 'empty' };
  const words = q.split(' ');

  if (/^(kapat|geri|geri don|ana ekran|ana sayfa|tamam)$/.test(q)) return { type: 'home' };

  if (/^(papatya |mincu )?((ben|biz|artik|simdi|evden|disari) )*(cikiyorum|cikiyoruz|ciktim|ciktik)( artik| simdi)?$/.test(q)) return { type: 'leaving' };

  const planned = parseShopping(text, words) || parseCalendar(q, words);
  if (planned) return planned;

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

// Komut ne kadar anlaşıldı: 0 hiç, 1 yarım, 2 tam. Konuşma tahminleri arasından seçmek için.
export function understanding(text, devices) {
  const { type } = parseIntent(text, devices);
  if (type === 'unknown' || type === 'empty') return 0;
  return type === 'recipe-unknown' || type === 'device-unclear' ? 1 : 2;
}
