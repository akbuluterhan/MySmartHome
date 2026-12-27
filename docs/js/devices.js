// SAHTE cihazlar. Home Assistant kurulunca yalnızca bu dosya değişecek:
// listDevices/setDevice aynı kalır, içleri ev ağındaki sunucuya istek atar.
const KEY = 'mincu.devices';

const DEVICES = [
  { id: 'salon-isik', name: 'Salon ışığı', kind: 'light', room: 'salon' },
  { id: 'mutfak-isik', name: 'Mutfak ışığı', kind: 'light', room: 'mutfak' },
  { id: 'yatak-isik', name: 'Yatak odası ışığı', kind: 'light', room: 'yatak' },
  { id: 'tv-priz', name: 'TV prizi', kind: 'plug', room: 'tv' },
  { id: 'kahve-priz', name: 'Kahve makinesi', kind: 'plug', room: 'kahve' },
  { id: 'cay-priz', name: 'Çay makinesi', kind: 'plug', room: 'cay' },
];

function readState() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
}

const state = readState();

export function listDevices() {
  return DEVICES.map((d) => ({ ...d, on: Boolean(state[d.id]) }));
}

// Sesle ya da dokunarak değişince ekrandaki düğmeler de yenilensin.
const watchers = new Set();
export const watchDevices = (fn) => watchers.add(fn);

export async function setDevice(id, on) {
  state[id] = on;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Gizli sekmede saklanamayabilir; ekrandaki durum yine de doğru kalır.
  }
  watchers.forEach((fn) => fn());
}
