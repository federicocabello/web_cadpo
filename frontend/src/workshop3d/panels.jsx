// Paneles del taller 3D: texto, controles y resultado de cada ajuste.
// real: las barras con los valores del auto, si el campeonato deja tocar ese ajuste. Si no, van las de ejemplo.
import { PowerIcon } from '@heroicons/react/24/outline';
import { aeroModel, brakeModel, casterCamber, stiffnessBalance, tyreContact, tyrePressure } from './model';
import { PRIMARY, SECONDARY } from './ui';

const degrees = value => `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toFixed(1).replace('.', ',')}°`;

export function Slider({ label, value, display, min, max, step, low, high, onChange }) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between gap-4"><span className="text-base font-semibold text-white">{label}</span><output className="font-racing text-3xl font-bold tabular-nums text-blue-200">{display}</output></span>
      <input type="range" min={min} max={max} step={step} value={value} aria-valuetext={display} onChange={event => onChange(Number(event.target.value))} className="mt-2 h-11 w-full cursor-pointer accent-blue-300" />
      <span className="flex justify-between gap-4 text-sm text-gray-400"><span>{low}</span><span className="text-right">{high}</span></span>
    </label>
  );
}

const CONTACT_TEXT = {
  recta: {
    adentro: 'En la recta apoya más el borde de adentro. Frenás y acelerás con menos goma, y ese borde se calienta y se gasta antes.',
    parejo: 'En la recta la goma apoya pareja: es lo mejor para frenar y acelerar.',
    afuera: 'Apoya el borde de afuera. En circuito no sirve: en la curva va a ser peor.',
  },
  curva: {
    adentro: 'Ni con el auto inclinado llega a apoyar bien. Te pasaste de comba negativa.',
    parejo: 'El auto se inclina y la comba negativa lo compensa: la goma de afuera apoya completa justo cuando más la necesitás.',
    afuera: 'El auto se inclina y la goma queda apoyada sobre el borde de afuera. Pierde agarre: le falta comba negativa.',
  },
};

const AXLES = [['adelante', 'Adelante'], ['atras', 'Atrás']];
const CAMBER_MODES = [['medir', 'Medir'], ['recta', 'En la recta'], ['curva', 'Doblando']];

export function EnginePanel({ state, sound, disabled, onStart, onStop, run, onMeasure }) {
  const measuring = Boolean(run && !run.done);
  const on = state === 'arranque' || state === 'prendido';
  return (
    <>
      <p>El auto se empuja sobre el rodillo, las ruedas que traccionan lo hacen girar y la pantalla dibuja la potencia y el torque.</p>
      <button type="button" disabled={disabled || measuring || state === 'arranque'} onClick={onMeasure} className={`${PRIMARY} w-full disabled:opacity-50`}>{measuring ? 'Midiendo…' : state === 'arranque' ? 'Dándole arranque…' : 'Medir en el rodillo'}</button>
      {sound ? <button type="button" disabled={disabled} onClick={on ? onStop : onStart} className={`${SECONDARY} w-full`}><PowerIcon className="h-5 w-5" />{on ? 'Apagar el motor' : 'Solo poner en marcha'}</button> : null}
      {state === 'error' ? <p role="alert" className="text-white">No se pudo abrir el sonido. Probá de nuevo.</p> : null}
      {run && run.step !== 'midiendo' ? <p className="border-t border-white/15 pt-4 text-white" aria-live="polite">{run.step === 'auto' ? 'Empujando el auto sobre el rodillo…' : 'Trayendo la pantalla…'}</p> : null}
      {run?.step === 'midiendo' ? (
        <div className="border-t border-white/15 pt-4">
          <p className="flex flex-wrap gap-x-6 font-racing text-2xl font-bold tabular-nums text-white"><span>{run.done ? run.best.hp : run.hp} HP</span>{run.done ? <span>{run.best.kgm} kgm</span> : <span>{run.rpm} rpm</span>}</p>
          <p className="mt-1 text-white" aria-live="polite">{run.done ? `Potencia máxima a ${run.best.rpm.toLocaleString('es-AR')} rpm.` : 'Acelerando a fondo…'}</p>
        </div>
      ) : null}
      <p className="text-sm text-gray-400">Los números son de un motor de ejemplo. Ningún ajuste de la puesta a punto cambia la potencia del motor.</p>
    </>
  );
}

