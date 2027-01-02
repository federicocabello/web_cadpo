import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowsPointingOutIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  FlagIcon,
  PauseIcon,
  PhotoIcon,
  PlayIcon,
  Squares2X2Icon,
  TagIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { projectsApi } from '../services/api';
import { formatProjectMonth, isRecentNews } from '../utils/projectDates';

const sections = [
  { id: 'categoria', title: 'Categorías', subtitle: 'Categorías y propuestas deportivas en desarrollo.', Icon: TagIcon },
  { id: 'circuito', title: 'Circuitos', subtitle: 'Circuitos y escenarios en los que estamos trabajando.', Icon: FlagIcon },
];
const filters = [{ id: 'todos', title: 'Todos', Icon: Squares2X2Icon }, ...sections];
const PAGE_SIZE = 4;
const AUTOPLAY_MS = 6000;
// Curvas de aceleración marcadas: salida rápida para la interfaz, entrada y salida suave para lo que se mueve en pantalla.
const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
const EASE_IN_OUT = 'cubic-bezier(0.77, 0, 0.175, 1)';
// Clases comunes de los botones: respuesta inmediata al tocarlos y hover solo en equipos con mouse.
const pressable = 'transition-[transform,background-color,border-color,color,opacity] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97]';
const iconButton = `flex items-center justify-center border border-white/10 bg-black/65 text-white backdrop-blur-sm ${pressable} [@media(hover:hover)]:hover:border-racing-red [@media(hover:hover)]:hover:text-racing-red`;

const protectImage = event => event.preventDefault();
const noCallout = { WebkitTouchCallout: 'none' };
const projectsSeoTitle = 'Proyectos para Assetto Corsa | CADPO TORNEOS';
const projectsSeoDescription = 'Categorías, autos y circuitos para Assetto Corsa desarrollados por CADPO TORNEOS. Conocé los proyectos, avances e imágenes de la comunidad.';
const projectsCanonicalUrl = 'https://cadpotorneos.com/proyectos';

const prefersReducedMotion = () => typeof window !== 'undefined'
  && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Marca un elemento como visible mientras está en pantalla (once: solo la primera vez).
function useInView({ threshold = 0.15, once = true } = {}) {
  const ref = useRef(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return undefined;
    }
    const observer = new IntersectionObserver(entries => {
      const visible = entries.some(entry => entry.isIntersecting);
      if (visible && once) {
        setInView(true);
        observer.disconnect();
      } else if (!once) setInView(visible);
    }, { threshold, rootMargin: once ? '0px 0px -60px 0px' : '0px' });
    observer.observe(element);
    return () => observer.disconnect();
  }, [threshold, once]);
  return [ref, inView];
}

// Aparición al entrar en pantalla: solo opacidad y posición. Con menos movimiento, solo fundido.
function Reveal({ children, delay = 0, className = '', as: Tag = 'div', ...props }) {
  const [ref, inView] = useInView({ threshold: 0.08 });
  const reduced = prefersReducedMotion();
  return (
    <Tag
      ref={ref}
      style={{
        opacity: inView ? 1 : 0,
        transform: inView || reduced ? 'none' : 'translateY(16px)',
        transition: `opacity 500ms ${EASE_OUT} ${delay}ms, transform 600ms ${EASE_OUT} ${delay}ms`,
      }}
      className={className}
      {...props}
    >
      {children}
    </Tag>
  );
}

