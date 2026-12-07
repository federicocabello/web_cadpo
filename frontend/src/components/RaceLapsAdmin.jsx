import { useEffect, useMemo, useState } from 'react';
import { eventsApi, liveTimingApi } from '../services/api';
import { formatCalendarDate, getTodayKey, toDateInputValue } from '../utils/calendarDate';
import { getBestLap, getRaceLaps, getRequiredLaps } from '../utils/raceLaps';
import { getLiveTimingEvents } from '../utils/weeklyChampionships';

const eventKey = event => `${event.idcampeonato}-${event.ronda}`;

// Vueltas de Sprint y Final por fecha: vacías se calculan solas, con un número quedan fijas.
export default function RaceLapsAdmin({ events, onSaved }) {
  const [bestLaps, setBestLaps] = useState({});
  const [drafts, setDrafts] = useState({});
  const [savingKey, setSavingKey] = useState('');
  const [message, setMessage] = useState(null);

  const upcoming = useMemo(() => {
    const today = getTodayKey(Date.now());
    return events.filter(event => toDateInputValue(event.fecha) >= today).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  }, [events]);
  // Los tiempos del servidor corresponden a la próxima fecha de cada campeonato.
  const timedKeys = useMemo(() => getLiveTimingEvents(events).map(eventKey).join(), [events]);

  useEffect(() => {
    let active = true;
    timedKeys.split(',').filter(Boolean).forEach(key => {
      liveTimingApi.get(key.split('-')[0])
        .then(({ data }) => { if (active) setBestLaps(current => ({ ...current, [key]: getBestLap(data.data) })); })
        .catch(() => { /* sin tiempos todavía no hay cálculo para mostrar */ });
    });
    return () => { active = false; };
  }, [timedKeys]);

  const save = async event => {
    const key = eventKey(event);
    setSavingKey(key);
    setMessage(null);
    try {
      const { data } = await eventsApi.updateRaceLaps(event.idcampeonato, event.ronda, {
        vueltas_sprint: event.vueltas_sprint, vueltas_final: event.vueltas_final, vueltas_obligatorias: event.vueltas_obligatorias, ...drafts[key],
      });
      onSaved(data.data);
      setDrafts(current => ({ ...current, [key]: undefined }));
      setMessage({ key, text: 'Guardado' });
    } catch (error) {
      setMessage({ key, error: true, text: error.response?.data?.error || 'No se pudieron guardar las vueltas.' });
    } finally {
      setSavingKey('');
    }
  };

  return <section className="card-glass overflow-hidden">
    <div className="border-b border-racing-border px-6 py-4">
      <h2 className="font-racing text-2xl font-bold">Vueltas obligatorias, Sprint y Final</h2>
      <p className="mt-1 text-sm text-gray-400">Se muestran en Tiempos en vivo. Vacío: se calculan solas con el mejor tiempo: unos 40 minutos de pista para las obligatorias, un Sprint de unos 8 minutos y una Final de unos 17. Con un número quedan fijas y figuran como confirmadas. Con 0 en Sprint o Final, esa carrera no se muestra.</p>
    </div>
    <div className="divide-y divide-racing-border">
      {upcoming.map(event => {
        const key = eventKey(event);
        const draft = drafts[key];
        return <form key={key} onSubmit={submitEvent => { submitEvent.preventDefault(); save(event); }} className="grid gap-4 px-5 py-4 md:grid-cols-[minmax(0,1fr)_auto_auto] md:items-center">
          <div className="flex min-w-0 items-center gap-3">
            {event.categoria_logo ? <img src={event.categoria_logo} alt="" className="h-11 w-14 shrink-0 object-contain"/> : null}
            <div className="min-w-0">
              <p className="truncate font-racing text-lg font-bold uppercase text-white">{event.categoria} · Fecha {event.ronda}</p>
              <p className="truncate text-xs text-gray-400">{event.circuito}{event.variante ? ` · ${event.variante}` : ''} · {formatCalendarDate(event.fecha, { day: '2-digit', month: '2-digit', year: 'numeric' })}</p>
              {message?.key === key ? <p role="status" className={`mt-1 text-xs font-semibold ${message.error ? 'text-red-300' : 'text-green-300'}`}>{message.text}</p> : null}
            </div>
          </div>
          <div className="flex flex-wrap gap-3">{[{ key: 'vueltas_obligatorias', name: 'Obligatorias', ...getRequiredLaps(event, bestLaps[key]) }, ...getRaceLaps(event, bestLaps[key])].map(race => <label key={race.key} className="block w-36">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">{race.name}</span>
            <input type="number" min="0" max="200" step="1" value={draft?.[race.key] ?? event[race.key] ?? ''} placeholder={race.estimate ? `Automático: ${race.estimate}` : 'Automático'} onChange={inputEvent => setDrafts(current => ({ ...current, [key]: { ...current[key], [race.key]: inputEvent.target.value } }))} className="input-field mt-1"/>
          </label>)}</div>
          <button type="submit" disabled={!draft || savingKey === key} className="btn-secondary h-11 justify-center px-4 disabled:opacity-40 md:self-end">{savingKey === key ? 'Guardando...' : 'Guardar'}</button>
        </form>;
      })}
      {!upcoming.length ? <p className="px-6 py-10 text-center text-sm text-gray-500">No hay fechas futuras cargadas.</p> : null}
    </div>
  </section>;
}