export function CamberPanel({ camber, setCamber, mode, setMode, axle, setAxle, real, told }) {
  const measuring = mode === 'medir';
  const text = measuring
    ? 'Para medir se sacan las gomas y se ponen llantas de alinear. Son rígidas y apoyan sobre bases niveladas, así la goma no cambia la medida.'
    : mode === 'curva' && told ? told.text : CONTACT_TEXT[mode][tyreContact(camber, mode === 'curva')];
  return (
    <>
      <p>Es la inclinación de la rueda mirando el auto de frente. También la vas a ver como caída o camber. Se regula cambiando el largo de la parrilla de arriba{measuring ? '' : ', la violeta'}.</p>
      {real ? <Choice label="Eje" options={AXLES} value={axle} onChange={setAxle} /> : null}
      {real || <Slider label="Grados de la rueda" value={camber} display={degrees(camber)} min={-7} max={4} step={0.1} low="Arriba hacia adentro" high="Arriba hacia afuera" onChange={setCamber} />}
      <Choice label="Situación del auto" options={CAMBER_MODES} value={mode} onChange={setMode} />
      <p className="border-t border-white/15 pt-4 text-white" aria-live="polite">{text}</p>
      <p className="text-sm text-gray-400">{measuring ? 'La línea blanca está a plomo y la violeta sigue a la rueda. El medidor muestra los grados. Con las otras dos vistas vuelven las gomas y ves cómo apoyan.' : 'Las tres franjas del piso muestran cuánto trabaja cada parte de la goma: verde normal, rojo de más, gris casi nada.'}{told && mode === 'curva' ? ` ${told.note}` : ''}</p>
    </>
  );
}

// Botones para elegir una sola opción.
function Choice({ label, options, value, onChange }) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
      {options.map(([id, text]) => <button key={text} type="button" aria-pressed={value === id} onClick={() => onChange(id)} className={`${value === id ? PRIMARY : SECONDARY} grow !px-3`}>{text}</button>)}
    </div>
  );
}

const Result = ({ children, note }) => (
  <>
    <p className="border-t border-white/15 pt-4 text-white" aria-live="polite">{children}</p>
    {note ? <p className="text-sm text-gray-400">{note}</p> : null}
  </>
);

function BrakeResult({ run, idle, result, note }) {
  return (
    <div className="border-t border-white/15 pt-4">
      {run ? <p className="flex gap-8 font-racing text-2xl font-bold tabular-nums text-white"><span>{run.speed} km/h</span><span>{run.distance} m</span></p> : null}
      <p className="mt-1 text-white" aria-live="polite">{run ? (run.done ? result : 'Frenando…') : idle}</p>
      {note ? <p className="mt-2 text-sm text-gray-400">{note}</p> : null}
    </div>
  );
}

// told: { text, note } cuando el resultado sale de los datos del auto (textos.js), o null si va el ejemplo.
export function PressurePanel({ pressure, setPressure, run, start, real, told }) {
  const model = brakeModel({ pressure });
  const result = told ? told.text : model.lockFront
    ? 'Las ruedas se bloquearon y el auto patinó. Bajá la presión.'
    : pressure < 70 ? 'No bloqueó, pero le faltó freno y necesitó más metros. Subí la presión.' : 'Frenó cerca del límite, sin bloquear.';
  return (
    <>
      <p>Es la fuerza máxima de los frenos con el pedal a fondo. La pinza, en amarillo, aprieta el disco: cuanta más presión, más fuerte.</p>
      {real || <Slider label="Presión" value={pressure} display={`${pressure}%`} min={40} max={100} step={1} low="Frena menos" high="Bloquea más fácil" onChange={setPressure} />}
      <button type="button" onClick={start} disabled={Boolean(run && !run.done)} className={`${PRIMARY} disabled:opacity-50`}>Frenar a fondo desde 200 km/h</button>
      <BrakeResult run={run} idle="Movela y frená: compará en cuántos metros para." result={result} note={told?.note} />
    </>
  );
}

