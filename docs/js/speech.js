// Safari'nin konuşma tanıması (webkitSpeechRecognition). HTTPS ve açık "Dikte" ayarı ister.
const ERRORS = {
  'not-allowed': 'Mikrofon izni verilmedi. Adres çubuğundaki aA → Web Sitesi Ayarları → Mikrofon’dan izin ver.',
  'service-not-allowed': 'Konuşma tanıma kapalı. iPhone Ayarlar → Genel → Klavye → Dikteyi Etkinleştir’i aç.',
  'audio-capture': 'Mikrofona ulaşılamadı.',
  network: 'Konuşma tanıma için internet gerekiyor.',
  'no-speech': 'Bir şey duyamadım, tekrar dener misin?',
};
const SILENCE_MS = 1800; // Safari bazen kendiliğinden bitirmiyor.
const MAX_MS = 15000;

export function createSpeech({ onText, onDone, onError, onState }) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let active = null;

  function start() {
    if (!window.isSecureContext) {
      onError('Mikrofon yalnızca https adresinde çalışır. Klavyedeki mikrofonla dikte edebilirsin.');
      return;
    }
    if (!Recognition) {
      onError('Bu tarayıcı konuşma tanımıyor. Klavyedeki mikrofonla dikte edebilirsin.');
      return;
    }
    const rec = new Recognition();
    rec.lang = 'tr-TR';
    rec.interimResults = true;
    let text = '';
    let failed = false;
    let silence;
    const limit = setTimeout(() => rec.stop(), MAX_MS);

    rec.onresult = (e) => {
      text = Array.from(e.results, (r) => r[0].transcript).join(' ').trim();
      onText(text);
      clearTimeout(silence);
      silence = setTimeout(() => rec.stop(), SILENCE_MS);
    };
    rec.onerror = (e) => {
      if (e.error === 'aborted' || text) return;
      failed = true;
      onError(ERRORS[e.error] || 'Konuşma tanıma çalışmadı, yazarak deneyebilirsin.');
    };
    rec.onend = () => {
      clearTimeout(silence);
      clearTimeout(limit);
      active = null;
      onState(false);
      if (text) onDone(text);
      else if (!failed) onError(ERRORS['no-speech']);
    };
    try {
      rec.start();
      active = rec;
      onState(true);
    } catch {
      clearTimeout(limit);
      onError('Mikrofon başlatılamadı, tekrar dener misin?');
    }
  }

  return { toggle: () => (active ? active.stop() : start()) };
}
