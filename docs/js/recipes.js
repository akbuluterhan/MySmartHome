// Hazır tarifler. İleride Claude API'nin üreteceği tarifler de aynı biçimde gelmeli.
// keys: normalize() edilmiş adlar.
export const RECIPES = [
  {
    id: 'menemen', name: 'Menemen', keys: ['menemen'], minutes: 20, serves: 2,
    ingredients: ['3 yumurta', '3 orta boy domates', '3 yeşil sivri biber', '2 yemek kaşığı sıvı yağ', 'Tuz, karabiber, pul biber'],
    steps: [
      'Biberleri ince doğra. Domateslerin kabuğunu soyup küçük küp kes.',
      'Yağı tavada ısıt, biberleri orta ateşte 3-4 dakika kavur.',
      'Domatesleri ekle, suyunu biraz çekene kadar 8-10 dakika pişir.',
      'Tuz ve baharatları ekle, yumurtaları kır ve hafifçe karıştır.',
      'Yumurtalar pişince ocaktan al, sıcak servis et.',
    ],
  },
  {
    id: 'mercimek', name: 'Mercimek çorbası', keys: ['mercimek corbasi', 'mercimek'], minutes: 40, serves: 4,
    ingredients: ['1,5 su bardağı kırmızı mercimek', '1 soğan', '1 havuç', '1 küçük patates', '1 yemek kaşığı salça', '2 yemek kaşığı sıvı yağ', '7 su bardağı sıcak su', 'Tuz, kimyon', 'Üzeri için tereyağı ve pul biber'],
    steps: [
      'Mercimeği yıkayıp süz. Soğan, havuç ve patatesi doğra.',
      'Soğanı yağda 3-4 dakika kavur, salçayı ekleyip 1 dakika çevir.',
      'Havuç, patates, mercimek ve sıcak suyu ekle.',
      'Kapağı aralık, kısık ateşte sebzeler yumuşayana kadar 25-30 dakika pişir.',
      'Blenderdan geçir, tuz ve kimyonu ekle. Koyuysa sıcak su kat.',
      'Tereyağında pul biberi kızdır, üzerine gezdir.',
    ],
  },
  {
    id: 'pilav', name: 'Pirinç pilavı', keys: ['pirinc pilavi', 'pilav', 'pilavi'], minutes: 45, serves: 4,
    ingredients: ['2 su bardağı baldo pirinç', '3 su bardağı sıcak su', '2 yemek kaşığı tereyağı', '1 yemek kaşığı sıvı yağ', '1 tatlı kaşığı tuz'],
    steps: [
      'Pirinci ılık tuzlu suda 20 dakika beklet, suyu berrak akana kadar yıka ve süz.',
      'Yağları tencerede erit, pirinci 3-4 dakika kavur.',
      'Sıcak su ve tuzu ekle, bir kez karıştır.',
      'Kaynayınca kapağını kapat, en kısık ateşte suyunu çekene kadar 12-15 dakika pişir.',
      'Kapağın altına kâğıt havlu koy, 15 dakika demlendir.',
    ],
  },
  {
    id: 'karniyarik', name: 'Karnıyarık', keys: ['karniyarik', 'karni yarik'], minutes: 75, serves: 4,
    ingredients: ['4 patlıcan', '250 g kıyma', '1 soğan', '2 diş sarımsak', '2 domates', '2 yeşil biber', '1 yemek kaşığı salça', '1 su bardağı sıcak su', 'Kızartmak için sıvı yağ', 'Tuz, karabiber'],
    steps: [
      'Patlıcanları alacalı soy, tuzlu suda 20 dakika beklet, iyice kurula.',
      'Patlıcanları yağda her tarafı yumuşayana kadar kızart, fazla yağını al.',
      'Soğan ve kıymayı kavur. Sarımsak, bir domates, tuz ve karabiberi ekleyip 5 dakika pişir.',
      'Patlıcanların ortasını yar, harcı doldur, üzerine domates ve biber koy.',
      'Salçayı sıcak suyla açıp tepsiye dök.',
      'Önceden ısıtılmış 190 °C fırında 25-30 dakika pişir.',
    ],
  },
  {
    id: 'kisir', name: 'Kısır', keys: ['kisir'], minutes: 30, serves: 4,
    ingredients: ['2 su bardağı ince bulgur', '1,5 su bardağı kaynar su', '1 yemek kaşığı domates salçası', '1 yemek kaşığı biber salçası', '5 dal taze soğan', '1 demet maydanoz', '1 limonun suyu', '3 yemek kaşığı nar ekşisi', '5 yemek kaşığı zeytinyağı', 'Tuz, pul biber, nane'],
    steps: [
      'Bulgurun üzerine kaynar suyu dök, kapağını kapatıp 15 dakika beklet.',
      'Salçaları zeytinyağında 1-2 dakika kavur, bulgura ekle ve iyice yoğur.',
      'Limon suyu, nar ekşisi, tuz ve baharatları ekle.',
      'Soğan ve maydanozu ince kıyıp karıştır.',
      'Dolapta 20 dakika dinlendirip servis et.',
    ],
  },
  {
    id: 'sutlac', name: 'Sütlaç', keys: ['sutlac', 'sutlaci'], minutes: 50, serves: 6,
    ingredients: ['1 litre süt', 'Yarım su bardağı pirinç', '1,5 su bardağı su', '1 su bardağı şeker', '2 yemek kaşığı pirinç nişastası', '1 paket vanilin', 'Üzeri için tarçın'],
    steps: [
      'Pirinci yıkayıp suyla birlikte yumuşayana kadar haşla.',
      'Sütün yarım bardağını ayır, kalanını pirince ekleyip kaynat.',
      'Şekeri ekle, kısık ateşte 10 dakika karıştırarak pişir.',
      'Nişastayı ayırdığın soğuk sütle aç, karıştırarak tencereye ekle.',
      'Koyulaşınca vanilini kat, kâselere paylaştır.',
      'Soğuyunca dolapta dinlendir, tarçınla servis et.',
    ],
  },
];
