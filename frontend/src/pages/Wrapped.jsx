import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowsPointingInIcon, ArrowsPointingOutIcon, ArchiveBoxIcon, ArrowUturnLeftIcon, ChevronLeftIcon, ChevronRightIcon, LockClosedIcon, PauseIcon, PlayIcon, SparklesIcon, SpeakerWaveIcon, SpeakerXMarkIcon } from '@heroicons/react/24/outline';
import { siteApi } from '../services/api';

const SLIDE_MS = 12000;
const FADE_IN_MS = 2500;
const FADE_OUT_S = 3;
// Las imágenes se cargan en 1920 x 1080: el visor es 16:9 y usa casi todo el alto libre de la pantalla.
const STAGE_WIDTH = 'min(100%, calc((100dvh - 9rem) * 16 / 9))';
const startView = { slide: 0, prev: null, dir: 1, key: 0 };

// Sube o baja el volumen de a poco, para que la música no entre ni se corte de golpe.
function fadeVolume(audio, target, ms, fadeRef, done) {
  cancelAnimationFrame(fadeRef.current);
  const from = audio.volume;
  const start = performance.now();
  const step = now => {
    const t = Math.min(1, (now - start) / Math.max(ms, 1));
    audio.volume = Math.min(1, Math.max(0, from + (target - from) * t));
    if (t < 1) fadeRef.current = requestAnimationFrame(step);
    else done?.();
  };
  fadeRef.current = requestAnimationFrame(step);
}

// Cuenta regresiva hasta el estreno de un año bloqueado. Usa la hora del servidor (offset)
// para que no dependa del reloj de cada compu, y avisa cuando llega a cero para recargar.
const pad = value => String(value).padStart(2, '0');
function Countdown({ release, offset, onDone, paper = false, compact }) {
  const target = Date.parse(release);
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now() + offset), 1000);
    return () => clearInterval(timer);
  }, [offset]);
  const left = Math.max(0, target - now);
  useEffect(() => { if (left === 0) onDone?.(); }, [left === 0]); // eslint-disable-line react-hooks/exhaustive-deps
  const parts = [
    [Math.floor(left / 86400000), 'días'],
    [Math.floor(left / 3600000) % 24, 'horas'],
    [Math.floor(left / 60000) % 60, 'min'],
    [Math.floor(left / 1000) % 60, 'seg'],
  ];
  return (
    <span className="flex items-end gap-1.5 sm:gap-2" role="timer" aria-label={`Faltan ${parts.map(([value, label]) => `${value} ${label}`).join(', ')}`}>
      {parts.map(([value, label]) => (
        <span key={label} className={`flex flex-col items-center px-1.5 ${compact ? 'min-w-[2.7rem] py-1' : 'min-w-[3.1rem] py-1.5 sm:min-w-[3.6rem]'} ${paper ? 'bg-[#151312]' : 'rounded-lg border border-white/15 bg-black/55 backdrop-blur'}`}>
          <span className={`font-racing font-bold leading-none tabular-nums ${compact ? 'text-xl' : 'text-2xl sm:text-3xl'} ${paper ? 'text-[#ECE4D4]' : 'text-white'}`}>{label === 'días' ? value : pad(value)}</span>
          <span className={`mt-1 font-racing text-[10px] font-bold uppercase tracking-wider ${paper ? 'text-[#ECE4D4]/60' : 'text-gray-400'}`}>{label}</span>
        </span>
      ))}
    </span>
  );
}
const formatRelease = iso => {
  const date = new Date(iso);
  return `${date.toLocaleDateString('es-AR', { day: 'numeric', month: 'long' })}, ${pad(date.getHours())}:${pad(date.getMinutes())} hs`;
};

const yearLabel = item => (item?.historico ? 'Histórico' : item?.anio);

