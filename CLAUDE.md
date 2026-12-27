# MySmartHome

**Minçu:** ev için Jarvis tarzı, basit, Türkçe bir akıllı ev asistanı. Asistanın adı "Minçu". Uyandırma sözü, hub sesi tanıyana kadar geçici olarak "Papatya" (`wake.js` içinde `WAKE_NAME`); "Minçu" da çalışır.

## Plan

- **Ekran ve mikrofon:** Eski iPhone X (iOS 16), sürekli şarjda, Safari'de web sayfasını açar.
- **Hub:** Mini PC üzerinde Home Assistant, ses tanıma ve Minçu. Henüz alınmadı.
- **Ekranlar:** Giriş kapısının yanında 12-13" Android tablet (`panel.html`; akıllı aynanın yerine): evden çıkarken hava, unutulmaması gerekenler ve açık kalan ışıklar. Mutfak ekranı sonra. Henüz alınmadı.
- **Odalar:** Her odada mikrofon-hoparlör; kamera yok.
- **Zekâ:** Büyüklerin soruları ve bilinmeyen tarifler için Gemini API (ücretsiz katman), Google Apps Script köprüsü üzerinden. Takvim de aynı köprüden okunur.
- **Cihazlar:** Akıllı priz ve anahtarlar Home Assistant üzerinden kontrol edilecek. Henüz alınmadı.

## Kurallar

- API anahtarı veya Home Assistant jetonu sayfanın içine ya da depoya **konmaz**. Depo herkese açık. Bunlar yalnızca sunucu tarafında durur: Gemini anahtarı Google hesabındaki köprüde (`kopru/`), Home Assistant jetonu hub'da. Köprünün adresi ve parolası yalnızca cihazda saklanır.
- Sürekli dinleme varsayılan olarak kapalıdır, açıkken ekranda görünür. "Minçu" denmeden duyulan söz gösterilmez ve saklanmaz.
- Depoya ve sayfaya aile üyelerinin adı, sesi veya fotoğrafı konmaz.
- Aynada zemin tam siyah kalmalı; yarı geçirgen aynada siyah görünmez.
- Varsayılan görünüş yüzü olmayan, ışık tellerinden bir küredir (ara sıra ezilip sünür); tavrı ciddidir; hayvanlar (köpek, kedi, panda, ejderha) yalnızca çocuklar isteyince gelir. Çocuk adları yalnızca cihazda saklanır.
- Çocuk modunda (hayvanlar) yapay zekâ çağrılmaz; `play.js` içeriği kullanılır. Google, Gemini API için 18 yaş şartı koyuyor.
- Takvim içeriği yapay zekâya gönderilmez, seslendirme için bile; hazırlık önerileri kurallıdır.
- Arayüz metinleri Türkçe.
- Sayfa iOS 16 Safari'de çalışmalı; hedef ekran 375x812 pt.

## Durum

1. [x] Web sayfası prototipi (`docs/`): saat, hava, hazır tarifler, sahte cihazlar, konuşma ve yazı
2. [x] Minçu'nun yüzü (ışıktan bir küre, çocuklar için hayvanlar) ve animasyonlu hava (`docs/ayna.html`)
3. [ ] Home Assistant kurulumu ve gerçek cihazlar
4. [ ] Köprünün kurulması (`kopru/README.md`): takvim, ortak alışveriş listesi, Gemini ile sohbet. Kod hazır, gerçek hesapla denenmedi
5. [ ] "Minçu" sözünü ses dışarı gitmeden hub'da tanımak (şimdilik tarayıcının konuşma tanıması kullanılıyor)

## Kod

Derleme adımı ve bağımlılık yok; `docs/` düz HTML/CSS/JS (GitHub Pages bu klasörü yayınlayabilir).

- `docs/js/intent.js`: Türkçe cümle → niyet (kural tabanlı)
- `docs/js/devices.js`: sahte cihazlar (sonra Home Assistant)
- `docs/js/recipes.js`: hazır tarifler
- `docs/js/weather.js`: Open-Meteo, anahtarsız
- `docs/js/speech.js`: Safari konuşma tanıma (tek komut ve sürekli dinleme); HTTPS ister
- `docs/js/mictest.js`: mikrofona ses gelip gelmediğini ölçen deneme (kayıt yok)
- `docs/js/wake.js`: "Minçu" sözünü benzer yazımlardan ve kullanıcının öğrettiği yazımlardan (yalnızca cihazda saklanır) tanır
- `docs/panel.html`, `docs/js/panel.js`: kapı yanındaki tablet paneli; solda ayna ekranı (aynı `ayna.js`), sağda çıkarken alınacaklar, cihaz, takvim ve alışveriş kartları. “Çıkıyorum” açık kalanları, havayı ve bugünü kısaca söyler
- `docs/js/ayna.js`: ayna ekranı; `docs/js/face/`: ışık küresi (`being.js`), hayvan yüzleri (`head.js`), sahneler (`scenes.js`), çizim (`face.js`)
- `docs/js/face/props.js`: şemsiye, kalkan, kâğıt kalem gibi eşya sahneleri (hava önerileri ve takvim); `docs/js/advice.js`: hangi havada hangi öneri
- `docs/js/characters.js`: kimlikler ve “köpek ol”, “ciddi ol” gibi sözler
- `docs/js/chat.js`: sohbet ve tarif üretme; canlı sayfada köprü, claude.ai deneme sayfasında `window.claude` yanıtlar
- `docs/js/bridge.js`: köprüyle konuşma; `kopru/Kod.gs`: köprünün kendisi (Google Apps Script)
- `docs/js/voice.js`: Gemini'nin doğal sesi (köprünün `speak` işlemi); sınır dolunca cihazın sesi. Takvim ve çocuk modu her zaman cihazın sesiyle
- `docs/js/agenda.js`: takvim özeti, hazırlık önerileri, alışveriş listesi
- `docs/js/place.js`: cihazın konumu (yaklaşık 1 km'ye yuvarlanır) veya seçilen şehir
- `docs/js/play.js`: çocuk modunun bilmece, fıkra, masal ve sayı oyunu
- `docs/js/ambience.js`: hava animasyonlarının sesleri (dosya yok, Web Audio ile üretilir)
- `docs/js/shared.js`: telefon ekranı ile aynanın ortak parçaları
- `docs/js/cities.js`: 81 il ve koordinatları

```bash
npm test
npm start   # http://localhost:8000
```
