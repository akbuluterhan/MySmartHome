// Open-Meteo: API anahtarı istemez.
const CODES = [
  [[0], 'Açık', '☀️', 'clear'],
  [[1], 'Az bulutlu', '🌤️', 'partly'],
  [[2], 'Parçalı bulutlu', '⛅', 'partly'],
  [[3], 'Kapalı', '☁️', 'cloud'],
  [[45, 48], 'Sisli', '🌫️', 'fog'],
  [[51, 53, 55, 56, 57], 'Çiseleme', '🌦️', 'rain'],
  [[61, 63, 65, 66, 67], 'Yağmurlu', '🌧️', 'rain'],
  [[71, 73, 75, 77], 'Karlı', '🌨️', 'snow'],
  [[80, 81, 82], 'Sağanak', '🌧️', 'rain'],
  [[85, 86], 'Kar sağanağı', '🌨️', 'snow'],
  [[95, 96, 99], 'Fırtınalı', '⛈️', 'storm'],
];

export function describe(code) {
  const hit = CODES.find(([codes]) => codes.includes(code));
  return hit ? { text: hit[1], icon: hit[2], kind: hit[3] } : { text: 'Bilinmiyor', icon: '🌡️', kind: 'cloud' };
}

export function parseForecast(json) {
  const { current, daily } = json;
  return {
    temp: Math.round(current.temperature_2m),
    feels: Math.round(current.apparent_temperature),
    wind: Math.round(current.wind_speed_10m),
    humidity: Math.round(current.relative_humidity_2m),
    night: current.is_day === 0,
    ...describe(current.weather_code),
    days: daily.time.map((date, i) => ({
      date,
      max: Math.round(daily.temperature_2m_max[i]),
      min: Math.round(daily.temperature_2m_min[i]),
      rain: daily.precipitation_probability_max[i],
      ...describe(daily.weather_code[i]),
    })),
  };
}

export async function fetchWeather(city) {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude: city.lat,
    longitude: city.lon,
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    timezone: 'Europe/Istanbul',
    forecast_days: '5',
  });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`Hava servisi ${res.status} döndü`);
    return parseForecast(await res.json());
  } finally {
    clearTimeout(timer);
  }
}
