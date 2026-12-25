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
export function weatherReply(where, w, day) {
  const d = w.days[day];
  return day === 1
    ? `${where.name}, yarın: ${d.text.toLocaleLowerCase('tr')}, en yüksek ${d.max}°${rainText(d.rain)}.`
    : `${where.name}: ${w.temp}°, ${w.text.toLocaleLowerCase('tr')}${rainText(d.rain)}.`;
}
