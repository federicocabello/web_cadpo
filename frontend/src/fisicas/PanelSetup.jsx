import { useState } from 'react';
import { ArrowUturnLeftIcon } from '@heroicons/react/24/outline';
import { download } from './abrir';
import { AIDS, ELECTRONICS, aidsOf, convertSetup, disableSetup, enableSetup, gameView, notReal, setAid, setDefault, setSetup, setupRows, setupTabs, showReal } from './ajustes';
import { Card, PLAIN, STRONG, ValueInput, format, usePhysics } from './campos';
import { iniNumber, round, toNumber } from './datos';
import { unitOf } from './pantalla';
import { fitRange } from './setup';

function Switch({ on, label, onChange }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onChange} className="group inline-flex min-h-10 cursor-pointer items-center gap-2.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-200">
      <span className={`relative h-6 w-11 shrink-0 border transition-colors duration-150 ${on ? 'border-blue-300 bg-blue-300' : 'border-white/30 bg-black/40 group-hover:border-blue-300'}`}><span className={`absolute left-0.5 top-0.5 h-[18px] w-[18px] transition-transform duration-150 ease-out ${on ? 'translate-x-5 bg-black' : 'bg-gray-400'}`} /></span>
      <span className={`hidden w-24 text-sm sm:inline font-semibold ${on ? 'text-blue-200' : 'text-gray-400'}`}>{on ? 'Habilitado' : 'Deshabilitado'}</span>
    </button>
  );
}

function Aids() {
  const { files, original, change } = usePhysics();
  const aids = aidsOf(files);
  if (!aids.length) return null;
  return (
    <Card title="ABS y control de tracción">
      <div className="divide-y divide-white/10">
        {aids.map(({ section, title, state }) => {
          const before = aidsOf(original).find(aid => aid.section === section)?.state;
          return (
            <div key={section} className="grid items-center gap-x-6 gap-y-2 py-3 sm:grid-cols-[minmax(0,1fr)_24rem]">
              <p className="font-semibold text-gray-100">{title}</p>
              <select aria-label={title} value={state} onChange={event => change(setAid(files, section, event.target.value))} className={`min-h-10 w-full min-w-0 border bg-black/40 px-3 py-1.5 text-base text-white focus:border-blue-300 focus:outline-none ${before && state !== before ? 'border-blue-300' : 'border-white/15'}`}>{AIDS.map(([id, text]) => <option key={id} value={id} className="bg-black">{text}</option>)}</select>
            </div>
          );
        })}
      </div>
      <p className="mt-3 max-w-[75ch] text-sm text-gray-400">Estos dos no se pueden dejar prendidos y escondidos. El juego usa un mismo dato para mostrarlos y para que funcionen, así que si los sacás del setup, se apagan. Mientras se vean, el piloto los puede apagar en el setup o manejando.</p>
    </Card>
  );
}

function SavedSetup() {
  const { files, original } = usePhysics();
  const [message, setMessage] = useState('');
  const convert = async file => {
    // Un carácter por byte, para devolver igual lo que no cambia.
    const text = Array.from(new Uint8Array(await file.arrayBuffer()), byte => String.fromCharCode(byte)).join('');
    if (!/\[\w+\]/.test(text) || !/VALUE\s*=/i.test(text)) { setMessage('Ese archivo no es un setup guardado del juego.'); return; }
    const next = convertSetup(text, files, original);
    if (next === text) { setMessage('Ese setup sirve como está: no hace falta cambiarlo.'); return; }
    download(Uint8Array.from(next, letter => letter.charCodeAt(0)), file.name);
    setMessage(`Se descargó ${file.name} adaptado. Reemplazá el anterior.`);
  };
  return (
    <Card title="Adaptar un setup guardado" actions={<label className={`${PLAIN} focus-within:border-blue-300`}>Elegir el setup<input type="file" accept=".ini" onChange={event => { const [file] = event.target.files; event.target.value = ''; if (file) convert(file); }} className="sr-only" /></label>}>
      <p className="max-w-[75ch] text-sm text-gray-300">Los setups guardan el número tal como se ve en el juego. Si pasaste este auto a medidas reales o le moviste un rango, los que ya tenías, incluido el fijo del servidor, quedarían mal. Elegilos acá y se descargan con el mismo reglaje. Hacelo antes de cerrar este auto, porque se compara con el original.</p>
      {message ? <p role="status" className="mt-3 text-blue-200">{message}</p> : null}
    </Card>
  );
}

