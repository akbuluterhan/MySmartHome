// Minçu'nun sohbeti. Şimdilik yalnızca claude.ai'deki deneme sayfasında çalışır: orada soruyu
// sayfayı açan kişinin Claude hesabı yanıtlar. İleride aynı işi hub'daki sunucu yapacak;
// API anahtarı bu dosyaya konmaz.
const KEEP = 12; // Hatırlanan son mesaj sayısı
const FORGET_MS = 10 * 60 * 1000;
const TIMEOUT_MS = 60000;

const CHILD = 'Bir çocukla konuşuyorsun: neşeli, sabırlı ve oyuncu ol, basit kelimeler kullan, merakını besle. Kişisel bilgi sorma, sır saklamasını isteme.';
const WHO = {
  ciddi: "Sen Minçu'sun: bu evin yapay zekâ asistanı. Sakin, zeki, nazik ve güvenilirsin; ince bir mizahın var ama şaklabanlık yapmazsın. Doğrudan ve net konuşursun.",
  kopek: `Evin asistanısın ve şu an sevimli, meraklı bir köpeksin. ${CHILD}`,
  kedi: `Evin asistanısın ve şu an akıllı, biraz nazlı, oyuncu bir kedisin. ${CHILD}`,
  panda: `Evin asistanısın ve şu an yumuşacık, sakin, bambu seven bir pandasın. ${CHILD}`,
  ejderha: `Evin asistanısın ve şu an iyi kalpli, cesur, hayal gücü geniş küçük bir ejderhasın. Korkutucu olma. ${CHILD}`,
};
const RULES = `Ev halkıyla Türkçe sohbet ediyorsun.
- Yanıtın sesli okunacak: düz yazı kullan; başlık, liste, emoji ve biçimlendirme kullanma.
- Kısa konuş, çoğu zaman bir ile üç cümle. Masal veya hikâye istenirse en çok 150 kelime.
- Seni bir çocuk dinliyor olabilir: her zaman çocuğa uygun, nazik ve anlaşılır konuş. Tehlikeli bir şey sorulursa bir büyüğe danışmasını söyle.
- Emin olmadığını uydurma, bilmediğini söyle. Güncel haberlere erişimin yok.
- Işık ve prizleri sen çalıştıramazsın; açtım ya da kapattım deme. Bunun için "salon ışığını aç" gibi söylenmesini, hava için "hava nasıl" denmesini öner.
- Kendi adını söyleme; ayna adını duyunca uyanıyor.
- Sözler konuşma tanımadan geliyor, yanlış yazılmış olabilir; en olası anlamı düşün.`;

const RECIPE = `Aşağıdaki istek için evde yapılabilecek, güvenilir bir Türkçe yemek tarifi yaz. Yalnızca şu biçimde JSON döndür:
{"name": "yemeğin adı", "minutes": 30, "serves": 4, "ingredients": ["2 yumurta"], "steps": ["kısa bir adım"]}
En çok 12 malzeme ve 8 adım olsun. İstek bir yemek değilse {"name": ""} döndür.
İstek: `;

// Sesli okunacak metinden biçimlendirme ve emojileri atar.
export function plain(text) {
  return text.replace(/[*#`_]/g, '').replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '').replace(/\s+/g, ' ').trim();
}

// Uzun yanıtı ekrana sığacak, sırayla söylenecek parçalara böler.
export function sentences(text) {
  const out = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    line = line ? `${line} ${word}` : word;
    const ended = /[.!?…]["”’')]*$/.test(word);
    if ((ended && line.length >= 40) || (line.length >= 140 && /[,;:]$/.test(word)) || line.length >= 200) {
      out.push(line);
      line = '';
    }
  }
  if (line) out.push(line);
  return out;
}

export function readRecipe(text) {
  const r = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
  const lines = (x) => (Array.isArray(x) ? x.filter((s) => typeof s === 'string' && s.trim()) : []);
  const recipe = {
    name: String(r.name || '').trim(),
    minutes: Number(r.minutes) || null,
    serves: Number(r.serves) || null,
    ingredients: lines(r.ingredients),
    steps: lines(r.steps),
  };
  return recipe.name && recipe.ingredients.length && recipe.steps.length ? recipe : null;
}

export function chatError(e) {
  if (e?.code === 'not_granted') return 'Sohbet için Claude iznine ihtiyacım var. Sayfayı yenileyip izin verir misin?';
  if (e?.code === 'rate_limited') return 'Biraz yoruldum. Birkaç dakika sonra yine konuşalım mı?';
  return 'Şu an cevap veremiyorum. Biraz sonra tekrar sorar mısın?';
}

/* claude: window.claude. Yoksa (canlı sayfa) sohbet kapalıdır. */
export function createChat(claude, now = Date.now) {
  const ready = Promise.resolve()
    .then(() => claude?.use('sample'))
    .then((sample) => sample || null, () => null);
  let history = [];
  let last = 0;
  let running = null;
  let speaker = 'ciddi';

  async function send(input) {
    running?.abort();
    const mine = new AbortController();
    running = mine;
    const timer = setTimeout(() => mine.abort(), TIMEOUT_MS);
    try {
      const sample = await ready;
      const { text } = await sample(input, { cache: false, signal: mine.signal });
      return text;
    } finally {
      clearTimeout(timer);
      if (running === mine) running = null;
    }
  }

  return {
    ready: ready.then(Boolean),
    stop: () => running?.abort(),
    async ask(text, context = '', who = 'ciddi') {
      if (now() - last > FORGET_MS || who !== speaker) history = [];
      speaker = who;
      last = now();
      const recent = [...history, { role: 'user', content: text }];
      const [first, ...rest] = recent;
      const input = [{ role: 'user', content: `${WHO[who]}\n${RULES}\n${context}\n\nSana söylenen: ${first.content}` }, ...rest];
      const answer = plain(await send(input));
      if (!answer) throw new Error('boş yanıt');
      history = [...recent, { role: 'assistant', content: answer }].slice(-KEEP);
      last = now();
      return answer;
    },
    recipe: async (text) => readRecipe(await send(RECIPE + text)),
  };
}
