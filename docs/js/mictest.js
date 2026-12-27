// Mikrofona gerçekten ses gelip gelmediğini ölçer. Kayıt yapılmaz, ses hiçbir yere gönderilmez.
const LISTEN_MS = 4000;
const HEARD = 0.02; // Konuşma bunun çok üstünde, sessiz oda altında kalır.

// Dokunuştan çağrılmalı. 'heard' | 'silent' | 'denied' | 'busy'
export async function measureMic(onLevel = () => {}) {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context || !navigator.mediaDevices?.getUserMedia) return 'busy';
  const ctx = new Context(); // iPhone dokunuş bitmeden ister.
  let stream;
  try {
    ctx.resume().catch(() => {});
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    await ctx.resume();
    const meter = ctx.createAnalyser();
    meter.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(meter);
    const wave = new Uint8Array(meter.fftSize);
    let loudest = 0;
    const end = Date.now() + LISTEN_MS;
    while (Date.now() < end) {
      await new Promise((done) => { setTimeout(done, 80); });
      meter.getByteTimeDomainData(wave);
      const level = Math.sqrt(wave.reduce((sum, x) => sum + ((x - 128) / 128) ** 2, 0) / wave.length);
      loudest = Math.max(loudest, level);
      onLevel(Math.min(1, level * 8));
    }
    return loudest > HEARD ? 'heard' : 'silent';
  } catch (e) {
    return e?.name === 'NotAllowedError' ? 'denied' : 'busy';
  } finally {
    stream?.getTracks().forEach((track) => track.stop());
    ctx.close().catch(() => {});
  }
}
