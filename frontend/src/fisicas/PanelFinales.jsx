import { useState } from 'react';
import { TrashIcon } from '@heroicons/react/24/outline';
import { addFinals, finalsBetween, sameRatio, saveFinals } from './caja';
import { speedAt } from './calculos';
import { PLAIN, SMALL_BUTTON, SMALL_INPUT, STRONG, ValueInput, format, usePhysics } from './campos';
import { round } from './datos';
import { ratioList, setRatio } from './setup';

const FIELD = `w-full min-w-0 border border-white/15 bg-black/40 text-base tabular-nums text-white placeholder:text-gray-500 focus:border-blue-300 focus:outline-none ${SMALL_INPUT}`;
const toNumber = text => Number(text.replace(',', '.'));

function Add({ label, current, onApply }) {
  const [value, setValue] = useState('');
  const ready = value.trim() !== '' && toNumber(value) > 0;
  return (
    <form className="min-w-0 flex-1" onSubmit={event => { event.preventDefault(); if (ready) { onApply(toNumber(value)); setValue(''); } }}>
      <label className="block text-xs text-gray-300">{label}
        <span className="mt-0.5 flex gap-1.5">
          <input type="text" inputMode="decimal" value={value} onChange={event => setValue(event.target.value)} placeholder={current} className={FIELD} />
          <button type="submit" disabled={!ready} className={`${PLAIN} ${SMALL_BUTTON} shrink-0`}>Agregar</button>
        </span>
      </label>
    </form>
  );
}

function Series({ final, onCreate }) {
  const [values, setValues] = useState({ from: '', to: '', count: '5' });
  const [from, to, count] = ['from', 'to', 'count'].map(key => toNumber(values[key]));
  const ready = from > 0 && to > 0 && from !== to && Number.isInteger(count) && count >= 2 && count <= 30;
  const field = (key, label, placeholder) => (
    <label className="min-w-0 flex-1 text-xs text-gray-300">{label}
      <input type="text" inputMode="decimal" value={values[key]} placeholder={placeholder} onChange={event => setValues({ ...values, [key]: event.target.value })} className={`mt-0.5 ${FIELD}`} />
    </label>
  );
  return (
    <details className="mt-2 text-[13px]">
      <summary className="min-h-7 cursor-pointer font-semibold leading-7 text-blue-200">Agregar varios de una</summary>
      <form className="flex items-end gap-1.5" onSubmit={event => { event.preventDefault(); if (ready) { onCreate(finalsBetween(from, to, count)); setValues({ from: '', to: '', count: values.count }); } }}>
        {field('from', 'Desde', format(final * 1.1, 2))}{field('to', 'Hasta', format(final * 0.9, 2))}{field('count', 'Cuántos', '5')}
        <button type="submit" disabled={!ready} title="De 2 a 30 finales" className={`${PLAIN} ${SMALL_BUTTON}`}>Agregar</button>
      </form>
    </details>
  );
}