// Deslizar con el dedo (o arrastrar con el mouse) para pasar de foto. Un movimiento rápido también cuenta.
// Después de deslizar se ignora el clic que dispara el navegador, para no abrir la foto.
function useSwipe(onPrevious, onNext) {
  const start = useRef(null);
  const swiped = useRef(false);
  return {
    onPointerDown: event => {
      if (start.current) return; // ignora un segundo dedo
      start.current = { x: event.clientX, y: event.clientY, time: performance.now() };
      swiped.current = false;
    },
    onPointerUp: event => {
      if (!start.current) return;
      const dx = event.clientX - start.current.x;
      const dy = event.clientY - start.current.y;
      const velocity = Math.abs(dx) / Math.max(1, performance.now() - start.current.time);
      start.current = null;
      if (Math.abs(dx) > Math.abs(dy) && (Math.abs(dx) > 45 || (Math.abs(dx) > 15 && velocity > 0.11))) {
        swiped.current = true;
        (dx > 0 ? onPrevious : onNext)();
      }
    },
    onPointerCancel: () => { start.current = null; },
    onClickCapture: event => {
      if (!swiped.current) return;
      swiped.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}

// Tira de miniaturas: mueve solo su propio scroll horizontal (no la página).
function Thumbnails({ photos, index, onSelect, title, className = '' }) {
  const stripRef = useRef(null);
  useEffect(() => {
    const strip = stripRef.current;
    const active = strip?.children[index];
    if (!strip || !active) return;
    const left = active.offsetLeft - (strip.clientWidth - active.clientWidth) / 2;
    strip.scrollTo({ left, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, [index]);
  return (
    <div ref={stripRef} className={`flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:thin] ${className}`}>
      {photos.map((photo, photoIndex) => {
        const active = photoIndex === index;
        return (
          <button
            type="button"
            key={photo.id}
            onClick={() => onSelect(photoIndex)}
            aria-label={`Ver imagen ${photoIndex + 1} de ${title}`}
            aria-current={active}
            className={`relative h-12 w-[4.5rem] shrink-0 overflow-hidden border-2 bg-black sm:h-14 sm:w-20 ${pressable} ${active ? 'border-racing-red opacity-100' : 'border-transparent opacity-40 [@media(hover:hover)]:hover:opacity-85'}`}
          >
            <img src={photo.imagen} alt="" loading="lazy" draggable={false} onDragStart={protectImage} className="pointer-events-none h-full w-full object-cover" style={noCallout}/>
          </button>
        );
      })}
    </div>
  );
}

function ProjectLightbox({ project, initialIndex, onClose }) {
  const [index, setIndex] = useState(initialIndex);
  const [shown, setShown] = useState(false);
  const photos = project.fotos || [];
  const previous = useCallback(() => setIndex(current => (current - 1 + photos.length) % photos.length), [photos.length]);
  const next = useCallback(() => setIndex(current => (current + 1) % photos.length), [photos.length]);
  const swipe = useSwipe(previous, next);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(true));
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = event => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowLeft') previous();
      if (event.key === 'ArrowRight') next();
    };
    window.addEventListener('keydown', onKey);
    return () => { cancelAnimationFrame(frame); document.body.style.overflow = previousOverflow; window.removeEventListener('keydown', onKey); };
  }, [onClose, previous, next]);
  if (!photos[index]) return null;
  return (
    <div
      className="fixed inset-0 z-[110] flex select-none flex-col bg-black/95 backdrop-blur-sm"
      style={{ opacity: shown ? 1 : 0, transition: `opacity 250ms ${EASE_OUT}` }}
      role="dialog"
      aria-modal="true"
      aria-label={`Galería de ${project.titulo}`}
      onContextMenu={protectImage}
    >
      <header className="flex items-center justify-between gap-4 border-b border-white/10 px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <p className="text-[9px] font-bold uppercase tracking-[0.22em] text-racing-red">{project.tipo === 'circuito' ? 'Circuito' : 'Categoría'}</p>
          <h2 className="truncate font-racing text-lg font-bold uppercase text-white sm:text-2xl">{project.titulo}</h2>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <span className="font-racing text-sm tabular-nums text-gray-400">{index + 1}/{photos.length}</span>
          <button type="button" onClick={onClose} className={`h-10 w-10 ${iconButton}`} aria-label="Cerrar galería"><XMarkIcon className="h-5 w-5"/></button>
        </div>
      </header>
      <div className="relative min-h-0 flex-1 touch-pan-y" {...swipe}>
        {/* El cambio de foto (muy usado con el teclado) es solo un fundido corto, sin movimiento. */}
        {photos.map((photo, photoIndex) => (
          <img
            key={photo.id}
            src={photo.imagen}
            alt={`${project.titulo} para Assetto Corsa - imagen ${photoIndex + 1}`}
            draggable={false}
            onDragStart={protectImage}
            loading={Math.abs(photoIndex - index) <= 1 ? 'eager' : 'lazy'}
            className="pointer-events-none absolute inset-0 h-full w-full object-contain p-2 sm:p-6"
            style={{
              ...noCallout,
              opacity: photoIndex === index ? 1 : 0,
              transform: shown || prefersReducedMotion() ? 'none' : 'scale(0.97)',
              transition: `opacity 200ms ${EASE_OUT}, transform 300ms ${EASE_OUT}`,
            }}
          />
        ))}
        {photos.length > 1 ? <>
          <button type="button" onClick={previous} className={`absolute left-2 top-1/2 h-12 w-12 -translate-y-1/2 sm:left-6 ${iconButton}`} aria-label="Imagen anterior"><ChevronLeftIcon className="h-7 w-7"/></button>
          <button type="button" onClick={next} className={`absolute right-2 top-1/2 h-12 w-12 -translate-y-1/2 sm:right-6 ${iconButton}`} aria-label="Imagen siguiente"><ChevronRightIcon className="h-7 w-7"/></button>
        </> : null}
      </div>
      {photos.length > 1 ? <div className="border-t border-white/10 px-3 py-3 sm:px-6"><Thumbnails photos={photos} index={index} onSelect={setIndex} title={project.titulo} className="justify-start sm:justify-center"/></div> : null}
    </div>
  );
}

function ProjectCarousel({ project, onOpen }) {
  const photos = project.fotos || [];
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [pageHidden, setPageHidden] = useState(false);
  const [viewRef, inView] = useInView({ threshold: 0.35, once: false });
  const reduced = prefersReducedMotion();
  const multiple = photos.length > 1;
  const playing = multiple && inView && !paused && !hovering && !pageHidden && !reduced;
  const previous = useCallback(() => setIndex(current => (current - 1 + photos.length) % photos.length), [photos.length]);
  const next = useCallback(() => setIndex(current => (current + 1) % photos.length), [photos.length]);
  const swipe = useSwipe(previous, next);

  // Con la pestaña oculta el pase se detiene, para no encontrar el carrusel adelantado al volver.
  useEffect(() => {
    const onVisibility = () => setPageHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    if (!playing) return undefined;
    const timer = window.setTimeout(next, AUTOPLAY_MS);
    return () => window.clearTimeout(timer);
  }, [playing, index, next]);

  if (!photos.length) {
    return <div className="flex aspect-[16/9] w-full flex-col items-center justify-center gap-3 bg-black/40 text-gray-600"><PhotoIcon className="h-12 w-12"/><span className="text-xs font-bold uppercase tracking-widest">Próximamente agregaremos imágenes</span></div>;
  }

  return (
    <div ref={viewRef} className="flex min-w-0 flex-col gap-2.5">
      <div
        className="group relative aspect-[16/9] w-full touch-pan-y select-none overflow-hidden bg-black"
        onContextMenu={protectImage}
        onPointerEnter={event => { if (event.pointerType === 'mouse') setHovering(true); }}
        onPointerLeave={() => setHovering(false)}
        style={noCallout}
        {...swipe}
      >
        {photos.map((photo, photoIndex) => {
          const active = photoIndex === index;
          return (
            <img
              key={photo.id}
              src={photo.imagen}
              alt={`${project.titulo} para Assetto Corsa - imagen ${photoIndex + 1}`}
              loading={photoIndex === 0 ? 'eager' : 'lazy'}
              draggable={false}
              onDragStart={protectImage}
              className="pointer-events-none absolute inset-0 h-full w-full object-cover"
              style={{
                ...noCallout,
                opacity: active ? 1 : 0,
                // Fundido entre fotos y un acercamiento lento y constante sobre la que se ve.
                transform: active && !reduced ? 'scale(1.06)' : 'scale(1)',
                transition: `opacity 700ms ${EASE_IN_OUT}, transform ${active ? AUTOPLAY_MS + 1500 : 700}ms linear`,
              }}
            />
          );
        })}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/25"/>

        <button type="button" onClick={() => onOpen(index)} className="absolute inset-0 cursor-zoom-in" aria-label={`Ver en pantalla completa la imagen ${index + 1} de ${project.titulo}`}/>

        {multiple ? <>
          <button type="button" onClick={previous} className={`absolute left-2 top-1/2 h-10 w-10 -translate-y-1/2 sm:left-3 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 focus-visible:opacity-100 ${iconButton}`} aria-label="Imagen anterior"><ChevronLeftIcon className="h-5 w-5"/></button>
          <button type="button" onClick={next} className={`absolute right-2 top-1/2 h-10 w-10 -translate-y-1/2 sm:right-3 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 focus-visible:opacity-100 ${iconButton}`} aria-label="Imagen siguiente"><ChevronRightIcon className="h-5 w-5"/></button>
        </> : null}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-3">
          <span className="font-racing text-sm font-bold tabular-nums text-white drop-shadow">{String(index + 1).padStart(2, '0')}<span className="text-white/50"> / {String(photos.length).padStart(2, '0')}</span></span>
          <span className="pointer-events-auto flex items-center gap-1.5">
            {multiple && !reduced ? <button type="button" onClick={() => setPaused(value => !value)} className={`h-9 w-9 ${iconButton}`} aria-label={paused ? 'Reanudar el pase de fotos' : 'Pausar el pase de fotos'}>{paused ? <PlayIcon className="h-4 w-4"/> : <PauseIcon className="h-4 w-4"/>}</button> : null}
            <button type="button" onClick={() => onOpen(index)} className={`h-9 w-9 ${iconButton}`} aria-label="Abrir galería en pantalla completa" title="Pantalla completa"><ArrowsPointingOutIcon className="h-4 w-4"/></button>
          </span>
        </div>

        {multiple ? (
          <div className="pointer-events-none absolute inset-x-0 top-0 flex gap-1 p-2.5">
            {photos.map((photo, photoIndex) => (
              <span key={photo.id} className="h-[3px] flex-1 overflow-hidden bg-white/20">
                <span
                  key={photoIndex === index ? `${index}-${playing}` : photoIndex}
                  className="block h-full origin-left bg-racing-red"
                  style={{
                    // Barra de tiempo: movimiento constante y lineal, solo con transform.
                    transform: photoIndex < index || (photoIndex === index && !playing) ? 'scaleX(1)' : 'scaleX(0)',
                    animation: photoIndex === index && playing ? `projects-progress ${AUTOPLAY_MS}ms linear forwards` : 'none',
                  }}
                />
              </span>
            ))}
          </div>
        ) : null}
      </div>
      {multiple ? <Thumbnails photos={photos} index={index} onSelect={setIndex} title={project.titulo}/> : null}
    </div>
  );
}

// Texto de varios renglones. "Leer más" aparece solo si realmente no entra (se mide, también al cambiar el ancho).
function ClampedText({ text }) {
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);
  const textRef = useRef(null);
  useEffect(() => {
    const element = textRef.current;
    if (!element || expanded) return undefined;
    const measure = () => setOverflowing(element.scrollHeight > element.clientHeight + 1);
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [expanded, text]);
  return (
    <div>
      <p ref={textRef} className={`whitespace-pre-line break-words text-sm leading-relaxed text-gray-400 ${expanded ? '' : 'line-clamp-3'}`}>{text}</p>
      {overflowing || expanded ? <button type="button" onClick={() => setExpanded(value => !value)} className={`mt-2 text-[11px] font-bold uppercase tracking-wider text-racing-red ${pressable} [@media(hover:hover)]:hover:text-white`}>{expanded ? 'Ver menos' : 'Leer más'}</button> : null}
    </div>
  );
}

// Novedades del proyecto, de la más nueva a la más vieja. Se ve la última y el resto se despliega.
function ProjectUpdates({ project, onOpen }) {
  const [showAll, setShowAll] = useState(false);
  const updates = project.actualizaciones || [];
  if (!updates.length) return null;
  const older = updates.length - 1;
  return (
    <section className="mt-1 border-t border-racing-border pt-4" aria-label={`Actualizaciones de ${project.titulo}`}>
      <h4 className="font-racing text-lg font-bold uppercase text-white">{updates.length === 1 ? 'Actualización' : 'Actualizaciones'}</h4>
      <ol className="mt-3 space-y-5">
        {(showAll ? updates : updates.slice(0, 1)).map(update => {
          const photos = project.fotos.map((photo, index) => ({ ...photo, index })).filter(photo => photo.idactualizacion === update.id);
          return (
            <li key={update.id} className="space-y-2.5">
              <p className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-racing-red">{formatProjectMonth(update.fecha)}{isRecentNews(update.fecha) ? <span className="bg-racing-red px-2 py-1 text-[10px] font-black leading-none text-white">Nuevo</span> : null}</p>
              {update.descripcion ? <ClampedText text={update.descripcion}/> : null}
              {photos.length ? (
                <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                  {photos.map((photo, position) => (
                    <button key={photo.id} type="button" onClick={() => onOpen(photo.index)} aria-label={`Ver foto ${position + 1} de la actualización de ${formatProjectMonth(update.fecha)}`} className={`aspect-video cursor-zoom-in overflow-hidden bg-black ${pressable} [@media(hover:hover)]:hover:opacity-80`}>
                      <img src={photo.imagen} alt="" loading="lazy" draggable={false} onDragStart={protectImage} onContextMenu={protectImage} className="h-full w-full object-cover" style={noCallout}/>
                    </button>
                  ))}
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
      {older ? <button type="button" onClick={() => setShowAll(value => !value)} aria-expanded={showAll} className={`mt-4 min-h-10 border border-racing-border px-4 text-[11px] font-bold uppercase tracking-wider text-gray-300 ${pressable} [@media(hover:hover)]:hover:border-racing-red [@media(hover:hover)]:hover:text-white`}>{showAll ? 'Ver solo la última' : `Ver ${older === 1 ? 'la anterior' : `las ${older} anteriores`}`}</button> : null}
    </section>
  );
}

function ProjectCard({ project, onOpen, delay }) {
  const date = formatProjectMonth(project.creado);
  const updated = formatProjectMonth(project.actualizaciones?.[0]?.fecha);
  const isCircuit = project.tipo === 'circuito';
  const TypeIcon = isCircuit ? FlagIcon : TagIcon;
  return (
    <Reveal as="article" delay={delay} id={`proyecto-${project.id}`} className="flex min-w-0 scroll-mt-28 flex-col border border-racing-border bg-racing-card/80 p-3 sm:p-4">
      <ProjectCarousel project={project} onOpen={photoIndex => onOpen(project, photoIndex)}/>
      <div className="flex flex-1 flex-col gap-3 px-1 pb-1 pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 bg-racing-red px-2.5 py-1.5 text-[9px] font-black uppercase tracking-[0.16em] text-white sm:text-[10px]"><TypeIcon className="h-3.5 w-3.5"/>{isCircuit ? 'Circuito' : 'Categoría'}</span>
          <span className="border border-cyan-300/40 bg-cyan-300/10 px-2.5 py-1.5 text-[9px] font-black uppercase tracking-[0.14em] text-cyan-200 sm:text-[10px]">Para Assetto Corsa</span>
          {date ? <span className="border border-racing-red/30 bg-racing-red/[0.08] px-2.5 py-1.5 text-[9px] font-bold uppercase tracking-[0.14em] text-racing-red sm:text-[10px]">{date}</span> : null}
          {updated ? <span className="border border-emerald-300/40 bg-emerald-300/10 px-2.5 py-1.5 text-[9px] font-bold uppercase tracking-[0.14em] text-emerald-200 sm:text-[10px]">Actualizado: {updated}</span> : null}
          <span className="ml-auto flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500" title={`${project.fotos?.length || 0} imágenes`}><PhotoIcon className="h-4 w-4 text-racing-red"/>{project.fotos?.length || 0}</span>
        </div>
        <h3 className="break-words font-racing text-2xl font-bold uppercase leading-[0.95] text-white sm:text-3xl 2xl:text-4xl">{project.titulo}</h3>
        <div className="h-[3px] w-14 bg-racing-red"/>
        {project.descripcion ? <ClampedText text={project.descripcion}/> : null}
        <ProjectUpdates project={project} onOpen={photoIndex => onOpen(project, photoIndex)}/>
      </div>
    </Reveal>
  );
}

function Pagination({ page, pages, onChange, label }) {
  if (pages <= 1) return null;
  const arrowClass = `flex h-10 w-10 items-center justify-center border border-racing-border text-gray-300 disabled:pointer-events-none disabled:opacity-30 ${pressable} [@media(hover:hover)]:hover:border-racing-red [@media(hover:hover)]:hover:text-white`;
  return (
    <nav className="flex items-center justify-center gap-1.5" aria-label={`Páginas de ${label}`}>
      <button type="button" onClick={() => onChange(page - 1)} disabled={page === 0} className={arrowClass} aria-label="Página anterior"><ChevronLeftIcon className="h-5 w-5"/></button>
      {Array.from({ length: pages }, (_, pageIndex) => (
        <button
          key={pageIndex}
          type="button"
          onClick={() => onChange(pageIndex)}
          aria-current={pageIndex === page ? 'page' : undefined}
          aria-label={`Página ${pageIndex + 1}`}
          className={`h-10 min-w-10 border px-3 font-racing text-sm font-bold tabular-nums ${pressable} ${pageIndex === page ? 'border-racing-red bg-racing-red text-white' : 'border-racing-border text-gray-400 [@media(hover:hover)]:hover:border-racing-red/60 [@media(hover:hover)]:hover:text-white'}`}
        >
          {pageIndex + 1}
        </button>
      ))}
      <button type="button" onClick={() => onChange(page + 1)} disabled={page === pages - 1} className={arrowClass} aria-label="Página siguiente"><ChevronRightIcon className="h-5 w-5"/></button>
    </nav>
  );
}

function ProjectSection({ section, projects, onOpen }) {
  const [page, setPage] = useState(0);
  const [fading, setFading] = useState(false);
  const sectionRef = useRef(null);
  const timerRef = useRef(null);
  const pages = Math.max(1, Math.ceil(projects.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages - 1);
  const visible = projects.slice(currentPage * PAGE_SIZE, currentPage * PAGE_SIZE + PAGE_SIZE);
  const Icon = section.Icon;

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  // Cambio de página: la grilla se desvanece rápido (150 ms), cambia y vuelve (250 ms).
  // Si el título de la sección quedó arriba de la pantalla, se vuelve a él.
  const changePage = nextPage => {
    if (nextPage === currentPage || nextPage < 0 || nextPage >= pages) return;
    const reduced = prefersReducedMotion();
    window.clearTimeout(timerRef.current);
    setFading(true);
    timerRef.current = window.setTimeout(() => {
      setPage(nextPage);
      setFading(false);
      const top = sectionRef.current?.getBoundingClientRect().top ?? 0;
      if (top < 0) sectionRef.current.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    }, reduced ? 0 : 150);
  };

  return (
    <section ref={sectionRef} className="scroll-mt-32">
      <Reveal className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-center gap-3 sm:gap-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-racing-red text-white sm:h-12 sm:w-12"><Icon className="h-5 w-5 sm:h-6 sm:w-6"/></span>
          <div className="min-w-0"><h2 className="font-racing text-2xl font-bold uppercase text-white sm:text-4xl">{section.title}</h2><p className="text-xs leading-relaxed text-gray-500 sm:text-sm">{section.subtitle}</p></div>
        </div>
        {pages > 1 ? <p className="font-racing text-sm tabular-nums text-gray-500">{currentPage * PAGE_SIZE + 1}–{currentPage * PAGE_SIZE + visible.length} de {projects.length}</p> : null}
      </Reveal>
      <div
        className="mt-5 grid grid-cols-1 items-start gap-4 sm:mt-6 sm:gap-5 lg:grid-cols-2 2xl:gap-6"
        style={{
          opacity: fading ? 0 : 1,
          transform: fading && !prefersReducedMotion() ? 'translateY(6px)' : 'none',
          transition: `opacity ${fading ? 150 : 250}ms ${EASE_OUT}, transform ${fading ? 150 : 250}ms ${EASE_OUT}`,
        }}
      >
        {visible.map((project, index) => (
          <ProjectCard key={project.id} project={project} onOpen={onOpen} delay={[0, 60, 110, 150][index] || 0}/>
        ))}
      </div>
      <div className="mt-6"><Pagination page={currentPage} pages={pages} onChange={changePage} label={section.title}/></div>
    </section>
  );
}

export default function Projects() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [gallery, setGallery] = useState(null);
  const [filter, setFilter] = useState('todos');
  useEffect(() => { projectsApi.getAll().then(response => setProjects(response.data.data || [])).catch(requestError => setError(requestError.response?.data?.error || 'No se pudieron cargar los proyectos.')).finally(() => setLoading(false)); }, []);
  useEffect(() => {
    if (!projects.length) return undefined;
    const schema = document.createElement('script');
    schema.type = 'application/ld+json';
    schema.id = 'cadpo-projects-schema';
    schema.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: projectsSeoTitle,
      description: projectsSeoDescription,
      url: projectsCanonicalUrl,
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: projects.map((project, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          url: `${projectsCanonicalUrl}#proyecto-${project.id}`,
          item: {
            '@type': 'CreativeWork',
            name: `${project.titulo} para Assetto Corsa`,
            description: project.descripcion || `${project.titulo}, proyecto para Assetto Corsa de CADPO TORNEOS.`,
            dateCreated: project.creado || undefined,
            dateModified: project.novedad || undefined,
            image: (project.fotos || []).map(photo => String(photo.imagen || '').startsWith('http') ? photo.imagen : `https://cadpotorneos.com${photo.imagen}`),
          },
        })),
      },
    });
    document.getElementById(schema.id)?.remove();
    document.head.appendChild(schema);
    return () => schema.remove();
  }, [projects]);

  const grouped = useMemo(() => Object.fromEntries(sections.map(section => [section.id, projects.filter(project => project.tipo === section.id)])), [projects]);
  const totalPhotos = useMemo(() => projects.reduce((total, project) => total + (project.fotos?.length || 0), 0), [projects]);
  // Primero la sección que tiene la novedad más reciente. Cada grupo ya viene ordenado así.
  const latest = section => grouped[section.id][0].novedad || grouped[section.id][0].creado;
  const visibleSections = sections.filter(section => (filter === 'todos' || filter === section.id) && grouped[section.id]?.length)
    .sort((a, b) => latest(b).localeCompare(latest(a)));
  const openGallery = useCallback((project, index) => setGallery({ project, index }), []);
  const closeGallery = useCallback(() => setGallery(null), []);

  return (
    <main className="min-h-[70vh] w-full max-w-none px-4 py-8 sm:px-6 lg:px-10 2xl:px-12">
      <style>{'@keyframes projects-progress { from { transform: scaleX(0); } to { transform: scaleX(1); } }'}</style>
      <Reveal as="header" className="border-b border-racing-border pb-6 sm:pb-8">
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-racing-red sm:text-xs sm:tracking-[0.24em]">CADPO en desarrollo</p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-5">
          <div className="min-w-0">
            <h1 className="font-racing text-4xl font-bold uppercase text-white sm:text-7xl">Proyectos</h1>
            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-gray-400 sm:text-base">Conocé las categorías, autos y circuitos para Assetto Corsa que estamos preparando para seguir ampliando la experiencia de la comunidad.</p>
          </div>
          {projects.length ? <div className="flex gap-6 sm:gap-10">
            <div><p className="font-racing text-3xl font-bold tabular-nums text-white sm:text-5xl">{projects.length}</p><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-gray-500">Proyectos</p></div>
            <div><p className="font-racing text-3xl font-bold tabular-nums text-white sm:text-5xl">{totalPhotos}</p><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-gray-500">Imágenes</p></div>
          </div> : null}
        </div>
      </Reveal>

      {loading ? <div className="flex justify-center py-24"><div className="h-10 w-10 animate-spin rounded-full border-2 border-racing-red border-t-transparent"/></div>
        : error ? <div className="mt-8 border border-red-500/30 bg-red-500/10 p-7 text-red-200">{error}</div>
          : !projects.length ? <div className="mt-8 border border-dashed border-racing-border py-20 text-center"><PhotoIcon className="mx-auto h-14 w-14 text-gray-700"/><h2 className="mt-4 font-racing text-2xl font-bold uppercase text-gray-300">Próximamente</h2><p className="mt-2 text-sm text-gray-500">Todavía no hay proyectos publicados.</p></div>
            : <>
              <nav className="sticky top-16 z-30 -mx-4 mt-6 flex gap-2 overflow-x-auto border-b border-racing-border/60 bg-racing-dark/90 px-4 py-3 backdrop-blur sm:mx-0 sm:mt-8 sm:px-0" aria-label="Filtrar proyectos">
                {filters.map(({ id, title, Icon }) => {
                  const count = id === 'todos' ? projects.length : grouped[id]?.length || 0;
                  if (id !== 'todos' && !count) return null;
                  const active = filter === id;
                  return (
                    <button key={id} type="button" onClick={() => setFilter(id)} aria-pressed={active} className={`inline-flex shrink-0 items-center gap-1.5 border px-2.5 py-2 text-[11px] font-bold uppercase tracking-wide sm:gap-2 sm:px-4 sm:text-xs sm:tracking-wider ${pressable} ${active ? 'border-racing-red bg-racing-red text-white' : 'border-racing-border text-gray-400 [@media(hover:hover)]:hover:border-racing-red/60 [@media(hover:hover)]:hover:text-white'}`}>
                      <Icon className="hidden h-4 w-4 min-[400px]:block"/>{title}<span className={`tabular-nums ${active ? 'text-white/80' : 'text-gray-600'}`}>{count}</span>
                    </button>
                  );
                })}
              </nav>
              <div key={filter} className="mt-8 space-y-14 sm:mt-10 sm:space-y-20">
                {visibleSections.map(section => (
                  <ProjectSection key={section.id} section={section} projects={grouped[section.id]} onOpen={openGallery}/>
                ))}
              </div>
            </>}
      {gallery ? <ProjectLightbox project={gallery.project} initialIndex={gallery.index} onClose={closeGallery}/> : null}
    </main>
  );
}
