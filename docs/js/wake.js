// Uyandırma sözü. Asıl ad "Minçu", ama konuşma tanıma onu sözlükte bulamayıp benzer bir şey yazar.
// Hub sesi kendisi tanıyana kadar ekranda sözlükteki bir ad önerilir; "Minçu" da çalışmayı sürdürür.
// Geri dönmek için WAKE_NAME'i 'Minçu' yapmak yeter.
// İki yoldan tanırız: yazımı "mincu"ya çok yakın olanlar ve kullanıcının sesiyle öğretilenler.
import { normalize } from './text.js';

export const WAKE_NAME = 'Papatya';
const EASY = /^papatya(m|cim|cigim)?$/;
const NAME = 'mincu';
const MAX_LEARNED_WORDS = 3;
const COMMON = new Set(['evet', 'hayir', 'tamam', 'merhaba', 'bunu', 'sunu', 'simdi', 'sonra', 'benim', 'senin', 'icin', 'nasil', 'neden', 'hadi', 'peki', 'yani', 'cunku', 'ince', 'inci', 'mini', 'minik']);

// Birbirine karışan sesleri birleştirir: ç/ş/j → c, o → u.
const soundKey = (word) => word.replace(/ch|sh|[sj]/g, 'c').replace(/o/g, 'u').replace(/(.)\1+/g, '$1');

function withinOneEdit(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i += 1;
  const restA = a.slice(i);
  const restB = b.slice(i);
  return restA.slice(1) === restB.slice(1) || restA.slice(1) === restB || restA === restB.slice(1);
}

function soundsLikeName(words) {
  const key = soundKey(words.join(''));
  // Bölünmüş yazımda ("min çu", "mini su") tam eşleşme ara; "Mine su istedi" uyandırmasın.
  if (words.length > 1) return key === NAME || key === 'minicu';
  return !COMMON.has(words[0]) && withinOneEdit(key, NAME);
}

function wakeSize(keys, i, learned) {
  if (EASY.test(keys[i]) && !/^(cay|cicek|ciceg)/.test(keys[i + 1] || '')) return 1; // "papatya çayı" ad değildir
  for (let size = MAX_LEARNED_WORDS; size > 0; size -= 1) {
    if (i + size <= keys.length && learned.includes(keys.slice(i, i + size).join(' '))) return size;
  }
  if (soundsLikeName([keys[i]])) return 1;
  if (i + 1 < keys.length && soundsLikeName([keys[i], keys[i + 1]])) return 2;
  return 0;
}

// iPhone'un "Minçu" yerine yazdığı gündelik sözler. Tek başlarına uyandırmazlar:
// cümle bunlarla başlamalı ve hemen ardından anlaşılan bir komut gelmeli.
const MISHEARD = /^(?:(?:beni|benim|mini|min) cok|cunku) /;
function afterMisheard(text, understood) {
  // Her satır ayrı bir söz; en son söylenene bakılır.
  const line = text.split('\n').map((x) => x.trim()).filter(Boolean).pop() || '';
  const words = line.split(/\s+/).filter((w) => normalize(w));
  const found = words.map(normalize).join(' ').match(MISHEARD);
  if (!found) return null;
  const command = words.slice(found[0].trim().split(' ').length).join(' ');
  return understood(command) ? command : null;
}

// Söz geçmiyorsa null; geçiyorsa ondan sonraki komut (boş olabilir).
// understood(komut): komut tam anlaşılıyor mu (yanlış duyulan adlar için).
export function afterWakeWord(text, learned = [], understood = () => false) {
  const words = text.trim().split(/\s+/).filter((w) => normalize(w));
  const keys = words.map(normalize);
  let command = null;
  for (let i = 0; i < words.length; i += 1) {
    const size = wakeSize(keys, i, learned);
    if (size) {
      command ??= [];
      i += size - 1;
    } else if (command) {
      command.push(words[i]);
    }
  }
  return command ? command.join(' ') : afterMisheard(text, understood);
}

// Öğretirken söylenecekler. Ad cümle içinde farklı yazılabildiği için ikisi cümledir;
// `until`, adın bittiği yeri gösteren kelimedir.
export const LESSONS = [
  { say: WAKE_NAME, until: null },
  { say: `${WAKE_NAME} hava nasıl`, until: /^hava/ },
  { say: `${WAKE_NAME} ışıkları aç`, until: /^isik/ },
];

// Duyulan cümleden adın yazımını çıkarır; öğrenmeye uygun değilse null.
export function nameFromLesson(heard, { until }) {
  let words = normalize(heard).split(' ').filter(Boolean);
  if (until) {
    const end = words.findIndex((w) => until.test(w));
    if (end < 1) return null;
    words = words.slice(0, end);
  }
  const phrase = words.join(' ');
  if (!words.length || words.length > MAX_LEARNED_WORDS || phrase.length < 4) return null;
  if (COMMON.has(phrase)) return null; // Günlük konuşmada durmadan uyanmasın.
  return phrase;
}
