import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowPathIcon, FolderOpenIcon, SpeakerWaveIcon, SpeakerXMarkIcon, VideoCameraIcon } from '@heroicons/react/24/outline';
import { pickCar } from './cargar';
import { loadWheel, saveWheel } from './controles';
import { CAMERAS, createDrive } from './escena';
import { measure } from './medidas';
import { createSound } from './sonido';
import Volante from './Volante';
import { PRIMARY, SECONDARY } from '../workshop3d/ui';

// Autos ya leídos. Los archivos no se publican en GitHub: son datos de los mods.
const EXAMPLES = Object.entries(import.meta.glob('./ejemplos/*.json', { eager: true, import: 'default' })).map(([path, car]) => ({ id: path.match(/([^/]+)\.json$/)[1], car })).reverse();
// Circuitos medidos de Assetto Corsa. Tampoco se publican; si no hay ninguno queda el de prueba.
const TRACKS = [
  ...Object.entries(import.meta.glob('./pistas/*.json')).map(([path, read]) => ({ id: path.match(/([^/]+)\.json$/)[1], name: { laplata: 'La Plata' }[path.match(/([^/]+)\.json$/)[1]] || path.match(/([^/]+)\.json$/)[1], read })),
  { id: 'prueba', name: 'Circuito de prueba', read: null },
];
const clock = seconds => `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(3).padStart(6, '0')}`;
const decimal = (value, digits) => value.toLocaleString('es-AR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const TRACTION = { FWD: 'Delantera', RWD: 'Trasera', AWD: 'Integral' };
const tendency = balance => (balance > 0.45 ? 'Se va de trompa' : balance > 0.15 ? 'Un poco de trompa' : balance > -0.15 ? 'Pareja' : 'Se va de cola');
const reaction = angle => (angle < 7 ? 'Se mantiene' : angle < 20 ? 'Se mueve de atrás' : 'Se cruza');
const ROWS = [
  ['Tracción', ({ car }) => TRACTION[car.traction]],
  ['Peso con nafta', ({ car }) => `${Math.round(car.mass)} kg`],
  ['De 0 a 100 km/h', ({ result }) => (result.hundred ? `${decimal(result.hundred, 1)} s` : 'No llega')],
  ['Velocidad máxima', ({ result }) => `${Math.round(result.top)} km/h`],
  ['Frenada desde 100 km/h', ({ result }) => `${Math.round(result.stop)} m`],
  ['Agarre en curva', ({ result }) => `${decimal(result.grip, 2)} G`],
  ['Al límite, a 80 km/h', ({ result }) => tendency(result.balance)],
  ['Si soltás el acelerador en la curva', ({ result }) => reaction(result.lift)],
  ['Si acelerás a fondo en la curva', ({ result }) => reaction(result.power)],
];
const KEYS = [['↑ ↓', 'acelerar y frenar'], ['← →', 'doblar'], ['E Q', 'subir y bajar cambios'], ['Espacio', 'freno de mano'], ['C', 'cámara'], ['R', 'volver a la pista']];

export default function Manejo() {
  const container = useRef(null);
  const drive = useRef(null);
  const sound = useRef(null);
  const hud = useRef({});
  const [cars, setCars] = useState(() => EXAMPLES.map(entry => ({ ...entry, result: measure(entry.car) })));
  const [current, setCurrent] = useState(EXAMPLES[0]?.id || null);
  const [track, setTrack] = useState(TRACKS[0].id);
  const [laps, setLaps] = useState([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [camera, setCamera] = useState(0);
  const [audible, setAudible] = useState(false);
  const [automatic, setAutomatic] = useState(true);
  const [help, setHelp] = useState(true);
  const [wheel, setWheel] = useState(loadWheel);
  const [configuring, setConfiguring] = useState(false);
  const active = cars.find(entry => entry.id === current);

  const paint = useCallback(({ state, wheels, car, values, lap }) => {
    const { speed, gear, rev, throttle, brake, steer, time, front, rear } = hud.current;
    if (!speed) return;
    speed.textContent = Math.round(Math.hypot(state.vx, state.vz) * 3.6);
    gear.textContent = state.gear < 0 ? 'R' : state.shift > 0 ? state.next < 0 ? 'R' : state.next : state.gear || 'N';
    const revs = Math.min(1, state.rpm / car.engine.limiter);
    rev.style.transform = `scaleX(${revs})`;
    rev.style.backgroundColor = revs > 0.95 ? '#ff5a4f' : revs > 0.85 ? '#ffd166' : '#f0abfc';
    throttle.style.transform = `scaleY(${values.throttle})`;
    brake.style.transform = `scaleY(${values.brake})`;
    steer.style.transform = `rotate(${-values.steer * car.wheelTurn}deg)`;
    time.textContent = lap.running ? `${clock(lap.time)}${lap.out ? ' · fuera de pista' : ''}` : 'Arranca al cruzar la línea';
    [[front, 0], [rear, 2]].forEach(([mark, first]) => {
      const slide = Math.max(wheels[first].sliding, wheels[first + 1].sliding);
      mark.style.transform = `scaleX(${Math.min(1, slide / 1.6)})`;
      mark.style.backgroundColor = slide > 1.15 ? '#ff5a4f' : slide > 0.8 ? '#ffd166' : '#86efac';
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    createDrive(container.current, {
      onFrame: paint,
      onLap: lap => setLaps(before => [...before, { ...lap, car: drive.current.carId, track: drive.current.trackId }]),
      onCamera: setCamera,
      cancelled: () => cancelled,
    }).then(created => {
      if (!created) return;
      drive.current = created;
      window.__manejo = created;
      setReady(true);
    }).catch(problem => { console.error(problem); if (!cancelled) setError('No se pudo abrir la pista. Actualizá la página para probar de nuevo.'); });
    return () => { cancelled = true; drive.current?.dispose(); drive.current = null; sound.current?.dispose(); sound.current = null; };
  }, [paint]);

  useEffect(() => {
    if (!ready || !active) return;
    drive.current.carId = active.id;
    drive.current.setCar(active.car);
  }, [ready, active]);
  useEffect(() => {
    if (!ready) return undefined;
    let cancelled = false;
    const { read } = TRACKS.find(({ id }) => id === track);
    Promise.resolve(read?.()).then(file => {
      if (cancelled || !drive.current) return;
      drive.current.trackId = track;
      drive.current.setTrack(file?.default || null);
    }).catch(problem => { console.error(problem); if (!cancelled) setError('No se pudo abrir ese circuito. Elegí otro o actualizá la página.'); });
    return () => { cancelled = true; };
  }, [ready, track]);
  useEffect(() => { if (ready) drive.current.setOptions({ automatic, help, wheel }); }, [ready, automatic, help, wheel]);
  useEffect(() => { if (ready) drive.current.setPaused(configuring); }, [ready, configuring]);

  const load = async () => {
    setError('');
    try {
      const loaded = await pickCar();
      if (!loaded) return;
      setCars(before => [...before.filter(entry => entry.id !== loaded.id), { ...loaded, result: measure(loaded.car) }]);
      setCurrent(loaded.id);
    } catch (problem) { setError(problem.message); }
  };
  const toggleSound = () => {
    if (!sound.current) sound.current = createSound();
    if (audible) sound.current.pause(); else sound.current.resume();
    drive.current.setSound(audible ? null : sound.current);
    setAudible(!audible);
  };
  const nextCamera = () => { const next = (camera + 1) % CAMERAS.length; drive.current.setCamera(next); setCamera(next); };
  const part = name => element => { hud.current[name] = element; };
  const here = laps.filter(lap => lap.track === track);
  const own = here.filter(lap => lap.car === current);
  const best = own.filter(lap => !lap.out).reduce((fastest, lap) => Math.min(fastest, lap.time), Infinity);
  const last = own.at(-1);
  // Un clic deja el foco en el botón y las teclas de manejo no tienen que volver a activarlo.
  const release = event => { if (event.detail) event.target.closest('button, input')?.blur(); };

  return (
    <div className="pb-20" onClick={release}>
      <section className="relative h-[calc(100svh-var(--cadpo-header-height))] min-h-[460px] overflow-hidden bg-black" aria-label="Pista de prueba">
        <div ref={container} className="absolute inset-0" />
        {!ready && !error ? <p className="absolute inset-0 grid place-items-center text-lg text-gray-300" role="status">Preparando la pista…</p> : null}

        <div className="absolute left-4 top-4 bg-black/65 px-4 py-3 sm:left-6 sm:top-6">
          <h1 className="font-racing text-2xl font-bold leading-tight text-white">{active?.car.name || 'Prueba de manejo'}</h1>
          <p ref={part('time')} className="mt-1 text-lg tabular-nums text-fuchsia-200" />
          {last ? <p className="mt-1 text-sm tabular-nums text-gray-300">Última {clock(last.time)}{last.out ? ' (fuera de pista)' : ''}{Number.isFinite(best) ? ` · Mejor ${clock(best)}` : ''}</p> : null}
        </div>

        <div className="absolute right-4 top-4 flex gap-2 sm:right-6 sm:top-6">
          <button type="button" className={SECONDARY} disabled={!ready} onClick={nextCamera}><VideoCameraIcon className="h-5 w-5" aria-hidden="true" />{CAMERAS[camera]}</button>
          <button type="button" className={SECONDARY} disabled={!ready} aria-pressed={audible} onClick={toggleSound}>{audible ? <SpeakerWaveIcon className="h-5 w-5" aria-hidden="true" /> : <SpeakerXMarkIcon className="h-5 w-5" aria-hidden="true" />}Sonido</button>
          <button type="button" className={SECONDARY} disabled={!ready} onClick={() => drive.current.restart()}><ArrowPathIcon className="h-5 w-5" aria-hidden="true" />Reiniciar</button>
        </div>

        <div className="absolute bottom-4 left-4 flex items-end gap-4 bg-black/65 p-4 sm:bottom-6 sm:left-6" aria-hidden="true">
          <div ref={part('steer')} className="h-16 w-16 rounded-full border-4 border-white/80"><div className="mx-auto h-3 w-1.5 bg-fuchsia-300" /></div>
          <div className="flex h-16 gap-1.5">
            <div className="flex h-full w-3 items-end bg-white/15"><div ref={part('brake')} className="h-full w-full origin-bottom bg-red-400" /></div>
            <div className="flex h-full w-3 items-end bg-white/15"><div ref={part('throttle')} className="h-full w-full origin-bottom bg-green-300" /></div>
          </div>
          <div className="w-32 text-sm text-gray-200">
            <p>Gomas de adelante</p><div className="mb-2 mt-1 h-1.5 bg-white/15"><div ref={part('front')} className="h-full origin-left" /></div>
            <p>Gomas de atrás</p><div className="mt-1 h-1.5 bg-white/15"><div ref={part('rear')} className="h-full origin-left" /></div>
          </div>
        </div>

        <div className="absolute bottom-4 right-4 w-60 bg-black/65 p-4 sm:bottom-6 sm:right-6">
          <div className="flex items-end justify-between">
            <p className="font-racing text-6xl font-bold leading-none tabular-nums text-white"><span ref={part('speed')}>0</span><span className="ml-1 text-base font-normal text-gray-300">km/h</span></p>
            <p ref={part('gear')} className="font-racing text-5xl font-bold leading-none text-fuchsia-200">1</p>
          </div>
          <div className="mt-3 h-2.5 bg-white/15"><div ref={part('rev')} className="h-full origin-left" /></div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {error ? <p role="alert" className="mt-6 border border-red-400/60 bg-red-950/40 p-4 text-base text-red-100">{error}</p> : null}
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 text-base text-gray-300">
          {KEYS.map(([key, use]) => <span key={key}><kbd className="mr-2 border border-white/30 bg-white/10 px-2 py-0.5 font-sans text-sm text-white">{key}</kbd>{use}</span>)}
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <label className="flex min-h-11 items-center gap-3 text-base text-gray-200">Circuito
            <select value={track} onChange={event => { setTrack(event.target.value); event.target.blur(); }} className="min-h-11 border border-white/25 bg-black px-3 text-white">
              {TRACKS.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <button type="button" className={PRIMARY} onClick={load}><FolderOpenIcon className="h-5 w-5" aria-hidden="true" />Cargar un mod</button>
          <button type="button" className={SECONDARY} onClick={() => setConfiguring(true)}>{wheel ? 'Volver a configurar el volante' : 'Configurar volante'}</button>
          {wheel ? <button type="button" className={SECONDARY} onClick={() => { saveWheel(null); setWheel(null); }}>Quitar volante</button> : null}
          <label className="flex min-h-11 items-center gap-2 text-base text-gray-200"><input type="checkbox" className="h-5 w-5 accent-fuchsia-300" checked={automatic} onChange={event => setAutomatic(event.target.checked)} />Caja automática</label>
          <label className="flex min-h-11 items-center gap-2 text-base text-gray-200"><input type="checkbox" className="h-5 w-5 accent-fuchsia-300" checked={help} onChange={event => setHelp(event.target.checked)} />Ayuda para manejar con teclado</label>
        </div>
        <p className="mt-3 max-w-[75ch] text-base leading-relaxed text-gray-400">Para cargar un mod, elegí la carpeta del auto (la que está en content/cars). Se lee en tu computadora y no se sube a ningún lado. El dibujo es siempre el del Palio: lo que cambia es cómo anda.</p>
        {configuring ? <div className="mt-6"><Volante onDone={setup => { setWheel(setup); setConfiguring(false); }} onCancel={() => setConfiguring(false)} /></div> : null}

        <h2 className="mt-12 font-anton text-4xl font-normal uppercase leading-none text-white">Comparación</h2>
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-left text-base">
            <thead>
              <tr>
                <td className="border-b border-white/20 py-3" />
                {cars.map(entry => (
                  <th key={entry.id} scope="col" className="border-b border-white/20 px-4 py-3 align-bottom">
                    <span className="block font-racing text-lg font-bold text-white">{entry.car.name}</span>
                    <button type="button" className={`${entry.id === current ? PRIMARY : SECONDARY} mt-2`} aria-pressed={entry.id === current} onClick={() => { setCurrent(entry.id); window.scrollTo({ top: 0 }); }}>{entry.id === current ? 'En pista' : 'Manejar'}</button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map(([label, value]) => (
                <tr key={label}>
                  <th scope="row" className="border-b border-white/10 py-3 pr-4 font-normal text-gray-300">{label}</th>
                  {cars.map(entry => <td key={entry.id} className="border-b border-white/10 px-4 py-3 tabular-nums text-white">{value(entry)}</td>)}
                </tr>
              ))}
              <tr>
                <th scope="row" className="py-3 pr-4 font-normal text-gray-300">Tu mejor vuelta en {TRACKS.find(({ id }) => id === track).name}</th>
                {cars.map(entry => { const time = here.filter(lap => lap.car === entry.id && !lap.out).reduce((fastest, lap) => Math.min(fastest, lap.time), Infinity); return <td key={entry.id} className="px-4 py-3 tabular-nums text-fuchsia-200">{Number.isFinite(time) ? clock(time) : 'Sin vuelta'}</td>; })}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
