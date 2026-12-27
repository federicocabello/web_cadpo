import { useMemo, useRef, useState } from 'react';
import { PlusIcon, TrashIcon } from '@heroicons/react/24/outline';
import { addGear, dropFinal, removeGear } from './caja';
import { airLimit, engineOf, gearboxOf, highPeak, powerBand, powerShare, speedAt, spreadRatios, withChange, withRatios } from './calculos';
import { Card, Goal, PLAIN, STRONG, ValueInput, format, usePhysics } from './campos';
import { round } from './datos';
import { GearChart } from './graficos';
import { damageOf } from './rotura';
import { ratioList, setRatio } from './setup';

const HEAD = 'pr-4 font-semibold';
const Before = ({ children }) => <span className="block text-sm text-gray-400">antes {children}</span>;

/** Qué conviene mirar: la marcha que entra más floja y si el final alcanza para la velocidad que permite el aire. */
function Advice({ engine, gearbox, air, band, onFinal }) {
  const { gears, ratios, radius, final, count } = gearbox;
  const entries = gears.slice(0, -1).filter(gear => gear.drop).map(gear => ({ number: gear.number + 1, rpm: gear.drop, share: powerShare(engine, gear.drop) }));
  const weak = entries.reduce((worst, item) => (!worst || item.share < worst.share ? item : worst), null);
  const top = gears.at(-1)?.max;
  const best = highPeak(engine).rpm; // RPM donde conviene que trabaje la última marcha
  let line = null;
  let ideal = null;
  if (air && top) {
    ideal = round(speedAt(best, ratios.at(-1), 1, radius) / air);
    const rpm = engine.limiter * (air / top);
    if (top < air * 0.99) line = `Final corto: la ${count}ª llega al corte a ${format(top)} km/h y el auto tiene potencia para ${format(air)}. Sirve en circuitos trabados; en una recta larga se queda sin marcha.`;
    else if (rpm < best * 0.96) line = `Final largo: por el aire el auto no pasa de ${format(air)} km/h, y ahí en ${count}ª el motor va a ${format(rpm)} RPM, lejos de su mejor punto (${format(best)}).`;
    else { line = `Final justo para una recta larga: a los ${format(air)} km/h que permite el aire, la ${count}ª va cerca del mejor punto del motor.`; ideal = null; }
  }
  if (!weak && !line) return null;
  return (
    <div className="mt-4 space-y-2 border border-blue-300/25 bg-blue-300/[0.06] p-3 text-gray-100">
      {weak ? <p>{entries.every(({ rpm }) => rpm >= band.low) ? 'Todas las marchas entran en la zona fuerte del motor.' : `La ${weak.number}ª es la que entra más floja: cae a ${format(weak.rpm)} RPM, con el ${format(weak.share * 100)} % de la potencia. Subí su punto de abajo o corré a la derecha el de arriba de la ${weak.number - 1}ª.`}</p> : null}
      {line ? <div className="flex flex-wrap items-center justify-between gap-3"><p className="min-w-0 flex-1 basis-80">{line}</p>{ideal && Math.abs(ideal - final) > 0.01 ? <button type="button" onClick={() => onFinal(ideal)} className={PLAIN}>Poner final {format(ideal, 3)}</button> : null}</div> : null}
    </div>
  );
}

