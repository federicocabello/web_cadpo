import { formatPrice } from '../utils/currency';

// Mismos colores que marca la columna "Diseño elegido" para cada tipo de diseño.
const planColors = {
  diseno_liga: 'text-violet-300',
  diseno_oficial: 'text-sky-300',
  personalizado: 'text-cyan-300',
};

// Lo que tiene que abonar un piloto: la inscripción (editable, en verde) y, aparte, el adicional por el diseño.
export default function RegistrationAmount({ name, value, plan, onChange }) {
  const extra = Number(plan.precio_adicional || 0);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold">
      <label className="flex items-center gap-2 text-green-400">
        <span>Inscripción</span>
        <span className="relative block w-20">
          <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 font-racing text-sm font-bold" aria-hidden="true">$</span>
          <input type="number" min="0" step="1" value={value} onChange={event => onChange(event.target.value)} onWheel={event => event.currentTarget.blur()} className="input-field w-full py-0.5 pl-6 pr-1 font-racing text-sm font-bold text-green-400" aria-label={`Precio de inscripción de ${name}`}/>
        </span>
      </label>
      {extra > 0 ? <>
        <span className={`flex items-baseline gap-1.5 whitespace-nowrap ${planColors[plan.id] || 'text-gray-300'}`}>
          {plan.titulo}<span className="font-racing text-sm font-bold">+ {formatPrice(extra)}</span>
        </span>
        <span className="flex items-baseline gap-1.5 whitespace-nowrap text-gray-300">
          Total<strong className="font-racing text-base font-bold text-white">{formatPrice(Number(value || 0) + extra)}</strong>
        </span>
      </> : null}
    </div>
  );
}
