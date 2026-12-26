import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownTrayIcon, ArrowPathIcon, ArrowUturnLeftIcon, ExclamationTriangleIcon, FolderOpenIcon, PlusIcon, TrashIcon } from '@heroicons/react/24/outline';
import { download, openDrop, openFile, openPacked, pickFolder } from './abrir';
import Finales from './PanelFinales';
import Rotura from './PanelRotura';
import { addGear, removeGear } from './caja';
import { analyse, engineOf, gearboxOf, powerCurveFile, scaleCurve, scaleZone, speedAt, spreadRatios, stretchCurve } from './calculos';
import { AxleFields, BUTTON, Card, Goal, OtherFields, Physics, PLAIN, RawSection, SingleFields, STRONG, ValueInput, format, usePhysics } from './campos';
import { GROUPS, TYRE_FIELDS, controlName } from './catalogo';
import { checkCar } from './controles';
import { NeedsFolderName, buildAcd, buildZip, iniNumber, iniValue, lineBreak, readIni, round, setIni, writeTable } from './datos';
import { EngineCharts, GearChart } from './graficos';
import { fitRange, gearSets, ratioList, setRatio, setupControls } from './setup';

const TABS = [['motor', 'Motor'], ['caja', 'Caja'], ['suspension', 'Suspensión'], ['gomas', 'Gomas'], ['frenos', 'Frenos'], ['aero', 'Aerodinámica'], ['auto', 'Peso y volante'], ['electronica', 'Electrónica'], ['setup', 'Rangos del setup'], ['archivos', 'Todos los archivos']];
const TAB_FILES = { motor: ['engine.ini'], caja: ['drivetrain.ini'], suspension: ['suspensions.ini'], gomas: ['tyres.ini'], frenos: ['brakes.ini'], aero: ['aero.ini', 'drs.ini'], auto: ['car.ini'], electronica: ['electronics.ini'], setup: ['setup.ini'] };

// ---------- Fichas por archivo ----------
function Group({ specs, others = [] }) {
  const { files } = usePhysics();
  const covered = {};
  const cover = (file, section, fields) => fields.forEach(([key]) => (covered[file] ||= new Set()).add(`${section}|${key}`));
  const cards = specs.flatMap(spec => {
    const text = files[spec.file];
    if (!text) return [];
    if (spec.panel) { cover(spec.file, spec.section, spec.fields); return []; } // tiene su propio panel
    if (spec.axles) { spec.axles.forEach(section => cover(spec.file, section, spec.fields)); return [<AxleFields key={`${spec.file}${spec.title}`} {...spec} />]; }
    const sections = spec.pattern ? readIni(text).filter(section => spec.pattern.test(section.name) && spec.fields.length).map(section => section.name) : null;
    if (sections) return sections.map(section => { cover(spec.file, section, spec.fields); return <SingleFields key={`${spec.file}${section}`} file={spec.file} title={[spec.titleKey ? iniValue(text, section, spec.titleKey) : spec.title, section].filter(Boolean).join(' · ')} sections={{ [section]: spec.fields }} />; });
    const all = spec.sections || { [spec.section]: spec.fields };
    Object.entries(all).forEach(([section, fields]) => cover(spec.file, section, fields));
    return [<SingleFields key={`${spec.file}${spec.title}`} file={spec.file} title={spec.title} sections={all} />];
  });
  const list = [...new Set([...specs.map(spec => spec.file), ...others])].filter(file => files[file]);
  if (!list.length) return <p className="border border-racing-border bg-racing-card p-5 text-gray-300">Este auto no trae {specs[0].file}.</p>;
  return <>{cards}{list.map(file => <OtherFields key={file} file={file} covered={covered[file] || new Set()} />)}</>;
}