// Wrapped: primero se elige el año; al elegirlo arranca la canción y las imágenes pasan solas.
// La música se inicia dentro del clic del año porque los navegadores no dejan reproducir sonido sin un toque.
export default function Wrapped() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [yearIndex, setYearIndex] = useState(null);
  const [view, setView] = useState(startView);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  // Pantalla completa: en el teléfono parado la imagen se gira para ocupar toda la pantalla.
  const [full, setFull] = useState(false);
  const [portrait, setPortrait] = useState(() => window.matchMedia('(orientation: portrait) and (max-width: 900px)').matches);
  const audioRef = useRef(null);
  const fadeRef = useRef(0);
  const endingRef = useRef(false);
  const touchRef = useRef(null);

  const getAudio = () => {
    if (!audioRef.current) {
      const audio = new Audio();
      audio.preload = 'auto';
      // Atenuación al final de la canción y nueva entrada suave cuando vuelve a empezar.
      audio.addEventListener('timeupdate', () => {
        const left = audio.duration - audio.currentTime;
        if (!endingRef.current && Number.isFinite(left) && left <= FADE_OUT_S) {
          endingRef.current = true;
          fadeVolume(audio, 0, left * 1000, fadeRef);
        }
      });
      audio.addEventListener('ended', () => {
        endingRef.current = false;
        audio.currentTime = 0;
        audio.volume = 0;
        audio.play().then(() => fadeVolume(audio, 1, FADE_IN_MS, fadeRef)).catch(() => {});
      });
      audioRef.current = audio;
    }
    return audioRef.current;
  };

  const [offset, setOffset] = useState(0);
  // Al llegar a cero una cuenta regresiva se vuelve a pedir la lista: el servidor recién ahí manda las imágenes.
  const load = useCallback(() => siteApi.getWrapped()
    .then(response => {
      const next = response.data.data || { activo: false, anios: [] };
      if (next.ahora) setOffset(Date.parse(next.ahora) - Date.now());
      setData(next);
    })
    .catch(() => setError('No se pudo cargar Wrapped.')), []);

  useEffect(() => {
    load();
    return () => {
      cancelAnimationFrame(fadeRef.current);
      audioRef.current?.pause();
    };
  }, []);

  const years = data?.anios || [];
  const historicIndex = years.findIndex(item => item.historico);
  // La placa del Inicio que anuncia el histórico entra con #historico: se baja hasta su tarjeta.
  useEffect(() => {
    if (historicIndex < 0 || window.location.hash !== '#historico') return undefined;
    const timer = window.setTimeout(() => document.getElementById('historico')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 400);
    return () => window.clearTimeout(timer);
  }, [historicIndex]);
  // El último subido va destacado: se mira cuándo se cargó la primera imagen de cada año, así retocar uno viejo no lo cambia.
  const firstImageId = item => Math.min(...item.imagenes.map(image => image.id));
  const latestIndex = years.reduce((latest, item, index) => {
    if (item.historico || item.bloqueado || !item.imagenes.length) return latest;
    return latest < 0 || firstImageId(item) > firstImageId(years[latest]) ? index : latest;
  }, -1);
  const year = yearIndex === null ? null : years[yearIndex];
  const images = year?.imagenes || [];
  const count = images.length;

  const chooseYear = index => {
    if (years[index]?.bloqueado) return;
    const audio = getAudio();
    cancelAnimationFrame(fadeRef.current);
    audio.pause();
    endingRef.current = false;
    const song = years[index]?.cancion;
    if (song) {
      audio.src = song;
      audio.currentTime = 0;
      audio.volume = 0;
      audio.muted = muted;
      audio.play().then(() => fadeVolume(audio, 1, FADE_IN_MS, fadeRef)).catch(() => {});
    } else {
      audio.removeAttribute('src');
    }
    setYearIndex(index);
    setView(startView);
    setPaused(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closeFull = useCallback(() => {
    setFull(false);
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  }, []);

  const openFull = () => {
    setFull(true);
    // Donde se puede (Android, compu) además se esconden las barras del navegador y se pide la pantalla acostada.
    document.documentElement.requestFullscreen?.()
      .then(() => window.screen.orientation?.lock?.('landscape'))
      .catch(() => {});
  };

  useEffect(() => {
    const media = window.matchMedia('(orientation: portrait) and (max-width: 900px)');
    const onChange = () => setPortrait(media.matches);
    media.addEventListener('change', onChange);
    const onFullscreen = () => { if (!document.fullscreenElement) setFull(false); };
    document.addEventListener('fullscreenchange', onFullscreen);
    return () => { media.removeEventListener('change', onChange); document.removeEventListener('fullscreenchange', onFullscreen); };
  }, []);

  useEffect(() => {
    if (!full) return undefined;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = overflow; };
  }, [full]);

  const backToYears = useCallback(() => {
    closeFull();
    const audio = audioRef.current;
    if (audio && !audio.paused) fadeVolume(audio, 0, 900, fadeRef, () => audio.pause());
    setYearIndex(null);
    setView(startView);
  }, [closeFull]);

  // Pasa de imagen guardando la anterior para animar la salida; después de la última vuelve a la primera.
  const go = useCallback(step => {
    if (count < 2) return;
    setView(current => ({
      slide: (current.slide + step + count) % count,
      prev: current.slide,
      dir: step > 0 ? 1 : -1,
      key: current.key + 1,
    }));
  }, [count]);

  useEffect(() => {
    if (!year || paused || count < 2) return undefined;
    const timer = window.setTimeout(() => go(1), SLIDE_MS);
    return () => window.clearTimeout(timer);
  }, [go, count, paused, view.key, year]);

  // Pausa y reanudación con atenuación.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !year?.cancion) return;
    if (paused) {
      if (!audio.paused) fadeVolume(audio, 0, 600, fadeRef, () => audio.pause());
    } else if (audio.paused) {
      audio.volume = 0;
      audio.play().then(() => fadeVolume(audio, 1, 1200, fadeRef)).catch(() => {});
    }
  }, [paused, year?.cancion]);

  useEffect(() => { if (audioRef.current) audioRef.current.muted = muted; }, [muted]);

  // Con la pestaña oculta se pausa todo.
  useEffect(() => {
    const onVisibility = () => { if (document.hidden) setPaused(true); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    if (!year) return undefined;
    const onKey = event => {
      if (event.key === 'ArrowRight') go(1);
      else if (event.key === 'ArrowLeft') go(-1);
      else if (event.key === 'Escape') { if (full) closeFull(); else backToYears(); }
      else if (event.key === ' ') { event.preventDefault(); setPaused(value => !value); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [backToYears, closeFull, full, go, year]);

  if (error) return <Message text={error} />;
  if (!data) return <div className="flex min-h-[60vh] items-center justify-center"><div className="h-10 w-10 animate-spin rounded-full border-2 border-fuchsia-400 border-t-transparent" /></div>;
  if (!data.activo || !years.length) return <Message text="Wrapped no está disponible en este momento." />;

  if (!year) {
    return (
      // Alto de la pantalla menos el menú y el pie, para que no aparezca scroll si todo entra.
      <main className="relative min-h-[calc(100dvh-8rem)] overflow-hidden bg-black text-white">
        <div className="absolute inset-0 bg-gradient-to-br from-fuchsia-950/60 via-black to-amber-950/40" aria-hidden="true" />
        <div className="relative mx-auto flex min-h-[calc(100dvh-8rem)] w-full flex-col items-center justify-center px-4 py-10 text-center sm:px-8">
          <SparklesIcon className="h-10 w-10 text-amber-300" />
          <h1 className="mt-3 font-racing text-4xl font-bold uppercase tracking-wider sm:text-5xl">
            <span className="bg-gradient-to-r from-fuchsia-400 via-pink-400 to-amber-300 bg-clip-text text-transparent">CADPO Wrapped</span>
          </h1>
          <p className="mt-2 font-racing text-lg font-semibold uppercase tracking-[0.2em] text-gray-300">¿Qué año querés ver?</p>
          {latestIndex >= 0 ? <LatestCard item={years[latestIndex]} onOpen={() => chooseYear(latestIndex)} /> : null}
          <div className="mt-6 flex w-full max-w-[84rem] flex-wrap justify-center gap-4">
            {years.map((item, index) => (item.historico || index === latestIndex ? null : item.bloqueado ? (
              // Año bloqueado: en gris, como algo que todavía no está disponible.
              <div
                key={item.anio}
                className="cadpo-wrapped-year relative flex aspect-video w-full flex-col justify-between overflow-hidden rounded-xl border border-white/15 bg-gradient-to-br from-fuchsia-900/50 via-black to-amber-900/40 p-4 text-left grayscale lg:p-3 sm:w-[calc(50%-0.5rem)] lg:w-60 xl:w-64"
                style={{ animationDelay: `${index * 70}ms` }}
              >
                <span className="cadpo-wrapped-locked-glow absolute inset-0" aria-hidden="true" />
                <span className="relative flex items-start justify-between gap-2">
                  <span className="font-racing text-4xl font-bold leading-none text-white/80 lg:text-3xl">{item.anio}</span>
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/20 bg-black/50 px-2.5 py-1 font-racing text-[11px] font-bold uppercase tracking-wider text-gray-200">
                    <LockClosedIcon className="h-3.5 w-3.5" />Próximamente
                  </span>
                </span>
                <span className="relative flex flex-col items-start gap-1.5">
                  <span className="font-racing text-[11px] font-bold uppercase tracking-[0.12em] text-gray-300 lg:text-[10px]">Se estrena el {formatRelease(item.estreno)}</span>
                  <Countdown release={item.estreno} offset={offset} onDone={load} compact />
                </span>
              </div>
            ) : (
              <button
                key={item.anio}
                type="button"
                onClick={() => chooseYear(index)}
                className="cadpo-wrapped-year group relative aspect-video w-full overflow-hidden rounded-xl border border-white/15 bg-white/5 text-left transition-[transform,border-color] duration-200 active:scale-[0.98] sm:w-[calc(50%-0.5rem)] lg:w-60 xl:w-64"
                style={{ animationDelay: `${index * 70}ms` }}
              >
                {item.imagenes[0] ? <img src={item.imagenes[0].imagen} alt="" className="absolute inset-0 h-full w-full object-cover opacity-70 transition-[opacity,transform] duration-500 group-hover:scale-105 group-hover:opacity-90" loading="lazy" /> : null}
                <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" aria-hidden="true" />
                <span className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-3">
                  <span className="font-racing text-4xl font-bold leading-none text-white lg:text-3xl [text-shadow:0_2px_14px_rgba(0,0,0,0.8)]">{item.anio}</span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-fuchsia-500 to-amber-400 px-2.5 py-1 font-racing text-xs font-bold uppercase tracking-wider text-black">
                    <PlayIcon className="h-3.5 w-3.5" />Ver
                  </span>
                </span>
              </button>
            )))}
          </div>
          {historicIndex >= 0 ? <HistoricCard item={years[historicIndex]} offset={offset} onDone={load} onOpen={() => chooseYear(historicIndex)} /> : null}
        </div>
      </main>
    );
  }

  const image = images[view.slide];
  const previous = view.prev === null ? null : images[view.prev];
  const enter = view.key === 0 ? 'cadpo-wrapped-first' : view.dir > 0 ? 'cadpo-wrapped-enter-next' : 'cadpo-wrapped-enter-prev';
  const exit = view.dir > 0 ? 'cadpo-wrapped-exit-next' : 'cadpo-wrapped-exit-prev';
  const clearPrevious = key => setView(current => (current.key === key ? { ...current, prev: null } : current));
  const rotated = full && portrait;
  const stageStyle = !full ? undefined : rotated
    ? { width: 'min(100dvh, 100vw * 16 / 9)', height: 'min(100vw, 100dvh * 9 / 16)', transform: 'rotate(90deg)' }
    : { width: 'min(100vw, 100dvh * 16 / 9)' };

  return (
    <main className="relative min-h-[calc(100dvh-4rem)] overflow-hidden bg-black text-white">
      {image ? <img key={`fondo-${image.id}`} src={image.imagen} alt="" aria-hidden="true" className="cadpo-wrapped-backdrop absolute inset-0 h-full w-full scale-110 object-cover opacity-35 blur-2xl" /> : null}
      <div className="absolute inset-0 bg-gradient-to-b from-fuchsia-950/40 via-black/30 to-black/80" aria-hidden="true" />

      <div className="relative flex min-h-[calc(100dvh-4rem)] flex-col items-center px-2 pb-4 pt-3 sm:px-4">
        <div className="w-full" style={{ maxWidth: STAGE_WIDTH }}>
          <header className="flex flex-wrap items-center justify-between gap-2">
            <button type="button" onClick={backToYears} className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-black/40 px-3.5 py-1.5 font-racing text-sm font-bold uppercase tracking-wider text-gray-200 transition-[transform,border-color] duration-150 hover:border-white/60 active:scale-[0.97]">
              <ArrowUturnLeftIcon className="h-4 w-4" />Elegir año
            </button>
            <h1 className="flex items-center gap-2 font-racing text-xl font-bold uppercase tracking-wider sm:text-2xl">
              <SparklesIcon className="h-6 w-6 text-amber-300" />
              <span className="bg-gradient-to-r from-fuchsia-400 via-pink-400 to-amber-300 bg-clip-text text-transparent">Wrapped {yearLabel(year)}</span>
            </h1>
            {years.length > 1 ? (
              <nav className="flex flex-wrap gap-1.5" aria-label="Otros años">
                {years.map((item, index) => (
                  <button key={item.anio} type="button" disabled={item.bloqueado} title={item.bloqueado ? `Se estrena el ${formatRelease(item.estreno)}` : undefined} onClick={() => index !== yearIndex && chooseYear(index)} aria-pressed={index === yearIndex}
                    className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 font-racing text-sm font-bold transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 ${index === yearIndex ? 'border-transparent bg-gradient-to-r from-fuchsia-500 to-amber-400 text-black' : 'border-white/25 bg-black/40 text-gray-200 enabled:hover:border-white/60'}`}>
                    {item.bloqueado ? <LockClosedIcon className="h-3.5 w-3.5" /> : null}{yearLabel(item)}
                  </button>
                ))}
              </nav>
            ) : <span className="w-24" aria-hidden="true" />}
          </header>

          <div className={full ? 'fixed inset-0 z-[1000] flex items-center justify-center bg-black' : '-mx-2 mt-3 sm:mx-0'}>
          <section
            className={`relative overflow-hidden bg-black ${full ? 'shrink-0' : 'w-full sm:rounded-xl shadow-[0_30px_80px_rgba(0,0,0,0.7)]'} ${rotated ? '' : 'aspect-video'}`}
            style={stageStyle}
            aria-roledescription="carrusel"
            aria-label={`Wrapped ${yearLabel(year)}`}
            onTouchStart={event => { touchRef.current = rotated ? event.touches[0].clientY : event.touches[0].clientX; }}
            onTouchEnd={event => {
              const start = touchRef.current;
              touchRef.current = null;
              if (start === null) return;
              // Con la imagen girada, deslizar "a lo ancho" de la imagen es mover el dedo de arriba a abajo.
              const distance = (rotated ? event.changedTouches[0].clientY : event.changedTouches[0].clientX) - start;
              if (Math.abs(distance) > 40) go(distance < 0 ? 1 : -1);
            }}
          >
            {previous ? (
              <div key={`sale-${view.key}`} className={`absolute inset-0 ${exit}`} onAnimationEnd={() => clearPrevious(view.key)} aria-hidden="true">
                <img src={previous.imagen} alt="" className="h-full w-full object-contain" />
              </div>
            ) : null}
            {image ? (
              <div key={`entra-${view.key}`} className={`absolute inset-0 ${enter}`}>
                <img
                  src={image.imagen}
                  alt={`Wrapped ${yearLabel(year)}, imagen ${view.slide + 1} de ${count}`}
                  className="h-full w-full object-contain"
                />
              </div>
            ) : null}

            {/* Barras de avance, una por imagen, sobre la imagen como en las historias */}
            <div className="absolute inset-x-3 top-2.5 flex gap-1 sm:inset-x-4 sm:top-3" aria-hidden="true">
              {images.map((item, index) => (
                <span key={item.id} className="h-1 flex-1 overflow-hidden rounded-full bg-white/30 shadow-[0_1px_4px_rgba(0,0,0,0.5)]">
                  {index < view.slide ? <span className="block h-full w-full bg-white" /> : null}
                  {index === view.slide ? <span key={`${yearIndex}-${view.key}`} className="cadpo-wrapped-progress block h-full w-full bg-white" style={{ animationDuration: `${SLIDE_MS}ms`, animationPlayState: paused ? 'paused' : 'running' }} /> : null}
                </span>
              ))}
            </div>

            <button type="button" onClick={() => go(-1)} className="absolute left-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur transition-transform duration-150 active:scale-[0.95] sm:left-3 sm:h-12 sm:w-12" aria-label="Imagen anterior"><ChevronLeftIcon className="h-6 w-6 sm:h-7 sm:w-7" /></button>
            <button type="button" onClick={() => go(1)} className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur transition-transform duration-150 active:scale-[0.95] sm:right-3 sm:h-12 sm:w-12" aria-label="Imagen siguiente"><ChevronRightIcon className="h-6 w-6 sm:h-7 sm:w-7" /></button>

            {/* Controles flotantes sobre la imagen */}
            <div className="absolute right-2 top-6 flex items-center gap-1.5 sm:right-4 sm:top-7">
              <span className="rounded-full bg-black/55 px-3 py-1.5 font-racing text-sm font-bold backdrop-blur">{view.slide + 1} / {count}</span>
              <button type="button" onClick={() => setPaused(value => !value)} className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/55 backdrop-blur transition-transform duration-150 active:scale-[0.95]" aria-label={paused ? 'Seguir' : 'Pausar'} title={paused ? 'Seguir' : 'Pausar'}>
                {paused ? <PlayIcon className="h-5 w-5" /> : <PauseIcon className="h-5 w-5" />}
              </button>
              {year.cancion ? (
                <button type="button" onClick={() => setMuted(value => !value)} className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/55 backdrop-blur transition-transform duration-150 active:scale-[0.95]" aria-label={muted ? 'Activar música' : 'Silenciar música'} title={muted ? 'Activar música' : 'Silenciar música'}>
                  {muted ? <SpeakerXMarkIcon className="h-5 w-5" /> : <SpeakerWaveIcon className="h-5 w-5" />}
                </button>
              ) : null}
              <button type="button" onClick={full ? closeFull : openFull} className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/55 backdrop-blur transition-transform duration-150 active:scale-[0.95]" aria-label={full ? 'Salir de pantalla completa' : 'Pantalla completa'} title={full ? 'Salir de pantalla completa' : 'Pantalla completa'}>
                {full ? <ArrowsPointingInIcon className="h-5 w-5" /> : <ArrowsPointingOutIcon className="h-5 w-5" />}
              </button>
            </div>
          </section>
          </div>
          {portrait && !full ? (
            <button type="button" onClick={openFull} className="mx-auto mt-4 flex items-center gap-2 rounded-full border border-white/25 bg-black/40 px-4 py-2 font-racing text-sm font-bold uppercase tracking-wider text-gray-200 active:scale-[0.97]">
              <ArrowsPointingOutIcon className="h-4 w-4" />Ver en pantalla completa
            </button>
          ) : null}
        </div>
      </div>
    </main>
  );
}

// Último Wrapped subido: más grande que el resto, con borde que gira y el cartel NUEVO pegado en la esquina.
function LatestCard({ item, onOpen }) {
  return (
    <div className="cadpo-wrapped-year relative mt-10 w-full sm:w-4/5 lg:w-[36rem]">
      <button type="button" onClick={onOpen} aria-label={`Ver el Wrapped ${item.anio}, el último publicado`} className="cadpo-wrapped-latest group relative block w-full overflow-hidden rounded-2xl p-1 text-left transition-transform duration-200 active:scale-[0.99]">
        <span className="relative block overflow-hidden rounded-xl bg-black">
          <span className="block aspect-video overflow-hidden"><img src={item.imagenes[0].imagen} alt="" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" /></span>
          <span className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-4">
            <span>
              <span className="block font-racing text-xs font-bold uppercase tracking-[0.2em] text-amber-300 sm:text-sm">El último Wrapped</span>
              <span className="block font-racing text-4xl font-bold leading-none text-white sm:text-5xl">{item.anio}</span>
            </span>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-r from-fuchsia-500 to-amber-400 px-4 py-2 font-racing text-sm font-bold uppercase tracking-wider text-black sm:text-base">
              <PlayIcon className="h-5 w-5" />Ver ahora
            </span>
          </span>
        </span>
      </button>
      <span className="cadpo-wrapped-badge3d cadpo-wrapped-updated pointer-events-none absolute -right-2 -top-5 z-10 inline-flex items-center gap-2 overflow-hidden border-[3px] border-[#151312] bg-[#FFC21A] px-4 py-2 font-racing text-base font-bold uppercase tracking-[0.3em] text-[#151312] sm:-right-6 sm:-top-6 sm:text-xl" aria-hidden="true">
        <SparklesIcon className="h-5 w-5" />Nuevo
      </span>
    </div>
  );
}

// Tarjeta del Wrapped histórico: estilo de archivo (papel, tinta negra y rojo), aparte de los años.
function HistoricCard({ item, offset, onDone, onOpen }) {
  const locked = item.bloqueado;
  const content = (
    <>
      <span className="pointer-events-none absolute inset-0 cadpo-wrapped-archive-grain" aria-hidden="true" />
      <span className="relative flex items-center justify-between gap-3 bg-[#151312] px-4 py-2 font-racing text-[11px] font-bold uppercase tracking-[0.3em] text-[#ECE4D4] sm:text-xs">
        <span className="flex items-center gap-2"><ArchiveBoxIcon className="h-4 w-4" />Archivo histórico<span className="hidden text-[#ECE4D4]/50 sm:inline">· Edición especial</span></span>
      </span>
      <span className="relative grid gap-5 p-5 sm:p-7 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
        <span className="min-w-0">
          <span className="block font-racing text-xs font-bold uppercase tracking-[0.3em] text-[#D3121B]">Todas las temporadas</span>
          <span className="mt-1 block font-display text-5xl font-extrabold italic uppercase leading-[0.9] sm:text-7xl">Wrapped<br /><span className="text-[#D3121B]">histórico</span></span>
          {locked ? (
            <span className="mt-4 block font-racing text-sm font-bold uppercase tracking-[0.18em] text-[#6E665B]">Fecha estimada: {formatRelease(item.estreno)}</span>
          ) : <span className="mt-3 block text-sm text-[#6E665B]">Todo lo que pasó en CADPO, desde la primera largada.</span>}
        </span>
        <span className="flex flex-col items-start gap-3 md:items-end">
          {locked ? <Countdown release={item.estreno} offset={offset} onDone={onDone} paper /> : (
            <span className="inline-flex items-center gap-2 bg-[#D3121B] px-5 py-2.5 font-racing text-base font-bold uppercase tracking-wider text-white transition-transform duration-150 group-active:scale-[0.97]">
              <PlayIcon className="h-5 w-5" />Ver el histórico
            </span>
          )}
        </span>
      </span>
      <span className="cadpo-wrapped-archive-checks relative block h-5" aria-hidden="true" />
    </>
  );
  // Bloqueado: la placa toma un tono gris, como algo que todavía no está disponible.
  const className = `group relative block w-full overflow-hidden border-2 border-[#151312] bg-[#ECE4D4] text-left text-[#151312] shadow-[0_20px_60px_rgba(0,0,0,0.6)] ${locked ? 'grayscale brightness-[0.78]' : ''}`;
  // El cartel va fuera de la placa (sobresale de la esquina) para que se vea en relieve.
  const badge = locked ? (
    <span className="cadpo-wrapped-badge3d pointer-events-none absolute -right-2 -top-5 z-10 inline-flex items-center gap-2 border-[3px] border-[#D3121B] bg-[#ECE4D4] px-4 py-2 font-racing text-sm font-bold uppercase tracking-[0.3em] text-[#D3121B] sm:-right-6 sm:-top-6 sm:text-lg">
      <LockClosedIcon className="h-4 w-4 sm:h-5 sm:w-5" />Próximamente
    </span>
  ) : (
    <span className="cadpo-wrapped-badge3d cadpo-wrapped-updated pointer-events-none absolute -right-2 -top-5 z-10 inline-flex items-center gap-2 overflow-hidden border-[3px] border-[#151312] bg-[#FFC21A] px-4 py-2 font-racing text-sm font-bold uppercase tracking-[0.3em] text-[#151312] sm:-right-6 sm:-top-6 sm:text-lg">
      <span className="cadpo-wrapped-updated-dot h-2.5 w-2.5 rounded-full bg-[#151312]" aria-hidden="true" />Actualizado
    </span>
  );
  return (
    <div id="historico" className="cadpo-wrapped-year relative mt-10 w-full lg:w-2/3">
      {locked
        ? <div className={className}>{content}</div>
        : <button type="button" onClick={onOpen} className={`${className} transition-transform duration-200 active:scale-[0.99]`}>{content}</button>}
      {badge}
    </div>
  );
}

function Message({ text }) {
  return (
    <main className="flex min-h-[60vh] items-center justify-center px-4">
      <div className="card-glass max-w-md p-8 text-center">
        <SparklesIcon className="mx-auto mb-3 h-10 w-10 text-fuchsia-400" />
        <p className="text-gray-300">{text}</p>
      </div>
    </main>
  );
}
