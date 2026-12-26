// Google hesabındaki köprü (kopru/Kod.gs): takvim, ortak alışveriş listesi ve Gemini.
// Adres ve parola yalnızca bu cihazda saklanır; Gemini anahtarı köprüde kalır, buraya hiç gelmez.
import { read, write } from './shared.js';

const KEY = 'mincu.bridge';
const TIMEOUT_MS = 45000;
const ADDRESS = /^https:\/\/script\.google\.com\/(?:a\/macros\/[^/\s]+|macros)\/s\/[\w-]+\/exec$/;

function saved() {
  try {
    const b = JSON.parse(read(KEY));
    return b && ADDRESS.test(b.url) && b.key ? b : null;
  } catch { return null; }
}
export const connected = () => Boolean(saved());
export const validAddress = (url) => ADDRESS.test(url);
export const disconnect = () => write(KEY, 'null');

async function post({ url, key }, action, data, signal) {
  const ctrl = new AbortController();
  const stop = () => ctrl.abort();
  if (signal?.aborted) stop();
  signal?.addEventListener('abort', stop);
  const timer = setTimeout(stop, TIMEOUT_MS);
  try {
    // Başlık eklenmez: düz metin istek, tarayıcının ön denetimine takılmaz.
    const res = await fetch(url, { method: 'POST', body: JSON.stringify({ ...data, action, key }), signal: ctrl.signal });
    const json = await res.json();
    if (json.error) throw Object.assign(new Error(json.error), { code: json.error });
    return json;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
}
export async function call(action, data = {}, signal = undefined) {
  const bridge = saved();
  if (!bridge) throw Object.assign(new Error('bağlı değil'), { code: 'not_connected' });
  return post(bridge, action, data, signal);
}
// Önce dener, çalışırsa saklar.
export async function connect(url, key) {
  await post({ url, key }, 'ping', {});
  write(KEY, JSON.stringify({ url, key }));
}

// chat.js'in beklediği biçim: window.claude ile aynı arayüz.
export const gemini = {
  use: async (name) => (name === 'sample' && connected() ? (messages, { signal } = {}) => call('chat', { messages }, signal) : null),
};
