import { useEffect, useState } from 'react';
import { EyeIcon, EyeSlashIcon } from '@heroicons/react/24/outline';
import { siteApi } from '../services/api';
import Switch from './Switch';

// Interruptor de un ajuste del sitio (por ejemplo, mostrar u ocultar un botón del menú).
// compact: más chico, para las pantallas que tienen otros interruptores debajo.
export default function SiteToggle({ settingKey, title, description, where = 'en el menú', onChange, compact = false }) {
  const [value, setValue] = useState(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    siteApi.getSettings()
      .then(response => setValue(Boolean(response.data.data?.[settingKey])))
      .catch(() => setMessage('No se pudo leer el ajuste.'));
  }, [settingKey]);

  const toggle = async () => {
    if (value === null) return;
    setSaving(true);
    setMessage('');
    try {
      const response = await siteApi.updateSettings({ [settingKey]: !value });
      const next = Boolean(response.data.data?.[settingKey]);
      setValue(next);
      onChange?.(next);
      setMessage(`${next ? 'Visible' : 'Oculto'} ${where}.`);
    } catch (error) {
      setMessage(error.response?.data?.error || 'No se pudo guardar el ajuste.');
    } finally {
      setSaving(false);
    }
  };

  const on = Boolean(value);
  if (compact) return (
    <section className={`card-glass flex items-center justify-between gap-4 p-4 sm:px-5 ${on ? 'border-emerald-400/40' : ''}`}>
      <div className="min-w-0">
        <h3 className="font-racing text-lg font-bold text-white">{title}</h3>
        {description ? <p className="text-[13px] text-gray-400">{description}</p> : null}
        {message ? <p className="mt-1 text-xs text-gray-300" role="status">{message}</p> : null}
      </div>
      <Switch on={on} label={title} texts={['Abierto', 'Cerrado']} disabled={value === null || saving} onChange={toggle} />
    </section>
  );
  return (
    <section className="card-glass flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
      <div className="min-w-0">
        <h3 className="flex items-center gap-2 font-racing text-lg font-bold uppercase">
          {on ? <EyeIcon className="h-5 w-5 text-emerald-400" /> : <EyeSlashIcon className="h-5 w-5 text-gray-500" />}
          {title}
        </h3>
        {description ? <p className="mt-1 text-sm text-gray-400">{description}</p> : null}
        {message ? <p className="mt-1 text-xs text-gray-300" role="status">{message}</p> : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={title}
        disabled={value === null || saving}
        onClick={toggle}
        className={`inline-flex shrink-0 items-center gap-3 border px-4 py-2 font-racing text-sm font-bold uppercase tracking-wider transition-[transform,background-color,border-color] duration-150 active:scale-[0.97] disabled:opacity-50 ${on ? 'border-emerald-400/60 bg-emerald-400/15 text-emerald-200' : 'border-white/15 bg-black/30 text-gray-300'}`}
      >
        <span className={`relative h-5 w-9 rounded-full transition-colors duration-200 ${on ? 'bg-emerald-400' : 'bg-gray-600'}`} aria-hidden="true">
          <span className="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform duration-200" style={{ left: 2, transform: `translateX(${on ? 16 : 0}px)` }} />
        </span>
        {value === null ? '…' : on ? 'Habilitado' : 'Deshabilitado'}
      </button>
    </section>
  );
}
