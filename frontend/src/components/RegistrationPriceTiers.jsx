import { FireIcon, LockClosedIcon } from '@heroicons/react/24/solid';
import { formatPrice } from '../utils/currency';
import { getPriceTiers, placesLeftText } from '../utils/registrationPricing';

// Precio de la inscripción por tramos: cuánto sale ahora, cuántos lugares quedan y a cuánto pasa después.
export default function RegistrationPriceTiers({ form, upcoming }) {
  const tiers = getPriceTiers(form);
  const currentIndex = tiers.findIndex(tier => tier.actual);
  if (currentIndex < 0) return null;
  const current = tiers[currentIndex];
  const next = tiers[currentIndex + 1];
  const size = current.hasta - current.desde + 1;
  return (
    <section className="mt-3 border border-yellow-400/40 bg-gradient-to-r from-yellow-400/[0.14] to-black/40 p-4 sm:p-6" aria-label="Precio de la inscripción según los lugares">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:items-center lg:gap-8">
        <div>
          <p className="font-racing text-sm font-bold uppercase tracking-wide text-yellow-300">{upcoming ? 'Precio al abrir la inscripción' : 'Precio actual'}</p>
          <p className="font-racing text-5xl font-bold leading-none text-white">{formatPrice(current.precio)}</p>
          {next ? <>
            <p className="mt-3 flex items-start gap-2 text-base font-semibold text-white"><FireIcon className="mt-0.5 h-5 w-5 shrink-0 text-orange-400"/>{placesLeftText(current.quedan)} a este precio</p>
            <div className="mt-2 h-2 overflow-hidden bg-white/15" aria-hidden="true"><div className="h-full bg-yellow-400" style={{ width: `${((size - current.quedan) / size) * 100}%` }}/></div>
            <p className="mt-2 text-sm text-gray-300">{current.quedan === 1 ? 'Cuando se ocupe' : 'Cuando se completen'}, la inscripción pasa a <strong className="whitespace-nowrap text-yellow-300">{formatPrice(next.precio)}</strong>. Anotate antes y pagá menos.</p>
          </> : Number.isFinite(current.quedan) ? <p className="mt-3 text-base font-semibold text-white">{placesLeftText(current.quedan)} para completar el campeonato.</p> : null}
        </div>
        <ol className="grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))]">
          {tiers.map(tier => (
            <li key={tier.desde} aria-current={tier.actual ? 'step' : undefined} className={`relative flex items-center justify-between gap-2 border px-3 py-3 sm:px-4 sm:flex-col sm:items-start sm:justify-start sm:gap-1 ${tier.actual ? 'border-yellow-400 bg-yellow-400 text-black' : tier.completo ? 'border-red-500/50 bg-black/60 text-gray-400' : 'border-white/20 bg-black/40 text-gray-300'}`}>
              {tier.completo ? <strong className="absolute -top-3.5 left-3 whitespace-nowrap bg-red-600 px-2 py-0.5 text-xs font-bold text-white">Todo vendido</strong> : null}
              <span className={`whitespace-nowrap text-sm font-semibold ${tier.completo ? 'line-through' : ''}`}>{tier.hasta === Infinity ? `Desde el lugar ${tier.desde}` : tier.desde === tier.hasta ? `Lugar ${tier.desde}` : `Lugares ${tier.desde} a ${tier.hasta}`}</span>
              <span className={`ml-auto whitespace-nowrap font-racing text-xl font-bold leading-none sm:ml-0 sm:text-2xl ${tier.completo ? 'line-through decoration-red-500 decoration-2' : tier.actual ? '' : 'text-white'}`}>{formatPrice(tier.precio)}</span>
              <span className="flex w-[4.5rem] shrink-0 items-center justify-end gap-1 text-xs font-bold sm:w-auto">{tier.completo ? <LockClosedIcon className="h-4 w-4 text-red-400" aria-hidden="true"/> : tier.actual ? (upcoming ? 'Primero' : 'Ahora') : 'Después'}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
