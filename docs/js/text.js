// Türkçe metni karşılaştırmaya hazırlar: küçük harf, aksansız, noktalama yok.
const MAP = { ı: 'i', ş: 's', ğ: 'g', ü: 'u', ö: 'o', ç: 'c', â: 'a', î: 'i', û: 'u' };

export function normalize(text) {
  return text
    .toLocaleLowerCase('tr')
    .replace(/['’`]/g, ' ')
    .replace(/[ışğüöçâîû]/g, (c) => MAP[c])
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
