/* oxlint-disable react/only-export-components */
import { createContext, useContext, useEffect, useState } from 'react';
import { ArrowUturnLeftIcon } from '@heroicons/react/24/outline';
import { iniValue, readIni, setIni, toNumber } from './datos';

export const BUTTON = 'inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 border px-4 py-2 text-sm font-bold transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.98] disabled:cursor-default disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-200';
export const PLAIN = `${BUTTON} border-white/20 bg-black/30 text-gray-200 hover:border-blue-300 hover:text-white`;
export const STRONG = `${BUTTON} border-blue-300 bg-blue-300 text-black hover:bg-white`;
// Versión chica, para que entre todo al lado del gráfico. En el celular la letra queda de 16 px: con menos, el iPhone agranda la página al tocar.
export const SMALL_INPUT = '!min-h-9 !px-2 !py-0.5 lg:!min-h-7 lg:!text-[13px]';
export const SMALL_BUTTON = '!min-h-9 !px-2.5 !py-0.5 !text-[13px] lg:!min-h-7';
const INPUT = 'min-h-10 w-full min-w-0 border bg-black/40 px-3 py-1.5 text-base text-white tabular-nums focus:border-blue-300 focus:outline-none';

export const format = (value, digits = 0) => (Number.isFinite(value) ? value.toLocaleString('es-AR', { minimumFractionDigits: digits, maximumFractionDigits: digits }) : '—');

/** { files, original, change(files) }: los archivos como están ahora, como vinieron y cómo cambiarlos. */
export const Physics = createContext(null);
export const usePhysics = () => useContext(Physics);

const NUMBER = /^-?(\d+([.,]\d*)?|[.,]\d+)$/;

/** Campo que se confirma al salir o con Enter, así un número a medio escribir no toca las físicas. */
export function ValueInput({ value, onCommit, label, numeric = true, changed = false, className = '' }) {
  const [draft, setDraft] = useState(String(value ?? ''));
  const [wrong, setWrong] = useState(false);
  useEffect(() => { setDraft(String(value ?? '')); setWrong(false); }, [value]);
  const commit = () => {
    const text = draft.trim();
    if (text === String(value ?? '').trim()) { setWrong(false); return; }
    if (numeric && !NUMBER.test(text)) { setWrong(true); return; }
    setWrong(false);
    onCommit(numeric ? text.replace(',', '.') : text.replace(/[;\r\n]/g, ''));
  };
  return (
    <input type="text" inputMode={numeric ? 'decimal' : undefined} aria-label={label} aria-invalid={wrong} title={wrong ? 'Escribí un número' : undefined} value={draft} onChange={event => setDraft(event.target.value)} onBlur={commit}
      onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); commit(); } if (event.key === 'Escape') { setDraft(String(value ?? '')); setWrong(false); } }}
      className={`${INPUT} ${wrong ? 'border-red-400' : changed ? 'border-blue-300' : 'border-white/15'} ${className}`} />
  );
}

/** Un valor de un .ini, con el original a la vista cuando cambió. */
export function IniInput({ file, section, name, label, unit, options }) {
  const { files, original, change } = usePhysics();
  const value = iniValue(files[file], section, name);
  const before = iniValue(original[file], section, name);
  if (value === undefined) return <span className="text-sm text-gray-500">No lo usa</span>;
  const changed = value !== before;
  const save = next => change({ ...files, [file]: setIni(files[file], section, name, next) });
  const known = options?.some(([id]) => id === value);
  return (
    <div>
      <div className="flex items-center gap-2">
        {options && known
          ? <select aria-label={label} value={value} onChange={event => save(event.target.value)} className={`${INPUT} ${changed ? 'border-blue-300' : 'border-white/15'}`}>{options.map(([id, text]) => <option key={id} value={id} className="bg-black">{text}</option>)}</select>
          : <ValueInput value={value} label={label} numeric={NUMBER.test(String(before ?? value))} changed={changed} onCommit={save} />}
        {unit ? <span className="w-14 shrink-0 text-sm text-gray-400">{unit}</span> : null}
      </div>
      {changed && before !== undefined ? <button type="button" onClick={() => save(before)} className="mt-1 inline-flex min-h-6 items-center gap-1.5 text-left text-sm text-blue-200 hover:text-white"><ArrowUturnLeftIcon className="h-3.5 w-3.5 shrink-0" />Antes: {options?.find(([id]) => id === before)?.[1] ?? before}</button> : null}
    </div>
  );
}

const Label = ({ title, help }) => <div><p className="font-semibold leading-snug text-gray-100">{title}</p>{help ? <p className="mt-0.5 max-w-[60ch] text-sm leading-snug text-gray-400">{help}</p> : null}</div>;

export function Card({ title, children, actions }) {
  return (
    <section className="border border-racing-border bg-racing-card p-4 sm:p-5">
      {title || actions ? <div className="mb-3 flex flex-wrap items-center justify-between gap-3">{title ? <h4 className="font-racing text-xl font-bold text-white">{title}</h4> : null}{actions}</div> : null}
      {children}
    </section>
  );
}

