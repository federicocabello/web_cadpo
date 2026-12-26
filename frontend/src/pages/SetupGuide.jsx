import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { ComputerDesktopIcon, WrenchScrewdriverIcon } from '@heroicons/react/24/outline';
import HeaderDropdown from '../components/HeaderDropdown';
import { Figure } from '../components/SetupFigures';
import { setupTopics } from '../data/setupGuide';
import { adjustmentNames, setupSections } from '../data/setupSections';
import { workshopApi } from '../services/api';
import SectionIcon from '../workshop3d/SectionIcon';

// La parte 3D es pesada: se baja solo en PC y al entrar a esta página.
const WorkshopUnavailable = () => <p className="border border-racing-border bg-racing-card p-6 text-base text-gray-300">No se pudo abrir el taller 3D. Actualizá la página para probar de nuevo. Abajo tenés la guía detallada.</p>;
const Workshop3D = lazy(() => import('../workshop3d/Workshop3D').catch(() => ({ default: WorkshopUnavailable })));
// PC: tiene mouse y no es un celular (algunos Android dicen tener mouse, por eso se mira también el navegador).
// En celulares y tabletas queda la guía con textos y dibujos.
const PC_QUERY = '(hover: hover) and (pointer: fine)';
const MOBILE = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
const subscribeToPc = notify => {
  const query = window.matchMedia(PC_QUERY);
  query.addEventListener('change', notify);
  return () => query.removeEventListener('change', notify);
};
const isPc = () => !MOBILE && window.matchMedia(PC_QUERY).matches;

const ANCHOR = 'scroll-mt-[calc(var(--cadpo-header-height)+1.5rem)]';

const SECTIONS = setupSections.map(section => ({ ...section, topics: section.temas.map(id => setupTopics.find(topic => topic.id === id)) }));

// Baja hasta una parte de la guía con animación.
const scrollToGuide = event => {
  event.preventDefault();
  const target = document.getElementById(event.currentTarget.hash.slice(1));
  target?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  target?.focus({ preventScroll: true });
};

