// Minçu köprüsü: Google hesabında çalışır, takvimi okur ve soruları Gemini'ye iletir.
// Gemini anahtarı bu dosyaya yazılmaz; Proje Ayarları > Komut dosyası özellikleri'nde GEMINI_KEY olarak durur.
const GUNLUK_SORU = 200; // Parola sızarsa bile kullanım bununla sınırlı kalır.
const MODELLER = ['gemini-flash-latest', 'gemini-flash-lite-latest'];
// Her modelin ücretsiz sınırı ayrı: biri dolunca sıradaki denenir.
const SES_MODELLERI = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts', 'gemini-3.1-flash-tts-preview'];

// Bir kez elle çalıştır: izinleri ister, parolayı üretir, anahtarı dener.
function kur() {
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('PAROLA')) p.setProperty('PAROLA', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''));
  console.log('Takvim: önümüzdeki 7 günde ' + etkinlikler().length + ' etkinlik bulundu.');
  if (!p.getProperty('GEMINI_KEY')) console.log('GEMINI_KEY yok. Komut dosyası özelliklerine ekleyip yeniden çalıştır.');
  else {
    const yanit = gemini([{ role: 'user', content: 'Yalnızca "hazırım" yaz.' }]);
    console.log('Gemini: ' + (yanit.text || 'olmadı (' + yanit.error + ' ' + (yanit.detail || '') + ')'));
    const ses = seslendir('Merhaba, sesim hazır.');
    console.log('Ses: ' + (ses.audio ? 'hazırım (' + ses.model + ')' : 'olmadı (' + ses.error + ' ' + (ses.detail || '') + ')'));
  }
  console.log('Parola: ' + p.getProperty('PAROLA'));
}

function doPost(e) {
  return ContentService.createTextOutput(JSON.stringify(yanitla(e))).setMimeType(ContentService.MimeType.JSON);
}

function yanitla(e) {
  try {
    const istek = JSON.parse(e.postData.contents);
    const parola = PropertiesService.getScriptProperties().getProperty('PAROLA');
    if (!parola || istek.key !== parola) return { error: 'bad_key' };
    if (istek.action === 'ping') return { ok: true };
    if (istek.action === 'calendar') return { events: etkinlikler() };
    if (istek.action === 'list') return { items: liste(istek) };
    if (istek.action === 'chat') return soruHakki() ? gemini(istek.messages) : { error: 'rate_limited' };
    if (istek.action === 'speak') return soruHakki() ? seslendir(istek.text) : { error: 'rate_limited' };
    return { error: 'unknown_action' };
  } catch (hata) {
    console.error(hata);
    return { error: 'failed' };
  }
}

// Bugünün başından 7 gün sonrasına kadar, takvimde görünür olan etkinlikler.
function etkinlikler() {
  const bas = new Date();
  const son = new Date(bas.getTime() + 7 * 864e5);
  const gun = (d) => Utilities.formatDate(d, 'Europe/Istanbul', 'yyyy-MM-dd');
  const hepsi = [];
  CalendarApp.getAllCalendars().filter((t) => t.isSelected() && !t.isHidden()).forEach((t) => {
    t.getEvents(bas, son).forEach((o) => {
      if (o.getMyStatus() === CalendarApp.GuestStatus.NO) return;
      const tumGun = o.isAllDayEvent();
      hepsi.push({
        title: String(o.getTitle()).slice(0, 120),
        place: String(o.getLocation() || '').slice(0, 120),
        allDay: tumGun,
        start: tumGun ? gun(o.getAllDayStartDate()) : o.getStartTime().toISOString(),
      });
    });
  });
  return hepsi.sort((a, b) => new Date(a.start) - new Date(b.start)).slice(0, 20);
}

// Bütün ekranların paylaştığı alışveriş listesi.
function liste(istek) {
  const kilit = LockService.getScriptLock();
  kilit.waitLock(10000);
  try {
    const p = PropertiesService.getScriptProperties();
    if (Array.isArray(istek.items)) {
      p.setProperty('LISTE', JSON.stringify(istek.items.map((x) => String(x).slice(0, 60)).slice(0, 60)));
    }
    return JSON.parse(p.getProperty('LISTE') || '[]');
  } finally {
    kilit.releaseLock();
  }
}

