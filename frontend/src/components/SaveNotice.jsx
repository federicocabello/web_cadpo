import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircleIcon, XCircleIcon } from '@heroicons/react/24/outline';

const AUTO_CLOSE = 4000;

// Aviso en el medio de la pantalla después de guardar. El de éxito se cierra solo; el de error queda hasta que lo cierren.
// notice: { ok, title, lines: [texto, ...] }
export default function SaveNotice({ notice, onClose }) {
  const buttonRef = useRef(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });

  useEffect(() => {
    if (!notice) return undefined;
    const previous = document.activeElement;
    buttonRef.current?.focus({ preventScroll: true });
    const timer = notice.ok ? setTimeout(() => closeRef.current(), AUTO_CLOSE) : null;
    const onKeyDown = event => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      closeRef.current();
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('keydown', onKeyDown, true);
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, [notice]);

  if (!notice) return null;
  const Icon = notice.ok ? CheckCircleIcon : XCircleIcon;
  return createPortal(
    <div className="fixed inset-0 z-[260] flex items-center justify-center bg-black/75 p-4" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="save-notice-title" aria-describedby="save-notice-text" className={`flex max-h-full w-full max-w-md flex-col border bg-racing-dark px-6 py-7 text-center shadow-2xl shadow-black ${notice.ok ? 'border-green-500/60' : 'border-red-500/70'}`}>
        <Icon className={`mx-auto h-14 w-14 shrink-0 ${notice.ok ? 'text-green-400' : 'text-red-400'}`} aria-hidden="true" />
        <h2 id="save-notice-title" className="mt-3 font-racing text-2xl font-bold uppercase text-white">{notice.title}</h2>
        <div id="save-notice-text" className="mt-2 min-h-0 space-y-1.5 overflow-y-auto break-words text-sm leading-relaxed text-gray-200">
          {notice.lines.map(line => <p key={line}>{line}</p>)}
        </div>
        <button ref={buttonRef} type="button" onClick={onClose} className={`mx-auto mt-5 min-h-11 shrink-0 px-8 text-sm font-bold uppercase text-white transition ${notice.ok ? 'bg-green-700 hover:bg-green-600' : 'bg-red-600 hover:bg-red-500'}`}>Aceptar</button>
      </div>
    </div>,
    document.body,
  );
}