function Topic({ topic }) {
  // A lo ancho: los textos a la izquierda y el dibujo a la derecha. Lo que no tiene dibujo va debajo del texto anterior.
  const rows = [];
  topic.secciones.forEach(section => { if (section.figura || section.imagen || !rows.length) rows.push([section]); else rows.at(-1).push(section); });
  return (
    <article id={topic.id} tabIndex={-1} aria-labelledby={`${topic.id}-titulo`} className={`${ANCHOR} outline-none border-t border-blue-300/30 pt-8`}>
      <h2 id={`${topic.id}-titulo`} className="text-balance font-anton font-normal text-4xl uppercase leading-none text-white sm:text-5xl">{topic.titulo}</h2>
      <p className="mt-4 max-w-[65ch] text-lg leading-relaxed text-blue-100">{topic.resumen}</p>

      {rows.map(([main, ...others]) => (
        <div key={main.titulo} className="mt-10 grid items-start gap-x-12 gap-y-6 xl:grid-cols-2">
          <div className="space-y-10">
            {[main, ...others].map(section => (
              <section key={section.titulo}>
                <h3 className="font-racing text-2xl font-bold text-white">{section.titulo}</h3>
                <div className="mt-3 max-w-[70ch] space-y-4 text-base leading-relaxed text-gray-300">{section.parrafos.map(text => <p key={text}>{text}</p>)}</div>
              </section>
            ))}
          </div>
          {main.figura ? <Figure caption={main.epigrafe}>{main.figura}</Figure> : null}
          {main.imagen ? (
            <figure className="border border-racing-border bg-[#0d0d10]">
              <img src={`/taller3d/guia/${main.imagen.src}`} alt={main.imagen.alt} width="1200" height="675" loading="lazy" className="block h-auto w-full" />
              <figcaption className="border-t border-racing-border px-4 py-3 text-sm leading-relaxed text-gray-400 sm:px-6">{main.epigrafe}</figcaption>
            </figure>
          ) : null}
        </div>
      ))}

      <div className="mt-10 grid items-start gap-x-12 gap-y-10 xl:grid-cols-2">
        <section>
          <h3 className="font-racing text-2xl font-bold text-white">Cómo ajustarlo en pista</h3>
          <ol className="mt-4 max-w-[70ch] space-y-4">
            {topic.pasos.map((step, index) => (
              <li key={step} className="flex gap-4 text-base leading-relaxed text-gray-300">
                <span className="w-6 shrink-0 font-racing text-2xl font-bold leading-7 text-blue-300" aria-hidden="true">{index + 1}</span>{step}
              </li>
            ))}
          </ol>
        </section>
        <section>
          <h3 className="font-racing text-2xl font-bold text-white">Qué sentís y qué tocar</h3>
          <dl className="mt-4 divide-y divide-racing-border border-y border-racing-border">
            {topic.sintomas.map(({ siente, cambio }) => (
              <div key={siente} className="grid gap-1 py-4 md:grid-cols-2 md:gap-8">
                <dt className="font-semibold leading-relaxed text-white">{siente}</dt>
                <dd className="leading-relaxed text-gray-300">{cambio}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      {topic.nota ? <p className="mt-8 max-w-[70ch] bg-blue-300/10 p-5 text-base leading-relaxed text-blue-50">{topic.nota}</p> : null}
    </article>
  );
}

// En PC el taller entra entero en la pantalla, debajo del menú y del encabezado.
const WORKSHOP_HEIGHT = 'lg:h-[calc(100svh-var(--cadpo-header-height)-8.5rem)] lg:min-h-[600px]';

// Encabezado como el de Resultados: categoría, campeonato y las marcas para elegir el auto.
function Header({ championships, championship, car, onChampionship, onCar }) {
  return (
    <header className="relative z-30 border-b border-l-4 border-b-blue-300/30 border-l-blue-300 bg-[linear-gradient(110deg,#0c1829_0%,#0e1118_45%,#0b0b0d_100%)] px-4 py-4 sm:px-6 lg:flex lg:min-h-[8.5rem] lg:items-center">
      <div className="flex w-full flex-wrap items-center gap-x-8 gap-y-4">
        <div className="flex min-w-0 flex-1 basis-72 items-center gap-4">
          {championship?.categoria_logo ? <img src={championship.categoria_logo} alt="" className="h-16 w-20 shrink-0 object-contain drop-shadow-[0_0_18px_rgba(0,0,0,0.6)] sm:h-20 sm:w-28" /> : <WrenchScrewdriverIcon className="h-12 w-12 shrink-0 text-blue-300" aria-hidden="true" />}
          <div className="min-w-0">
            {championship ? <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-300">Taller de puesta a punto</p> : null}
            <h1 className="font-racing text-2xl font-bold uppercase leading-tight text-white sm:text-3xl">{championship?.categoria || 'Taller de puesta a punto'}</h1>
            {championship ? <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Temporada {championship.temporada} · {championship.anio}</p> : null}
          </div>
        </div>
        {championships.length > 1 ? (
          <div className="w-full sm:w-72"><HeaderDropdown label="Campeonato" icon={WrenchScrewdriverIcon} accent="blue" imageClass="h-8 w-11" value={championship.id} onChange={onChampionship} options={championships.map(item => ({ value: item.id, image: item.categoria_logo || '', label: `${item.categoria} · T${item.temporada} · ${item.anio}` }))} /></div>
        ) : null}
        {car ? (
          <div role="group" aria-label="Elegir auto" className="flex max-w-full gap-2 overflow-x-auto">
            {championship.autos.map(item => {
              const selected = item.id === car.id;
              return (
                <button key={item.id} type="button" aria-pressed={selected} aria-label={`${item.marca} ${item.modelo}`} title={`${item.marca} ${item.modelo}`} onClick={() => onCar(item.id)} className={`flex w-[5.5rem] shrink-0 flex-col items-center gap-1.5 border px-1.5 py-2 transition-[transform,background-color,border-color] duration-150 active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-200 ${selected ? 'border-blue-300 bg-blue-300/15 text-white' : 'border-white/10 bg-black/40 text-gray-300 hover:border-white/40 hover:text-white'}`}>
                  {item.logo ? <img src={item.logo} alt="" className={`h-10 w-14 object-contain ${selected ? '' : 'opacity-70'}`} /> : <span className="flex h-10 items-center font-racing text-sm font-bold">{item.marca}</span>}
                  <span className="w-full truncate text-center text-xs font-semibold leading-tight">{item.modelo}</span>
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
    </header>
  );
}

// Taller de puesta a punto: guía propia de CADPO, con cada ajuste explicado en texto y dibujos.
export default function SetupGuide() {
  const { hash } = useLocation();
  const pc = useSyncExternalStore(subscribeToPc, isPc);
  const [searchParams, setSearchParams] = useSearchParams();
  const [workshop, setWorkshop] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    workshopApi.get().then(({ data }) => { if (active) setWorkshop(data.data); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);

  // Se elige por la dirección (?campeonato=…&auto=…), así se puede compartir. Sin nada elegido, el primero.
  const championships = workshop?.campeonatos || [];
  const championship = championships.find(item => String(item.id) === searchParams.get('campeonato')) || championships[0];
  const car = championship?.autos.find(item => String(item.id) === searchParams.get('auto')) || championship?.autos[0];
  const choose = values => setSearchParams({ campeonato: String(championship?.id), ...(car ? { auto: String(car.id) } : {}), ...values }, { replace: true, preventScrollReset: true });

  // Entra desde arriba, o directo al tema si el enlace lo trae.
  useEffect(() => {
    const target = hash ? document.getElementById(decodeURIComponent(hash.slice(1))) : null;
    if (target) target.scrollIntoView({ behavior: 'instant' });
    else window.scrollTo({ top: 0, behavior: 'instant' });
  }, [hash, workshop]);

  if (!workshop && !failed) return <div role="status" aria-label="Cargando" className="flex h-[60svh] items-center justify-center"><div className="h-10 w-10 animate-spin rounded-full border-2 border-blue-300 border-t-transparent" /></div>;
  if (workshop && !workshop.activo) {
    return (
      <div className="mx-auto max-w-[1280px] px-5 py-20 sm:px-8">
        <WrenchScrewdriverIcon className="h-14 w-14 text-blue-300" aria-hidden="true" />
        <h1 className="mt-6 text-balance font-anton font-normal text-5xl uppercase leading-none text-white sm:text-6xl">El taller está cerrado</h1>
        <p className="mt-5 max-w-[60ch] text-lg leading-relaxed text-gray-300">La puesta a punto no está habilitada en este momento. Cuando la abramos vas a ver el botón Taller en el menú.</p>
      </div>
    );
  }

  return (
    <div className="animate-fade-in">
      <Header championships={championships} championship={championship} car={pc ? car : null} onChampionship={id => setSearchParams({ campeonato: String(id) }, { replace: true, preventScrollReset: true })} onCar={id => choose({ auto: String(id) })} />

      {pc && car ? (
        <div className={WORKSHOP_HEIGHT}>
          <Suspense fallback={<div className="flex h-[60svh] items-center justify-center bg-[#10141c] lg:h-full"><div className="h-10 w-10 animate-spin rounded-full border-2 border-blue-300 border-t-transparent" /></div>}><Workshop3D car={car} adjustments={championship.ajustes} sound={championship.sonido} onGuide={scrollToGuide} /></Suspense>
        </div>
      ) : null}

      <div className="px-4 py-10 sm:px-6 lg:py-14">
        {pc && !car ? <p className="mb-14 border border-racing-border bg-racing-card p-6 text-base text-gray-300">{failed ? 'No se pudo abrir el taller 3D. Actualizá la página para probar de nuevo.' : 'Ahora no hay autos en el taller 3D.'} Abajo tenés la guía detallada.</p> : null}
        {pc ? null : (
          <div className="mb-14 space-y-5">
            <div className="flex items-start gap-4 border border-blue-300/40 bg-blue-400/10 p-5">
              <ComputerDesktopIcon className="h-8 w-8 shrink-0 text-blue-300" aria-hidden="true" />
              <div>
                <h2 className="font-racing text-xl font-bold leading-snug text-white">El taller 3D está disponible solo en PC</h2>
                <p className="mt-1 text-base leading-relaxed text-gray-300">Entrá desde una computadora para acercarte al auto y mover cada ajuste. Acá abajo tenés toda la guía con textos e imágenes.</p>
              </div>
            </div>
            {championship ? <p className="text-base leading-relaxed text-gray-300">{championship.ajustes.length ? <>En este campeonato podés tocar: <strong className="font-semibold text-white">{championship.ajustes.map(id => adjustmentNames[id]).join(', ')}</strong>.</> : 'Este campeonato corre con setup fijo.'}</p> : null}
          </div>
        )}

        <h2 id="guia" tabIndex={-1} className={`${ANCHOR} text-balance font-anton font-normal text-4xl uppercase leading-none text-white outline-none sm:text-5xl`}>Guía detallada</h2>

        <div className="mt-8 lg:grid lg:grid-cols-[270px_minmax(0,1fr)] lg:gap-14">
          <nav aria-label="Temas de la guía" className="mb-12 grid gap-4 [scrollbar-color:#3f3f46_transparent] [scrollbar-width:thin] sm:grid-cols-2 lg:sticky lg:top-[calc(var(--cadpo-header-height)+1.5rem)] lg:mb-0 lg:gap-3 lg:max-h-[calc(100svh-var(--cadpo-header-height)-3rem)] lg:grid-cols-1 lg:self-start lg:overflow-y-auto lg:pr-2">
            {SECTIONS.map(section => (
              <section key={section.id} aria-labelledby={`temas-${section.id}`} className="border border-racing-border bg-racing-card">
                <h3 id={`temas-${section.id}`} className="border-b border-racing-border bg-blue-300/10 px-4 py-2 font-racing text-lg font-bold leading-tight text-blue-200">{section.titulo}</h3>
                <ul className="divide-y divide-white/5">
                  {section.topics.map(topic => (
                    <li key={topic.id}>
                      <a href={`#${topic.id}`} onClick={scrollToGuide} className="group flex min-h-11 items-center gap-3 px-4 py-2 text-base lg:min-h-10 lg:py-1.5 font-semibold leading-tight text-gray-200 transition-colors duration-150 hover:bg-blue-300 hover:text-black focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-200">
                        <SectionIcon id={topic.id} className="h-6 w-6 shrink-0 text-blue-300 transition-colors duration-150 group-hover:text-black" />{topic.titulo}
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </nav>
          <div className="min-w-0 space-y-20">{SECTIONS.flatMap(section => section.topics).map(topic => <Topic key={topic.id} topic={topic} />)}</div>
        </div>
      </div>
    </div>
  );
}
