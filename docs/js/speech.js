// Safari'nin konuşma tanıması (webkitSpeechRecognition). HTTPS ve açık "Dikte" ayarı ister.
// İki kullanım: düğmeye dokunup tek komut, ya da "Minçu" sözünü bekleyen sürekli dinleme.
import { afterWakeWord } from './wake.js';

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

/*
 * onState: 'off' | 'waiting' (Minçu bekleniyor) | 'listening' (komut dinleniyor)
 * onWake: uyandırma sözü duyuldu; onWakeOff: sürekli dinleme hatayla kapandı.
 */
export function createSpeech({ onText, onDone, onError, onState, onWake, onWakeOff }) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let wake = false; // sürekli dinleme açık mı
  let armed = false; // şu an komut mu dinleniyor
  let rec = null;
  let command = '';
  let retry = RETRY_MS;
  let restartTimer;
  let silenceTimer;
  let armedTimer;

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
    const text = command;
    const wasArmed = armed;
    armed = false;
    command = '';
    clearTimeout(silenceTimer);
    clearTimeout(armedTimer);
    publishState();
    if (rec) {
      rec.ignore = true;
      rec.abort();
    }
    if (text) onDone(text);
    else if (wasArmed) onError(ERRORS['no-speech']);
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
    session.continuous = wake;

    session.onresult = (e) => {
      if (session.ignore) return;
      heard = true;
      retry = RETRY_MS;
      const text = Array.from(e.results, (r) => r[0].transcript).join(' ').trim();
      const after = afterWakeWord(text);
      if (!startedArmed && after === null) return; // Bize söylenmedi: gösterme, saklama.
      if (!armed) {
        arm(COMMAND_MS);
        onWake();
      }
      command = after ?? text;
      if (!command) return;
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
      session.start();
      rec = session;
    } catch {
      const wasWake = wake;
      stopAll();
      if (wasWake) onWakeOff();
      onError('Mikrofon başlatılamadı, tekrar dener misin?');
    }
  }

  function stopAll() {
    wake = false;
    armed = false;
    command = '';
    clearTimeout(restartTimer);
    clearTimeout(silenceTimer);
    clearTimeout(armedTimer);
    if (rec) {
      rec.ignore = true;
      rec.abort();
    }
    publishState();
  }

  return {
    // Mikrofon düğmesi: komut dinlemeyi başlatır ya da bitirir.
    toggle() {
      if (armed) {
        finish();
        return;
      }
      if (!available()) return;
      command = '';
      arm(MAX_MS);
      if (rec) {
        // Bekleme oturumunu kapat; onend temiz bir komut oturumu açar.
        rec.ignore = true;
        rec.abort();
      } else {
        listen();
      }
    },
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
