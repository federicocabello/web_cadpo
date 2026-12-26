import { useState } from 'react';
import { TrashIcon } from '@heroicons/react/24/outline';
import { addFinals, finalsBetween, sameRatio, saveFinals } from './caja';
import { speedAt } from './calculos';
import { Card, Goal, PLAIN, STRONG, ValueInput, format, usePhysics } from './campos';
import { round } from './datos';
import { ratioList, setRatio } from './setup';

function Series({ final, onCreate }) {
  const [values, setValues] = useState({ from: '', to: '', count: '5' });
  const [from, to, count] = ['from', 'to', 'count'].map(key => Number(values[key].replace(',', '.')));
  const ready = from > 0 && to > 0 && from !== to && Number.isInteger(count) && count >= 2 && count <= 30;
  const field = (key, label, placeholder) => (
    <label className="min-w-0 flex-1 text-sm text-gray-300">{label}
      <input type="text" inputMode="decimal" value={values[key]} placeholder={placeholder} onChange={event => setValues({ ...values, [key]: event.target.value })} className="mt-1 min-h-10 w-full border border-white/15 bg-black/40 px-3 text-base tabular-nums text-white placeholder:text-gray-500 focus:border-blue-300 focus:outline-none" />
    </label>
  );
  return (
    <form onSubmit={event => { event.preventDefault(); if (ready) { onCreate(finalsBetween(from, to, count)); setValues({ from: '', to: '', count: values.count }); } }}>
      <p className="font-semibold text-gray-100">Agregar varios de una</p>
      <div className="mt-1.5 flex flex-wrap items-end gap-2">
        {field('from', 'Desde', format(final * 1.1, 2))}{field('to', 'Hasta', format(final * 0.9, 2))}{field('count', 'Cuántos (2 a 30)', '5')}
        <button type="submit" disabled={!ready} className={PLAIN}>Agregar</button>
      </div>
    </form>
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
  return (
    <Card title="Finales de caja para elegir" actions={list && !sorted ? <button type="button" onClick={() => save([...rows].sort((a, b) => b.ratio - a.ratio))} className={PLAIN}>Ordenar de corto a largo</button> : null}>
      <p className="max-w-[75ch] text-sm text-gray-300">{list ? 'Entre estos finales se elige en el setup, dentro del juego. El marcado es el que trae el auto.' : 'Hoy este auto tiene un solo final y no se puede cambiar en el setup. Agregá otro y se crea la lista para elegir.'}</p>
      <div className="mt-3 relative overflow-x-auto">
        <table className="w-full min-w-[620px] text-left tabular-nums">
          <thead className="border-b border-white/15 text-sm text-blue-200"><tr><th className="py-2 pr-3 font-semibold">Trae el auto</th><th className="w-40 pr-3 font-semibold">Nombre</th><th className="w-32 pr-3 font-semibold">Relación</th><th className="pr-3 font-semibold">Tope en 1ª</th><th className="pr-3 font-semibold">Tope en {count}ª</th><th className="w-12"><span className="sr-only">Quitar</span></th></tr></thead>
          <tbody className="divide-y divide-white/10 text-gray-200">
            {rows.map(({ name, ratio, index }) => (
              <tr key={index} className={index === used ? 'bg-blue-300/10' : ''}>
                <td className="py-1.5 pr-3">{index === used ? <span className={`${STRONG} !min-h-9 !cursor-default !px-3`}>En uso</span> : <button type="button" onClick={() => change(setRatio(files, 'FINAL', ratio, original))} className={`${PLAIN} !min-h-9 !px-3`}>Usar</button>}</td>
                <td className="py-1.5 pr-3">{list ? <ValueInput numeric={false} label={`Nombre del final ${index + 1}`} value={name} onCommit={value => save(rows.map(row => (row.index === index ? { ...row, name: value.replaceAll('|', ' ').trim() || String(ratio) } : row)))} /> : name}</td>
                <td className="py-1.5 pr-3">{list ? <ValueInput label={`Relación del final ${index + 1}`} value={ratio} onCommit={value => editRatio(index, value)} /> : format(ratio, 3)}</td>
                <td className="pr-3">{format(top(ratio, ratios[0]))} km/h</td>
                <td className="pr-3">{format(top(ratio, ratios.at(-1)))} km/h</td>
                <td><button type="button" disabled={index === used || rows.length < 2} aria-label={`Quitar el final ${name}`} onClick={() => save(rows.filter(row => row.index !== index))} className={`${PLAIN} !px-2`}><TrashIcon className="h-4 w-4" /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-5 grid gap-x-8 gap-y-5 border-t border-white/15 pt-5 lg:grid-cols-2">
        <Goal label="Agregar un final" unit="relación" current={format(final, 3)} action="Agregar" onApply={ratio => add([ratio])} />
        <Goal label={`Agregar uno que en ${count}ª llegue a`} unit="km/h" current={format(top(final, ratios.at(-1)))} action="Agregar" onApply={speed => add([round(top(1, ratios.at(-1)) / speed)])} />
        <Series final={final} onCreate={add} />
      </div>
      {list ? <p className="mt-4 max-w-[75ch] text-sm text-gray-400">Los setups guardan el lugar en la lista, no el número. Por eso los nuevos van al final. Si ordenás la lista o quitás uno, revisá los setups que ya tenías guardados y los del servidor.</p> : null}
      {rows.some((row, index) => rows.slice(0, index).some(other => sameRatio(other.ratio, row.ratio))) ? <p className="mt-2 text-sm text-yellow-200">Hay finales repetidos en la lista.</p> : null}
    </Card>
  );
}