// ---------- Motor ----------
function EngineTab() {
  const { files, original, change } = usePhysics();
  const engine = useMemo(() => engineOf(files), [files]);
  const before = useMemo(() => engineOf(original), [original]);
  const gearbox = useMemo(() => gearboxOf(files, engine), [files, engine]);
  const file = powerCurveFile(files);
  const text = files[file];
  if (!engine.table.length) return <><p className="border border-yellow-300/40 bg-yellow-300/10 p-4 text-yellow-100">No se pudo leer la curva {file}. Revisala en Todos los archivos.</p><Group specs={GROUPS.motor} /></>;
  const save = (table, extra = {}) => change({ ...files, ...extra, [file]: writeTable(text, table) });
  const third = (engine.limiter - engine.idle) / 3;
  const zones = [['Bajas', engine.idle, engine.idle + third], ['Medias', engine.idle + third, engine.idle + third * 2], ['Altas', engine.idle + third * 2, engine.limiter]];
  const changed = text !== original[file] || files['engine.ini'] !== original['engine.ini'];
  const edit = (index, column, value) => { const next = engine.table.map(row => [...row]); next[index][column] = Number(value); save(next.sort((a, b) => a[0] - b[0])); };
  return (
    <>
      <Card title="Potencia y torque">
        <EngineCharts engine={engine} before={before} changed={changed} onPoint={(index, nm) => edit(index, 1, nm)} />
        <p className="mt-3 text-sm text-gray-400">Arrastrá los puntos del torque para dibujar la curva. Es la potencia que llega a las ruedas, la que usa el juego. Contando un 15 % de pérdida, en el motor serían unos {format(engine.peak.cv / 0.85)} CV.{engine.turbos.length ? ' La línea incluye el turbo cargado y los puntos son la tabla sin turbo.' : ''}{engine.turbos.some(turbo => turbo.controlled && !turbo.byRpm) ? ' El turbo depende de la marcha o del acelerador, así que en pista puede ser menos.' : ''}</p>
      </Card>
      <Card title="Cambiar la curva">
        <div className="grid gap-x-8 gap-y-5 lg:grid-cols-2">
          <Goal label="Potencia máxima" unit="CV" current={format(engine.peak.cv, 1)} onApply={cv => save(scaleCurve(engine.table, cv / engine.peak.cv))} help="Sube o baja toda la curva sin cambiarle la forma." />
          <Goal label="Torque máximo" unit="Nm" current={format(engine.peak.nm, 1)} onApply={nm => save(scaleCurve(engine.table, nm / engine.peak.nm))} help="También mueve la curva entera." />
          <Goal label="Estirar el régimen hasta" unit="RPM" current={format(engine.limiter)} onApply={rpm => save(stretchCurve(engine.table, rpm / engine.limiter), { 'engine.ini': setIni(files['engine.ini'], 'ENGINE_DATA', 'LIMITER', Math.round(rpm)) })} help="Corre la curva y el limitador juntos." />
          <div>
            <p className="font-semibold text-gray-100">Solo una parte del régimen</p>
            <div className="mt-1.5 space-y-2">
              {zones.map(([name, from, to]) => (
                <div key={name} className="flex items-center gap-2">
                  <span className="w-40 text-sm text-gray-300">{name}<span className="block text-gray-400">{format(Math.round(from / 100) * 100)} a {format(Math.round(to / 100) * 100)}</span></span>
                  {[-2, 2].map(percent => <button key={percent} type="button" aria-label={`${name}: ${percent > 0 ? 'subir' : 'bajar'} 2 %`} onClick={() => save(scaleZone(engine.table, from, to, percent))} className={`${PLAIN} !px-3 tabular-nums`}>{percent > 0 ? '+2 %' : '−2 %'}</button>)}
                </div>
              ))}
            </div>
          </div>
        </div>
      </Card>
      <Rotura engine={engine} gearbox={gearbox} />
      <details className="border border-racing-border bg-racing-card">
        <summary className="min-h-11 cursor-pointer px-4 py-3 font-semibold text-blue-200 sm:px-5">Puntos de la curva, uno por uno ({engine.table.length})</summary>
        <div className="px-4 pb-5 sm:px-5">
          <div className="grid max-w-xl grid-cols-[1fr_1fr_5rem_2.75rem] items-center gap-2 text-sm">
            <span className="text-blue-200">RPM</span><span className="text-blue-200">Torque de la tabla (Nm)</span><span className="text-blue-200">CV</span><span />
            {engine.table.map(([rpm, nm], index) => [
              <ValueInput key={`r${index}`} label={`RPM del punto ${index + 1}`} value={rpm} onCommit={value => edit(index, 0, value)} />,
              <ValueInput key={`n${index}`} label={`Torque a ${rpm} RPM`} value={nm} onCommit={value => edit(index, 1, value)} />,
              <span key={`c${index}`} className="tabular-nums text-gray-300">{format((engine.torque(rpm) * rpm) / 7023.5, 1)}</span>,
              <button key={`x${index}`} type="button" disabled={engine.table.length < 3} aria-label={`Quitar el punto de ${rpm} RPM`} onClick={() => save(engine.table.filter((_, item) => item !== index))} className={`${PLAIN} !px-2`}><TrashIcon className="h-4 w-4" /></button>,
            ])}
          </div>
          <button type="button" onClick={() => { const [rpm, nm] = engine.table.at(-1); save([...engine.table, [rpm + 250, round(nm * 0.95, 1)]]); }} className={`${PLAIN} mt-3`}><PlusIcon className="h-4 w-4" />Agregar un punto al final</button>
        </div>
      </details>
      <Group specs={GROUPS.motor} others={['throttle.lut', ...Object.keys(files).filter(name => /^ctrl_.*\.ini$/.test(name))].filter(name => name.endsWith('.ini'))} />
    </>
  );
}

