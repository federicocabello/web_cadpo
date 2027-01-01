import { PlusIcon, TrashIcon } from '@heroicons/react/24/outline';
import { formatPrice } from '../utils/currency';

// Aumentos del precio base por lugares completados. Vacío: el precio base vale para todos.
export default function PriceStepsEditor({ basePrice, limit, occupied, steps, onChange }) {
  const sorted = steps.filter(step => Number(step.lugares) > 0 && step.precio !== '')
    .map(step => ({ lugares: Number(step.lugares), precio: Number(step.precio) }))
    .sort((a, b) => a.lugares - b.lugares);
  const tiers = [{ lugares: 0, precio: Number(basePrice || 0) }, ...sorted];
  const change = (index, field, value) => onChange(steps.map((step, position) => (position === index ? { ...step, [field]: value } : step)));
  const add = () => {
    const last = tiers[tiers.length - 1];
    const suggested = last.lugares ? last.lugares + 5 : 20;
    onChange([...steps, { lugares: suggested < (Number(limit) || Infinity) ? String(suggested) : '', precio: '' }]);
  };
  return (
    <fieldset className="border border-yellow-400/25 bg-yellow-400/5 p-5">
      <legend className="px-2 text-sm font-semibold text-yellow-200">Aumentos por lugares completados</legend>
      <p className="text-sm text-gray-400">{steps.length ? 'El precio sube solo cuando se completan los lugares que pongas. Cuentan los pagos confirmados y los inscriptos manuales, igual que el contador público.' : `Sin aumentos: todos pagan el precio base (${formatPrice(basePrice)}).`}</p>
      {steps.length ? <div className="mt-4 space-y-3">
        {steps.map((step, index) => (
          <div key={index} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-3">
            <label><span className="text-sm text-gray-300">Al completar (lugares)</span><input type="number" min="1" max={Number(limit) ? Math.max(1, Number(limit) - 1) : undefined} step="1" value={step.lugares} onChange={event => change(index, 'lugares', event.target.value)} className="input-field mt-2" required/></label>
            <label><span className="text-sm text-gray-300">Pasa a costar ($)</span><input type="number" min="0" step="0.01" value={step.precio} onChange={event => change(index, 'precio', event.target.value)} className="input-field mt-2" required/></label>
            <button type="button" onClick={() => onChange(steps.filter((_, position) => position !== index))} className="flex h-12 w-12 items-center justify-center border border-racing-border text-gray-400 transition-colors hover:border-red-400 hover:text-red-300" aria-label={`Quitar el aumento ${index + 1}`} title="Quitar"><TrashIcon className="h-5 w-5"/></button>
          </div>
        ))}
      </div> : null}
      <button type="button" onClick={add} className="mt-4 inline-flex min-h-11 items-center gap-2 border border-yellow-400/50 px-4 text-sm font-bold text-yellow-200 transition-colors hover:bg-yellow-400 hover:text-black"><PlusIcon className="h-5 w-5"/>Agregar aumento</button>
      {sorted.length ? <div className="mt-4 border-t border-yellow-400/20 pt-4">
        <p className="text-sm font-semibold text-gray-300">Así queda</p>
        <ul className="mt-2 flex flex-wrap gap-2 text-sm">
          {tiers.map((tier, index) => {
            const until = tiers[index + 1]?.lugares ?? (Number(limit) || Infinity);
            const active = occupied >= tier.lugares && occupied < until;
            return <li key={index} className={`border px-3 py-2 ${active ? 'border-yellow-400 text-yellow-200' : 'border-racing-border text-gray-400'}`}>{until === Infinity ? `Desde el lugar ${tier.lugares + 1}` : `Lugares ${tier.lugares + 1} a ${until}`}: <strong className="text-white">{formatPrice(tier.precio)}</strong>{active ? ' (ahora)' : ''}</li>;
          })}
        </ul>
      </div> : null}
    </fieldset>
  );
}
