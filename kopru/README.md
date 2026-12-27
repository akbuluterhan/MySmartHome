# Minçu köprüsü

Kendi Google hesabında çalışan küçük ve ücretsiz bir ara sunucu. Takvimini okur, alışveriş listesini
ekranlar arasında paylaşır, soruları Gemini'ye iletir. Gemini anahtarı sayfaya ve bu depoya girmez.

Kurulum bilgisayarda yaklaşık 10-15 dakika sürer.

## 1. Gemini anahtarı

1. [Google AI Studio](https://aistudio.google.com/apikey) sayfasını aç, **API anahtarı oluştur** de ve anahtarı kopyala.
2. Projeye faturalandırma ekleme. Eklenmediği sürece ücretsiz katmanda kalır; sınır dolunca Minçu bir süre yanıt vermez.

## 2. Köprü

1. [script.google.com](https://script.google.com) adresinde **Yeni proje** aç. Takvimin hangi hesaptaysa o hesapla gir.
2. `Kod.gs` dosyasındaki her şeyi sil, buradaki [Kod.gs](Kod.gs) içeriğini yapıştır.
3. Soldaki **Proje Ayarları**'nda (dişli) **"appsscript.json" manifest dosyasını düzenleyicide göster** kutusunu işaretle.
4. Düzenleyiciye dön, `appsscript.json` dosyasının içeriğini buradaki [appsscript.json](appsscript.json) ile değiştir ve kaydet.
   Bu dosya izni daraltır: köprü takvimi okuyabilir, değiştiremez.
5. **Proje Ayarları → Komut dosyası özellikleri** bölümünde özellik ekle: ad `GEMINI_KEY`, değer 1. adımdaki anahtar.
6. Düzenleyicide üstten `kur` işlevini seçip **Çalıştır** de ve izinleri onayla.
   Google "bu uygulama doğrulanmadı" der; uygulama sana ait olduğu için **Gelişmiş → projeye git** ile devam edebilirsin.
7. Alttaki günlükte **Parola** satırını bul. Bunu kimseyle paylaşma.

## 3. Yayınla

1. **Dağıt → Yeni dağıtım**, tür olarak **Web uygulaması** seç.
2. **Şu kullanıcı olarak yürüt: Ben**, **Erişimi olanlar: Herkes** seç ve dağıt.
   "Herkes" gerekli, çünkü ekranlar Google'a giriş yapmaz. Parolayı bilmeyen hiçbir şey göremez.
3. `/exec` ile biten **web uygulaması URL'sini** kopyala.

## 4. Ekranları bağla

Her ekranda bir kez: Minçu'nun telefon ekranında saatin altındaki **"Papatya"** düğmesi → **Google bağlantısı** → adres ve parola → **Bağlan**.

## Sonradan

- **Ses:** Minçu'nun sözlerini Gemini seslendirir. Ücretsiz günlük sınır küçüktür; dolunca cihazın kendi sesi konuşur. Başka ses için `SES` özelliğini ekle, örneğin `Kore`, `Puck` veya `Charon`.
- **Kodu değiştirirsen:** Dağıt → Dağıtımları yönet → düzenle → sürüm: **Yeni sürüm**. Adres aynı kalır.
- **Parola sızarsa:** Komut dosyası özelliklerinden `PAROLA`yı sil, `kur`u yeniden çalıştır, ekranları yeniden bağla.
- **Başka model:** `GEMINI_MODEL` özelliğini ekle. Yoksa Google'ın güncel Flash modeli kullanılır.

## Gizlilik

- Ücretsiz katmanda Google, soruları ve yanıtları ürünlerini geliştirmek için kullanabilir ve insanlar okuyabilir. Kişisel bilgi sorma.
- Takvim Gemini'ye gönderilmez. Hazırlık önerileri ekranda, basit kurallarla üretilir; takvim cihazın kendi sesiyle okunur.
- Seslendirilen yanıtlar da Gemini'ye gider.
- Google, Gemini API için 18 yaş şartı koyar. Bu yüzden çocuk modu (hayvanlar) Gemini'yi hiç çağırmaz.
