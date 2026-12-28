// Takvim özeti, etkinliğe göre hazırlık önerisi ve alışveriş listesi. Takvim yapay zekâya gönderilmez.
import { normalize } from './text.js';
import { TZ, read, write } from './shared.js';
import { call, connected } from './bridge.js';

/* Alışveriş listesi: köprü varsa bütün ekranlarda ortak, yoksa yalnızca bu cihazda */
const LIST_KEY = 'mincu.list';
const clean = (x) => (Array.isArray(x) ? x.filter((s) => typeof s === 'string' && s.trim()) : []);
function localList() {
  try { return clean(JSON.parse(read(LIST_KEY))); } catch { return []; }
}
export async function getList() {
  return connected() ? clean((await call('list')).items) : localList();
}
const listWatchers = new Set();
export const watchList = (fn) => listWatchers.add(fn);
async function saveList(items) {
  const saved = connected() ? clean((await call('list', { items })).items) : items;
  if (!connected()) write(LIST_KEY, JSON.stringify(items));
  listWatchers.forEach((fn) => fn(saved));
  return saved;
}
// "ekmeği" ile "ekmek", "sütü" ile "süt" aynı sayılır.
const SOFT = { k: 'g', c: 'c', p: 'b', t: 'd' };
function means(said, item) {
  const a = normalize(said);
  const b = normalize(item);
  const stems = [b, b.slice(0, -1) + (SOFT[b.at(-1)] || b.at(-1))];
  return stems.some((s) => a.startsWith(s) && a.length - s.length <= 2 && !a.slice(s.length).includes(' '));
}
export function changeItems(list, { op, items }) {
  const same = (a, b) => normalize(a) === normalize(b);
  if (op === 'clear') return [];
  if (op === 'remove') return list.filter((x) => !items.some((y) => means(y, x)));
  return [...list, ...items.filter((y, i) => !list.some((x) => same(x, y)) && items.findIndex((z) => same(y, z)) === i)];
}
// Bağlantı kurulunca bu cihazdaki liste ortak listeye katılır.
export async function shareList() {
  const mine = localList();
  if (!mine.length) return;
  await saveList(changeItems(await getList(), { op: 'add', items: mine }));
  write(LIST_KEY, '[]');
}
// Söylenecek yanıtı ve son listeyi döndürür.
export async function shopping(intent) {
  const list = await getList();
  if (intent.op === 'show') return { list, text: list.length ? `Alışveriş listende ${list.length} şey var: ${list.join(', ')}.` : 'Alışveriş listen boş.' };
  if (intent.op !== 'clear' && !intent.items.length) return { list, text: 'Neyi? Örneğin “alışveriş listesine süt ekle”.' };
  const next = changeItems(list, intent);
  if (intent.op === 'remove' && next.length === list.length) return { list, text: `Listede ${intent.items.join(', ')} yok.` };
  const after = await saveList(next);
  const text = {
    clear: 'Alışveriş listesini temizledim.',
    remove: `Listeden çıkardım: ${intent.items.join(', ')}.`,
    add: `Listeye ekledim: ${intent.items.join(', ')}.`,
  }[intent.op];
  return { list: after, text };
}

/* Takvim */
const keyFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const dayFmt = new Intl.DateTimeFormat('tr-TR', { weekday: 'long', timeZone: TZ });
const timeFmt = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
const DAY_MS = 864e5;
const startOf = (e) => new Date(e.allDay ? `${e.start}T00:00:00+03:00` : e.start);

// Bugünden kaç gün sonra (süren çok günlük etkinlik bugün sayılır)
function dayOf(e, now) {
  const at = (d) => Date.parse(`${keyFmt.format(d)}T00:00:00Z`);
  return Math.max(0, Math.round((at(startOf(e)) - at(now)) / DAY_MS));
}
export function whenText(e, now = new Date()) {
  const n = dayOf(e, now);
  const day = ['Bugün', 'Yarın'][n] || dayFmt.format(startOf(e));
  return e.allDay ? day : `${day} ${timeFmt.format(startOf(e))}`;
}

