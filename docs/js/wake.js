// Uyandırma sözü: "Minçu". Konuşma tanıma bu adı sözlükte bulamadığı için farklı yazabilir;
// gerçek denemede başka bir yazım çıkarsa buraya eklenir (normalize() edilmiş hâliyle).
import { normalize } from './text.js';

const ONE_WORD = new Set(['mincu', 'minco', 'minchu', 'mincho', 'minju', 'minsu', 'mincuu']);
const TWO_WORDS = new Set(['min cu', 'min co', 'min su', 'mini cu', 'min chu']);

// Söz geçmiyorsa null; geçiyorsa ondan sonraki komut (boş olabilir).
export function afterWakeWord(text) {
  const words = text.trim().split(/\s+/);
  const keys = words.map(normalize);
  let command = null;
  for (let i = 0; i < words.length; i += 1) {
    const size = ONE_WORD.has(keys[i]) ? 1 : TWO_WORDS.has(`${keys[i]} ${keys[i + 1]}`) ? 2 : 0;
    if (size) {
      command ??= [];
      i += size - 1;
    } else if (command) {
      command.push(words[i]);
    }
  }
  return command && command.join(' ');
}
