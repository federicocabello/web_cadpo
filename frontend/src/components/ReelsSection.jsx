import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeftIcon, ChevronRightIcon, EyeIcon, PlayIcon, XMarkIcon } from '@heroicons/react/24/solid';
import { tiktokApi } from '../services/api';
import TikTokIcon from './TikTokIcon';
import InstagramIcon from './InstagramIcon';

const INSTAGRAM_URL = 'https://www.instagram.com/cadpotorneos';
const AUTOPLAY_MS = 5000;
const SIDE_CARDS = 3; // reels visibles a cada lado del central
const SWIPE_PX = 40;

const formatViews = value => new Intl.NumberFormat('es-AR', { notation: 'compact', maximumFractionDigits: 1 }).format(value);

// Distancia de un reel al central, dando la vuelta para que la galería no tenga fin.
const offsetOf = (index, active, total) => {
  let offset = index - active;
  if (offset > total / 2) offset -= total;
  if (offset < -total / 2) offset += total;
  return offset;
};

function ReelPlayer({ reel, onClose }) {
  useEffect(() => {
    const close = event => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', close);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', close); document.body.style.overflow = ''; };
  }, [onClose]);

  // Fuera de la sección, para quedar por encima del encabezado.
  return createPortal(<div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Reel de CADPO" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="relative aspect-[9/16] h-[min(88dvh,calc((100vw-2rem)*16/9))] max-w-full animate-fade-in overflow-hidden border border-white/15 bg-black shadow-[0_25px_90px_rgba(0,0,0,0.9)]">
      <iframe src={`https://www.tiktok.com/player/v1/${reel.id}?autoplay=1&description=1&music_info=1&rel=0`} title="Reel de CADPO" allow="autoplay; encrypted-media; fullscreen; picture-in-picture; web-share" allowFullScreen className="h-full w-full"/>
    </div>
    <button type="button" onClick={onClose} aria-label="Cerrar" className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center border border-white/25 bg-black/70 text-white transition hover:border-white hover:bg-white hover:text-black sm:right-6 sm:top-6"><XMarkIcon className="h-6 w-6"/></button>
  </div>, document.body);
}

const FOLLOW_BUTTON = 'inline-flex h-11 items-center gap-2 border bg-black/60 px-4 font-racing text-sm font-bold uppercase text-white transition hover:border-white hover:bg-white hover:text-black';
const ARROW_BUTTON = 'flex h-11 w-11 items-center justify-center border border-white/20 bg-black/50 text-white transition hover:border-racing-red hover:text-racing-red';

