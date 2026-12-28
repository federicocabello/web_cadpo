import { useMemo, useRef, useState } from 'react';
import { PlusIcon, TrashIcon } from '@heroicons/react/24/outline';
import { addGear, dropFinal, removeGear } from './caja';
import { airLimit, engineOf, gearboxOf, highPeak, powerBand, powerShare, speedAt, spreadRatios, withChange, withRatios } from './calculos';
import { Card, PLAIN, SMALL_BUTTON, SMALL_INPUT, STRONG, ValueInput, format, usePhysics } from './campos';
import { round } from './datos';
import { GearChart, GearLegend } from './graficos';
import Finales from './PanelFinales';
import { damageOf } from './rotura';
import { ratioList, setRatio } from './setup';

const HEAD = 'pb-1 pr-2 font-semibold';
// El valor anterior: en la PC va tachado adentro del campo, así la fila no crece.
const Before = ({ children, inside }) => <span className={`block whitespace-nowrap text-[11px] leading-[14px] text-gray-400 ${inside ? 'lg:pointer-events-none lg:absolute lg:right-3.5 lg:top-[11px] lg:line-through' : ''}`}><span className={inside ? 'lg:sr-only' : ''}>antes </span>{children}</span>;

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
    <div className="mt-3 space-y-1.5 border border-blue-300/25 bg-blue-300/[0.06] p-3 text-sm text-gray-100">
      {weak ? <p>{entries.every(({ rpm }) => rpm >= band.low) ? 'Todas las marchas entran en la zona fuerte del motor.' : `La ${weak.number}ª es la que entra más floja: cae a ${format(weak.rpm)} RPM, con el ${format(weak.share * 100)} % de la potencia. Subí su punto de abajo o corré a la derecha el de arriba de la ${weak.number - 1}ª.`}</p> : null}
      {line ? <div className="flex flex-wrap items-center justify-between gap-3"><p className="min-w-0 flex-1 basis-56">{line}</p>{ideal && Math.abs(ideal - final) > 0.01 ? <button type="button" onClick={() => onFinal(ideal)} className={PLAIN}>Poner final {format(ideal, 3)}</button> : null}</div> : null}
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

  const last = gears.at(-1);
  const shifts = gears.filter(gear => gear.drop !== null);

  return (
    <Card title="Relaciones" actions={<div className="flex flex-wrap items-center gap-2"><span className="text-sm font-semibold text-gray-200">{count} marchas</span><button type="button" disabled={count >= 10} onClick={() => change(addGear(files, original))} className={`${STRONG} ${SMALL_BUTTON}`}><PlusIcon className="h-4 w-4" />Agregar marcha</button><button type="button" disabled={count < 3} onClick={spread} className={`${PLAIN} ${SMALL_BUTTON}`}>Repartir parejo las del medio</button></div>}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div role="group" aria-label="Qué se mueve al arrastrar un punto" className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-gray-300">Al arrastrar, mover</span>
          {[[false, 'Un punto'], [true, 'Toda la fila']].map(([value, label]) => <button key={label} type="button" aria-pressed={wholeRow === value} onClick={() => setWholeRow(value)} className={`${wholeRow === value ? STRONG : PLAIN} ${SMALL_BUTTON}`}>{label}</button>)}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-gray-300">Comparás con <strong className="text-white">{pinned ? 'la que fijaste' : 'la original'}</strong></span>
          <button type="button" disabled={!changed} onClick={() => setPinned({ gearbox: saved, limiter: engine.limiter })} className={`${PLAIN} ${SMALL_BUTTON}`}>Fijar esta para comparar</button>
          {pinned ? <button type="button" onClick={() => setPinned(null)} className={`${PLAIN} ${SMALL_BUTTON}`}>Comparar con la original</button> : null}
        </div>
      </div>
      <GearLegend changed={changed} damage={damage} />

      {/* El gráfico queda fijo en la pantalla: al costado de los números o, si no entra, arriba de ellos. */}
      <div className="mt-2 gap-x-5 lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="z-10 bg-racing-card pb-1 lg:self-start [@media(min-height:560px)]:sticky [@media(min-height:560px)]:top-[var(--cadpo-header-height)]">
          <GearChart engine={engine} saved={saved} gearbox={gearbox} reference={reference} changed={changed} air={air} band={band} damage={damage} wholeRow={wholeRow} drag={drag} onDrag={setDrag} onDone={finish} />
        </div>

        <div className="mt-2 min-w-0 lg:mt-0">
          <table className="w-full table-fixed text-left tabular-nums">
            <thead className="border-b border-white/15 text-xs text-blue-200"><tr><th className="w-9 pb-1 font-semibold"><span className="sr-only">Marcha</span></th><th className={HEAD}>Relación</th><th className={HEAD}>Tope (km/h)</th><th className={`w-[5.5rem] sm:w-28 ${HEAD}`} title="RPM a las que entra la marcha y parte de la potencia máxima que hay ahí">Entra a</th><th className="w-9 lg:w-8"><span className="sr-only">Quitar</span></th></tr></thead>
            <tbody className="divide-y divide-white/10 align-top text-gray-200">
              <tr className={drag?.number === 0 ? 'bg-violet-300/15' : 'bg-violet-300/[0.07]'}>
                <th scope="row" className="py-2.5 pl-1 text-[13px] font-bold leading-4 text-violet-200 lg:py-2">Final</th>
                <td className="relative py-1 pr-2"><ValueInput label="Relación final" value={final} changed={differs(final, reference.gearbox.final, 0.0005)} onCommit={value => Number(value) > 0 && tryFinal(Number(value))} className={SMALL_INPUT} />{differs(final, reference.gearbox.final, 0.0005) ? <Before inside>{format(reference.gearbox.final, 3)}</Before> : null}</td>
                <td className="relative py-1 pr-2"><ValueInput label={`Velocidad tope de ${count}ª, cambiando el final`} value={round(last?.max, 1)} onCommit={value => Number(value) > 0 && tryFinal(round(speedAt(engine.limiter, ratios.at(-1), 1, radius) / Number(value)))} className={SMALL_INPUT} /></td>
                <td colSpan="2" className="py-1 text-[11px] leading-[14px] text-gray-300">Mueve todas. El tope es el de la {count}ª.</td>
              </tr>
              {gears.map(({ number, ratio, max, drop }, index) => {
                const entry = gears[index - 1]?.drop ?? null;
                const old = reference.gearbox.gears[index];
                const oldEntry = reference.gearbox.gears[index - 1]?.drop;
                return (
                  <tr key={number} data-gear={number} data-drop={drop === null ? undefined : Math.round(drop)} className={drag && (drag.ratios ? drag.ratios[index] !== saved.ratios[index] : drag.number === number) ? 'bg-blue-300/10' : ''}>
                    <th scope="row" className="py-2.5 pl-1 font-racing text-base font-bold leading-4 text-white lg:py-2">{number}ª</th>
                    <td className="relative py-1 pr-2"><ValueInput label={`Relación de ${number}ª`} value={ratio} changed={differs(ratio, old?.ratio, 0.0005)} onCommit={value => Number(value) > 0 && set(`GEAR_${number}`, Number(value))} className={SMALL_INPUT} />{differs(ratio, old?.ratio, 0.0005) ? <Before inside>{format(old.ratio, 3)}</Before> : null}</td>
                    <td className="relative py-1 pr-2"><ValueInput label={`Velocidad tope de ${number}ª`} value={round(max, 1)} onCommit={value => Number(value) > 0 && set(`GEAR_${number}`, round(speedAt(engine.limiter, 1, final, radius) / Number(value)))} className={SMALL_INPUT} />{differs(max, old?.max, 0.5) ? <Before inside>{format(old.max)}</Before> : null}</td>
                    <td className="py-1 pr-2 text-[13px]">{entry === null ? <span className="block leading-7">—</span> : <><span className="block whitespace-nowrap leading-4 sm:inline sm:leading-7">{format(entry)} RPM </span><span className={`block whitespace-nowrap text-xs leading-4 sm:inline sm:leading-7 ${entry >= band.low ? 'text-green-300' : 'text-gray-300'}`} title={`Parte de la potencia máxima que hay al entrar${differs(entry, oldEntry, 5) ? `. Antes entraba a ${format(oldEntry)} RPM` : ''}`}>{format(powerShare(engine, entry) * 100)} %</span></>}</td>
                    <td className="py-1"><button type="button" disabled={count < 2} aria-label={`Quitar la ${number}ª`} title={`Quitar la ${number}ª`} onClick={() => change(removeGear(files, number))} className={`${PLAIN} ${SMALL_BUTTON} !px-1.5`}><TrashIcon className="h-3.5 w-3.5" /></button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <Finales gearbox={saved} limiter={engine.limiter} />
        </div>
      </div>
      {shifts.length ? <p className="mt-3 text-sm text-gray-300">Mejor momento para pasar: {shifts.every(gear => gear.shift === engine.limiter) ? `al corte, a ${format(engine.limiter)} RPM` : shifts.map(gear => `${gear.number}ª a ${format(gear.shift)}`).join(' · ')}.</p> : null}
      <Advice engine={engine} gearbox={saved} air={air} band={band} onFinal={tryFinal} />
      <details className="mt-3 text-sm text-gray-300">
        <summary className="min-h-8 cursor-pointer font-semibold text-blue-200">Cómo usar el gráfico</summary>
        <ul className="max-w-[85ch] space-y-1">
          <li><strong className="text-gray-100">Puntos de abajo:</strong> subilos para que el motor caiga menos al entrar esa marcha; lo ideal es que queden en la zona verde.</li>
          <li><strong className="text-gray-100">Puntos de arriba:</strong> hasta qué velocidad llega cada una.</li>
          <li><strong className="text-gray-100">Barra violeta:</strong> es el final. Más alto, acelera más y tiene menos velocidad.</li>
          <li><strong className="text-gray-100">Toda la fila:</strong> al mover un punto de abajo, la 1ª queda fija y las demás suben o bajan las mismas RPM; al mover uno de arriba, todas se corren los mismos km/h.</li>
        </ul>
      </details>
    </Card>
  );
}
