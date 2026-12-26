// Sonido del motor: el arranque, igual para todos los autos, y después el MP3 del campeonato en bucle.
// El arranque es backend/taller3d/arranque.mp3; si ese archivo no está, suena un burro generado acá.
import { openFile } from './boveda';

const CRANK = 1.25; // segundos que gira el burro generado, como mínimo
const OVERLAP = 0.3; // cuánto se pisan el final del arranque y el motor

function startCrank(context, output) {
  const now = context.currentTime;
  const level = context.createGain();
  level.gain.setValueAtTime(0, now);
  level.gain.linearRampToValueAtTime(0.5, now + 0.05);
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 1300;
  filter.connect(level).connect(output);
  // Cada compresión frena al burro: el volumen y el tono suben y bajan unas nueve veces por segundo.
  const pulse = context.createOscillator();
  pulse.type = 'sine';
  pulse.frequency.setValueAtTime(5.5, now);
  pulse.frequency.linearRampToValueAtTime(9.5, now + 0.5);
  const beat = context.createGain();
  beat.gain.value = 0.6;
  const beatDepth = context.createGain();
  beatDepth.gain.value = 0.4;
  pulse.connect(beatDepth).connect(beat.gain);
  beat.connect(filter);
  const sources = [pulse];
  [['sawtooth', 92, 0.34], ['square', 187, 0.1], ['triangle', 610, 0.16]].forEach(([type, frequency, volume]) => {
    const tone = context.createOscillator();
    tone.type = type;
    tone.frequency.setValueAtTime(frequency * 0.6, now);
    tone.frequency.exponentialRampToValueAtTime(frequency, now + 0.3);
    const bend = context.createGain();
    bend.gain.value = frequency * 0.07;
    pulse.connect(bend).connect(tone.frequency);
    const gain = context.createGain();
    gain.gain.value = volume;
    tone.connect(gain).connect(beat);
    sources.push(tone);
  });
  const noise = context.createBufferSource();
  noise.buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const samples = noise.buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;
  noise.loop = true;
  const hiss = context.createGain();
  hiss.gain.value = 0.16;
  noise.connect(hiss).connect(beat);
  sources.push(noise);
  sources.forEach(source => source.start());
  return () => {
    const end = context.currentTime;
    level.gain.setTargetAtTime(0, end, 0.05);
    sources.forEach(source => source.stop(end + 0.35));
  };
}

// Deja el sonido listo para repetirse sin corte: el final se va apagando mientras vuelve a entrar el principio.
const BLEND = 1.5; // segundos que dura la mezcla, como mucho
export function seamless(context, buffer) {
  const { sampleRate, numberOfChannels } = buffer;
  const channels = Array.from({ length: numberOfChannels }, (_, index) => buffer.getChannelData(index));
  const [main] = channels;
  // Los MP3 traen un silencio cortito en las puntas.
  let peak = 0;
  for (let i = 0; i < main.length; i += 1) peak = Math.max(peak, Math.abs(main[i]));
  const [first, last] = [main.findIndex(value => Math.abs(value) > peak * 0.03), main.findLastIndex(value => Math.abs(value) > peak * 0.03) + 1];
  const blend = Math.floor(Math.min(BLEND * sampleRate, (last - first) * 0.3));
  if (peak === 0 || blend < sampleRate * 0.05) return buffer;
  // El motor es un ruido que se repite: se corre el final hasta que sus golpes caigan junto con los del principio.
  const STEP = 8;
  const likeness = from => {
    let [both, tail, head] = [0, 0, 0];
    for (let i = 0; i < blend; i += STEP) { const [x, y] = [main[from + i], main[first + i]]; both += x * y; tail += x * x; head += y * y; }
    return both / (Math.sqrt(tail * head) || 1);
  };
  let [from, match] = [last - blend, -1];
  const search = (low, high, step) => { for (let at = low; at <= high; at += step) { const value = likeness(at); if (value > match) { match = value; from = at; } } };
  search(Math.max(first + blend, last - blend - Math.floor(sampleRate * 0.25)), last - blend, 12);
  search(Math.max(first + blend, from - 11), Math.min(last - blend, from + 11), 1);
  // Queda: del final de la mezcla hasta el final, y ahí el final mezclado con el principio.
  const body = from - first - blend;
  const result = context.createBuffer(numberOfChannels, body + blend, sampleRate);
  channels.forEach((samples, index) => {
    const out = result.getChannelData(index);
    out.set(samples.subarray(first + blend, from));
    for (let i = 0; i < blend; i += 1) {
      const t = ((i + 0.5) / blend) * (Math.PI / 2);
      const [fall, rise] = [Math.cos(t), Math.sin(t)];
      // Dos sonidos parecidos juntos suenan más fuerte: se compensa para que el volumen no salte.
      out[body + i] = (samples[from + i] * fall + samples[first + i] * rise) / Math.sqrt(1 + 2 * fall * rise * Math.max(0, match));
    }
  });
  return result;
}

// Arranca. file: el MP3 en el servidor. onRunning avisa cuando el motor prende y onFail si no se pudo abrir el sonido.
export function startEngine({ file, onRunning, onFail }) {
  const context = new AudioContext();
  const output = context.createGain();
  output.connect(context.destination);
  let stopped = false;
  // Suena el arranque y resuelve cuando tiene que entrar el motor, con la forma de cortarlo.
  const crank = async () => {
    const buffer = await openFile('arranque').then(data => context.decodeAudioData(data)).catch(() => null);
    if (stopped) return () => {};
    if (!buffer) {
      const end = startCrank(context, output);
      await new Promise(resolve => { setTimeout(resolve, CRANK * 1000); });
      return end;
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(output);
    source.start();
    await new Promise(resolve => { setTimeout(resolve, Math.max(0, buffer.duration - OVERLAP) * 1000); });
    return () => {};
  };
  let engine = null;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    const now = context.currentTime;
    output.gain.cancelScheduledValues(now);
    output.gain.setTargetAtTime(0, now, 0.09);
    engine?.playbackRate.setTargetAtTime(0.5, now, 0.15);
    setTimeout(() => context.close(), 500);
  };
  Promise.all([openFile(file).then(data => context.decodeAudioData(data)).then(buffer => seamless(context, buffer)), crank()]).then(([buffer, stopCrank]) => {
    if (stopped) return;
    engine = context.createBufferSource();
    engine.buffer = buffer;
    engine.loop = true;
    const rise = context.createGain();
    rise.gain.setValueAtTime(0, context.currentTime);
    rise.gain.linearRampToValueAtTime(1, context.currentTime + OVERLAP);
    engine.connect(rise).connect(output);
    engine.start();
    stopCrank();
    onRunning();
  }).catch(error => { if (stopped) return; console.error('Sonido del motor:', error); stop(); onFail(); });
  // revs: de 0 (regulando) a 1 (a fondo). El MP3 es uno solo: para que suene acelerado se lo pasa más rápido, hasta el doble.
  return { stop, setRevs: revs => engine?.playbackRate.setTargetAtTime(1 + revs, context.currentTime, revs ? 0.08 : 0.35) };
}