// Galería con los reels de CADPO: arranca con el del medio al frente y va pasando hacia los costados.
// Si todavía no hay ninguno, la sección no se muestra.
export default function ReelsSection() {
  const [data, setData] = useState(null);
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(null);
  const [paused, setPaused] = useState(false);
  const swipe = useRef(null);
  const closePlayer = useCallback(() => setPlaying(null), []);
  const total = data?.reels?.length || 0;

  useEffect(() => {
    let active = true;
    tiktokApi.getReels().then(({ data: response }) => {
      if (!active) return;
      setData(response.data);
      setActive(Math.floor((response.data?.reels?.length || 1) / 2));
    }).catch(() => { /* sin reels, la sección no aparece */ });
    return () => { active = false; };
  }, []);

  const move = useCallback(step => setActive(current => (current + step + total) % total), [total]);

  // Pasa solo mientras nadie la esté usando ni mirando un reel.
  useEffect(() => {
    if (total < 2 || paused || playing || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const timer = window.setInterval(() => { if (!document.hidden) move(1); }, AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [total, paused, playing, move]);

  if (!total) return null;
  const profile = `https://www.tiktok.com/@${data.account}`;

  const onPointerDown = event => { swipe.current = { x: event.clientX, moved: false }; };
  const onPointerMove = event => {
    if (!swipe.current || swipe.current.moved || Math.abs(event.clientX - swipe.current.x) < SWIPE_PX) return;
    swipe.current.moved = true;
    move(event.clientX < swipe.current.x ? 1 : -1);
  };
  const onCardClick = (index, offset) => {
    if (swipe.current?.moved) return;
    if (offset === 0) setPlaying(data.reels[index]);
    else setActive(index);
  };

  return <section id="reels" className="relative isolate scroll-mt-20 overflow-hidden bg-[#060708] py-12 sm:py-16" aria-labelledby="reels-title" aria-roledescription="carrusel">
    <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_50%_60%,rgba(230,57,70,0.14),transparent_45%)]"/>
    <div className="mx-auto w-full max-w-[1880px] px-5 sm:px-8 lg:px-10 xl:px-10">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-3 border-l-2 border-racing-red bg-black/55 px-4 py-2 text-xs font-bold uppercase tracking-[0.22em] text-white"><span className="h-2 w-2 animate-pulse rounded-full bg-racing-red"/>Nuestro contenido</div>
          <h2 id="reels-title" className="mt-4 font-anton text-5xl uppercase leading-[0.92] text-white sm:text-6xl lg:text-7xl">Mirá nuestros <span className="text-racing-red">reels</span></h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a href={INSTAGRAM_URL} target="_blank" rel="noreferrer" className={`${FOLLOW_BUTTON} border-fuchsia-400/60`}><InstagramIcon className="h-5 w-5"/>Seguinos en Instagram</a>
          <a href={profile} target="_blank" rel="noreferrer" className={`${FOLLOW_BUTTON} border-cyan-300/60`}><TikTokIcon className="h-5 w-5"/>Seguinos en TikTok</a>
        </div>
      </div>

      <div className="reels-stage relative mt-10 h-[var(--reel-h)] touch-pan-y select-none" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={() => { window.setTimeout(() => { swipe.current = null; }, 0); }} onPointerCancel={() => { swipe.current = null; }}
        onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
        {data.reels.map((reel, index) => {
          const offset = offsetOf(index, active, total);
          const distance = Math.abs(offset);
          const hidden = distance > SIDE_CARDS;
          return <button key={reel.id} type="button" onClick={() => onCardClick(index, offset)} tabIndex={hidden ? -1 : 0} aria-hidden={hidden || undefined}
            aria-label={offset === 0 ? `Ver reel: ${reel.description || 'CADPO'}` : `Pasar al reel: ${reel.description || 'CADPO'}`}
            style={{ transform: `translateX(calc(-50% + ${offset} * var(--reel-gap))) scale(${1 - distance * 0.14})`, zIndex: 10 - distance, opacity: hidden ? 0 : 1 - distance * 0.22 }}
            className={`group absolute left-1/2 top-0 aspect-[9/16] h-full overflow-hidden border bg-racing-card text-left shadow-[0_20px_60px_rgba(0,0,0,0.7)] transition-[transform,opacity,border-color] duration-500 ease-out ${offset === 0 ? 'border-racing-red/70' : 'border-white/10'} ${hidden ? 'pointer-events-none' : ''}`}>
            {reel.cover === false
              ? <span className="absolute inset-0 flex items-center justify-center bg-[radial-gradient(circle_at_50%_35%,rgba(230,57,70,0.35),#0b0b0d_70%)]"><img src="/logo.png" alt="" draggable="false" className="w-2/3 opacity-80"/></span>
              : <img src={tiktokApi.coverUrl(reel.id)} alt="" loading="lazy" draggable="false" className="absolute inset-0 h-full w-full object-cover"/>}
            <span className={`absolute inset-0 bg-gradient-to-t from-black/95 via-black/20 to-black/10 transition-opacity duration-500 ${offset === 0 ? '' : 'bg-black/40'}`}/>
            {offset === 0 ? <span className="absolute left-1/2 top-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white ring-1 ring-white/40 backdrop-blur-sm transition group-hover:scale-110 group-hover:bg-racing-red"><PlayIcon className="ml-1 h-8 w-8"/></span> : null}
            <span className={`absolute inset-x-0 bottom-0 p-3 transition-opacity duration-500 ${offset === 0 ? 'opacity-100' : 'opacity-0'}`}>
              {reel.views ? <span className="mb-1.5 inline-flex items-center gap-1 text-xs font-bold text-white"><EyeIcon className="h-4 w-4"/>{formatViews(reel.views)}</span> : null}
              <span className="line-clamp-2 text-[13px] font-semibold leading-snug text-white [text-shadow:0_1px_3px_#000]">{reel.description}</span>
            </span>
          </button>;
        })}
      </div>

      {total > 1 ? <div className="mt-6 flex items-center justify-center gap-4">
        <button type="button" onClick={() => move(-1)} aria-label="Reel anterior" className={ARROW_BUTTON}><ChevronLeftIcon className="h-5 w-5"/></button>
        <div className="flex items-center gap-2">{data.reels.map((reel, index) => <button key={reel.id} type="button" onClick={() => setActive(index)} aria-label={`Ir al reel ${index + 1}`} aria-current={index === active || undefined} className={`h-2 rounded-full transition-all duration-300 ${index === active ? 'w-6 bg-racing-red' : 'w-2 bg-white/30 hover:bg-white/60'}`}/>)}</div>
        <button type="button" onClick={() => move(1)} aria-label="Reel siguiente" className={ARROW_BUTTON}><ChevronRightIcon className="h-5 w-5"/></button>
      </div> : null}
    </div>
    {playing ? <ReelPlayer reel={playing} onClose={closePlayer}/> : null}
  </section>;
}
