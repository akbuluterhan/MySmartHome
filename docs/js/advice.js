// Havaya göre öneri: hangi eşya gösterilecek, ne denecek. En önemli iki öneri döner.
export function weatherAdvice(w, day = 0) {
  const d = w.days[day];
  const now = day === 0;
  const kind = now ? w.kind : d.kind;
  const { rain = 0, uv = 0, wind = 0 } = (now ? w.ahead : d) || {};
  const cold = now ? w.feels <= 4 : d.max <= 6;
  const hot = now ? w.feels >= 32 : d.max >= 33;
  const list = [];
  // carry: çıkarken yanına alınacak şey (kapıdaki panelde işaretlenir)
  const add = (scene, over, text, carry = '') => list.push({ scene, over, text, carry });
  if (kind === 'storm') add('house', 'storm', 'Fırtına var, mümkünse evde kal ve pencereleri kapat.');
  else if (kind === 'snow') add('snowman', 'snow', 'Bere, atkı ve eldivenini almayı unutma.', 'Bere, atkı, eldiven');
  else if (kind === 'rain') add('umbrella', 'rain', 'Yanına şemsiye alsan iyi olur.', 'Şemsiye');
  else if (rain >= 50) add('umbrella', 'rain', `${now ? 'Bugün' : 'Yarın'} yağmur yağabilir, yanına şemsiye alsan iyi olur.`, 'Şemsiye');
  if (uv >= 6) add('shield', 'clear', 'Güneş çok yakıcı. 50 faktör güneş kremi sürmeyi unutma.', 'Güneş kremi');
  if (hot) add('glass', 'clear', 'Hava çok sıcak, bol bol su iç.', 'Su');
  if (cold && kind !== 'snow') add('snowman', now && w.night && kind === 'clear' ? 'night' : kind, 'Hava soğuk, bere ve atkını almayı unutma.', 'Bere, atkı');
  if (wind >= 45 && kind !== 'storm') add('flower', 'cloud', 'Rüzgâr kuvvetli, balkondaki saksıları içeri alsan iyi olur.');
  if (kind === 'fog') add('fogcar', 'fog', 'Sis var. Yola çıkarsan yavaş sür, sis farlarını aç.');
  return list.slice(0, 2);
}
