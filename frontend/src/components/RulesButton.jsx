import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { DocumentTextIcon, XMarkIcon } from '@heroicons/react/24/outline';

function RulesModal({ event, onClose }) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const closeOnEscape = keyboardEvent => {
      if (keyboardEvent.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/90 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby={`rules-title-${event.idcampeonato}`}>
      <button type="button" className="absolute inset-0 cursor-default" onClick={onClose} aria-label="Cerrar reglamento"/>
      <section className="relative z-10 flex h-[96dvh] w-full flex-col overflow-hidden border border-racing-red/45 bg-racing-dark shadow-[0_25px_90px_rgba(0,0,0,0.9)] sm:h-[92dvh] sm:max-w-6xl">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-racing-border bg-black/75 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <p className="text-[9px] font-bold uppercase tracking-[0.22em] text-racing-red sm:text-[10px]">Reglamento del campeonato</p>
            <h2 id={`rules-title-${event.idcampeonato}`} className="truncate font-racing text-lg font-bold uppercase text-white sm:text-2xl">{event.categoria} · Temporada {event.temporada}</h2>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <a href={event.reglamento} target="_blank" rel="noreferrer" className="hidden border border-gray-600 px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-gray-300 transition-colors hover:border-white hover:text-white sm:inline-flex">Abrir aparte</a>
            <button type="button" onClick={onClose} className="inline-flex h-10 w-10 items-center justify-center border border-racing-border text-gray-300 transition-colors hover:border-racing-red hover:bg-racing-red hover:text-white" aria-label="Cerrar reglamento"><XMarkIcon className="h-5 w-5"/></button>
          </div>
        </header>
        <iframe src={event.reglamento} title={`Reglamento de ${event.categoria}`} className="min-h-0 w-full flex-1 bg-white"/>
        <div className="shrink-0 border-t border-racing-border bg-black px-3 py-2 text-center sm:hidden">
          <a href={event.reglamento} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-gray-300"><DocumentTextIcon className="h-4 w-4"/>Si no podés visualizarlo, abrir PDF</a>
        </div>
      </section>
    </div>,
    document.body,
  );
}

const tones = {
  yellow: { button: 'border-yellow-200 bg-yellow-400 text-black hover:bg-yellow-300', badge: 'text-yellow-300 ring-yellow-300/60', dot: 'bg-yellow-300' },
  blue: { button: 'border-sky-300 bg-blue-600 text-white hover:bg-blue-500 [--rules-glow:59_130_246]', badge: 'text-sky-300 ring-sky-300/60', dot: 'bg-sky-300' },
};

// Botón que abre el reglamento en una ventana sobre la página. Lo usan el Inicio y el formulario de inscripción.
export default function RulesButton({ championship, tone = 'yellow', className = '' }) {
  const [open, setOpen] = useState(false);
  if (!championship.reglamento) return null;
  return <>
    <button type="button" onClick={() => setOpen(true)} className={`rules-button relative inline-flex items-center justify-center gap-2 border px-3 py-2.5 font-racing text-sm font-bold uppercase transition-[background-color,border-color,transform] duration-150 active:scale-[0.97] ${tones[tone].button} ${className}`}><span className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true"><span className="rules-button-shine"/></span><DocumentTextIcon className="relative h-5 w-5"/><span className="relative">Ver reglamento</span><span className={`absolute -right-1 -top-3 inline-flex items-center gap-1 bg-black px-1.5 py-0.5 text-[8px] font-bold leading-none tracking-[0.12em] ring-1 ${tones[tone].badge}`}><span className={`h-1.5 w-1.5 animate-pulse rounded-full ${tones[tone].dot}`}/>Obligatorio</span></button>
    {open ? <RulesModal event={championship} onClose={() => setOpen(false)}/> : null}
  </>;
}