// ---------- Caja ----------
function RatioLists() {
  const { files, change } = usePhysics();
  const keys = Array.from({ length: iniNumber(files['drivetrain.ini'], 'GEARS', 'COUNT', 0) }, (_, index) => `GEAR_${index + 1}`);
  const lists = new Map();
  keys.forEach(key => { const list = ratioList(files, key); if (list) lists.set(list.file, { ...list, keys: [...(lists.get(list.file)?.keys || []), `${key.slice(5)}ª`] }); });
  const sets = gearSets(files);
  if (!lists.size && !sets.length) return null;
  const save = (file, rows) => change({ ...files, [file]: writeTable(files[file], rows, true) });
  return (
    <Card title="Relaciones de cada marcha para elegir en el setup">
      <p className="max-w-[75ch] text-sm text-gray-300">El setup guarda el lugar en la lista, no el número. Por eso las relaciones nuevas se agregan al final: así los setups ya guardados y los del servidor siguen eligiendo la misma.</p>
      {sets.length ? <div className="mt-4 space-y-4">{sets.map(section => <RawSection key={section.name} file="setup.ini" section={section} title={iniValue(files['setup.ini'], section.name, 'NAME') || section.name} />)}</div> : null}
      <div className="mt-4 grid gap-5 lg:grid-cols-2 2xl:grid-cols-3">
        {[...lists.values()].map(({ file, rows, keys: used }) => (
          <section key={file}>
            <h5 className="border-b border-white/15 pb-1.5 font-semibold text-gray-100">{used.join(', ')} <span className="text-sm font-normal text-gray-400">{file}</span></h5>
            <ol className="mt-2 space-y-1.5">
              {rows.map(([name, ratio], index) => (
                <li key={index} className="grid grid-cols-[1.75rem_minmax(0,1fr)_minmax(0,1fr)_2.5rem] items-center gap-2">
                  <span className="text-right text-sm tabular-nums text-gray-400">{index}</span>
                  <ValueInput numeric={false} label={`Nombre de la opción ${index}`} value={name} onCommit={value => save(file, rows.map((row, item) => (item === index ? [value.replaceAll('|', ' ').trim() || String(ratio), ratio] : row)))} />
                  <ValueInput label={`Relación de la opción ${index}`} value={ratio} onCommit={value => save(file, rows.map((row, item) => (item === index ? [row[0] === String(ratio) ? value : row[0], Number(value)] : row)))} />
                  <button type="button" disabled={rows.length < 2} aria-label={`Quitar la opción ${index}`} onClick={() => save(file, rows.filter((_, item) => item !== index))} className={`${PLAIN} !px-2`}><TrashIcon className="h-4 w-4" /></button>
                </li>
              ))}
            </ol>
            <button type="button" onClick={() => { const ratio = rows.at(-1)?.[1] || 1; save(file, [...rows, [String(ratio), ratio]]); }} className={`${PLAIN} mt-2`}><PlusIcon className="h-4 w-4" />Agregar</button>
          </section>
        ))}
      </div>
    </Card>
  );
}

