// Çocuk modu: hayvanlar yapay zekâ kullanmadan, buradaki içerikle konuşur. Kullanım hakkı harcanmaz.
import { normalize } from './text.js';

const RIDDLES = [
  ['Çarşıdan aldım bir tane, eve geldim bin tane.', 'nar'],
  ['Dışı var içi yok, tekme yer suçu yok.', 'top'],
  ['Uzun yoldan kuş gelir, ne söylese hoş gelir.', 'mektup'],
  ['Kat kat yorganı var, soyanı ağlatır.', 'soğan'],
  ['Gökte açık pencere, kalaylı bir tencere.', 'ay'],
  ['Kuştur ama uçamaz, buzda kayar, denizde yüzer.', 'penguen'],
  ['Evini sırtında taşır, yavaş yavaş dolaşır.', 'kaplumbağa', 'salyangoz'],
  ['Dört ayağı var ama yürüyemez, üstünde yemek yeriz.', 'masa'],
  ['Gündüz kaybolur, gece gökte göz kırpar.', 'yıldız'],
  ['Yağmurdan sonra çıkar, yedi rengi var.', 'gökkuşağı'],
];
const JOKES = [
  'Balık okulda neden yüksek not alır? Çünkü derslere derinden dalar!',
  'Kitap neden doktora gitmiş? Çünkü sırtı ağrıyormuş!',
  'Saat neden yorulmuş? Çünkü bütün gün koşturmuş!',
  'Kardan adam yazın ne yapar? Su gibi akar gider!',
  'Bilgisayar neden üşümüş? Penceresini açık unutmuş!',
  'Kalem silgiye ne demiş? Sen olmasan hatalarımla yaşayacaktım!',
];
const STORIES = [
  ['Bir varmış, bir yokmuş. Ormanda karanlıktan korkan küçük bir ateş böceği yaşarmış.', 'Bir gece yavru bir kirpi yolunu kaybetmiş. Ateş böceği korkusunu unutup ışığını yakmış.', 'Birlikte kirpinin evini bulmuşlar. O günden sonra karanlık ona arkadaş gibi görünmüş.', 'Gökten üç elma düşmüş. Biri sana, biri bana, biri de ışığını paylaşanlara.'],
  ['Bir varmış, bir yokmuş. Denizde şarkı söylemeyi çok seven minik bir balina varmış.', 'Sesi biraz garip çıkıyor diye utanır, hep sessizce mırıldanırmış.', 'Bir gün sis çökmüş, balıklar yönünü şaşırmış. Minik balina bütün gücüyle söylemiş.', 'Herkes sesini takip edip eve dönmüş. Meğer o garip ses, denizin en güzel pusulasıymış.'],
  ['Bir varmış, bir yokmuş. Bir bulut varmış, hep gökkuşağı olmak istermiş.', 'Güneşe sormuş: Nasıl renkli olurum? Güneş gülmüş: Önce susuz çiçeklere yağ.', 'Bulut yağmış, çiçekler içmiş. Güneş bir göz kırpmış ve gökyüzü yedi renge boyanmış.', 'Bulut o gün anlamış: En güzel renkler, birine iyilik yapınca çıkarmış.'],
];
const IDEAS = 'Bilmece sorayım mı, masal mı anlatayım, yoksa sayı tahmin etmece mi oynayalım?';

/* handle(text): { text, parts? }. random: 0..1 veren işlev (testler için). */
export function createPlay(random = Math.random) {
  let game = null;
  const turn = {};
  // Hepsi bitmeden aynısı tekrar gelmez.
  function pick(name, items) {
    if (!turn[name]?.length) turn[name] = items.map((_, i) => i);
    return items[turn[name].splice(Math.floor(random() * turn[name].length), 1)[0]];
  }
  const saying = (...parts) => ({ text: parts.join(' '), parts });

  return {
    reset() { game = null; },
    handle(raw) {
      const q = normalize(raw);
      if (/\bbilmece/.test(q)) {
        const [ask, ...answers] = pick('riddle', RIDDLES);
        game = { answers, tries: 0 };
        return saying(ask, 'Bil bakalım, ben kimim?');
      }
      if (/\b(fikra|saka|komik|guldur)/.test(q)) { game = null; return saying(pick('joke', JOKES)); }
      if (/\b(masal|hikaye)/.test(q)) { game = null; return saying(...pick('story', STORIES)); }
      if (/\b(sayi|tahmin|oyun|oyna)/.test(q)) {
        game = { number: 1 + Math.floor(random() * 20), tries: 0 };
        return saying('Birden yirmiye kadar bir sayı tuttum. Tahmin et!');
      }
      if (game) {
        if (/\b(bilmiyorum|bilemedim|soyle|pes|cevap)/.test(q)) {
          const answer = game.number || game.answers[0];
          game = null;
          return saying(`Cevap: ${answer}. Bir tane daha ister misin?`);
        }
        game.tries += 1;
        if (game.number) {
          const said = Number(q.match(/\d+/)?.[0] ?? numberWord(q));
          if (!said) return saying('Bana bir sayı söyle, örneğin yedi.');
          if (said !== game.number) return saying(said < game.number ? 'Daha büyük!' : 'Daha küçük!');
          const { tries } = game;
          game = null;
          return saying(`Bildin! Hem de ${tries} denemede. Bir daha oynayalım mı?`);
        }
        const words = q.split(' ');
        if (game.answers.some((a) => words.some((w) => w === normalize(a) || (a.length > 3 && w.startsWith(normalize(a)))))) {
          const answer = game.answers[0];
          game = null;
          return saying(`Bildin! ${answer[0].toLocaleUpperCase('tr')}${answer.slice(1)}. Aferin sana! Bir bilmece daha sorayım mı?`);
        }
        return saying(game.tries < 3 ? 'Yaklaştın mı acaba? Bir daha dene. Pes edersen “söyle” de.' : 'Zor bir bilmece bu. “Söyle” dersen cevabı veririm.');
      }
      if (/\b(merhaba|selam|gunaydin)/.test(q)) return saying('Merhaba! Seni gördüğüme çok sevindim.', IDEAS);
      if (/\b(nasilsin|iyi misin)/.test(q)) return saying('Çok iyiyim, sen gelince daha da iyi oldum!', IDEAS);
      if (/\b(seni seviyorum|canim)/.test(q)) return saying('Ben de seni çok seviyorum!');
      return saying('Bunu bir büyüğümüze soralım.', IDEAS);
    },
  };
}
const NUMBERS = ['bir', 'iki', 'uc', 'dort', 'bes', 'alti', 'yedi', 'sekiz', 'dokuz'];
function numberWord(q) {
  const words = q.split(' ');
  const ten = words.some((w) => w === 'yirmi') ? 20 : words.some((w) => /^on/.test(w)) ? 10 : 0;
  const one = NUMBERS.findIndex((n) => words.some((w) => w === n || w === `on${n}`)) + 1;
  return ten + one;
}
