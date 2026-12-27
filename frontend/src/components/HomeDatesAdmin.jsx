import { useMemo, useState } from 'react';
import { championshipsApi } from '../services/api';
import { formatCalendarDate } from '../utils/calendarDate';
import { getNextEvents, isReadyForHome } from '../utils/weeklyChampionships';

// Encender o apagar la próxima fecha de cada categoría en el Inicio. Las fechas aparecen y cambian solas.
export default function HomeDatesAdmin({ events, forms, onSaved }) {
  const [savingId, setSavingId] = useState(null);
  const [message, setMessage] = useState('');
  const nextEvents = useMemo(() => getNextEvents(events), [events]);

  const toggle = async (event, visible) => {
    setSavingId(event.idcampeonato);
    setMessage('');
    try {
      await championshipsApi.setHomeVisibility(event.idcampeonato, visible);
      onSaved(event.idcampeonato, visible ? 1 : 0);
    } catch (error) {
      setMessage(error.response?.data?.error || 'No se pudo guardar el cambio.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <section className="card-glass overflow-hidden">
      <div className="border-b border-racing-border px-6 py-4">
        <h2 className="font-racing text-2xl font-bold">Categorías en Inicio</h2>
        <p className="mt-1 text-sm text-gray-400">La próxima fecha de cada categoría se muestra sola y pasa a la siguiente una hora después de empezar.</p>
      </div>
      <div className="divide-y divide-racing-border">
        {nextEvents.map(event => {
          const on = Number(event.inicio_visible ?? 1) === 1;
          const waiting = on && !isReadyForHome(event, events, forms);
          return (
            <div key={event.idcampeonato} className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
              <div className="flex min-w-0 items-center gap-3">
                {event.categoria_logo ? <img src={event.categoria_logo} alt="" className="h-11 w-14 shrink-0 object-contain"/> : null}
                <div className="min-w-0">
                  <p className="font-racing text-lg font-bold uppercase text-white">{event.categoria} · Temporada {event.temporada}</p>
                  <p className="text-xs text-gray-400">Fecha {event.ronda} · {formatCalendarDate(event.fecha, { weekday: 'long', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })} h</p>
                  {waiting ? <p className="mt-0.5 text-xs text-yellow-200">Todavía no empezó: va a aparecer cuando esté su formulario.</p> : null}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-label={`Mostrar ${event.categoria} en Inicio`}
                disabled={savingId !== null}
                onClick={() => toggle(event, !on)}
                className={`inline-flex min-h-11 shrink-0 items-center gap-3 border px-4 py-2 font-racing text-sm font-bold uppercase tracking-wider transition-[transform,background-color,border-color] duration-150 active:scale-[0.97] disabled:opacity-50 ${on ? 'border-emerald-400/60 bg-emerald-400/15 text-emerald-200' : 'border-white/15 bg-black/30 text-gray-300'}`}
              >
                <span className={`relative h-5 w-9 rounded-full transition-colors duration-200 ${on ? 'bg-emerald-400' : 'bg-gray-600'}`} aria-hidden="true">
                  <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white transition-transform duration-200" style={{ transform: `translateX(${on ? 16 : 0}px)` }}/>
                </span>
                {on ? 'Se muestra' : 'Oculta'}
              </button>
            </div>
          );
        })}
        {!nextEvents.length ? <p className="px-6 py-10 text-center text-sm text-gray-500">No hay fechas próximas cargadas.</p> : null}
      </div>
      {message ? <p className="border-t border-racing-border px-6 py-3 text-sm text-yellow-200" role="alert">{message}</p> : null}
    </section>
  );
}