const FILTERS = [['all', 'Todos'], ['on', 'Habilitados'], ['off', 'Deshabilitados']];
const FIELDS = [['MIN', 'min', 'mínimo'], ['MAX', 'max', 'máximo'], ['STEP', 'step', 'paso']];

/** Un número con su unidad adentro del cuadro. */
function UnitInput({ value, scale, unit, label, onCommit, ...props }) {
  return (
    <span className="relative block">
      <ValueInput label={unit ? `${label} (${unit})` : label} value={round(value * scale, 4)} onCommit={next => onCommit(round(toNumber(next) / scale, 4))} {...props} className={`${unit.length > 3 ? '!pr-14' : unit ? '!pr-11' : ''} ${props.className || ''}`} />
      {unit ? <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-sm text-gray-400">{unit}</span> : null}
    </span>
  );
}

/** Lo que el piloto se va a encontrar en esa pestaña del juego. Queda a la vista mientras se recorre la tabla. */
function GameView({ tab, pointed, onPoint }) {
  const { files } = usePhysics();
  const items = gameView(files, tab);
  return (
    <div className="z-10 mt-4 border border-white/15 bg-black p-3 lg:sticky lg:top-[72px]">
      <p className="mb-2 text-sm font-semibold text-blue-200">Así se ve en el juego</p>
      {items.length ? (
        <ul className="grid grid-cols-2 gap-x-3 gap-y-1.5">
          {items.map(({ name, label, text, x }) => {
            const marked = pointed.includes(name);
            return (
              <li key={name} data-marked={marked || undefined} onMouseEnter={() => onPoint([name])} onMouseLeave={() => onPoint([])} className={`flex min-w-0 flex-wrap items-center justify-between gap-x-3 border px-2.5 py-1 text-sm transition-colors duration-100 ${marked ? 'border-blue-300 bg-blue-300 text-black' : 'border-white/15 bg-racing-card text-gray-300'} ${x > 0.25 && x < 0.75 ? 'col-span-2 mx-auto w-full max-w-sm' : x >= 0.75 ? 'col-start-2' : 'col-start-1'}`}>
                <span className="min-w-0 break-words">{label}</span>
                <span className={`font-semibold tabular-nums ${marked ? 'text-black' : 'text-white'}`}>{text}</span>
              </li>
            );
          })}
        </ul>
      ) : <p className="text-sm text-gray-300">El piloto no ve esta pestaña: no hay nada habilitado.</p>}
    </div>
  );
}

/** Los ajustes que en el juego no se leen con su medida, agrupados por pestaña. */
function NotReal({ pending, tabs, onOpen, onFix }) {
  const why = ({ names, canShowMm, canShowValue, seen, value }) => {
    const { unit, scale } = unitOf(names[0]);
    if (!canShowMm && !canShowValue) return `no dice que son ${unit}`;
    return value === null ? 'muestra una posición' : `se ve ${seen.toLocaleString('es-AR')} y son ${round(value * scale, 4).toLocaleString('es-AR')} ${unit}`;
  };
  return (
    <section className="border border-blue-300/60 bg-blue-300/10 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-[62ch]">
          <h4 className="font-racing text-xl font-bold text-white">{pending.length === 1 ? 'Un ajuste no muestra la medida real' : `${pending.length} ajustes no muestran la medida real`}</h4>
          <p className="mt-1 text-gray-200">Con este botón el piloto pasa a leer la medida con su unidad. El auto anda igual.</p>
        </div>
        <button type="button" onClick={onFix} className={STRONG}>Mostrar las medidas reales</button>
      </div>
      <ul className="mt-4 grid gap-x-8 gap-y-3 border-t border-white/15 pt-4 sm:grid-cols-2">
        {tabs.map(([id, label]) => [id, label, pending.filter(row => row.tab === id)]).filter(([, , list]) => list.length).map(([id, label, list]) => (
          <li key={id}>
            <button type="button" onClick={() => onOpen(id)} className="min-h-6 font-semibold text-blue-200 underline underline-offset-2 hover:text-white">{label}</button>
            <ul className="mt-1 space-y-0.5 text-sm text-gray-300">{list.map(row => <li key={row.id}><span className="text-gray-100">{row.title}:</span> {why(row)}</li>)}</ul>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Qué ve el piloto en el setup, qué queda fijo y con qué valor sale el auto. */
export default function SetupPanel() {
  const { files, original, change } = usePhysics();
  const [filter, setFilter] = useState('all');
  const [chosen, setChosen] = useState('');
  const [pointed, setPointed] = useState([]);
  const rows = setupRows(files);
  const tabs = setupTabs(files, rows);
  const [tab, title] = tabs.find(([id]) => id === chosen) || tabs[0] || [];
  const inTab = rows.filter(row => row.tab === tab);
  const count = { all: inTab.length, on: inTab.filter(row => row.on).length, off: inTab.filter(row => !row.on).length };
  const before = new Map(setupRows(original).flatMap(row => row.names.map(name => [name, row])));
  const shown = inTab.filter(row => filter === 'all' || (filter === 'on') === row.on);
  const fit = list => change(list.flatMap(row => row.names).reduce((next, name) => fitRange(next, name), files));
  const [out, steps] = [rows.filter(row => row.issue === 'range'), rows.filter(row => row.issue)];
  const pending = notReal(files, rows);
  const waiting = new Set(pending.map(row => row.id));
  return (
    <>
      {pending.length ? <NotReal pending={pending} tabs={tabs} onOpen={setChosen} onFix={() => change(pending.reduce(showReal, files))} /> : null}
      <nav aria-label="Pestañas del setup del juego" className="flex flex-wrap gap-2">
        {tabs.map(([id, label]) => {
          const wrong = out.some(row => row.tab === id);
          return <button key={id} type="button" aria-pressed={id === tab} onClick={() => setChosen(id)} className={id === tab ? STRONG : PLAIN}>{label}{wrong ? <><span aria-hidden="true" className="ml-2 inline-block h-2 w-2 rounded-full bg-yellow-400" /><span className="sr-only"> (hay valores fuera del rango)</span></> : null}</button>;
        })}
      </nav>
      {tab === ELECTRONICS ? <Aids /> : null}
      {inTab.length ? (
        <Card title={title} actions={<div className="flex flex-wrap gap-2">{out.length ? <button type="button" onClick={() => fit(out)} className={STRONG}>Ampliar los que quedan afuera ({out.length})</button> : null}{steps.length > out.length ? <button type="button" onClick={() => fit(steps)} className={PLAIN}>Acomodar también los pasos ({steps.length})</button> : null}</div>}>
          <p className="max-w-[75ch] text-sm text-gray-300">Lo habilitado aparece en el setup del juego y se mueve entre el mínimo y el máximo. Lo deshabilitado no aparece y queda fijo en el valor del auto. Ese valor lo podés cambiar en los dos casos.</p>
          <div role="group" aria-label="Qué ajustes ver" className="mt-4 flex flex-wrap gap-2">{FILTERS.map(([id, label]) => <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)} className={filter === id ? STRONG : PLAIN}>{label} ({count[id]})</button>)}</div>
          <GameView tab={tab} pointed={pointed} onPoint={setPointed} />
          {shown.length ? (
            <div className="relative mt-4 overflow-x-auto">
              <table className="w-full min-w-[720px] text-left tabular-nums sm:min-w-[860px]">
                <thead className="border-b border-white/15 text-sm text-blue-200"><tr><th className="py-2 pr-3 font-semibold">Ajuste</th><th className="w-16 pr-3 font-semibold sm:w-44">En el setup</th><th className="w-32 pr-3 font-semibold sm:w-40">Valor del auto</th>{['Mínimo', 'Máximo', 'Paso'].map(name => <th key={name} className="w-36 pr-3 font-semibold">{name}</th>)}</tr></thead>
                <tbody className="divide-y divide-white/10 text-gray-200">
                  {shown.map(({ id, title: name, names, on, value, fixed, issue, clicks, ...range }) => {
                    const old = before.get(names[0]);
                    const changed = old && value !== old.value;
                    const { unit, scale, step } = unitOf(names[0]);
                    return (
                      <tr key={id} onMouseEnter={() => setPointed(names)} onMouseLeave={() => setPointed([])} onFocus={() => setPointed(names)} onBlur={() => setPointed([])} className={names.some(item => pointed.includes(item)) ? 'bg-blue-300/10' : ''}>
                        <th scope="row" className={`py-2 pr-3 font-normal ${on ? 'text-gray-100' : 'text-gray-400'}`}>{name}{names[0] === 'FRONT_BIAS' && iniNumber(files['brakes.ini'], 'DATA', 'COCKPIT_ADJUSTABLE', 0) === 1 ? <span className="block text-sm text-gray-400">También se mueve manejando. Se saca en Frenos.</span> : null}{waiting.has(id) ? <span className="block text-sm text-gray-400">No muestra la medida real.</span> : clicks ? <span className="block text-sm text-gray-400">El juego muestra una posición: tiene decimales y no se puede pasar.</span> : null}{issue ? <button type="button" onClick={() => fit([{ names }])} className={`block min-h-6 text-left text-sm underline underline-offset-2 hover:text-white ${issue === 'range' ? 'text-yellow-300' : 'text-blue-200'}`}>{issue === 'range' ? 'Queda afuera: ampliar' : 'Acomodar el paso'}</button> : null}</th>
                        <td className="pr-3"><Switch on={on} label={`${name} en el setup`} onChange={() => change(on ? disableSetup(files, names) : enableSetup(files, original, names))} /></td>
                        <td className="py-1.5 pr-3">{value === null ? '—' : fixed ? <span title="El juego lo arranca siempre en 100">{format(value)} {unit}</span> : (
                          <>
                            <UnitInput label={`${name}, valor del auto`} value={value} scale={scale} unit={unit} changed={changed} className={issue === 'range' ? '!border-yellow-300' : ''} onCommit={next => change(setDefault(files, names[0], next))} />
                            {changed && old.value !== null ? <button type="button" onClick={() => change(setDefault(files, names[0], old.value))} className="mt-1 inline-flex min-h-6 items-center gap-1.5 text-left text-sm text-blue-200 hover:text-white"><ArrowUturnLeftIcon className="h-3.5 w-3.5 shrink-0" />Antes: {round(old.value * scale, 4).toLocaleString('es-AR')} {unit}</button> : null}
                          </>
                        )}</td>
                        {FIELDS.map(([key, field, label]) => <td key={key} className="py-1.5 pr-3">{on && Number.isFinite(range[field]) ? <UnitInput label={`${name}, ${label}`} value={range[field]} scale={key === 'STEP' ? step : scale} unit={unit} changed={range[field] !== old?.[field]} onCommit={next => change(setSetup(files, names, key, next))} /> : <span className="text-gray-500">—</span>}</td>)}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : <p className="mt-4 text-gray-300">No hay ninguno en esta pestaña.</p>}
          {inTab.some(row => row.names[0].startsWith('ROD_LENGTH')) ? <p className="mt-4 max-w-[75ch] text-sm text-gray-400">La altura es el largo de la varilla de la suspensión, no la distancia al piso.</p> : null}
          {inTab.some(row => row.names[0].startsWith('TOE_OUT')) ? <p className="mt-4 max-w-[75ch] text-sm text-gray-400">El juego no muestra decimales en la convergencia, así que la escribe en centésimas: 0,1 mm se ve como 10.</p> : null}
          <p className="mt-2 max-w-[75ch] text-sm text-gray-400">El valor del auto tiene que entrar entre el mínimo y el máximo y caer justo en un paso. Si no, el juego lo corrige y puede marcar el setup como inválido. Las relaciones de la caja se manejan en Caja.</p>
        </Card>
      ) : null}
      <SavedSetup />
    </>
  );
}