function soruHakki() {
  const kilit = LockService.getScriptLock();
  kilit.waitLock(10000);
  try {
    const p = PropertiesService.getScriptProperties();
    const bugun = Utilities.formatDate(new Date(), 'Europe/Istanbul', 'yyyy-MM-dd');
    const eski = (p.getProperty('SAYAC') || '').split(' ');
    const sayi = eski[0] === bugun ? Number(eski[1]) + 1 : 1;
    if (sayi > GUNLUK_SORU) return false;
    p.setProperty('SAYAC', bugun + ' ' + sayi);
    return true;
  } finally {
    kilit.releaseLock();
  }
}

function gemini(mesajlar) {
  const p = PropertiesService.getScriptProperties();
  const anahtar = p.getProperty('GEMINI_KEY');
  if (!anahtar) return { error: 'no_gemini_key' };
  const ozel = p.getProperty('GEMINI_MODEL');
  const govde = {
    contents: mesajlar.slice(-14).map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m.content).slice(0, 6000) }],
    })),
    generationConfig: { maxOutputTokens: 4096 },
  };
  return sor(ozel ? [ozel] : MODELLER, govde, anahtar, (parcalar) => {
    const metin = parcalar.filter((x) => !x.thought).map((x) => x.text || '').join('');
    return metin ? { text: metin } : { error: 'empty' };
  });
}

// Metni doğal sese çevirir: 16 bit ham ses, base64. Ses adı SES özelliğiyle değiştirilebilir.
function seslendir(metin) {
  const p = PropertiesService.getScriptProperties();
  const anahtar = p.getProperty('GEMINI_KEY');
  if (!anahtar) return { error: 'no_gemini_key' };
  const govde = {
    contents: [{ role: 'user', parts: [{ text: 'Türkçe olarak, sıcak ve sakin bir sesle, evde biriyle sohbet eder gibi doğal söyle: ' + String(metin).slice(0, 1500) }] }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: p.getProperty('SES') || 'Sulafat' } } },
    },
  };
  return sor(SES_MODELLERI, govde, anahtar, (parcalar, model) => {
    const ses = parcalar.map((x) => x.inlineData).filter((x) => x && x.data)[0];
    // Ham ses veya WAV (sayfa ikisini de açar); başka biçimde sıradaki model denenir.
    if (!ses || !(/L16|pcm|wav/i.test(ses.mimeType || '') || ses.data.indexOf('UklGR') === 0)) {
      console.warn(model + ' beklenen sesi vermedi: ' + (ses ? ses.mimeType : 'ses yok'));
      return null;
    }
    return { audio: ses.data, rate: Number((/rate=(\d+)/.exec(ses.mimeType) || [])[1]) || 24000, model: model };
  });
}

function sor(modeller, govde, anahtar, oku) {
  let hata = { error: 'failed' };
  // İlk model dolu veya kaldırılmışsa sıradaki denenir.
  for (const model of modeller) {
    const r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
      method: 'post',
      contentType: 'application/json',
      headers: { 'x-goog-api-key': anahtar },
      payload: JSON.stringify(govde),
      muteHttpExceptions: true,
    });
    const kod = r.getResponseCode();
    if (kod === 200) {
      const aday = (JSON.parse(r.getContentText()).candidates || [])[0];
      const sonuc = oku((aday && aday.content && aday.content.parts) || [], model);
      if (sonuc) return sonuc;
      hata = { error: 'empty' };
      continue;
    }
    console.warn(model + ' ' + kod + ' ' + r.getContentText().slice(0, 300));
    hata = { error: kod === 429 ? 'rate_limited' : 'failed', detail: 'kod ' + kod };
    if (![404, 429, 500, 503].includes(kod)) break;
  }
  return hata;
}