/** Las relaciones y el final: se arman arrastrando el gráfico o escribiendo en la tabla, siempre contra una caja de referencia. */
export default function Relaciones() {
  const { files, original, change } = usePhysics();
  const [drag, setDrag] = useState(null); // lo que se está arrastrando, sin guardar
  const [wholeRow, setWholeRow] = useState(false); // arrastrar un punto corre toda su fila
  const [pinned, setPinned] = useState(null); // { gearbox, limiter }: la caja fijada para comparar
  const draggedFinal = useRef(null);
  const engine = useMemo(() => engineOf(files), [files]);
  const saved = useMemo(() => gearboxOf(files, engine), [files, engine]);
  const arrived = useMemo(() => { const before = engineOf(original); return { gearbox: gearboxOf(original, before), limiter: before.limiter }; }, [original]);
  const air = useMemo(() => airLimit(files, engine), [files, engine]);
  const band = useMemo(() => powerBand(engine), [engine]);
  const damage = useMemo(() => damageOf(files, engine), [files, engine]);
  const reference = pinned || arrived;
  const gearbox = !drag ? saved : drag.ratios ? withRatios(engine, saved, drag.ratios) : withChange(engine, saved, drag.number, drag.ratio);
  const { gears, final, radius, count, ratios } = gearbox;

  const set = (key, value) => change(setRatio(files, key, value, original));
  // Cada final nuevo se suma a la lista del setup. Probando con el mouse quedarían decenas, así que se saca el del intento anterior.
  const tryFinal = value => {
    const base = draggedFinal.current === saved.final ? dropFinal(files, saved.final) : files;
    const isNew = !ratioList(base, 'FINAL')?.rows.some(([, ratio]) => Math.abs(ratio - value) < 0.0011);
    draggedFinal.current = isNew ? value : null;
    change(setRatio(base, 'FINAL', value, original));
  };
  const finish = ({ number, ratio, ratios: row }) => {
    setDrag(null);
    if (row) {
      if (row.some((value, index) => value !== saved.ratios[index])) change(row.reduce((next, value, index) => (value !== saved.ratios[index] ? setRatio(next, `GEAR_${index + 1}`, value, original) : next), files));
      return;
    }
    if (number === 0 ? ratio !== saved.final : ratio !== saved.ratios[number - 1]) { if (number === 0) tryFinal(ratio); else set(`GEAR_${number}`, ratio); }
  };
  const spread = () => change(spreadRatios(ratios[0], ratios.at(-1), count).reduce((next, ratio, index) => (index && index < count - 1 ? setRatio(next, `GEAR_${index + 1}`, ratio, original) : next), files));
  const differs = (now, before, margin) => before !== undefined && before !== null && now !== null && Math.abs(now - before) > margin;
  const changed = reference.limiter !== engine.limiter || differs(final, reference.gearbox.final, 0.0005) || differs(radius, reference.gearbox.radius, 0.0005) || count !== reference.gearbox.count || ratios.some((ratio, index) => differs(ratio, reference.gearbox.ratios[index], 0.0005));

  return (
    <Card title="Relaciones" actions={<div className="flex flex-wrap items-center gap-2"><span className="font-semibold text-gray-200">{count} marchas</span><button type="button" disabled={count >= 10} onClick={() => change(addGear(files, original))} className={STRONG}><PlusIcon className="h-4 w-4" />Agregar marcha</button><button type="button" disabled={count < 3} onClick={spread} className={PLAIN}>Repartir parejo las del medio</button></div>}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-gray-300">RPM según la velocidad (km/h). Comparás contra <strong className="text-white">{pinned ? 'la caja que fijaste' : 'la caja como vino'}</strong>.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!changed} onClick={() => setPinned({ gearbox: saved, limiter: engine.limiter })} className={PLAIN}>Fijar esta para comparar</button>
          {pinned ? <button type="button" onClick={() => setPinned(null)} className={PLAIN}>Comparar con la original</button> : null}
        </div>
      </div>
      <div role="group" aria-label="Qué se mueve al arrastrar un punto" className="mb-3 flex flex-wrap items-center gap-2">
        <span className="text-sm text-gray-300">Al arrastrar, mover</span>
        {[[false, 'Un punto'], [true, 'Toda la fila']].map(([value, label]) => <button key={label} type="button" aria-pressed={wholeRow === value} onClick={() => setWholeRow(value)} className={wholeRow === value ? STRONG : PLAIN}>{label}</button>)}
      </div>
      <GearChart engine={engine} saved={saved} gearbox={gearbox} reference={reference} changed={changed} air={air} band={band} damage={damage} wholeRow={wholeRow} drag={drag} onDrag={setDrag} onDone={finish} />

      <div className="relative mt-4 overflow-x-auto">
        <table className="w-full min-w-[620px] text-left tabular-nums">
          <thead className="border-b border-white/15 text-sm text-blue-200"><tr><th className="py-2 pr-3 font-semibold">Marcha</th><th className={`w-36 ${HEAD}`}>Relación</th><th className={`w-36 ${HEAD}`}>Llega a (km/h)</th><th className={HEAD}>Entra a</th><th className={HEAD}>Potencia al entrar</th><th className={HEAD}>Mejor cambio</th><th className="w-12"><span className="sr-only">Quitar</span></th></tr></thead>
          <tbody className="divide-y divide-white/10 align-top text-gray-200">
            {gears.map(({ number, ratio, max, shift, drop }, index) => {
              const entry = gears[index - 1]?.drop ?? null;
              const old = reference.gearbox.gears[index];
              const oldEntry = reference.gearbox.gears[index - 1]?.drop;
              return (
                <tr key={number} className={drag && (drag.ratios ? drag.ratios[index] !== saved.ratios[index] : drag.number === number) ? 'bg-blue-300/10' : ''}>
                  <th scope="row" className="py-2 pr-3 font-racing text-xl font-bold text-white">{number}ª</th>
                  <td className="py-2 pr-4"><ValueInput label={`Relación de ${number}ª`} value={ratio} changed={differs(ratio, old?.ratio, 0.0005)} onCommit={value => Number(value) > 0 && set(`GEAR_${number}`, Number(value))} />{differs(ratio, old?.ratio, 0.0005) ? <Before>{format(old.ratio, 3)}</Before> : null}</td>
                  <td className="py-2 pr-4"><ValueInput label={`Velocidad tope de ${number}ª`} value={round(max, 1)} onCommit={value => Number(value) > 0 && set(`GEAR_${number}`, round(speedAt(engine.limiter, 1, final, radius) / Number(value)))} />{differs(max, old?.max, 0.5) ? <Before>{format(old.max)}</Before> : null}</td>
                  <td className="py-3.5 pr-4">{entry === null ? '—' : `${format(entry)} RPM`}{differs(entry, oldEntry, 5) ? <Before>{format(oldEntry)}</Before> : null}</td>
                  <td className="py-3.5 pr-4">{entry === null ? '—' : <span className={entry >= band.low ? 'text-green-300' : ''}>{format(powerShare(engine, entry) * 100)} %</span>}</td>
                  <td className="py-3.5 pr-4">{drop === null ? '—' : `${format(shift)} RPM`}</td>
                  <td className="py-2"><button type="button" disabled={count < 2} aria-label={`Quitar la ${number}ª`} title={`Quitar la ${number}ª`} onClick={() => change(removeGear(files, number))} className={`${PLAIN} !px-2`}><TrashIcon className="h-4 w-4" /></button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-5 grid gap-x-8 gap-y-5 border-t border-white/15 pt-5 lg:grid-cols-2">
        <label className="block font-semibold text-gray-100">Relación final (diferencial)<span className="mt-1.5 block"><ValueInput label="Diferencial" value={final} changed={differs(final, reference.gearbox.final, 0.0005)} onCommit={value => Number(value) > 0 && set('FINAL', Number(value))} /></span><span className="mt-1 block text-sm font-normal text-gray-400">Más alto, acelera más y tiene menos velocidad final. Antes: {format(reference.gearbox.final, 3)}</span></label>
        <Goal label={`Que la ${count}ª llegue a`} unit="km/h" current={format(gears.at(-1)?.max, 1)} onApply={speed => set('FINAL', round(speedAt(engine.limiter, ratios.at(-1), 1, radius) / speed))} help="Cambia solo el diferencial; las marchas quedan como están." />
      </div>
      <Advice engine={engine} gearbox={saved} air={air} band={band} onFinal={tryFinal} />
    </Card>
  );
}
