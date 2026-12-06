import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeftIcon, ChevronRightIcon, EyeIcon, PlayIcon, XMarkIcon } from '@heroicons/react/24/solid';
import { tiktokApi } from '../services/api';
import TikTokIcon from './TikTokIcon';

const formatViews = value => new Intl.NumberFormat('es-AR', { notation: 'compact', maximumFractionDigits: 1 }).format(value);

function ReelPlayer({ reel, onClose }) {
  useEffect(() => {
    const close = event => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', close);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', close); document.body.style.overflow = ''; };
  }, [onClose]);

  // Fuera de la sección, para quedar por encima del encabezado.
  return createPortal(<div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Reel de CADPO en TikTok" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="relative aspect-[9/16] h-[min(88dvh,calc((100vw-2rem)*16/9))] max-w-full animate-fade-in overflow-hidden border border-white/15 bg-black shadow-[0_25px_90px_rgba(0,0,0,0.9)]">
      <iframe src={`https://www.tiktok.com/player/v1/${reel.id}?autoplay=1&description=1&music_info=1&rel=0`} title="Reel de CADPO en TikTok" allow="autoplay; encrypted-media; fullscreen; picture-in-picture; web-share" allowFullScreen className="h-full w-full"/>
    </div>
    <button type="button" onClick={onClose} aria-label="Cerrar" className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center border border-white/25 bg-black/70 text-white transition hover:border-white hover:bg-white hover:text-black sm:right-6 sm:top-6"><XMarkIcon className="h-6 w-6"/></button>
  </div>, document.body);
}

// Galería con los reels que CADPO sube a TikTok. Si todavía no hay ninguno, la sección no se muestra.
export default function ReelsSection() {
  const [data, setData] = useState(null);
  const [playing, setPlaying] = useState(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  const stripRef = useRef(null);
  const closePlayer = useCallback(() => setPlaying(null), []);

  useEffect(() => {
    let active = true;
    tiktokApi.getReels().then(({ data: response }) => { if (active) setData(response.data); }).catch(() => { /* sin reels, la sección no aparece */ });
    return () => { active = false; };
  }, []);

  const updateEdges = () => {
    const strip = stripRef.current;
    if (strip) setEdges({ start: strip.scrollLeft < 8, end: strip.scrollLeft + strip.clientWidth > strip.scrollWidth - 8 });
  };
  useEffect(() => {
    updateEdges();
    window.addEventListener('resize', updateEdges);
    return () => window.removeEventListener('resize', updateEdges);
  }, [data]);

  if (!data?.reels?.length) return null;
  const profile = `https://www.tiktok.com/@${data.account}`;
  const scroll = direction => stripRef.current?.scrollBy({ left: direction * stripRef.current.clientWidth * 0.85, behavior: 'smooth' });

  return <section id="reels" className="relative isolate scroll-mt-20 overflow-hidden bg-[#060708] py-12 sm:py-16" aria-labelledby="reels-title">
    <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_12%_15%,rgba(37,244,238,0.09),transparent_35%),radial-gradient(circle_at_88%_85%,rgba(254,44,85,0.10),transparent_38%)]"/>
    <div className="mx-auto w-full max-w-[1600px] px-5 sm:px-8 lg:px-14 xl:px-20">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-3 border-l-2 border-[#fe2c55] bg-black/55 px-4 py-2 text-xs font-bold uppercase tracking-[0.22em] text-white"><TikTokIcon className="h-5 w-5"/>Nuestros reels</div>
          <h2 id="reels-title" className="mt-4 font-anton text-5xl uppercase leading-[0.92] text-white sm:text-6xl lg:text-7xl">Mirá nuestros <span className="text-[#25f4ee]">reels</span></h2>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => scroll(-1)} disabled={edges.start} aria-label="Ver reels anteriores" className="hidden h-11 w-11 items-center justify-center border border-white/20 bg-black/50 text-white transition hover:border-[#25f4ee] hover:text-[#25f4ee] disabled:pointer-events-none disabled:opacity-30 sm:flex"><ChevronLeftIcon className="h-5 w-5"/></button>
          <button type="button" onClick={() => scroll(1)} disabled={edges.end} aria-label="Ver más reels" className="hidden h-11 w-11 items-center justify-center border border-white/20 bg-black/50 text-white transition hover:border-[#25f4ee] hover:text-[#25f4ee] disabled:pointer-events-none disabled:opacity-30 sm:flex"><ChevronRightIcon className="h-5 w-5"/></button>
          <a href={profile} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center gap-2 border border-[#fe2c55]/60 bg-black/60 px-4 font-racing text-sm font-bold uppercase text-white transition hover:border-white hover:bg-white hover:text-black"><TikTokIcon className="h-5 w-5"/>Seguinos en TikTok</a>
        </div>
      </div>

      <div ref={stripRef} onScroll={updateEdges} className="-mx-5 mt-8 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-5 px-5 pb-3 [scrollbar-width:thin] sm:-mx-0 sm:scroll-px-0 sm:gap-4 sm:px-0">
        {data.reels.map(reel => <button key={reel.id} type="button" onClick={() => setPlaying(reel)} aria-label={`Ver reel: ${reel.description || 'CADPO en TikTok'}`} className="group relative aspect-[9/16] w-[62vw] max-w-[260px] shrink-0 snap-start overflow-hidden border border-white/10 bg-racing-card text-left transition hover:border-[#25f4ee]/70 sm:w-[220px] lg:w-[240px]">
          <img src={tiktokApi.coverUrl(reel.id)} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105"/>
          <span className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/20 to-black/10"/>
          <span className="absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white opacity-90 ring-1 ring-white/40 backdrop-blur-sm transition group-hover:scale-110 group-hover:bg-[#fe2c55] group-hover:opacity-100"><PlayIcon className="ml-0.5 h-7 w-7"/></span>
          <span className="absolute inset-x-0 bottom-0 p-3">
            {reel.views ? <span className="mb-1.5 inline-flex items-center gap-1 text-xs font-bold text-white"><EyeIcon className="h-4 w-4"/>{formatViews(reel.views)}</span> : null}
            <span className="line-clamp-2 text-[13px] font-semibold leading-snug text-white [text-shadow:0_1px_3px_#000]">{reel.description}</span>
          </span>
        </button>)}
      </div>
    </div>
    {playing ? <ReelPlayer reel={playing} onClose={closePlayer}/> : null}
  </section>;
}
