import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArchiveBoxIcon, ArrowRightIcon, SparklesIcon } from '@heroicons/react/24/solid';

// Cada cuánto se revisa si alguna empieza o termina según sus fechas.
const CHECK_MS = 10000;

// Las dos placas: la del año y la del histórico, cada una con sus ajustes (clave), su estilo y su enlace.
// Los textos de fábrica se usan hasta que se guarden otros en Administración > Wrapped.
export const WRAPPED_BANNERS = {
  anual: { clave: 'placa_wrapped', to: '/wrapped', texto: 'Ya disponible Wrapped 2026', detalle: 'Mirá el resumen del año' },
  historico: { clave: 'placa_historico', to: '/wrapped#historico', texto: 'Ya disponible Wrapped histórico', detalle: 'Todas las temporadas de CADPO' },
};

export const readWrappedBanner = (type, settings) => {
  const { clave, texto, detalle } = WRAPPED_BANNERS[type];
  return {
    on: Boolean(settings?.[clave]),
    texto: settings?.[`${clave}_texto`] || texto,
    detalle: settings?.[`${clave}_detalle`] ?? detalle,
    desde: settings?.[`${clave}_desde`] || '',
    hasta: settings?.[`${clave}_hasta`] || '',
  };
};

export const isWrappedBannerActive = (type, settings, now = Date.now()) => {
  const { on, desde, hasta } = readWrappedBanner(type, settings);
  return Boolean(settings?.wrapped) && on && (!desde || now >= Date.parse(desde)) && (!hasta || now < Date.parse(hasta));
};

export const wrappedBannerClass = type => `wrapped-banner ${type === 'historico' ? 'is-historic' : ''}`;

// Lo que se ve adentro de la placa. También lo usa la vista previa de Administración.
export function WrappedBannerContent({ type, texto, detalle }) {
  const historic = type === 'historico';
  const Icon = historic ? ArchiveBoxIcon : SparklesIcon;
  const words = String(texto || '').trim().split(/\s+/);
  const total = words.join(' ').length || 1;
  let index = 0;
  return (
    <>
      {historic ? <span className="wrapped-banner-checks" aria-hidden="true" /> : (
        <span className="wrapped-banner-stars" aria-hidden="true">
          {Array.from({ length: 8 }, (_, star) => <SparklesIcon key={star} />)}
        </span>
      )}
      <span className="relative flex min-w-0 items-center gap-3 sm:gap-5" aria-hidden="true">
        <Icon className="wrapped-banner-spark h-6 w-6 shrink-0 sm:h-8 sm:w-8" />
        <span className="flex min-w-0 flex-col items-center lg:flex-row lg:gap-5">
          <strong className="wrapped-banner-title" style={{ '--wrapped-chars': total }}>
            {words.map((word, wordIndex) => (
              <span key={wordIndex} className={`inline-flex ${/^(wrapped|hist[oó]rico|\d{4})$/i.test(word) ? 'is-gold' : ''}`}>
                {[...word].map((letter, letterIndex) => (
                  <span key={letterIndex} className="wrapped-banner-letter" style={{ '--i': index++ }}><span>{letter}</span></span>
                ))}
              </span>
            ))}
          </strong>
          {detalle ? <span className="wrapped-banner-detail min-w-0 max-w-full truncate text-[13px] font-semibold leading-4 lg:border-l lg:border-current lg:pl-5 lg:text-lg">{detalle}</span> : null}
        </span>
        <ArrowRightIcon className="wrapped-banner-arrow h-5 w-5 shrink-0 sm:h-6 sm:w-6" />
      </span>
    </>
  );
}

// Placas del Inicio que anuncian el Wrapped. Se manejan desde Administración > Wrapped; si están las dos, va una debajo de la otra.
export default function WrappedBanner({ settings }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const clock = window.setInterval(() => setNow(Date.now()), CHECK_MS);
    return () => window.clearInterval(clock);
  }, []);

  const active = Object.keys(WRAPPED_BANNERS).filter(type => isWrappedBannerActive(type, settings, now));
  const count = active.length;
  useEffect(() => {
    if (!count) return undefined;
    document.documentElement.style.setProperty('--cadpo-wrapped-banner-height', `${count * 3.5}rem`);
    return () => document.documentElement.style.removeProperty('--cadpo-wrapped-banner-height');
  }, [count]);

  return active.map(type => {
    const { texto, detalle } = readWrappedBanner(type, settings);
    return (
      <Link key={type} to={WRAPPED_BANNERS[type].to} className={wrappedBannerClass(type)} aria-label={[texto, detalle].filter(Boolean).join('. ')}>
        <WrappedBannerContent type={type} texto={texto} detalle={detalle} />
      </Link>
    );
  });
}