export function BiasPanel({ bias, setBias, run, start, real, told }) {
  const model = brakeModel({ bias });
  const result = told ? told.text : model.lockFront
    ? 'Bloquearon las de adelante: el auto sigue derecho y no dobla. Pasá freno hacia atrás.'
    : model.lockRear ? 'Bloquearon las de atrás y la cola se fue. Pasá freno hacia adelante.' : 'Los dos ejes trabajaron casi al máximo, sin bloquear.';
  return (
    <>
      <p>Es cuánto freno va a cada eje. Las líneas violetas se engrosan hacia donde mandás más, y el disco que más trabaja se pone más rojo.</p>
      {real || <Slider label="Freno adelante" value={bias} display={`${bias} / ${100 - bias}`} min={50} max={82} step={1} low="Más atrás" high="Más adelante" onChange={setBias} />}
      <button type="button" onClick={start} disabled={Boolean(run && !run.done)} className={`${PRIMARY} disabled:opacity-50`}>Frenar a fondo desde 200 km/h</button>
      <BrakeResult run={run} idle={told ? 'Movela y frená: fijate qué ruedas llegan primero al límite.' : 'Probá con 50, con 68 y con 80 para ver la diferencia.'} result={result} note={told?.note} />
    </>
  );
}

const signed = (value, unit, digits = 0) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toFixed(digits).replace('.', ',')}${unit}`;

export function ToePanel({ values, set, real, told }) {
  const front = values.axle === 'adelante';
  const name = front ? 'toeFront' : 'toeRear';
  const toe = values[name];
  const state = Math.abs(toe) < 0.03 ? 'derecha' : toe > 0 ? 'cerrada' : 'abierta';
  const text = {
    adelante: {
      derecha: 'Las dos ruedas miran derecho. Es lo que menos frena al auto en la recta.',
      cerrada: 'Convergencia: las ruedas se miran entre sí. El auto va más firme en la recta y tarda un poco más en doblar.',
      abierta: 'Divergencia: las ruedas miran hacia afuera. El auto entra más rápido a la curva, pero queda más nervioso en la recta.',
    },
    atras: {
      derecha: 'Las dos ruedas miran derecho. Es lo que menos frena al auto en la recta.',
      cerrada: 'Convergencia atrás: la cola queda más firme, sobre todo al acelerar. Si te pasás, al auto le cuesta doblar.',
      abierta: 'Divergencia atrás: la cola gira con facilidad y se vuelve difícil de controlar. Usala con mucho cuidado.',
    },
  }[front ? 'adelante' : 'atras'][state];
  return (
    <>
      <p>Es hacia dónde apuntan las ruedas mirando el auto desde arriba. Se mide contra los hilos que van a cada lado del auto.</p>
      <Choice label="Eje" options={AXLES} value={values.axle} onChange={axle => set({ axle })} />
      {real || <Slider label="Grados por rueda" value={toe} display={signed(toe, '°', 2)} min={-0.5} max={0.5} step={0.05} low="Abiertas" high="Cerradas" onChange={value => set({ [name]: value })} />}
      <Result note={`La línea blanca va derecha y la violeta sigue a la rueda. El ángulo está muy exagerado: el real casi no se ve.${real ? '' : ' En algunos autos el signo es al revés.'}${told ? ` ${told.note}` : ''}`}>{text}{told ? ` ${told.text}` : ''}</Result>
    </>
  );
}

export function CasterPanel({ values, set, real }) {
  const { caster, steering } = values;
  const text = caster < 3
    ? 'Con poco avance el volante queda liviano, pero vuelve menos al centro y la rueda casi no se inclina al doblar.'
    : caster > 8 ? 'Con mucho avance la rueda se inclina bastante al doblar y el volante vuelve solo al centro, pero se pone pesado.' : 'Un avance medio ayuda a que el volante vuelva al centro y suma apoyo en la curva.';
  return (
    <>
      <p>Es cuánto se inclina hacia atrás el eje sobre el que gira la rueda, mirando el auto de costado. También se llama caster.</p>
      {real || <Slider label="Avance" value={caster} display={`${caster.toFixed(1).replace('.', ',')}°`} min={0} max={12} step={0.5} low="Más liviano" high="Más pesado" onChange={value => set({ caster: value })} />}
      <Choice label="Volante" options={[[false, 'Volante derecho'], [true, 'Volante girado']]} value={steering} onChange={value => set({ steering: value })} />
      <Result note="La línea violeta es el eje de giro y la blanca, la vertical.">{steering ? `Con el volante girado, la rueda de afuera gana ${degrees(casterCamber(caster))} de comba. ` : ''}{text}</Result>
    </>
  );
}

export function TyrePanel({ values, set, real, told }) {
  const text = {
    baja: 'Con poca presión la goma se aplasta y trabaja con los bordes. Se mueve más, se calienta de más y el auto responde tarde.',
    justa: 'La goma apoya pareja: el centro y los bordes trabajan casi igual.',
    alta: 'Con mucha presión la goma se infla en el centro y apoya menos. Responde rápido, pero agarra menos y el centro se gasta antes.',
  }[tyrePressure(values.tyre).state];
  return (
    <>
      <p>Es el aire que tiene la goma, medido en caliente. Sube a medida que la goma toma temperatura, así que la que cargás en boxes es más baja.</p>
      {real || <Slider label="Presión en caliente" value={values.tyre} display={`${values.tyre} psi`} min={16} max={36} step={1} low="Más blanda" high="Más dura" onChange={value => set({ tyre: value })} />}
      <Result note={`Las tres franjas muestran cuánto trabaja cada parte: verde normal, rojo de más, gris casi nada.${told ? ` ${told.note}` : ' Los 26 psi son un ejemplo: cada goma tiene su valor.'}`}>{told?.text || text}</Result>
    </>
  );
}

export function HeightPanel({ values, set, real, told }) {
  const { heightFront, heightRear } = values;
  const rake = heightRear - heightFront;
  const low = Math.min(heightFront, heightRear);
  const text = low <= -25
    ? 'Está muy bajo: en un pozo o un piano toca el piso y pierde agarre de golpe.'
    : low >= 25 ? 'Está muy alto: pasa bien los pianos, pero se inclina más y reacciona más lento.'
      : rake >= 20 ? 'La cola va más alta que la trompa. En muchos autos eso hace que doble más y que la cola quede más suelta.'
        : rake <= -15 ? 'La trompa va más alta que la cola. En general el auto dobla menos.' : 'Las dos alturas están parejas. Bajarlo de a poco suele mejorar el agarre, hasta que empieza a tocar.';
  return (
    <>
      <p>Es la distancia entre el auto y el piso. Se regula por separado adelante y atrás.</p>
      {real || (
        <>
          <Slider label="Adelante" value={heightFront} display={signed(heightFront, ' mm')} min={-40} max={40} step={5} low="Más bajo" high="Más alto" onChange={value => set({ heightFront: value })} />
          <Slider label="Atrás" value={heightRear} display={signed(heightRear, ' mm')} min={-40} max={40} step={5} low="Más bajo" high="Más alto" onChange={value => set({ heightRear: value })} />
        </>
      )}
      <Result note={told?.note || 'Los valores son la diferencia con la altura original.'}>{told?.text || text}</Result>
    </>
  );
}

const BALANCE_TEXT = {
  trompa: 'El eje de adelante quedó más duro. Pierde agarre primero y la trompa se va hacia afuera.',
  cola: 'El eje de atrás quedó más duro. Pierde agarre primero y la cola se suelta.',
  parejo: 'Los dos ejes trabajan parecido: el auto queda equilibrado.',
};
const LOAD_NOTE = 'El color de cada rueda muestra su carga: verde normal, rojo mucha, gris casi nada.';

export function SpringPanel({ values, set, real, told }) {
  const { springFront, springRear, load } = values;
  const average = (springFront + springRear) / 2;
  const text = {
    quieto: average > 7 ? 'Resortes duros: el auto se mueve poco y responde rápido, pero salta en los pianos y en el piso roto.' : average < 4 ? 'Resortes blandos: copian mejor el piso y dan tracción, pero el auto se mueve mucho.' : 'Una dureza media. Probá frenando y doblando para ver cómo se mueve.',
    frenando: springFront < 4 ? 'Adelante están blandos: al frenar la trompa se hunde mucho y puede tocar el piso.' : 'El peso pasa adelante. Cuanto más duros los resortes de adelante, menos se hunde la trompa.',
    doblando: BALANCE_TEXT[stiffnessBalance(springFront, springRear)],
  }[load];
  return (
    <>
      <p>Sostienen el peso del auto. Cuanto más duros, menos se inclina y menos se hunde al frenar.</p>
      {real || (
        <>
          <Slider label="Adelante" value={springFront} display={springFront} min={1} max={10} step={1} low="Blando" high="Duro" onChange={value => set({ springFront: value })} />
          <Slider label="Atrás" value={springRear} display={springRear} min={1} max={10} step={1} low="Blando" high="Duro" onChange={value => set({ springRear: value })} />
        </>
      )}
      <Choice label="Situación del auto" options={[['quieto', 'Quieto'], ['frenando', 'Frenando'], ['doblando', 'Doblando']]} value={load} onChange={value => set({ load: value })} />
      <Result note={told ? `${LOAD_NOTE} ${told.note}` : LOAD_NOTE}>{told?.text || text}</Result>
    </>
  );
}

export function BarPanel({ values, set, real, told }) {
  const { barFront, barRear, turning } = values;
  return (
    <>
      <p>Unen la rueda izquierda con la derecha de cada eje y frenan la inclinación en la curva. En la recta casi no trabajan. Son las violetas.</p>
      {real || (
        <>
          <Slider label="Barra de adelante" value={barFront} display={barFront} min={0} max={10} step={1} low="Blanda" high="Dura" onChange={value => set({ barFront: value })} />
          <Slider label="Barra de atrás" value={barRear} display={barRear} min={0} max={10} step={1} low="Blanda" high="Dura" onChange={value => set({ barRear: value })} />
        </>
      )}
      <Choice label="Situación del auto" options={[[false, 'En la recta'], [true, 'Doblando']]} value={turning} onChange={value => set({ turning: value })} />
      <Result note={told ? `${LOAD_NOTE} ${told.note}` : LOAD_NOTE}>{told ? told.text : turning ? BALANCE_TEXT[stiffnessBalance(barFront + 3, barRear + 3)] : 'En la recta las cuatro ruedas llevan su carga normal. Pasá a Doblando para ver qué hace cada barra.'}</Result>
    </>
  );
}

export function DamperPanel({ values, set, run, start, real, told }) {
  const { bump, rebound } = values;
  const { kick, sway, air } = run || {};
  const text = sway > 14
    ? 'El auto sigue hamacándose después del piano. Le falta amortiguador, sobre todo en recuperación.'
    : air > 95 ? 'La goma saltó y quedó en el aire. Está muy duro: ablandá primero la compresión y después la recuperación.'
      : kick > 55 ? 'El golpe pasó casi entero a la carrocería. Probá con menos compresión.' : 'Absorbió el piano y el auto se acomodó enseguida.';
  return (
    <>
      <p>Controlan la velocidad con la que se mueve la suspensión. La compresión actúa cuando la rueda sube y la recuperación cuando vuelve a bajar.</p>
      {real || (
        <>
          <Slider label="Compresión" value={bump} display={bump} min={1} max={10} step={1} low="Blanda" high="Dura" onChange={value => set({ bump: value })} />
          <Slider label="Recuperación" value={rebound} display={rebound} min={1} max={10} step={1} low="Blanda" high="Dura" onChange={value => set({ rebound: value })} />
        </>
      )}
      <button type="button" onClick={start} disabled={Boolean(run && !run.done)} className={`${PRIMARY} disabled:opacity-50`}>Pasar por el piano</button>
      <Result note={`Se ve en cámara lenta. En el simulador, la compresión suele figurar como bump y la recuperación como rebound.${told ? ` ${told.note}` : ''}`}>{run ? (run.done ? told?.text || `La carrocería se levantó ${kick} mm. ${text}` : 'Pasando por el piano…') : told ? 'Movelos y pasá por el piano: compará cómo se acomoda.' : 'Probá con todo en 1, con todo en 5 y con todo en 10.'}</Result>
    </>
  );
}

const DIFF_TEXT = {
  acelerando: {
    delantera: ['Poco bloqueo: la rueda de adentro patina y perdés fuerza a la salida.', 'Empujan las dos sin que ninguna patine de más. Buen punto para empezar.', 'Mucho bloqueo: las dos empujan igual. Hay más tracción, pero el volante tira y la trompa se va hacia afuera.'],
    trasera: ['Poco bloqueo: la rueda de adentro patina y perdés fuerza a la salida.', 'Empujan las dos sin que ninguna patine de más. Buen punto para empezar.', 'Mucho bloqueo: tenés más tracción, pero si te pasás de acelerador patinan las dos juntas y la cola se va.'],
  },
  soltando: ['Poco bloqueo al soltar: el auto gira más fácil en la entrada, pero la cola queda más suelta.', 'Un punto medio: gira sin que la cola se mueva de más.', 'Mucho bloqueo al soltar: las dos ruedas van atadas. El auto entra firme, pero cuesta que doble.'],
};
const level = value => (value < 30 ? 0 : value > 65 ? 2 : 1);

// fixedDrive: la tracción del auto elegido, cuando se sabe.
export function DiffPanel({ values, set, fixedDrive, real, told }) {
  const { power, coast, throttle, drive } = values;
  const text = throttle ? DIFF_TEXT.acelerando[drive][level(power)] : DIFF_TEXT.soltando[level(coast)];
  return (
    <>
      <p>En la curva, la rueda de afuera recorre más camino que la de adentro. El diferencial deja que giren distinto, y el bloqueo dice cuánto las ata.</p>
      {fixedDrive ? <p>Este auto tiene <strong className="text-white">tracción {fixedDrive}</strong>.</p> : <Choice label="Tracción" options={[['delantera', 'Tracción delantera'], ['trasera', 'Tracción trasera']]} value={drive} onChange={value => set({ drive: value })} />}
      {real || (
        <>
          <Slider label="Bloqueo acelerando" value={power} display={`${power}%`} min={0} max={100} step={5} low="Libre" high="Atado" onChange={value => set({ power: value, throttle: true })} />
          <Slider label="Bloqueo al soltar" value={coast} display={`${coast}%`} min={0} max={100} step={5} low="Libre" high="Atado" onChange={value => set({ coast: value, throttle: false })} />
        </>
      )}
      <Choice label="Acelerador" options={[[true, 'Acelerando'], [false, 'Soltando']]} value={throttle} onChange={value => set({ throttle: value })} />
      <Result note={`El auto dobla a la izquierda. Mirá cómo gira cada rueda: la flecha es la fuerza que hace.${told ? ` ${told.note}` : ''}`}>{told?.text || text}</Result>
    </>
  );
}

const GEAR_TEXT = {
  corta: 'Es corta: llegaste al corte antes de terminar la recta y ahí dejaste de ganar velocidad.',
  larga: 'Es larga: el motor no llegó a su zona de más fuerza en la última marcha.',
  justa: 'Está bien para esta recta: la última marcha trabaja en la zona fuerte del motor, sin llegar al corte.',
};

// Las dos relaciones se prueban igual: acelerando en la recta.
function StraightTest({ intro, example, hint, run, start, real, told }) {
  const limiter = run?.result?.limiter || 8500;
  return (
    <>
      <p>{intro}</p>
      {real || example}
      <button type="button" onClick={start} disabled={Boolean(run && !run.done)} className={`${PRIMARY} disabled:opacity-50`}>Acelerar en una recta de 900 m</button>
      <div className="border-t border-white/15 pt-4">
        {run ? (
          <>
            <p className="flex flex-wrap gap-x-6 font-racing text-2xl font-bold tabular-nums text-white"><span>{run.gear}ª</span><span>{run.speed} km/h</span><span>{run.distance} m</span></p>
            <div className="mt-2 h-3 bg-white/10" aria-hidden="true"><div className={`h-full origin-left ${run.rpm >= limiter * 0.965 ? 'bg-red-500' : 'bg-blue-300'}`} style={{ transform: `scaleX(${run.rpm / limiter})` }} /></div>
            <p className="mt-1 text-sm tabular-nums text-gray-400">{run.rpm} rpm</p>
          </>
        ) : null}
        <p className="mt-1 text-white" aria-live="polite">{run ? (run.done ? told?.text || `Tardaste ${run.result.time.toFixed(1).replace('.', ',')} segundos. ${GEAR_TEXT[run.result.state]}` : 'Acelerando…') : told ? 'Cambiá la relación y acelerá: compará el tiempo y la velocidad al final.' : hint}</p>
      </div>
      <p className="text-sm text-gray-400">El par de engranajes violeta es el de la marcha puesta. {told?.note || 'Los números son de un auto de ejemplo.'}</p>
    </>
  );
}

export function FinalPanel({ values, set, ...test }) {
  return <StraightTest {...test} intro="Es la relación final, la que está en el diferencial: cambia todas las marchas a la vez." hint="Probá con 3,2, con 3,8 y con 4,8: compará la velocidad al final."
    example={<Slider label="Relación del diferencial" value={values.final} display={values.final.toFixed(1).replace('.', ',')} min={3} max={5.2} step={0.1} low="Larga: más velocidad" high="Corta: más empuje" onChange={value => set({ final: value })} />} />;
}

export function GearPanel({ values, set, ...test }) {
  return <StraightTest {...test} intro="Cada marcha tiene su propia relación: dice cuánto gira el motor por cada vuelta que sale de la caja. Cambiar una no toca las demás." hint="Probá la 5ª con 0,8, con 1 y con 1,2: compará la velocidad al final."
    example={<Slider label="5ª marcha" value={values.last} display={values.last.toFixed(2).replace('.', ',')} min={0.8} max={1.2} step={0.05} low="Larga: más velocidad" high="Corta: más empuje" onChange={value => set({ last: value })} />} />;
}

const AERO_TEXT = {
  trompa: 'La cola tiene mucho más apoyo que la trompa. A alta velocidad el auto va firme, pero le cuesta doblar.',
  cola: 'La trompa tiene más apoyo que la cola. Dobla muy bien, pero en las curvas rápidas la cola se vuelve nerviosa.',
  parejo: 'El apoyo está repartido entre los dos ejes.',
};

export function AeroPanel({ values, set, real, told, result }) {
  const { wingFront: front, wingRear: rear, speed } = values;
  const { frontLoad, rearLoad, balance, top } = aeroModel({ front, rear, speed });
  return (
    <>
      <p>El aire empuja el auto contra el piso y le da más agarre. A cambio lo frena en la recta.</p>
      {real || (
        <>
          <Slider label="Carga adelante" value={front} display={front} min={0} max={10} step={1} low="Menos" high="Más" onChange={value => set({ wingFront: value })} />
          <Slider label="Alerón de atrás" value={rear} display={rear} min={0} max={10} step={1} low="Menos" high="Más" onChange={value => set({ wingRear: value })} />
        </>
      )}
      <Choice label="Velocidad" options={[[80, 'A 80 km/h'], [200, 'A 200 km/h']]} value={speed} onChange={value => set({ speed: value })} />
      <div className="border-t border-white/15 pt-4">
        <p className="flex flex-wrap gap-x-6 font-racing text-xl font-bold tabular-nums text-white"><span>Adelante {result ? Math.round(result.front) : frontLoad} kg</span><span>Atrás {result ? Math.round(result.rear) : rearLoad} kg</span></p>
        <p className="mt-1 text-white" aria-live="polite">{told?.text || `${speed < 120 ? 'A baja velocidad el aire casi no empuja: acá mandan las gomas y la suspensión.' : AERO_TEXT[balance]} Velocidad máxima de ejemplo: ${top} km/h.`}</p>
      </div>
      <p className="text-sm text-gray-400">El alerón y el labio violetas están dibujados para explicar: son un ejemplo, el auto no los trae. {told?.note || 'Los números son de ejemplo.'}</p>
    </>
  );
}
