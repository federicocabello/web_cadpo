// Motor y gomas con sonido generado: sirve para saber cuándo pasar el cambio y cuándo se pasa el límite.
export function createSound() {
  const context = new AudioContext();
  const master = context.createGain();
  master.gain.value = 0.22;
  master.connect(context.destination);
  const tone = context.createBiquadFilter();
  tone.type = 'lowpass';
  const engine = context.createGain();
  engine.gain.value = 0;
  tone.connect(engine).connect(master);
  const voices = [[1, 'sawtooth', 0.5], [0.5, 'square', 0.35], [2.01, 'sawtooth', 0.16]].map(([ratio, type, volume]) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    gain.gain.value = volume;
    oscillator.connect(gain).connect(tone);
    oscillator.start();
    return { oscillator, ratio };
  });
  const noise = context.createBufferSource();
  noise.buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
  noise.buffer.getChannelData(0).forEach((_, index, data) => { data[index] = Math.random() * 2 - 1; });
  noise.loop = true;
  const band = Object.assign(context.createBiquadFilter(), { type: 'bandpass' });
  band.frequency.value = 1150;
  band.Q.value = 7;
  const squeal = context.createGain();
  squeal.gain.value = 0;
  noise.connect(band).connect(squeal).connect(master);
  noise.start();
  return {
    update({ rpm, throttle, slide, speed }) {
      const now = context.currentTime;
      voices.forEach(({ oscillator, ratio }) => oscillator.frequency.setTargetAtTime((rpm / 30) * ratio, now, 0.02));
      tone.frequency.setTargetAtTime(400 + rpm * 0.18 + throttle * 1400, now, 0.04);
      engine.gain.setTargetAtTime(0.3 + throttle * 0.5, now, 0.05);
      squeal.gain.setTargetAtTime(speed > 4 ? Math.min(1.6, Math.max(0, slide - 0.85) * 2) : 0, now, 0.05);
    },
    pause: () => context.suspend().catch(() => {}),
    resume: () => context.resume().catch(() => {}), // falla si se sale de la página antes de que arranque
    dispose: () => context.close(),
  };
}
