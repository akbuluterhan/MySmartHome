# MySmartHome

Ev için Jarvis tarzı, basit, Türkçe bir akıllı ev asistanı.

## Plan

- **Ekran ve mikrofon:** Eski iPhone X (iOS 16), sürekli şarjda, Safari'de web sayfasını açar.
- **Hub:** Raspberry Pi veya eski bir laptop üzerinde Home Assistant. Henüz kurulu değil.
- **Zekâ:** Türkçe istekleri anlamak ve tarif üretmek için sonra Claude API bağlanacak.
- **Cihazlar:** Akıllı priz ve anahtarlar Home Assistant üzerinden kontrol edilecek. Henüz alınmadı.

## Kurallar

- API anahtarı veya Home Assistant jetonu sayfanın içine ya da depoya **konmaz**. Depo herkese açık. Bunlar yalnızca hub'daki sunucuda durur.
- Arayüz metinleri Türkçe.
- Sayfa iOS 16 Safari'de çalışmalı; hedef ekran 375x812 pt.

## Durum

1. [x] Web sayfası prototipi (`docs/`): saat, hava, hazır tarifler, sahte cihazlar, konuşma ve yazı
2. [ ] Home Assistant kurulumu ve gerçek cihazlar
3. [ ] Hub üzerinden Claude API

## Kod

Derleme adımı ve bağımlılık yok; `docs/` düz HTML/CSS/JS (GitHub Pages bu klasörü yayınlayabilir).

- `docs/js/intent.js`: Türkçe cümle → niyet (kural tabanlı; sonra Claude API)
- `docs/js/devices.js`: sahte cihazlar (sonra Home Assistant)
- `docs/js/recipes.js`: hazır tarifler
- `docs/js/weather.js`: Open-Meteo, anahtarsız
- `docs/js/speech.js`: Safari konuşma tanıma; HTTPS ister
- `docs/js/cities.js`: 81 il ve koordinatları

```bash
npm test
npm start   # http://localhost:8000
```