/** Los finales de caja entre los que se elige en el setup, con la velocidad que da cada uno. */
export default function Finales({ gearbox, limiter }) {
  const { files, original, change } = usePhysics();
  const { final, ratios, radius, count } = gearbox;
  const list = ratioList(files, 'FINAL');
  const rows = (list?.rows || [[String(final), final]]).map(([name, ratio], index) => ({ name, ratio, index }));
  const used = Math.max(0, rows.findIndex(({ ratio }) => Math.abs(ratio - final) < 0.0011));
  const save = next => change(saveFinals(files, next.map(({ name, ratio }) => [name, ratio])));
  const add = values => change(addFinals(files, values));
  const top = (ratio, gear) => speedAt(limiter, gear, ratio, radius);
  const sorted = rows.every(({ ratio }, index) => !index || ratio <= rows[index - 1].ratio) || rows.every(({ ratio }, index) => !index || ratio >= rows[index - 1].ratio);
  const editRatio = (index, value) => {
    const ratio = Number(value);
    if (!(ratio > 0)) return;
    const next = saveFinals(files, rows.map(row => (row.index === index ? [row.name === String(row.ratio) ? value : row.name, ratio] : [row.name, row.ratio])));
    change(index === used ? setRatio(next, 'FINAL', ratio, original) : next);
  };
  const head = 'pb-1 pr-2 font-semibold';
  return (
    <section className="mt-3 border-t border-white/15 pt-2">
      <div className="mb-1 flex min-h-7 flex-wrap items-center justify-between gap-2">
        <h5 className="text-sm font-bold text-white">Finales de caja para elegir</h5>
        {list && !sorted ? <button type="button" onClick={() => save([...rows].sort((a, b) => b.ratio - a.ratio))} className={`${PLAIN} ${SMALL_BUTTON}`}>Ordenar de corto a largo</button> : null}
      </div>
      {list ? null : <p className="mb-1 text-xs text-gray-300">Hoy este auto tiene un solo final y no se cambia en el setup. Agregá otro y se crea la lista para elegir.</p>}
      {/* Con muchos finales se desliza la lista, así el resto no se va de la pantalla. */}
      <div className="relative overflow-y-auto [scrollbar-color:#52525b_transparent] [scrollbar-width:thin] lg:max-h-56">
        <table className="w-full table-fixed text-left text-[13px] tabular-nums">
          <thead className="sticky top-0 z-[1] bg-racing-card text-xs text-blue-200"><tr><th className="w-[4.25rem] pb-1 font-semibold"><span className="sr-only">En uso</span></th><th className={head}>Nombre</th><th className={head}>Relación</th><th className={`hidden w-11 sm:table-cell ${head}`} title="Velocidad tope en 1ª, en km/h">En 1ª</th><th className={`w-11 ${head}`} title={`Velocidad tope en ${count}ª, en km/h`}>En {count}ª</th><th className="w-9 lg:w-8"><span className="sr-only">Quitar</span></th></tr></thead>
          <tbody className="divide-y divide-white/10 text-gray-200">
            {rows.map(({ name, ratio, index }) => (
              <tr key={index} className={index === used ? 'bg-blue-300/10' : ''}>
                <td className="py-1 pr-2">{index === used ? <span className={`${STRONG} ${SMALL_BUTTON} w-full !cursor-default whitespace-nowrap !px-1`}>En uso</span> : <button type="button" onClick={() => change(setRatio(files, 'FINAL', ratio, original))} className={`${PLAIN} ${SMALL_BUTTON} w-full !px-1`}>Usar</button>}</td>
                <td className="py-1 pr-2">{list ? <ValueInput numeric={false} label={`Nombre del final ${index + 1}`} value={name} onCommit={value => save(rows.map(row => (row.index === index ? { ...row, name: value.replaceAll('|', ' ').trim() || String(ratio) } : row)))} className={SMALL_INPUT} /> : <span className="block truncate">{name}</span>}</td>
                <td className="py-1 pr-2">{list ? <ValueInput label={`Relación del final ${index + 1}`} value={ratio} onCommit={value => editRatio(index, value)} className={SMALL_INPUT} /> : format(ratio, 3)}</td>
                <td className="hidden pr-2 sm:table-cell">{format(top(ratio, ratios[0]))}</td>
                <td className="pr-2">{format(top(ratio, ratios.at(-1)))}</td>
                <td className="py-1"><button type="button" disabled={index === used || rows.length < 2} aria-label={`Quitar el final ${name}`} title="Quitar este final" onClick={() => save(rows.filter(row => row.index !== index))} className={`${PLAIN} ${SMALL_BUTTON} !px-1.5`}><TrashIcon className="h-3.5 w-3.5" /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-2 flex gap-3">
        <Add label="Agregar una relación" current={format(final, 3)} onApply={ratio => add([ratio])} />
        <Add label={`Que en ${count}ª llegue a (km/h)`} current={format(top(final, ratios.at(-1)))} onApply={speed => add([round(top(1, ratios.at(-1)) / speed)])} />
      </div>
      <Series final={final} onCreate={add} />
      {rows.some((row, index) => rows.slice(0, index).some(other => sameRatio(other.ratio, row.ratio))) ? <p className="mt-1 text-xs text-yellow-200">Hay finales repetidos en la lista.</p> : null}
      {list ? <p className="mt-1 text-xs text-gray-400">Los setups guardan el lugar en la lista, no el número: si ordenás o quitás uno, revisá los setups guardados y los del servidor.</p> : null}
    </section>
  );
}
