import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRightIcon, WrenchScrewdriverIcon } from '@heroicons/react/24/solid';
import { siteApi } from '../services/api';

// Inicio: presentación del taller de puesta a punto, con el taller renderizado de fondo.
// Aparece solo si el Taller está habilitado en Administración.
export default function WorkshopSection() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let active = true;
    siteApi.getSettings().then(({ data }) => { if (active) setEnabled(Boolean(data.data?.taller)); }).catch(() => {});
    return () => { active = false; };
  }, []);
  if (!enabled) return null;
  return (
    <section id="taller" className="home-race-anchor home-race-height race-hero relative flex items-end overflow-hidden bg-black text-white lg:items-center" aria-labelledby="taller-title">
      <picture>
        <source media="(max-width: 1023px)" srcSet="/taller3d/inicio-celular.webp" />
        <img src="/taller3d/inicio.webp" alt="" loading="lazy" className="absolute inset-x-0 top-0 h-[68%] w-full object-cover object-[50%_72%] lg:h-full lg:object-center" />
      </picture>
      <div className="absolute inset-0 bg-gradient-to-t from-black from-[34%] via-black/40 via-[60%] to-transparent lg:bg-gradient-to-r lg:from-black/95 lg:from-0% lg:via-black/60 lg:via-50%" />
      <div className="absolute inset-x-0 top-0 z-20 h-1 bg-gradient-to-r from-transparent via-blue-500 to-transparent" />
      <div className="relative z-10 mx-auto w-full max-w-[1880px] px-5 py-14 sm:px-8 lg:px-10 lg:py-20">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-3 border-l-2 border-blue-400 bg-black/55 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.24em] text-white sm:text-xs"><WrenchScrewdriverIcon className="h-5 w-5 text-blue-300" />Guía de setup</div>
          <h2 id="taller-title" className="mt-6 font-anton text-5xl uppercase leading-[0.92] text-white drop-shadow-2xl sm:text-6xl lg:text-7xl">Taller de <span className="inline-block text-blue-400">puesta a punto</span></h2>
          <p className="mt-6 max-w-xl text-sm leading-relaxed text-gray-200 sm:text-base">Te explicamos qué hace cada ajuste, cómo se siente manejando y qué tocar cuando el auto bloquea, se va de largo o se cruza. Y si entrás desde una PC, tenés un taller 3D para moverlos vos.</p>
          <Link to="/puesta-a-punto" style={{ '--action-glow': 'rgba(37, 99, 235, 0.7)' }} className="event-action-button server-action-button mt-7 inline-flex min-h-12 w-full items-center justify-center gap-3 border border-blue-300 bg-blue-600 px-6 py-3 font-racing text-sm font-bold uppercase text-white shadow-[0_0_30px_rgba(37,99,235,0.4)] transition-colors hover:bg-blue-500 sm:w-auto">Ir al taller<ArrowRightIcon className="h-5 w-5" /></Link>
        </div>
      </div>
    </section>
  );
}
