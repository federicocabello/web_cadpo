import { useEffect, useRef, useState } from 'react';
import { ChevronDownIcon } from '@heroicons/react/24/outline';

const ACCENTS = {
  red: { icon: 'text-racing-red', border: 'border-racing-red', selected: 'bg-racing-red/15' },
  blue: { icon: 'text-blue-300', border: 'border-blue-300', selected: 'bg-blue-300/15' },
};

// Desplegable del encabezado con imagen en cada opción (logo de la categoría o trazado del circuito).
export default function HeaderDropdown({ label, icon: Icon, value, options, onChange, imageClass = 'h-7 w-9', accent = 'red' }) {
  const colors = ACCENTS[accent];
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const current = options.find(option => String(option.value) === String(value));
  useEffect(() => {
    if (!open) return undefined;
    const close = event => { if (!rootRef.current?.contains(event.target)) setOpen(false); };
    const escape = event => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', escape); };
  }, [open]);
  const picture = (option, className) => (option?.image
    ? <img src={option.image} alt="" className={`${className} shrink-0 object-contain`}/>
    : <span className={`${className} flex shrink-0 items-center justify-center ${colors.icon}`}><Icon className="h-4 w-4"/></span>);
  return (
    <div ref={rootRef} className="relative min-w-0">
      <button type="button" onClick={() => setOpen(value => !value)} aria-haspopup="listbox" aria-expanded={open} aria-label={label}
        className={`group flex h-14 w-full min-w-0 items-center gap-3 border bg-black/40 pl-4 pr-11 text-left transition-colors hover:border-white/30 ${open ? `${colors.border} bg-black/60` : 'border-white/10'}`}>
        {picture(current, imageClass)}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-gray-500">{label}</span>
          <span className="truncate text-sm font-bold text-white">{current?.label || '—'}</span>
        </span>
        <ChevronDownIcon className={`pointer-events-none absolute right-4 h-4 w-4 text-gray-400 transition-transform group-hover:text-white ${open ? 'rotate-180' : ''}`} aria-hidden="true"/>
      </button>
      {open ? (
        <ul role="listbox" aria-label={label} className="absolute left-0 right-0 z-40 mt-1 max-h-80 overflow-y-auto border border-white/15 bg-[#121214] py-1 shadow-[0_18px_40px_rgba(0,0,0,0.6)]">
          {options.map(option => {
            const selected = String(option.value) === String(value);
            return (
              <li key={option.value} role="option" aria-selected={selected}>
                <button type="button" onClick={() => { onChange(option.value); setOpen(false); }}
                  className={`flex w-full items-center gap-3 px-4 py-2 text-left text-sm transition-colors ${selected ? `${colors.selected} text-white` : 'text-gray-300 hover:bg-white/5 hover:text-white'}`}>
                  {picture(option, imageClass)}
                  <span className="min-w-0 flex-1 truncate font-semibold">{option.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
