// Havanın sorulduğu yer: seçilen şehir ya da cihazın konumu.
import { CITY_KEY, read, write, savedCity } from './shared.js';

export const AUTO = 'auto';
const FRESH_MS = 20 * 60 * 1000;
let last = null;

export const isAuto = () => read(CITY_KEY) === AUTO;

function locate() {
  if (last && Date.now() - last.at < FRESH_MS) return Promise.resolve(last.place);
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) { reject(new Error('konum yok')); return; }
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      // Hava için bir kilometre yeter; tam konum dışarı gönderilmez.
      const round = (x) => Math.round(x * 100) / 100;
      last = { at: Date.now(), place: { name: 'Bulunduğun yer', lat: round(coords.latitude), lon: round(coords.longitude) } };
      resolve(last.place);
    }, reject, { timeout: 12000, maximumAge: FRESH_MS });
  });
}

// Şehir hiç seçilmediyse konum sorulur. missed: konum istendi ama alınamadı, şehir kullanıldı.
export async function currentPlace() {
  const choice = read(CITY_KEY);
  if (choice && choice !== AUTO) return { place: savedCity(), missed: false };
  try {
    const place = await locate();
    write(CITY_KEY, AUTO);
    return { place, missed: false };
  } catch {
    return { place: savedCity(), missed: true };
  }
}
export const MISSED = 'Konumunu alamadım, kayıtlı şehrine baktım. ';
