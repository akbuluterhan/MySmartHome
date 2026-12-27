// Telefon ekranı ile aynanın ortak kullandığı parçalar.
import { CITIES } from './cities.js';

export const TZ = 'Europe/Istanbul';
export const CITY_KEY = 'mincu.city';
export const NAMES_KEY = 'mincu.names';

export function read(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
export function write(key, value) {
  try { localStorage.setItem(key, value); } catch { /* saklama kapalı: sayfa yine çalışır */ }
}
export const savedCity = () => CITIES.find((c) => c.name === read(CITY_KEY)) || CITIES.find((c) => c.name === 'İstanbul');
export const KIDS_KEY = 'mincu.kids';
export const ANIMAL_KEY = 'mincu.animal';
export function savedNames(key = NAMES_KEY) {
  try {
    const names = JSON.parse(read(key));
    return Array.isArray(names) ? names.filter((x) => typeof x === 'string') : [];
  } catch { return []; }
}

export const UNCLEAR = {
  negated: 'Tamam, dokunmuyorum.',
  both: 'Açma ve kapatmayı ayrı ayrı söyler misin?',
  'no-action': 'Açayım mı, kapatayım mı? Örneğin “salon ışığını aç”.',
  'not-found': 'Bu cihazı bulamadım.',
  which: 'Hangisi? Örneğin “salon ışığı” ya da “bütün ışıklar”.',
};

export const rainText = (rain) => (rain == null ? '' : `, yağış ihtimali %${rain}`);
// Hava, günlük dille: [şu an, yarın]
const SKY = {
  Açık: ['hava açık', 'hava açık olacak'],
  'Az bulutlu': ['hava az bulutlu', 'az bulutlu olacak'],
  'Parçalı bulutlu': ['hava parçalı bulutlu', 'parçalı bulutlu olacak'],
  Kapalı: ['hava kapalı', 'hava kapalı olacak'],
  Sisli: ['sis var', 'sis bekleniyor'],
  Çiseleme: ['hafif hafif çiseliyor', 'hafif yağmur bekleniyor'],
  Yağmurlu: ['yağmur yağıyor', 'yağmur bekleniyor'],
  Sağanak: ['sağanak yağmur var', 'sağanak yağmur bekleniyor'],
  Karlı: ['kar yağıyor', 'kar bekleniyor'],
  'Kar sağanağı': ['yoğun kar yağıyor', 'yoğun kar bekleniyor'],
  Fırtınalı: ['fırtına var', 'fırtına bekleniyor'],
};
export function weatherReply(where, w, day) {
  const d = w.days[day];
  const place = where.name === 'Bulunduğun yer' ? 'burası' : where.name;
  const sky = (text) => SKY[text]?.[day] || text.toLocaleLowerCase('tr');
  if (day === 1) return `Yarın ${place} en fazla ${d.max} derece, ${sky(d.text)}.`;
  const feels = Math.abs(w.feels - w.temp) >= 3 ? ` Hissedilen ${w.feels}.` : '';
  const wet = ['rain', 'snow', 'storm'].includes(w.kind);
  const rain = !wet && d.rain >= 30 ? ` Bugün yağış ihtimali yüzde ${d.rain}.` : '';
  return `Şu an ${place} ${w.temp} derece, ${sky(w.text)}.${feels}${rain}`;
}
