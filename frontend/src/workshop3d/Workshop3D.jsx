import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftIcon, ChevronRightIcon, LockClosedIcon } from '@heroicons/react/24/outline';
import { AeroPanel, BarPanel, BiasPanel, CamberPanel, CasterPanel, DamperPanel, DiffPanel, EnginePanel, FinalPanel, GearPanel, HeightPanel, PressurePanel, SpringPanel, ToePanel, TyrePanel } from './panels';
import { carResult } from './auto';
import { gameValues, realSliders, workshopValues } from './juego';
import RealSliders from './RealSliders';
import { createWorkshop } from './scene';
import SectionIcon from './SectionIcon';
import { startEngine } from './sonido';
import { tell } from './textos';
import { LOCKED, LOCKED_ON, PRIMARY, SECONDARY } from './ui';
import { setupSections } from '../data/setupSections';

// Cada ajuste del taller. topic: el tema de la guía escrita donde se explica.
const POINTS = [
  { id: 'comba', label: 'Comba', topic: 'comba' },
  { id: 'convergencia', label: 'Convergencia', topic: 'convergencia', Panel: ToePanel },
  { id: 'avance', label: 'Avance', topic: 'avance', Panel: CasterPanel },
  { id: 'gomas', label: 'Presión de gomas', topic: 'presion-de-gomas', Panel: TyrePanel },
  { id: 'altura', label: 'Altura', topic: 'altura', Panel: HeightPanel },
  { id: 'resortes', label: 'Resortes', topic: 'resortes', Panel: SpringPanel },
  { id: 'barras', label: 'Barras estabilizadoras', short: 'Barras', topic: 'barras-estabilizadoras', Panel: BarPanel },
  { id: 'amortiguadores', label: 'Amortiguadores', topic: 'amortiguadores', Panel: DamperPanel },
  { id: 'distribucion', label: 'Distribución de freno', short: 'Distribución', topic: 'distribucion-de-freno' },
  { id: 'presion', label: 'Presión de freno', short: 'Presión', topic: 'presion-de-freno' },
  { id: 'diferencial', label: 'Diferencial', topic: 'diferencial', Panel: DiffPanel },
  { id: 'final', label: 'Relación del diferencial', short: 'Relación final', topic: 'relacion-diferencial', Panel: FinalPanel },
  { id: 'relaciones', label: 'Relaciones de caja', short: 'Relaciones', topic: 'relaciones-de-caja', Panel: GearPanel },
  { id: 'aerodinamica', label: 'Carga aerodinámica', topic: 'carga-aerodinamica', Panel: AeroPanel },
];
const SETUP_SECTIONS = setupSections.map(({ id, titulo, temas }) => ({ id, label: titulo, points: temas.map(topic => POINTS.find(point => point.topic === topic)) }));
// El rodillo está siempre; el sonido, solo si el campeonato tiene uno cargado en Administración.
const ENGINE = { id: 'motor', label: 'Motor', short: 'Medir en el rodillo' };
const SECTIONS = [...SETUP_SECTIONS, { id: 'motor', label: 'Motor', points: [ENGINE] }];
// Con qué valores arranca cada ajuste.
const START = {
  axle: 'adelante', toeFront: -0.2, toeRear: 0.2, caster: 6, steering: false, tyre: 18, heightFront: 0, heightRear: 0,
  springFront: 5, springRear: 5, load: 'quieto', barFront: 8, barRear: 3, turning: true, bump: 5, rebound: 5,
  power: 20, coast: 40, throttle: true, drive: 'delantera', final: 3.8, last: 1, wingFront: 3, wingRear: 7, speed: 200,
};
// Ajustes que se prueban con un botón: si cambia uno de estos valores, el resultado anterior ya no sirve.
const TRIED = ['bump', 'rebound', 'final', 'last'];
const TRIED_VIEWS = ['amortiguadores', 'final', 'relaciones'];
// Taller 3D: se elige un punto del auto, la cámara se acerca y se lo puede mover.
// car: el auto elegido, como lo manda /api/workshop. adjustments: los temas que el campeonato deja tocar.
// sound: el MP3 del motor de ese campeonato, como lo conoce el servidor, o null.
// onGuide: baja hasta el tema en la guía escrita.
export default function Workshop3D({ car, adjustments, sound, onGuide }) {
  const container = useRef(null);
  const hotspots = useRef({});
  const workshop = useRef(null);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [entered, setEntered] = useState(false); // el portón terminó de subir
  const [view, setView] = useState('taller');
  const [engine, setEngine] = useState('apagado');
  const playing = useRef(null);
  const [changing, setChanging] = useState(false);
  const [carFailed, setCarFailed] = useState(false);
  const [camber, setCamberValue] = useState(-3);
  const [mode, setMode] = useState('medir');
  const [pressure, setPressureValue] = useState(100);
  const [bias, setBiasValue] = useState(68);
  const [values, setValues] = useState(START);
  const [fixedDrive, setFixedDrive] = useState(null);
  const [gameSetup, setGameSetup] = useState(null);
  const [moved, setMoved] = useState({}); // barras con valores reales que ya se tocaron
  const [run, setRun] = useState(null);

  // Lo que el campeonato deja tocar va con los valores reales del auto; lo bloqueado, con los de ejemplo.
  const setup = carFailed ? null : gameSetup;
  const shown = useMemo(() => {
    const allowed = POINTS.filter(({ topic }) => adjustments.includes(topic)).map(({ id }) => id);
    const real = setup ? workshopValues(allowed, setup, moved) : {};
    // Con los datos del auto se calcula cómo responde, contando todo lo que se fue moviendo.
    const bars = setup && allowed.includes(view) ? realSliders(view, setup).sliders : null;
    const result = bars ? carResult(view, setup, gameValues(allowed, setup, moved), { throttle: values.throttle, speed: values.speed, axle: values.axle === 'atras' ? 'rear' : 'front', least: view === 'presion' ? bars[0].raw?.(0) : undefined }) : null;
    return { ...values, camber, camberRear: camber, pressure, bias, ...real, result };
  }, [values, camber, pressure, bias, setup, adjustments, moved, view]);

  // Se ven todos los ajustes. Los que el campeonato no libera van con candado y un aviso, pero se pueden mover igual para ver cómo funcionan.
  const sections = SECTIONS;
  const isLocked = item => item !== ENGINE && !adjustments.includes(item.topic);
  const isClosed = section => section.points.every(isLocked);
  const openSection = section => open(section.points.find(item => !isLocked(item))?.id || section.points[0].id);

  const showEngine = useCallback(state => { setEngine(state); workshop.current?.setEngine(state === 'error' ? 'apagado' : state); }, []);
  const stopEngine = useCallback(() => {
    if (!playing.current) return;
    setRun(null);
    playing.current.stop();
    playing.current = null;
    showEngine('apagado');
  }, [showEngine]);
  // whenRunning: qué hacer cuando el motor ya está en marcha.
  const runEngine = whenRunning => {
    stopEngine();
    showEngine('arranque');
    playing.current = startEngine({ file: sound, onRunning: () => { showEngine('prendido'); whenRunning?.(); }, onFail: () => { playing.current = null; showEngine('error'); } });
  };
  // Suena solo en su sección: se apaga al salir, al cambiar de auto o de campeonato y si se deja de ver la página.
  useEffect(() => {
    const onHide = () => { if (document.hidden) stopEngine(); };
    document.addEventListener('visibilitychange', onHide);
    return () => { document.removeEventListener('visibilitychange', onHide); stopEngine(); };
  }, [view, car, sound, stopEngine]);

  // La tracción y lo que se puede tocar en el juego los dice el modelo del auto.
  const readCar = useCallback(() => {
    const drive = workshop.current?.drive() || null;
    setFixedDrive(drive);
    setGameSetup(workshop.current?.setup() || null);
    setMoved({});
    if (drive) setValues(current => ({ ...current, drive }));
  }, []);

  const firstCar = useRef(car);
  const shownCar = useRef(car);
  useEffect(() => {
    let cancelled = false;
    createWorkshop(container.current, {
      hotspots: hotspots.current,
      car: firstCar.current,
      onRun: news => { setRun(news); playing.current?.setRevs(news?.revs || 0); },
      reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      cancelled: () => cancelled,
    }).then(created => {
      if (cancelled) { created?.dispose(); return; }
      workshop.current = created;
      readCar();
      // Dos cuadros detrás del portón, para que suba sin trabarse.
      requestAnimationFrame(() => requestAnimationFrame(() => { if (!cancelled) { created.turnOn(2900); setReady(true); } }));
    }).catch(error => {
      console.error('Taller 3D:', error);
      if (!cancelled) setFailed(error.blocked ? 'extension' : 'error');
    });
    return () => { cancelled = true; workshop.current?.dispose(); workshop.current = null; };
  }, [readCar]);

  useEffect(() => {
    if (!ready || shownCar.current === car) return undefined;
    let current = true;
    shownCar.current = car;
    setChanging(true);
    setCarFailed(false);
    setRun(null);
    workshop.current.setCar(car)
      .then(() => { if (current) readCar(); })
      .catch(error => { console.error('Taller 3D:', error); if (current) setCarFailed(true); })
      .finally(() => { if (current) setChanging(false); });
    return () => { current = false; };
  }, [ready, car, readCar]);

  const point = view === 'motor' ? ENGINE : POINTS.find(item => item.id === view);
  const section = sections.find(item => item.points.includes(point));
  const { sliders, problem } = point?.topic && !isLocked(point) && ready && !changing && !carFailed ? realSliders(view, setup) : {};
  const rearCamber = view === 'comba' && Boolean(sliders) && values.axle === 'atras';

  // La misma sección puede tener más de una cámara.
  const camera = {
    comba: `${mode === 'medir' ? 'alinear' : 'comba'}${rearCamber ? '-atras' : ''}`,
    convergencia: `convergencia-${values.axle}`,
    diferencial: `diferencial-${values.drive}`,
    final: 'relaciones', // las dos relaciones se miran en la misma caja
  }[view] || view;
  useEffect(() => { if (ready) workshop.current?.set({ ...shown, point: view, view: camera, curve: mode === 'curva' }); }, [ready, view, camera, shown, mode]);
  const change = useCallback(next => {
    setValues(current => ({ ...current, ...next }));
    if (TRIED.some(name => name in next)) setRun(null);
  }, []);

  const open = id => {
    setRun(null);
    setView(id);
    if (id === 'comba') setMode('medir');
  };
  const measure = () => {
    const begin = () => { setRun({ step: 'auto', done: false }); workshop.current?.run(); };
    if (sound && engine !== 'prendido') runEngine(begin); else begin();
  };
  const start = () => { setRun({ speed: ['final', 'relaciones'].includes(view) ? 60 : 200, distance: 0, gear: 1, rpm: 0, done: false }); workshop.current?.run(); };

  if (failed) return <p className="border border-racing-border bg-racing-card p-6 text-base text-gray-300">{failed === 'extension' ? 'Una extensión del navegador interviene el 3D y el taller no puede abrir. Desactivala para esta página y volvé a entrar.' : 'Tu navegador no puede mostrar el taller 3D.'} Abajo tenés la misma explicación con dibujos.</p>;

  // Comba y convergencia se miran de a un eje.
  const side = values.axle === 'atras' ? 'rear' : 'front';
  const list = ['comba', 'convergencia'].includes(view) ? sliders?.filter(item => item.axle === side).map(item => ({ ...item, label: item.label.replace(/^(Adelante|Atrás)/, view === 'comba' ? 'Comba' : 'Convergencia') })) : sliders;
  const move = (id, index) => {
    setMoved(current => ({ ...current, [id]: index }));
    setRun(current => (TRIED_VIEWS.includes(view) || current?.done ? null : current));
    if (id === 'DIFF_POWER' || id === 'DIFF_COAST') setValues(current => ({ ...current, throttle: id === 'DIFF_POWER' }));
  };
  const told = shown.result ? tell(view, shown.result, shown) : null;
  const real = list ? <RealSliders sliders={list} moved={moved} onMove={move} /> : null;
  return (
    <section aria-label="Taller 3D" className="overflow-hidden border-b border-blue-300/30 bg-[#10141c] lg:flex lg:h-full lg:flex-col">
      <div className="lg:grid lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_380px] 2xl:grid-cols-[minmax(0,1fr)_440px]">
        <div ref={container} className="relative h-[46svh] min-h-[320px] cursor-grab overflow-hidden active:cursor-grabbing sm:h-[60svh] lg:h-auto lg:min-h-0">
          {sections.map(item => {
            const { id, label } = item;
            const closed = isClosed(item);
            return (
              <button key={id} ref={element => { hotspots.current[id] = element; if (!element) delete hotspots.current[id]; }} type="button" tabIndex={-1} aria-hidden="true" onClick={() => openSection(item)} style={{ visibility: 'hidden' }} className={`group absolute left-0 top-0 flex h-11 items-center gap-1.5 whitespace-nowrap px-1 text-xs font-semibold transition-opacity duration-150 hover:z-[2] hover:opacity-100 ${closed ? 'text-gray-300 opacity-45' : 'z-[1] text-white opacity-70'}`}>
                <span className={`flex h-6 w-6 items-center justify-center rounded-full border transition-transform duration-150 group-hover:scale-125 ${closed ? 'border-white/40 bg-[#2a2f3a]' : 'border-white bg-blue-500 group-hover:shadow-[0_0_0_5px_rgba(96,165,250,0.35)]'}`}><SectionIcon id={id} className="h-3.5 w-3.5" /></span>
                <span className="hidden items-center gap-1 bg-black/50 px-1.5 py-0.5 transition-colors duration-150 group-hover:bg-black/85 sm:flex">{label}{closed ? <LockClosedIcon className="h-3 w-3" /> : null}</span>
              </button>
            );
          })}
          {entered ? null : (
            <div className={`workshop-shutter ${ready ? 'is-open' : ''}`} onTransitionEnd={event => { if (event.target === event.currentTarget) setEntered(true); }}>
              <p role="status" className="flex items-center gap-4 border border-white/15 bg-[#10141c] px-6 py-4 font-racing text-xl font-bold text-white"><span className="h-5 w-5 animate-spin rounded-full border-2 border-blue-300 border-t-transparent motion-reduce:hidden" />Abriendo el taller…</p>
            </div>
          )}
          {changing ? <div role="status" className="absolute right-3 top-3 flex items-center gap-3 bg-black/80 px-4 py-2 text-base text-white"><span className="h-5 w-5 animate-spin rounded-full border-2 border-blue-300 border-t-transparent" />Entrando el {car.modelo}…</div> : null}
          {carFailed ? <p role="alert" className="absolute inset-x-3 top-3 bg-black/85 px-4 py-3 text-base text-white">No se pudo cargar el {car.marca} {car.modelo}. Elegí otro auto o probá de nuevo más tarde.</p> : null}
          <p hidden={!entered || changing} className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap bg-black/75 px-3 py-1 text-sm text-white">{point ? 'Arrastrá para mirar desde otro lado' : 'Tocá un punto del auto para acercarte'}</p>
        </div>
        {/* El resumen. Abajo queda lugar para el ícono de la radio, que está en esa esquina. */}
        {point ? (
          <div key={section.id} className="space-y-5 border-t border-white/10 p-5 text-base leading-relaxed text-gray-300 lg:overflow-y-auto lg:border-l lg:border-t-0 lg:p-6 lg:pb-24">
            <button type="button" onClick={() => open('taller')} className={`${SECONDARY} w-full`}><ArrowLeftIcon className="h-5 w-5" />Ver todo el auto</button>
            {section.points.length > 1 ? (
              <div className={section.points.length === 4 ? 'grid grid-cols-2 gap-2' : 'flex flex-wrap gap-2'} role="group" aria-label={`Ajustes de ${section.label}`}>
                {section.points.map(item => {
                  const { id, label, short } = item;
                  const style = isLocked(item) ? (view === id ? LOCKED_ON : LOCKED) : view === id ? PRIMARY : SECONDARY;
                  return <button key={id} type="button" aria-pressed={view === id} onClick={() => { if (view !== id) open(id); }} className={`${style} grow !px-3`}>{short || label}{isLocked(item) ? <LockClosedIcon className="h-4 w-4" aria-label="(bloqueado)" /> : null}</button>;
                })}
              </div>
            ) : null}
            <h2 className="flex items-center gap-3 font-anton font-normal text-3xl uppercase leading-none text-white"><SectionIcon id={section.id} className="h-8 w-8 shrink-0 text-blue-300" />{point.label}</h2>
            {isLocked(point) ? <p className="!mt-3 flex items-start gap-1.5 text-sm font-semibold leading-snug text-red-400"><LockClosedIcon className="mt-px h-4 w-4 shrink-0" aria-hidden="true" />Bloqueado en este campeonato. Podés ver cómo funciona.</p> : null}
            {problem ? <p className="!mt-3 text-sm leading-snug text-yellow-200">{problem} Los números de acá son de ejemplo.</p> : null}
            {real && !told ? <p className="!mt-3 text-sm leading-snug text-yellow-200">Faltan datos de este auto: el resultado es de ejemplo.</p> : null}
            {view === 'comba' ? <CamberPanel real={real} told={told} axle={values.axle} setAxle={axle => change({ axle })} camber={rearCamber ? shown.camberRear : shown.camber} setCamber={setCamberValue} mode={mode} setMode={setMode} /> : null}
            {view === 'presion' ? <PressurePanel real={real} told={told} pressure={shown.pressure} setPressure={value => { setPressureValue(value); if (run?.done) setRun(null); }} run={run} start={start} /> : null}
            {view === 'distribucion' ? <BiasPanel real={real} told={told} bias={shown.bias} setBias={value => { setBiasValue(value); if (run?.done) setRun(null); }} run={run} start={start} /> : null}
            {point.Panel ? <point.Panel real={real} told={told} result={shown.result} values={shown} set={change} run={run} start={start} fixedDrive={fixedDrive} /> : null}
            {view === 'motor' ? <EnginePanel state={engine} disabled={changing || !ready} sound={Boolean(sound)} onStart={() => runEngine()} onStop={stopEngine} run={run} onMeasure={measure} /> : null}
            {point.topic ? <p className="text-sm text-gray-400">Es una simulación simple, para entender la idea. <a href={`#${point.topic}`} onClick={onGuide} className="font-semibold text-blue-200 underline underline-offset-4 hover:text-white">Leer este tema en la guía</a></p> : null}
          </div>
        ) : (
          <div className="border-t border-white/10 p-5 text-base leading-relaxed text-gray-300 lg:overflow-y-auto lg:flex lg:flex-col lg:border-l lg:border-t-0 lg:px-6 lg:pb-8 lg:pt-2.5">
            <ul aria-label="Secciones del taller" className="divide-y divide-white/10 border-b border-white/10">
              {sections.map(item => {
                const { id, label, points } = item;
                const closed = isClosed(item);
                return (
                  <li key={id}>
                    <button type="button" disabled={!ready} onClick={() => openSection(item)} className="group flex w-full items-center gap-4 py-2.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-200">
                      <SectionIcon id={id} className={`h-8 w-8 shrink-0 ${closed ? 'text-gray-600' : 'text-blue-300'}`} />
                      <span className="min-w-0 flex-1"><span className={`block font-racing text-lg font-bold leading-tight ${closed ? 'text-gray-400 group-hover:text-gray-200' : 'text-white group-hover:text-blue-200'}`}>{label}</span><span className="block text-sm text-gray-400">{closed ? 'Bloqueado en este campeonato' : points.filter(entry => !isLocked(entry)).map(entry => entry.short || entry.label).join(', ')}</span></span>
                      {closed ? <LockClosedIcon className="h-5 w-5 shrink-0 text-gray-500" aria-hidden="true" /> : <ChevronRightIcon className="h-5 w-5 shrink-0 text-blue-300" aria-hidden="true" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