function GearsTab() {
  const { files, original, change } = usePhysics();
  const [engine, before] = useMemo(() => [engineOf(files), engineOf(original)], [files, original]);
  const [gearbox, gearboxBefore] = useMemo(() => [gearboxOf(files, engine), gearboxOf(original, before)], [files, original, engine, before]);
  const { gears, final, radius, count, ratios } = gearbox;
  const set = (key, value) => change(setRatio(files, key, value, original));
  const bySpeed = (speed, other) => round(speedAt(engine.limiter, 1, other, radius) / speed);
  const spread = () => change(spreadRatios(ratios[0], ratios.at(-1), count).reduce((next, ratio, index) => (index && index < count - 1 ? setRatio(next, `GEAR_${index + 1}`, ratio, original) : next), files));
  const changed = ['final', 'radius'].some(key => gearbox[key] !== gearboxBefore[key]) || String(ratios) !== String(gearboxBefore.ratios) || engine.limiter !== before.limiter || files[powerCurveFile(files)] !== original[powerCurveFile(original)];
  return (
    <>
      <Card title="Relaciones" actions={<div className="flex flex-wrap items-center gap-2"><span className="font-semibold text-gray-200">{count} marchas</span><button type="button" disabled={count >= 10} onClick={() => change(addGear(files, original))} className={STRONG}><PlusIcon className="h-4 w-4" />Agregar marcha</button><button type="button" disabled={count < 3} onClick={spread} className={PLAIN}>Repartir parejo las del medio</button></div>}>
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[640px] text-left tabular-nums">
            <thead className="border-b border-white/15 text-sm text-blue-200"><tr><th className="py-2 pr-3 font-semibold">Marcha</th><th className="w-36 pr-4 font-semibold">Relación</th><th className="w-36 pr-4 font-semibold">Tope (km/h)</th><th className="pr-3 font-semibold">Mejor cambio</th><th className="pr-3 font-semibold">Entra a</th><th className="font-semibold">Antes</th><th className="w-12"><span className="sr-only">Quitar</span></th></tr></thead>
            <tbody className="divide-y divide-white/10 text-gray-200">
              {gears.map(({ number, ratio, max, shift, shiftSpeed, drop }) => (
                <tr key={number}>
                  <th scope="row" className="py-2 pr-3 font-racing text-xl font-bold text-white">{number}ª</th>
                  <td className="py-2 pr-4"><ValueInput label={`Relación de ${number}ª`} value={ratio} changed={ratio !== gearboxBefore.ratios[number - 1]} onCommit={value => Number(value) > 0 && set(`GEAR_${number}`, Number(value))} /></td>
                  <td className="py-2 pr-4"><ValueInput label={`Velocidad tope de ${number}ª`} value={round(max, 1)} onCommit={value => Number(value) > 0 && set(`GEAR_${number}`, bySpeed(Number(value), final))} /></td>
                  <td className="pr-3">{drop === null ? '—' : `${format(shift)} RPM a ${format(shiftSpeed)} km/h`}</td>
                  <td className="pr-3">{drop === null ? '—' : `${format(drop)} RPM`}</td>
                  <td className="text-gray-400">{gearboxBefore.ratios[number - 1] ? `${format(gearboxBefore.ratios[number - 1], 3)} · ${format(gearboxBefore.gears[number - 1].max)} km/h` : '—'}</td>
                  <td><button type="button" disabled={count < 2} aria-label={`Quitar la ${number}ª`} title={`Quitar la ${number}ª`} onClick={() => change(removeGear(files, number))} className={`${PLAIN} !px-2`}><TrashIcon className="h-4 w-4" /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-5 grid gap-x-8 gap-y-5 border-t border-white/15 pt-5 lg:grid-cols-2">
          <label className="block font-semibold text-gray-100">Relación final (diferencial)<span className="mt-1.5 block"><ValueInput label="Diferencial" value={final} changed={final !== gearboxBefore.final} onCommit={value => Number(value) > 0 && set('FINAL', Number(value))} /></span><span className="mt-1 block text-sm font-normal text-gray-400">Más alto, acelera más y tiene menos velocidad final. Antes: {format(gearboxBefore.final, 3)}</span></label>
          <Goal label={`Que la ${count}ª llegue a`} unit="km/h" current={format(gears.at(-1)?.max, 1)} onApply={speed => set('FINAL', round(speedAt(engine.limiter, ratios.at(-1), 1, radius) / speed))} help="Cambia solo el diferencial; las marchas quedan como están." />
        </div>
      </Card>
      <Finales gearbox={gearbox} limiter={engine.limiter} />
      <Card title="Velocidad y RPM en cada marcha">
        <GearChart gearbox={gearbox} before={gearboxBefore} limiter={engine.limiter} beforeLimiter={before.limiter} changed={changed} />
      </Card>
      <SingleFields file="drivetrain.ini" title="Marcha atrás" sections={{ GEARS: [['GEAR_R', 'Relación de marcha atrás', '', 'Va con signo menos.']] }} />
      <RatioLists />
      <Transmission />
    </>
  );
}

// Lo que la tabla de relaciones ya edita no se repite abajo.
function Transmission() {
  const covered = new Set(['GEARS|COUNT', 'GEARS|FINAL', 'GEARS|GEAR_R', ...Array.from({ length: 12 }, (_, index) => `GEARS|GEAR_${index}`)]);
  GROUPS.transmision.forEach(spec => Object.entries(spec.sections || { [spec.section]: spec.fields }).forEach(([section, fields]) => fields.forEach(([key]) => covered.add(`${section}|${key}`))));
  return <>{GROUPS.transmision.map(spec => <SingleFields key={spec.title} file={spec.file} title={spec.title} sections={spec.sections || { [spec.section]: spec.fields }} />)}<OtherFields file="drivetrain.ini" covered={covered} /></>;
}

// ---------- Gomas ----------
function TyresTab() {
  const { files } = usePhysics();
  const text = files['tyres.ini'];
  const compounds = readIni(text).filter(section => /^FRONT(_\d+)?$/.test(section.name)).map(section => section.name.slice(5));
  const [selected, setSelected] = useState(compounds[0]);
  const current = compounds.includes(selected) ? selected : compounds[0];
  if (current === undefined) return <p className="border border-racing-border bg-racing-card p-5 text-gray-300">tyres.ini no trae gomas que se puedan leer.</p>;
  const pair = [`FRONT${current}`, `REAR${current}`];
  const thermal = [`THERMAL_FRONT${current}`, `THERMAL_REAR${current}`];
  const covered = new Set(pair.flatMap(section => TYRE_FIELDS.map(([key]) => `${section}|${key}`)));
  return (
    <>
      {compounds.length > 1 ? (
        <div role="group" aria-label="Elegir goma" className="flex flex-wrap gap-2">
          {compounds.map(id => <button key={id} type="button" aria-pressed={id === current} onClick={() => setSelected(id)} className={id === current ? STRONG : PLAIN}>{iniValue(text, `FRONT${id}`, 'NAME') || `Goma ${id}`}</button>)}
        </div>
      ) : null}
      <AxleFields key={current} file="tyres.ini" title={iniValue(text, pair[0], 'NAME') || 'Gomas'} axles={pair} fields={TYRE_FIELDS} />
      <OtherFields key={`otros${current}`} file="tyres.ini" covered={covered} only={name => [...pair, ...thermal].includes(name) || !/^(THERMAL_)?(FRONT|REAR)(_\d+)?$/.test(name)} />
    </>
  );
}

// ---------- Rangos del setup ----------
function SetupTab() {
  const { files, original, change } = usePhysics();
  const controls = setupControls(files);
  const before = new Map(setupControls(original).map(control => [control.name, control]));
  if (!controls.length) return <p className="border border-racing-border bg-racing-card p-5 text-gray-300">Este auto no trae ajustes en setup.ini.</p>;
  const set = (name, key, value) => change({ ...files, 'setup.ini': setIni(files['setup.ini'], name, key, value) });
  const fixAll = kind => change(controls.filter(control => (kind === 'range' ? control.issue === 'range' : control.issue)).reduce((next, control) => fitRange(next, control.name), files));
  const [range, any] = [controls.filter(control => control.issue === 'range').length, controls.filter(control => control.issue).length];
  return (
    <Card title="Qué puede tocar el piloto" actions={<div className="flex flex-wrap gap-2">{range ? <button type="button" onClick={() => fixAll('range')} className={STRONG}>Ampliar los que quedan afuera ({range})</button> : null}{any > range ? <button type="button" onClick={() => fixAll('all')} className={PLAIN}>Acomodar también los pasos ({any})</button> : null}</div>}>
      <p className="max-w-[75ch] text-sm text-gray-300">El valor del auto tiene que entrar entre el mínimo y el máximo y caer justo en un paso. Si no, el juego lo corrige y puede marcar el setup como inválido.</p>
      <div className="mt-4 relative overflow-x-auto">
        <table className="w-full min-w-[720px] text-left tabular-nums">
          <thead className="border-b border-white/15 text-sm text-blue-200"><tr><th className="py-2 pr-3 font-semibold">Ajuste</th><th className="pr-4 font-semibold">Valor del auto</th>{['Mínimo', 'Máximo', 'Paso'].map(name => <th key={name} className="w-28 pr-3 font-semibold">{name}</th>)}<th className="w-40 font-semibold" /></tr></thead>
          <tbody className="divide-y divide-white/10 text-gray-200">
            {controls.map(({ name, value, issue, ...control }) => (
              <tr key={name}>
                <th scope="row" className="py-2 pr-3 font-normal">{controlName(name)}</th>
                <td className={`pr-4 ${issue === 'range' ? 'font-semibold text-yellow-200' : ''}`}>{value === null ? '—' : format(value, Number.isInteger(value) ? 0 : 2)}</td>
                {[['MIN', 'min', 'mínimo'], ['MAX', 'max', 'máximo'], ['STEP', 'step', 'paso']].map(([key, id, label]) => <td key={key} className="py-1.5 pr-3">{Number.isFinite(control[id]) ? <ValueInput label={`${controlName(name)}, ${label}`} value={control[id]} changed={control[id] !== before.get(name)?.[id]} onCommit={next => set(name, key, next)} /> : '—'}</td>)}
                <td>{issue ? <button type="button" onClick={() => change(fitRange(files, name))} className={`${PLAIN} !min-h-9 !px-3`}>{issue === 'range' ? 'Ampliar' : 'Acomodar paso'}</button> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

// ---------- Todos los archivos ----------
function FileText({ file }) {
  const { files, original, change } = usePhysics();
  const text = files[file];
  const clean = value => value.replace(/\r+\n|\r/g, '\n');
  const [draft, setDraft] = useState(clean(text));
  useEffect(() => { setDraft(clean(text)); }, [text]);
  const edited = draft !== clean(text);
  return (
    <Card title={file} actions={<div className="flex gap-2">{text !== original[file] ? <button type="button" onClick={() => change({ ...files, [file]: original[file] })} className={PLAIN}><ArrowUturnLeftIcon className="h-4 w-4" />Volver al original</button> : null}<button type="button" disabled={!edited} onClick={() => change({ ...files, [file]: draft.replaceAll('\n', lineBreak(original[file] ?? text).replace('\r\r', '\r')) })} className={STRONG}>Aplicar</button></div>}>
      <textarea aria-label={`Contenido de ${file}`} value={draft} onChange={event => setDraft(event.target.value)} spellCheck={false} className="h-[60vh] w-full resize-y border border-white/15 bg-black/50 p-3 font-mono text-sm leading-relaxed text-gray-100 focus:border-blue-300 focus:outline-none" />
    </Card>
  );
}

function FilesTab() {
  const { files, original } = usePhysics();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('car.ini');
  const names = Object.keys(files).sort();
  const words = query.trim().toUpperCase();
  const found = words.length < 2 ? [] : names.filter(name => name.endsWith('.ini')).flatMap(file => readIni(files[file]).map(section => ({ file, section: { ...section, values: section.values.filter(({ key, comment }) => `${key} ${section.name} ${comment}`.toUpperCase().includes(words)) } })).filter(item => item.section.values.length));
  return (
    <>
      <label className="block font-semibold text-gray-100">Buscar un parámetro<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Por ejemplo, TORQUE o WHEELBASE" className="mt-1.5 min-h-11 w-full border border-white/15 bg-black/40 px-3 text-base font-normal text-white placeholder:text-gray-500 focus:border-blue-300 focus:outline-none" /></label>
      {words.length >= 2 ? (
        <Card title={found.length ? `Resultados para “${query.trim()}”` : 'No hay ningún parámetro con ese nombre'}>
          <div className="space-y-6">{found.slice(0, 25).map(({ file, section }) => <RawSection key={`${file}${section.name}`} file={file} section={section} title={`${file} · ${section.name}`} />)}</div>
          {found.length > 25 ? <p className="mt-4 text-sm text-gray-400">Hay más. Escribí algo más preciso.</p> : null}
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[15rem_minmax(0,1fr)]">
          <ul className="max-h-60 overflow-y-auto border border-racing-border bg-racing-card py-1 lg:max-h-[75vh]">
            {names.map(name => <li key={name}><button type="button" aria-pressed={name === selected} onClick={() => setSelected(name)} className={`flex min-h-9 w-full items-center justify-between gap-2 px-3 text-left text-sm ${name === selected ? 'bg-blue-300 font-semibold text-black' : 'text-gray-200 hover:bg-white/10'}`}><span className="min-w-0 truncate">{name}</span>{files[name] !== original[name] ? <span className="shrink-0 text-xs font-semibold">cambió</span> : null}</button></li>)}
          </ul>
          <FileText key={selected} file={selected} />
        </div>
      )}
    </>
  );
}

// ---------- Resultado ----------
const tendency = value => (!Number.isFinite(value) ? '—' : Math.abs(value) < 1 ? 'Neutro' : `${value > 0 ? 'De cola' : 'De trompa'} ${format(Math.abs(value), 1)}`);
const RESULTS = [
  ['Potencia', result => result.engine.peak.cv, value => `${format(value, 1)} CV`], ['Torque', result => result.engine.peak.nm, value => `${format(value, 1)} Nm`],
  ['Kilos por CV', result => result.powerToWeight, value => format(value, 2)],
  ['0 a 100', result => result.to100, value => (value === null ? 'No llega' : `${format(value, 2)} s`)], ['0 a 200', result => result.to200, value => (value === null ? 'No llega' : `${format(value, 2)} s`)], ['400 metros', result => result.metres400, value => (value === null ? '—' : `${format(value, 2)} s`)],
  ['Velocidad final', result => result.topSpeed, value => `${format(value, 1)} km/h`],
  ['Agarre en curva', result => result.slow.grip, value => `${format(value, 2)} G`],
  ['Tendencia a 80 km/h', result => result.slow.balance, tendency], ['Tendencia a 180 km/h', result => result.fast.balance, tendency],
  ['Carga adelante a 200', result => result.downforceFront, value => `${format(value)} kg`], ['Carga atrás a 200', result => result.downforceRear, value => `${format(value)} kg`],
  ['Rolido que toma adelante', result => result.rollFront, value => `${format(value, 1)} %`],
  ['Frecuencia adelante', result => result.frontRide.frequency, value => `${format(value, 2)} Hz`], ['Frecuencia atrás', result => result.rearRide.frequency, value => `${format(value, 2)} Hz`],
  ['Freno adelante', result => result.brakeFront, value => `${format(value, 1)} %`], ['Freno ideal adelante', result => result.idealBrake, value => `${format(value, 1)} %`],
];

function Results({ files, original }) {
  const now = useMemo(() => analyse(files), [files]);
  const before = useMemo(() => analyse(original), [original]);
  if (!now || !before) return <p className="border border-racing-border bg-racing-card p-4 text-sm text-gray-300">Faltan archivos para calcular cómo anda el auto. Igual podés cambiar los valores.</p>;
  return (
    <section aria-label="Cómo queda el auto" className="border border-racing-border bg-racing-card p-4 [scrollbar-color:#52525b_transparent] [scrollbar-width:thin] xl:sticky xl:top-[calc(var(--cadpo-header-height)+1rem)] xl:max-h-[calc(100svh-var(--cadpo-header-height)-2rem)] xl:overflow-y-auto">
      <h4 className="font-racing text-xl font-bold text-white">Cómo queda el auto</h4>
      <dl className="mt-2 divide-y divide-white/10 text-sm tabular-nums">
        {RESULTS.map(([name, read, show]) => {
          const [current, previous] = [show(read(now)), show(read(before))];
          return <div key={name} className="flex items-baseline justify-between gap-3 py-1.5"><dt className="text-gray-300">{name}</dt><dd className="text-right">{current === previous ? <span className="text-gray-100">{current}</span> : <><span className="block text-gray-400 line-through">{previous}</span><strong className="text-blue-200">{current}</strong></>}</dd></div>;
        })}
      </dl>
      <p className="mt-3 text-sm leading-snug text-gray-400">Es una cuenta aproximada para comparar antes y después. La última palabra la tiene la pista.</p>
    </section>
  );
}

function Checks({ checks, change, files }) {
  if (!checks.length) return null;
  return (
    <ul aria-label="Para revisar" className="divide-y divide-yellow-300/20 border border-yellow-300/40 bg-yellow-300/[0.07]">
      {checks.map(({ id, text, fix, action }) => (
        <li key={id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          <p className="flex min-w-0 flex-1 basis-80 gap-2.5 text-gray-100"><ExclamationTriangleIcon className="mt-0.5 h-5 w-5 shrink-0 text-yellow-300" />{text}</p>
          {fix ? <button type="button" onClick={() => change(fix(files))} className={`${PLAIN} !min-h-9`}>{action}</button> : null}
        </li>
      ))}
    </ul>
  );
}

function Workbench({ car, onClose }) {
  const [history, setHistory] = useState([car.original]);
  const [tab, setTab] = useState('motor');
  const [folder, setFolder] = useState(car.folder);
  const [message, setMessage] = useState('');
  const files = history.at(-1);
  const { original } = car;
  const calm = useDeferredValue(files);
  const checks = useMemo(() => checkCar(calm, original), [calm, original]);
  const modified = Object.keys(files).filter(name => files[name] !== original[name]);
  const change = next => { setMessage(''); setHistory(current => [...current.slice(-80), next]); };
  const context = useMemo(() => ({ files, original, change }), [files, original]);

  // Avisa antes de cerrar la página si hay cambios sin bajar.
  const dirty = useRef(false);
  const saved = useRef(car.original);
  useEffect(() => { dirty.current = files !== saved.current && files !== original; }, [files, original]);
  useEffect(() => {
    const warn = event => { if (dirty.current) event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);
  const done = text => { saved.current = files; dirty.current = false; setMessage(text); };
  const name = folder.trim();

  return (
    <Physics.Provider value={context}>
      <div className="space-y-4">
        <div className="border border-blue-300/40 bg-[#10141c] p-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <h3 className="truncate font-racing text-2xl font-bold text-white">{iniValue(files['car.ini'], 'INFO', 'SCREEN_NAME') || car.folder || 'Auto'}</h3>
              <p className="text-sm text-gray-300">{modified.length ? `${modified.length === 1 ? 'Un archivo cambiado' : `${modified.length} archivos cambiados`}: ${modified.join(', ')}` : `Leído de ${car.source === 'data' ? 'la carpeta data' : 'data.acd'}. Sin cambios.`}</p>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <button type="button" disabled={history.length < 2} onClick={() => { setMessage(''); setHistory(current => current.slice(0, -1)); }} className={PLAIN}><ArrowUturnLeftIcon className="h-4 w-4" />Deshacer</button>
              <button type="button" disabled={!modified.length} onClick={() => change(original)} className={PLAIN}><ArrowPathIcon className="h-4 w-4" />Todo como vino</button>
              <button type="button" onClick={() => { if (!dirty.current || window.confirm('Hay cambios sin descargar. ¿Cerrar este auto igual?')) onClose(); }} className={PLAIN}>Abrir otro auto</button>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-white/10 pt-3">
            <label className="min-w-0 flex-1 basis-64 text-sm text-gray-300">Carpeta del auto donde va<input type="text" value={folder} onChange={event => setFolder(event.target.value)} placeholder="Nombre exacto de la carpeta" spellCheck={false} className="mt-1 min-h-10 w-full border border-white/15 bg-black/40 px-3 text-base text-white placeholder:text-gray-500 focus:border-blue-300 focus:outline-none" /></label>
            <button type="button" disabled={!name} onClick={() => { download(buildAcd(car, files, name), 'data.acd'); done(`Listo. Copiá data.acd en content/cars/${name} y reemplazá el que está.`); }} className={STRONG}><ArrowDownTrayIcon className="h-5 w-5" />Descargar data.acd</button>
            <button type="button" onClick={() => { download(buildZip(car, files), `${name || 'auto'}-data.zip`); done('Listo. El ZIP trae la carpeta data completa. Si el auto tiene data.acd, el juego usa ese y no mira la carpeta: reemplazalo o sacalo.'); }} className={PLAIN}><ArrowDownTrayIcon className="h-5 w-5" />Descargar ZIP</button>
          </div>
          <p role="status" className={message ? 'mt-2 text-sm text-blue-200' : 'sr-only'}>{message}</p>
        </div>

        <Checks checks={checks} files={files} change={change} />

        <div role="tablist" aria-label="Partes del auto" className="flex flex-wrap gap-2">
          {TABS.map(([id, label]) => {
            const touched = TAB_FILES[id]?.some(file => modified.includes(file)) || (id === 'motor' && modified.includes(powerCurveFile(files)));
            return <button key={id} type="button" role="tab" id={`fisicas-${id}`} aria-selected={tab === id} aria-controls="fisicas-panel" onClick={() => setTab(id)} className={`${BUTTON} ${tab === id ? 'border-blue-300 bg-blue-300 text-black' : 'border-white/15 bg-black/30 text-gray-200 hover:border-blue-300'}`}>{label}{touched ? <span className={`h-2 w-2 rounded-full ${tab === id ? 'bg-black' : 'bg-blue-300'}`} aria-label="con cambios" /> : null}</button>;
          })}
        </div>

        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
          <div role="tabpanel" id="fisicas-panel" aria-labelledby={`fisicas-${tab}`} className="min-w-0 space-y-4">
            {tab === 'motor' ? <EngineTab /> : tab === 'caja' ? <GearsTab /> : tab === 'gomas' ? <TyresTab /> : tab === 'setup' ? <SetupTab /> : tab === 'archivos' ? <FilesTab /> : <Group key={tab} specs={GROUPS[tab]} />}
          </div>
          <Results files={calm} original={original} />
        </div>
      </div>
    </Physics.Provider>
  );
}

// Administración → Puesta a punto: abre las físicas de un auto, las deja cambiar y las devuelve listas para el juego.
export default function PhysicsEditor() {
  const [opened, setOpened] = useState(null); // { car, other }
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [packed, setPacked] = useState(null); // data.acd suelto: falta el nombre de la carpeta
  const [folder, setFolder] = useState('');

  const open = async action => {
    setBusy(true);
    setError('');
    try {
      const result = await action();
      if (result) { setOpened({ ...result, id: Date.now() }); setPacked(null); setFolder(''); }
    } catch (problem) {
      if (problem instanceof NeedsFolderName) {
        if (problem.bytes) setPacked(problem.bytes);
        if (problem.message || packed) setError(`No se pudo abrir data.acd con el nombre “${problem.message}”. La clave sale del nombre original de la carpeta: escribilo tal cual.`);
      } else setError(problem.message || 'No se pudieron leer los archivos.');
    } finally { setBusy(false); }
  };

  if (opened) {
    return (
      <div className="space-y-4">
        {opened.other ? <div className="flex flex-wrap items-center justify-between gap-3 border border-blue-300/40 bg-blue-300/10 px-4 py-3 text-gray-100"><p className="min-w-0 flex-1 basis-80">La carpeta data y data.acd de este auto son distintas. Se abrió {opened.car.source === 'data' ? 'la carpeta data' : 'data.acd, que es el que usa el juego'}.</p><button type="button" onClick={() => { if (window.confirm('Se pierden los cambios que no hayas descargado. ¿Seguir?')) setOpened({ car: opened.other, other: opened.car, id: Date.now() }); }} className={PLAIN}>Abrir {opened.other.source === 'data' ? 'la carpeta data' : 'data.acd'}</button></div> : null}
        <Workbench key={opened.id} car={opened.car} onClose={() => setOpened(null)} />
      </div>
    );
  }
  return (
    <section onDragOver={event => { event.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={event => { event.preventDefault(); setOver(false); const { dataTransfer } = event; open(() => openDrop(dataTransfer)); }} className={`border border-dashed p-6 sm:p-8 ${over ? 'border-blue-300 bg-blue-300/10' : 'border-white/25 bg-racing-card'}`}>
      <h3 className="font-racing text-2xl font-bold text-white">Abrí las físicas de un auto</h3>
      <p className="mt-2 max-w-[70ch] text-gray-300">Elegí la carpeta del auto dentro de content/cars, o cargá su data.acd o un ZIP con la carpeta data. También podés arrastrarlos acá. Cambiás lo que quieras y lo descargás listo para el juego. Los archivos no salen de tu computadora.</p>
      <div className="mt-5 flex flex-wrap gap-3">
        <button type="button" disabled={busy} onClick={() => open(pickFolder)} className={STRONG}><FolderOpenIcon className="h-5 w-5" />{busy ? 'Leyendo…' : 'Elegir la carpeta del auto'}</button>
        <label className={`${PLAIN} focus-within:border-blue-300`}>Elegir data.acd o ZIP<input type="file" accept=".acd,.zip" disabled={busy} onChange={event => { const [file] = event.target.files; event.target.value = ''; if (file) open(() => openFile(file)); }} className="sr-only" /></label>
      </div>
      {packed ? (
        <form onSubmit={event => { event.preventDefault(); if (folder.trim()) open(async () => openPacked(packed, folder.trim())); }} className="mt-5 max-w-xl border-t border-white/15 pt-5">
          <label className="block font-semibold text-gray-100">¿Cómo se llama la carpeta de este auto?<span className="mt-1.5 flex gap-2"><input type="text" value={folder} onChange={event => setFolder(event.target.value)} spellCheck={false} placeholder="cadpo_tc_t6_ford_mustang" className="min-h-10 w-full min-w-0 border border-white/15 bg-black/40 px-3 text-base font-normal text-white placeholder:text-gray-500 focus:border-blue-300 focus:outline-none" /><button type="submit" disabled={busy || !folder.trim()} className={`${STRONG} shrink-0`}>Abrir</button></span></label>
          <p className="mt-1 text-sm text-gray-400">data.acd está protegido con el nombre de su carpeta, así que hace falta para leerlo.</p>
        </form>
      ) : null}
      {error ? <p role="alert" className="mt-4 max-w-[75ch] text-red-300">{error}</p> : null}
    </section>
  );
}