// Etkinlik türü: sözler, etkinliğin sahnesi, hazırlığın sahnesi, öneri (props.js'teki adlar), çıkarken alınacak
const KINDS = [
  [/\b(yilbasi|yeni yil)/, 'fireworks', 'newyear', 'Şimdiden mutlu yıllar!'],
  [/\b(sinav|yazili\b)/, 'exam', 'pencilcase', 'exam', 'Kalem, silgi'],
  [/\b(dogum gun|yas gun)/, 'cake', 'gift', 'Hediyeyi unutma.', 'Hediye'],
  [/\b(dugun|nikah|yildonum)|(^|[^\d\s]\s*)\bnisan/, 'rings', 'gift', 'Hediyeyi unutma.', 'Hediye'],
  [/\b(yemek|yemeg|davet|misafir|mangal|kahvalti|iftar|piknik)/, 'dinner', 'bag', 'shopping'],
  [/\b(arac|araba|servis)/, 'car', 'card', 'Ruhsatı unutma.', 'Ruhsat'],
  [/\b(doktor|disci|dis hekim|hastane|muayene|tahlil|asi\b)/, 'health', 'card', 'Kimliğini unutma. Eski sonuçların varsa onları da al.', 'Kimlik, eski sonuçlar'],
  [/\b(ucus|ucak|seyahat|tatil|otobus|tren|yolculuk)/, 'plane', 'suitcase', 'Biletini, kimliğini unutma. Valizin hazır mı?', 'Bilet, kimlik, valiz'],
  [/\b(toplanti|sunum|gorusme|mulakat)/, 'meeting', 'checklist', 'Notlarını unutma, şarjına da bir bak.', 'Notlar'],
  [/\b(veli|okul|gosteri)/, 'book', 'backpack', 'Okul için lazım olanları unutma.', 'Okul eşyaları'],
  [/\b(mac\b|maci|antrenman|spor|yuzme|futbol|basketbol)/, 'ball', 'backpack', 'Spor çantanı unutma.', 'Spor çantası'],
];
const kindsOf = (e) => KINDS.filter(([words]) => words.test(normalize(e.title)));
export function preparations(e, list, now = new Date()) {
  return kindsOf(e).slice(0, 2).map(([, , , tip]) => {
    if (tip === 'exam') {
      const days = e.start ? dayOf(e, now) : 1;
      return `Kalemini, silgini unutma. ${['Başarılar!', 'Akşam erken yat, olur mu?'][days] || 'Bir gün önce de erken yat, olur mu?'}`;
    }
    if (tip !== 'shopping') return tip;
    return list.length ? `Alınacakları unutma: ${list.join(', ')}.` : 'Alışveriş listen boş. Eksik varsa söyle, ekleyeyim.';
  });
}
// Bugünkü etkinlikler için yanına alınacaklar: [{ item, why }]
export function toCarry(events, now = new Date()) {
  return events.filter((e) => dayOf(e, now) === 0).flatMap((e) => kindsOf(e).slice(0, 2)
    .filter(([, , , , item]) => item).map(([, , , , item]) => ({ item, why: e.title })));
}
const dateParts = new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: TZ });
// Aynadaki sahneler: scene etkinliğin kendisi, after hazırlığı (yoksa null)
export function eventScenes(e) {
  const [, scene = 'day', after = null] = kindsOf(e)[0] || [];
  const at = Object.fromEntries(dateParts.formatToParts(startOf(e)).map((p) => [p.type, Number(p.value)]));
  return { scene, after, opts: { day: at.day, year: at.month === 12 ? at.year + 1 : at.year } };
}

// day: 0 bugün, 1 yarın, null önümüzdeki 7 gün
export function summary(events, list, day = null, now = new Date()) {
  const rows = events.filter((e) => day === null || dayOf(e, now) === day)
    .map((e) => ({ title: e.title, when: whenText(e, now), place: e.place || '', tips: preparations(e, list, now), ...eventScenes(e) }));
  const span = day === null ? 'Önümüzdeki yedi günde' : ['Bugün', 'Yarın'][day];
  if (!rows.length) return { rows, parts: [`${span} takviminde bir şey görünmüyor.`] };
  const seen = new Set();
  const parts = [`${span} ${rows.length} etkinlik var.`];
  for (const r of rows.slice(0, 3)) {
    const tips = r.tips.filter((t) => !seen.has(t) && seen.add(t));
    parts.push([`${r.when}: ${r.title}.`, ...tips].join(' '));
  }
  if (rows.length > 3) parts.push('Kalanları ekranda.');
  return { rows, parts };
}
export async function agenda(day) {
  const [{ events }, list] = await Promise.all([call('calendar'), getList().catch(() => [])]);
  return summary(events, list, day);
}
// Boş ekranda duran tek satır: 24 saat içindeki ilk etkinlik.
export function nextLine(events, now = new Date()) {
  const e = events.find((x) => (x.allDay ? dayOf(x, now) <= 1 : startOf(x) > now && startOf(x) - now < DAY_MS));
  return e ? `${whenText(e, now)}: ${e.title}` : '';
}
export function watchNext(show) {
  const refresh = async () => {
    if (!connected()) { show(''); return; }
    try { show(nextLine((await call('calendar')).events)); } catch { /* eski satır kalsın, sonra yine denenir */ }
  };
  refresh();
  setInterval(refresh, 10 * 60 * 1000);
  return refresh;
}

export function linkError(e) {
  if (e?.code === 'not_connected') return 'Takvim için önce Google bağlantısını kurmalısın. Telefon ekranında saatin altındaki ad düğmesine dokun.';
  if (e?.code === 'bad_key') return 'Google bağlantısının parolası yanlış görünüyor.';
  return 'Google bağlantısına ulaşamadım. Biraz sonra tekrar dener misin?';
}
