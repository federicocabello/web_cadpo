import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDownIcon } from '@heroicons/react/24/outline';

// Select con lista desplegable de altura limitada (con scroll), para listas largas
// donde la lista nativa del navegador ocupa toda la pantalla.
export default function CompactSelect({ value, onChange, options, placeholder = 'Seleccionar', className = '', listClassName = 'max-h-64', disabled = false, ariaLabel }) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const rootRef = useRef(null);
  const listRef = useRef(null);
  const listId = useId();
  const selected = options.find(option => String(option.value) === String(value));

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = event => { if (!rootRef.current?.contains(event.target)) setOpen(false); };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    listRef.current?.children[activeIndex]?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  const openList = () => {
    if (disabled) return;
    setActiveIndex(Math.max(0, options.findIndex(option => String(option.value) === String(value))));
    setOpen(true);
  };
  const choose = option => {
    onChange(option.value);
    setOpen(false);
  };
  const onKeyDown = event => {
    if (disabled) return;
    if (!open && ['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) { event.preventDefault(); openList(); return; }
    if (!open) return;
    if (event.key === 'Escape') { event.preventDefault(); setOpen(false); }
    else if (event.key === 'ArrowDown') { event.preventDefault(); setActiveIndex(index => Math.min(options.length - 1, index + 1)); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setActiveIndex(index => Math.max(0, index - 1)); }
    else if (event.key === 'Enter' && options[activeIndex]) { event.preventDefault(); choose(options[activeIndex]); }
    else if (event.key === 'Tab') setOpen(false);
  };

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKeyDown}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
        title={selected?.label || placeholder}
        className="input-field flex w-full items-center gap-2 text-left disabled:cursor-not-allowed disabled:opacity-40"
      >
        <span className={`min-w-0 flex-1 truncate ${selected ? '' : 'text-gray-400'}`}>{selected?.label || placeholder}</span>
        <ChevronDownIcon className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open ? (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          className={`absolute left-0 right-0 top-full z-50 mt-1 overflow-y-auto border border-racing-border bg-racing-dark py-1 shadow-[0_18px_40px_rgba(0,0,0,0.7)] ${listClassName}`}
        >
          {options.map((option, index) => {
            const isSelected = String(option.value) === String(value);
            return (
              <li
                key={option.value}
                role="option"
                aria-selected={isSelected}
                onPointerDown={event => event.preventDefault()}
                onClick={() => choose(option)}
                onMouseEnter={() => setActiveIndex(index)}
                className={`cursor-pointer px-3 py-1.5 text-sm ${index === activeIndex ? 'bg-racing-red/20 text-white' : isSelected ? 'text-racing-red' : 'text-gray-300'}`}
              >
                {option.label}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
