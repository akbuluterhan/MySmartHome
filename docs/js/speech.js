// Safari'nin konuşma tanıması (webkitSpeechRecognition). HTTPS ve açık "Dikte" ayarı ister.
// İki kullanım: düğmeye dokunup tek komut, ya da "Minçu" sözünü bekleyen sürekli dinleme.
const ERRORS = {
  'not-allowed': 'Mikrofon izni verilmedi. Adres çubuğundaki aA → Web Sitesi Ayarları → Mikrofon’dan izin ver.',
  'service-not-allowed': 'Konuşma tanıma kapalı. iPhone Ayarlar → Genel → Klavye → Dikteyi Etkinleştir’i aç.',
  'audio-capture': 'Mikrofona ulaşılamadı.',
  network: 'Konuşma tanıma için internet gerekiyor.',
  'no-speech': 'Bir şey duyamadım, tekrar dener misin?',
};
const FATAL = new Set(['not-allowed', 'service-not-allowed', 'audio-capture']);
const SILENCE_MS = 1800; // Safari bazen kendiliğinden bitirmiyor.
const COMMAND_MS = 8000; // Uyandıktan sonra komut için bekleme.
const MAX_MS = 15000; // Tek komutun üst sınırı.
const RETRY_MS = 300;
const MAX_RETRY_MS = 30000;
const START_MS = 5000; // Bu sürede açılmayan mikrofon yeniden denenir.
const END_MS = 1200; // iPhone bazen kapandığını haber vermez; bu kadar beklenir.
const RENEW_MS = 55000; // iPhone uzun oturumu sessizce durdurabiliyor; sessizlikte yenilenir.
const DEAF = 'Mikrofon açılamadı. Sayfayı yenile; olmazsa Safari’yi kapatıp aç.';

// Tarayıcının bütün tahminleri; en olasısı başta. Ayrı sözler ayrı satırdadır.
const flat = (text) => text.replace(/\s+/g, ' ');
function transcripts(results) {
  const list = Array.from(results);
  const count = Math.max(...list.map((r) => r.length || 1));
  return Array.from({ length: count }, (_, k) => list.map((r) => (r[k] || r[0]).transcript.trim()).join('\n').trim());
}

const wordCount = (text) => text.split(/\s+/).length;
/*
 * Safari son anda kelimeleri kendince düzeltebiliyor. Son metin anlaşılmıyorsa öbür tahminlere,
 * sonra düzeltmeden önceki metinlere bakılır. Yarım kalmış cümle seçilmesin diye kısa olanlar elenir.
 */
function best(finals, earlier, rank) {
  const whole = earlier.filter((x) => wordCount(x) >= wordCount(finals[0]));
  return [...finals, ...whole.reverse()].reduce((a, b) => (rank(b) > rank(a) ? b : a));
}

/*
 * rank(text): komut ne kadar anlaşılıyor (0 hiç). Tahminler arasından seçim için.
 * match(text): uyandırma sözünden sonraki komut, söz yoksa null.
 * onState: 'off' | 'waiting' (Minçu bekleniyor) | 'listening' (komut dinleniyor)
 * onSound: komut dinlenirken ses geldi (henüz yazı yok)
 * onWake: uyandırma sözü duyuldu; onWakeOff: sürekli dinleme hatayla kapandı.
 */