export function SingleFields({ file, title, sections }) {
  const { files } = usePhysics();
  const rows = Object.entries(sections).flatMap(([section, fields]) => fields.filter(([key]) => iniValue(files[file], section, key) !== undefined).map(field => [section, field]));
  if (!rows.length) return null;
  return (
    <Card title={title}>
      <div className="divide-y divide-white/10">
        {rows.map(([section, [key, name, unit, help, options]]) => (
          <div key={`${section}${key}`} className="grid items-center gap-x-6 gap-y-2 py-3 sm:grid-cols-[minmax(0,1fr)_17rem]">
            <Label title={name} help={help} />
            <IniInput file={file} section={section} name={key} label={name} unit={unit} options={options} />
          </div>
        ))}
      </div>
    </Card>
  );
}

export function AxleFields({ file, title, axles: [front, rear], fields }) {
  const { files } = usePhysics();
  const rows = fields.filter(([key]) => [front, rear].some(section => iniValue(files[file], section, key) !== undefined));
  if (!rows.length) return null;
  const grid = 'grid gap-x-5 gap-y-2 md:grid-cols-[minmax(0,1fr)_12.5rem_12.5rem]';
  return (
    <Card title={title}>
      <div className={`${grid} hidden border-b border-white/15 pb-2 text-sm font-semibold text-blue-200 md:grid`}><span /><span>Adelante</span><span>Atrás</span></div>
      <div className="divide-y divide-white/10">
        {rows.map(([key, name, unit, help]) => (
          <div key={key} className={`${grid} items-center py-3`}>
            <Label title={name} help={help} />
            {[[front, 'Adelante'], [rear, 'Atrás']].map(([section, side]) => <div key={section}><span className="mb-1 block text-sm text-blue-200 md:hidden">{side}</span><IniInput file={file} section={section} name={key} label={`${name}, ${side.toLowerCase()}`} unit={unit} /></div>)}
          </div>
        ))}
      </div>
    </Card>
  );
}

/** Los valores sin ficha propia, con el nombre y el comentario que trae el archivo. */
export function OtherFields({ file, covered, only = () => true }) {
  const { files } = usePhysics();
  const [open, setOpen] = useState(false);
  const sections = readIni(files[file]).filter(section => only(section.name)).map(section => ({ ...section, values: section.values.filter(({ key }) => !covered.has(`${section.name}|${key}`)) })).filter(section => section.values.length && section.name !== 'HEADER');
  if (!sections.length) return null;
  const total = sections.reduce((sum, section) => sum + section.values.length, 0);
  return (
    <details open={open} onToggle={event => setOpen(event.currentTarget.open)} className="border border-racing-border bg-racing-card">
      <summary className="min-h-11 cursor-pointer px-4 py-3 font-semibold text-blue-200 sm:px-5">Todos los demás valores de {file} ({total})</summary>
      {open ? <div className="space-y-6 px-4 pb-5 sm:px-5">{sections.map(section => <RawSection key={section.name} file={file} section={section} />)}</div> : null}
    </details>
  );
}

export function RawSection({ file, section, title = section.name }) {
  return (
    <section>
      <h5 className="border-b border-white/15 pb-1.5 text-sm font-bold text-gray-300">{title}</h5>
      <div className="divide-y divide-white/5">
        {section.values.map(({ key, comment }) => (
          <div key={key} className="grid items-center gap-x-6 gap-y-2 py-2 sm:grid-cols-[minmax(0,1fr)_17rem]">
            <div className="min-w-0"><p className="break-words text-gray-100">{key}</p>{comment ? <p className="max-w-[60ch] break-words text-sm text-gray-400">{comment}</p> : null}</div>
            <IniInput file={file} section={section.name} name={key} label={`${section.name} ${key}`} />
          </div>
        ))}
      </div>
    </section>
  );
}

// Un número para aplicar con un botón.
export function Goal({ label, unit, current, action = 'Aplicar', onApply, help }) {
  const [value, setValue] = useState('');
  const number = Number(value.replace(',', '.'));
  const ready = value.trim() !== '' && number > 0;
  return (
    <form onSubmit={event => { event.preventDefault(); if (ready) { onApply(number); setValue(''); } }}>
      <label className="block font-semibold text-gray-100">{label}
        <span className="mt-1.5 flex items-center gap-2">
          <input type="text" inputMode="decimal" value={value} onChange={event => setValue(event.target.value)} placeholder={current} className="min-h-10 w-full min-w-0 border border-white/15 bg-black/40 px-3 text-base font-normal tabular-nums text-white placeholder:text-gray-500 focus:border-blue-300 focus:outline-none" />
          <span className="shrink-0 text-sm font-normal text-gray-400">{unit}</span>
          <button type="submit" disabled={!ready} className={`${PLAIN} shrink-0`}>{action}</button>
        </span>
      </label>
      {help ? <p className="mt-1 text-sm text-gray-400">{help}</p> : null}
    </form>
  );
}

export const toValue = toNumber;
