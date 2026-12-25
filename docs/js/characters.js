// Minçu'nun kimlikleri: varsayılan ışık varlığı (ciddi asistan) ve çocuklar isterse gelen hayvanlar.
import { normalize } from './text.js';

export const CHARACTERS = {
  ciddi: { label: 'Işık', voice: { pitch: 0.85, rate: 1 }, hello: 'Buradayım.', test: 'Ses denemesi. Beni duyuyor musun?' },
  kopek: { label: 'Köpek', voice: { pitch: 1.35, rate: 1.05 }, hello: 'Hav hav! Ben geldim. Ne yapalım?', test: 'Hav hav! Sesim geliyor mu?' },
  kedi: { label: 'Kedi', voice: { pitch: 1.5, rate: 1 }, hello: 'Miyav! Seni gördüğüme sevindim. Ne konuşalım?', test: 'Miyav! Beni duyuyor musun?' },
  panda: { label: 'Panda', voice: { pitch: 1.15, rate: 0.92 }, hello: 'Merhaba! Bambumu bitirdim, seni dinliyorum.', test: 'Ben panda. Sesim geliyor mu?' },
  ejderha: { label: 'Ejderha', voice: { pitch: 1.2, rate: 1 }, hello: 'Hrrr! Korkma, ben iyi kalpli bir ejderhayım. Macera var mı?', test: 'Hrrr! Sesim geliyor mu?' },
};
export const ANIMALS = Object.keys(CHARACTERS).filter((name) => name !== 'ciddi');

const ANIMAL = { kopek: /^(kopek|kopeg|kopus)/, kedi: /^kedi/, panda: /^panda/, ejderha: /^(ejderha|ejder)/ };
const CALL = /^(ol|olsana|olur|olabilir|gel|gelsin|gelsene|cagir|cagirir|donus|donusur|donussene|konusalim|konusmak|konusabilir|istiyorum|istiyoruz)$/;
const LEAVE = /^(ciddi|normal|eski|buyuk)( (ol|yuz|yuzun|yuzune|haline|mod|modu|moda|don|gec))*$|^(isik ol|isiga don|kendin ol|kendine don|cocuk modunu kapat|gorusuruz|hosca kal|bay bay|iyi geceler)$/;
const HERE = /^(ben|benim|adim|geldi|geldim|burada|konusacak|konusmak|konussun|istiyor)$/;

/*
 * Söz kimlik değiştirmek içinse:
 * { type: 'learn', names } | { type: 'leave' } | { type: 'animal', name (null: sonuncusu), rest }
 * rest: adını söyledikten sonra bir şey de istediyse true. Değilse null.
 * kids: yalnızca bu cihazda saklanan çocuk adları.
 */
export function parseCharacter(text, kids = []) {
  const learn = text.match(/^\s*çocuklar\s*:\s*(.*)$/i);
  if (learn) return { type: 'learn', names: learn[1].split(/\s*(?:,|\sve\s)\s*/).map((n) => n.trim()).filter(Boolean) };
  const q = normalize(text);
  const words = q.split(' ');
  if (LEAVE.test(q)) return { type: 'leave' };
  if (/^cocuk mod/.test(q)) return { type: 'animal', name: null, rest: false };
  const name = ANIMALS.find((a) => words.some((w) => ANIMAL[a].test(w)));
  if (name && (words.length === 1 || (words.length <= 5 && words.some((w) => CALL.test(w))))) return { type: 'animal', name, rest: false };
  const at = words.findIndex((w) => kids.some((k) => normalize(k) === w));
  if (at >= 0 && at <= 3 && words.slice(Math.max(0, at - 2), at + 3).some((w) => HERE.test(w))) {
    return { type: 'animal', name: name || null, rest: words.length > at + 3 };
  }
  return null;
}