export function createSpeech({ match, rank = () => 0, onText, onDone, onError: showError, onState, onWake, onWakeOff, onSound = () => {} }) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let wake = false; // sürekli dinleme açık mı
  let armed = false; // şu an komut mu dinleniyor
  let rec = null;
  let onFail = null; // Doluysa hata kullanıcıya değil buraya gider.
  let onHeard = null; // Doluysa söz komut değil, ad dersi: ham metin buraya gider.
  let command = '';
  let finals = []; // komutun son tahminleri
  let earlier = []; // düzeltilmeden önceki hâlleri
  let retry = RETRY_MS;
  let restartTimer;
  let silenceTimer;
  let armedTimer;
  let healthTimer; // takılan oturumu fark eder
  let opened = false; // komut sırasında mikrofon gerçekten açıldı mı

  function onError(message) {
    const report = onFail || showError;
    onFail = null;
    report(message);
  }

  function available() {
    if (!window.isSecureContext) {
      onError('Mikrofon yalnızca https adresinde çalışır. Klavyedeki mikrofonla dikte edebilirsin.');
      return false;
    }
    if (!Recognition) {
      onError('Bu tarayıcı konuşma tanımıyor. Klavyedeki mikrofonla dikte edebilirsin.');
      return false;
    }
    return true;
  }

  // Oturumu bırakır; bittiği haberi gelmezse beklemeden devam edilir.
  function release() {
    const session = rec;
    session.ignore = true;
    clearTimeout(healthTimer);
    try { session.abort(); } catch { /* zaten kapanmış */ }
    setTimeout(() => { if (rec === session) session.onend(); }, END_MS);
  }

  function publishState() {
    onState(armed ? 'listening' : wake ? 'waiting' : 'off');
  }

  function arm(ms) {
    armed = true;
    clearTimeout(armedTimer);
    armedTimer = setTimeout(finish, ms);
    publishState();
  }

  // Komutu bitirir. Oturum da kapanır ki eski sözler sonraki komuta karışmasın.
  function finish() {
    const text = onHeard || !command ? command : best(finals, earlier, rank);
    const wasArmed = armed;
    const deliver = onHeard || onDone;
    onHeard = null;
    armed = false;
    command = '';
    earlier = [];
    clearTimeout(silenceTimer);
    clearTimeout(armedTimer);
    publishState();
    if (rec) release();
    if (text) {
      onFail = null;
      deliver(text);
    } else if (wasArmed) onError(opened ? ERRORS['no-speech'] : DEAF);
  }

  function listen() {
    clearTimeout(restartTimer);
    if (rec || !(wake || armed)) return;
    const session = new Recognition();
    const startedArmed = armed; // Dokunarak başladıysa bütün söz komuttur.
    let errorCode = null;
    let heard = false;
    session.lang = 'tr-TR';
    session.interimResults = true;
    session.maxAlternatives = 5;
    session.continuous = wake;

    const alive = () => {
      if (session.ignore || rec !== session) return;
      opened = true;
      clearTimeout(healthTimer);
      healthTimer = setTimeout(() => { if (rec === session && !armed) release(); }, RENEW_MS);
    };
    session.onstart = alive;
    session.onaudiostart = alive;
    session.onsoundstart = () => {
      alive();
      if (armed && !command && !session.ignore) onSound();
    };
    session.onspeechstart = session.onsoundstart;
    session.onresult = (e) => {
      if (session.ignore) return;
      alive();
      heard = true;
      retry = RETRY_MS;
      const guesses = transcripts(e.results);
      const text = flat(guesses[0]);
      const named = onHeard ? [] : guesses.map(match).filter((x) => x !== null);
      const after = named[0] ?? null;
      if (!startedArmed && after === null) return; // Bize söylenmedi: gösterme, saklama.
      if (!armed) {
        arm(COMMAND_MS);
        onWake();
      }
      if (command) earlier.push(command);
      command = after ?? text;
      if (!command) return;
      finals = [command, ...named, ...(startedArmed ? guesses.filter((x) => match(x) === null).map(flat) : [])].filter(Boolean);
      onText(command);
      clearTimeout(silenceTimer);
      silenceTimer = setTimeout(finish, SILENCE_MS);
      clearTimeout(armedTimer);
      armedTimer = setTimeout(finish, MAX_MS);
    };
    session.onerror = (e) => {
      errorCode = e.error;
    };
    session.onend = () => {
      if (rec !== session) return; // geç gelen ikinci haber
      clearTimeout(healthTimer);
      rec = null;
      if (!session.ignore) {
        if (FATAL.has(errorCode)) {
          const wasWake = wake;
          stopAll();
          if (wasWake) onWakeOff();
          onError(ERRORS[errorCode]);
          return;
        }
        if (command) {
          finish();
        } else if (armed && !wake) {
          armed = false;
          onHeard = null;
          clearTimeout(armedTimer);
          publishState();
          onError(ERRORS[errorCode] || ERRORS['no-speech']);
        }
        if (errorCode && errorCode !== 'no-speech' && !heard) {
          retry = Math.min(retry * 2, MAX_RETRY_MS); // İnternet yoksa sıkıştırma.
          if (errorCode === 'network') onError(ERRORS.network);
        }
      }
      if (wake || armed) restartTimer = setTimeout(listen, armed ? 0 : retry);
    };

    try {
      rec = session;
      healthTimer = setTimeout(() => {
        if (rec !== session) return;
        retry = Math.min(retry * 2, MAX_RETRY_MS);
        release();
      }, START_MS);
      session.start();
    } catch {
      clearTimeout(healthTimer);
      rec = null;
      const wasWake = wake;
      stopAll();
      if (wasWake) onWakeOff();
      onError('Mikrofon başlatılamadı, tekrar dener misin?');
    }
  }

  function stopAll() {
    if (!armed) onFail = null;
    wake = false;
    armed = false;
    onHeard = null;
    command = '';
    earlier = [];
    clearTimeout(restartTimer);
    clearTimeout(silenceTimer);
    clearTimeout(armedTimer);
    if (rec) release();
    publishState();
  }

  // Komut dinlemeyi başlatır ya da bitirir.
  function toggle(heard = null, failed = null) {
    if (armed) {
      finish();
      return;
    }
    if (!available()) return;
    command = '';
    earlier = [];
    onHeard = heard;
    onFail = failed;
    opened = false;
    arm(MAX_MS);
    if (rec) {
      // Bekleme oturumunu kapat; onend temiz bir komut oturumu açar.
      release();
    } else {
      listen();
    }
  }

  return {
    toggle: () => toggle(),
    // Ad dersi: duyulan ham metni komut olarak çalıştırmadan verir.
    hear: (callback, failed) => toggle(callback, failed),
    // "Minçu" düğmesi. Safari dokunma istediği için bir dokunuştan çağrılmalı.
    setWake(on) {
      if (!on) {
        stopAll();
        return false;
      }
      if (!available()) return false;
      wake = true;
      retry = RETRY_MS;
      publishState();
      listen();
      return wake;
    },
  };
}
