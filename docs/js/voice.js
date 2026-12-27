// Doğal ses: sözü köprü üzerinden Gemini seslendirir. Ücretsiz sınır küçük olduğu için sabit sözler
// bu cihazda saklanır; sınır dolunca veya köprü yanıt vermeyince null döner, cihazın sesi konuşur.
const STORE = 'mincu-ses-1';
const KEEP = 80;
const REST_MS = { rate_limited: 15 * 60 * 1000, unknown_action: Infinity, no_gemini_key: Infinity, bad_key: Infinity };
const patience = (text) => Math.min(25000, 14000 + text.length * 20);

// Köprüden gelen 16 bit ham sesi çalınacak sayılara çevirir.
export function samples(base64) {
  const raw = atob(base64);
  const out = new Float32Array(raw.length >> 1);
  for (let i = 0; i < out.length; i += 1) {
    const v = raw.charCodeAt(i * 2) | (raw.charCodeAt(i * 2 + 1) << 8);
    out[i] = (v > 32767 ? v - 65536 : v) / 32768;
  }
  return out;
}

// WAV geldiyse başlığını ayıklar; ham sesi olduğu gibi bırakır. Açılamayan WAV'da null.
export function unwrap({ audio, rate }) {
  if (!audio.startsWith('UklGR')) return { audio, rate };
  const raw = atob(audio);
  const num = (at, n) => { let v = 0; for (let i = n - 1; i >= 0; i -= 1) v = v * 256 + raw.charCodeAt(at + i); return v; };
  let hz = rate;
  for (let at = 12; at + 8 <= raw.length;) {
    const name = raw.slice(at, at + 4);
    const size = num(at + 4, 4);
    if (name === 'fmt ') {
      if (num(at + 10, 2) !== 1 || num(at + 22, 2) !== 16) return null; // yalnızca tek kanal, 16 bit
      hz = num(at + 12, 4);
    }
    // Akışla üretilen WAV'da boy yanlış yazılabilir; slice dosyanın sonunda durur.
    if (name === 'data') return { audio: btoa(raw.slice(at + 8, at + 8 + size)), rate: hz };
    at += 8 + size + (size % 2);
  }
  return null;
}

// Aynı ses, <audio> ile çalınabilecek dosya olarak.
export function wav({ audio, rate }) {
  const raw = atob(audio);
  const bytes = new Uint8Array(44 + raw.length);
  const head = new DataView(bytes.buffer);
  const word = (at, text) => [...text].forEach((c, i) => { bytes[at + i] = c.charCodeAt(0); });
  word(0, 'RIFF'); head.setUint32(4, 36 + raw.length, true); word(8, 'WAVEfmt ');
  head.setUint32(16, 16, true); head.setUint16(20, 1, true); head.setUint16(22, 1, true);
  head.setUint32(24, rate, true); head.setUint32(28, rate * 2, true); head.setUint16(32, 2, true); head.setUint16(34, 16, true);
  word(36, 'data'); head.setUint32(40, raw.length, true);
  for (let i = 0; i < raw.length; i += 1) bytes[44 + i] = raw.charCodeAt(i);
  return bytes;
}

const none = { get: async () => null, put: async () => {} };
function deviceStore() {
  if (!globalThis.caches) return none;
  const address = (text) => `https://ses.invalid/${encodeURIComponent(text)}`;
  return {
    async get(text) {
      const hit = await (await caches.open(STORE)).match(address(text));
      return hit ? hit.json() : null;
    },
    async put(text, value) {
      const cache = await caches.open(STORE);
      await cache.put(address(text), new Response(JSON.stringify(value)));
      const keys = await cache.keys();
      await Promise.all(keys.slice(0, Math.max(0, keys.length - KEEP)).map((k) => cache.delete(k)));
    },
  };
}

export function createVoice({ call, connected, store = deviceStore(), now = Date.now, wait = patience }) {
  let restUntil = 0;
  let problem = ''; // son denemenin hatası
  const pending = new Map(); // Önceden istenen söz ikinci kez istenmesin.

  async function fetchVoice(text, keep) {
    const saved = await store.get(text).catch(() => null);
    if (saved) return saved;
    if (now() < restUntil) return null;
    let timer;
    let late = false;
    // Geç gelen ses atılmaz: sabit sözse saklanır, sonraki söz yine doğal sesle denenir.
    const answer = call('speak', { text }).then((r) => (r.audio && unwrap(r)) || {});
    answer.then(({ audio, rate }) => {
      if (!late || !audio) return;
      restUntil = 0;
      if (keep) store.put(text, { audio, rate }).catch(() => {});
    }).catch(() => {});
    try {
      const { audio, rate } = await Promise.race([answer, new Promise((_, fail) => {
        timer = setTimeout(() => { late = true; fail(Object.assign(new Error('geç kaldı'), { code: 'timeout' })); }, wait(text));
      })]);
      if (!audio) { problem = 'empty'; return null; }
      problem = '';
      if (keep) store.put(text, { audio, rate }).catch(() => {});
      return { audio, rate };
    } catch (e) {
      problem = e?.code || 'failed';
      restUntil = now() + (REST_MS[e?.code] ?? 60 * 1000);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  return {
    // keep: aynı söz yine söylenecekse sakla (sohbet yanıtları saklanmaz).
    load(text, keep = false) {
      if (!connected()) return Promise.resolve(null);
      if (!pending.has(text)) pending.set(text, fetchVoice(text, keep).finally(() => pending.delete(text)));
      return pending.get(text);
    },
    why: () => (connected() ? problem : 'not_connected'),
    maybe: () => connected() && restUntil !== Infinity,
  };
}
