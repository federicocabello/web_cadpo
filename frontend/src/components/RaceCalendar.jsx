import { useMemo, useState } from 'react';
import { CalendarDaysIcon, CheckCircleIcon, ChevronLeftIcon, ChevronRightIcon, MapPinIcon } from '@heroicons/react/24/outline';
import { getDatabaseDateParts, getTodayKey, parseCalendarDate, toDateInputValue } from '../utils/calendarDate';
import { getEventPhase } from '../utils/weeklyChampionships';

const WEEK_DAYS = [['Lunes', 'Lun'], ['Martes', 'Mar'], ['Miércoles', 'Mié'], ['Jueves', 'Jue'], ['Viernes', 'Vie'], ['Sábado', 'Sáb'], ['Domingo', 'Dom']];
const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

const getMonthKey = value => toDateInputValue(value).slice(0, 7);
const getWeekDay = (year, month, day) => (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
const getPlace = event => [event.localidad, event.provincia].filter((value, index, values) => value && values.indexOf(value) === index).join(', ');
const getCircuit = event => `${event.circuito}${event.variante ? ` · ${event.variante}` : ''}`;

function PhaseBadge({ phase }) {
  if (phase === 'expired') return <span className="inline-flex items-center gap-1 bg-black/70 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-gray-300"><CheckCircleIcon className="h-3.5 w-3.5"/>Ya se corrió</span>;
  if (phase === 'active') return <span className="inline-flex items-center gap-1.5 bg-racing-red px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white"/>En curso</span>;
  return null;
}

// "Hoy" le gana a "Próxima fecha" cuando la carrera es en el día.
function RaceBanner({ today, next, className }) {
  if (!today && !next) return null;
  return <span className={`race-calendar-banner font-anton uppercase ${today ? 'bg-racing-red text-white' : 'bg-yellow-300 text-black'} ${className}`}>{today ? 'Hoy' : 'Próxima fecha'}</span>;
}

function DesktopRace({ event, phase, next, today, onSelect }) {
  const raced = phase === 'expired';
  return (
    <button type="button" onClick={() => onSelect(event)} aria-label={`Fecha ${event.ronda} de ${event.categoria} en ${getCircuit(event)}. Ver calendario del campeonato`} className="group relative flex min-h-[180px] w-full flex-1 flex-col overflow-hidden text-left">
      {event.imagen ? <img src={event.imagen} alt="" loading="lazy" className={`absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105 ${raced ? 'opacity-45 grayscale' : 'opacity-80'}`}/> : null}
      <span className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/60 to-black/25"/>
      <span className="relative flex items-start justify-between gap-2 p-3 pl-11">
        <img src={event.categoria_logo} alt={event.categoria} loading="lazy" className={`-my-1 h-20 min-w-0 max-w-[170px] object-contain object-left drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] ${raced ? 'opacity-80' : ''}`}/>
        <PhaseBadge phase={phase}/>
      </span>
      <span className="relative mt-auto flex items-end justify-between gap-3 p-3 pt-0">
        <span className="min-w-0">
          <span className={`block whitespace-nowrap font-anton text-2xl uppercase leading-none ${raced ? 'text-gray-300' : 'text-yellow-300'}`}>Fecha {event.ronda}</span>
          <span className={`mt-1.5 block font-racing text-base font-bold uppercase leading-tight ${raced ? 'text-gray-300' : 'text-white'}`}>{getCircuit(event)}</span>
          <span className="mt-1 block text-xs text-gray-300">{getPlace(event)}</span>
        </span>
        {event.trazado ? <img src={event.trazado} alt={`Trazado de ${event.circuito}`} loading="lazy" className={`h-16 w-16 shrink-0 xl:h-20 xl:w-24 object-contain drop-shadow-[0_3px_8px_rgba(0,0,0,0.9)] ${raced ? 'opacity-60' : ''}`}/> : null}
      </span>
      <RaceBanner today={today} next={next} className={`w-full py-1.5 text-center tracking-wider ${today ? 'text-3xl' : 'text-xl'}`}/>
    </button>
  );
}

function MobileRace({ event, phase, next, today, onSelect }) {
  const raced = phase === 'expired';
  return (
    <button type="button" onClick={() => onSelect(event)} className={`relative flex w-full items-center gap-3 overflow-hidden border bg-black/60 p-3 text-left ${today ? 'border-racing-red' : next ? 'border-yellow-300/60' : 'border-white/10'}`}>
      <span className="w-12 shrink-0 text-center">
        <span className={`block font-anton text-3xl leading-none ${raced ? 'text-gray-500' : 'text-white'}`}>{getDatabaseDateParts(event.fecha).day}</span>
        <span className="mt-1 block text-[10px] font-bold uppercase text-gray-400">{WEEK_DAYS[getWeekDay(...toDateInputValue(event.fecha).split('-').map(Number))][1]}</span>
      </span>
      <span className="min-w-0 flex-1 border-l border-white/10 pl-3">
        <span className="flex flex-wrap items-center gap-2"><img src={event.categoria_logo} alt={event.categoria} loading="lazy" className={`h-8 max-w-[90px] object-contain ${raced ? 'opacity-80' : ''}`}/><span className={`font-anton text-sm uppercase ${raced ? 'text-gray-300' : 'text-yellow-300'}`}>Fecha {event.ronda}</span><PhaseBadge phase={phase}/><RaceBanner today={today} next={next} className="px-2.5 py-0.5 text-sm tracking-wide"/></span>
        <span className={`mt-1.5 block font-racing text-base font-bold uppercase leading-tight ${raced ? 'text-gray-300' : 'text-white'}`}>{getCircuit(event)}</span>
        <span className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-gray-400"><span className="flex items-center gap-1"><MapPinIcon className="h-3.5 w-3.5"/>{getPlace(event)}</span></span>
      </span>
      {event.trazado ? <img src={event.trazado} alt={`Trazado de ${event.circuito}`} loading="lazy" className={`h-14 w-16 shrink-0 object-contain ${raced ? 'opacity-60' : ''}`}/> : null}
    </button>
  );
}

export default function RaceCalendar({ events, now, onSelect }) {
  const [chosenMonth, setChosenMonth] = useState(null);

  const races = useMemo(() => events
    .filter(event => getDatabaseDateParts(event.fecha))
    .sort((a, b) => parseCalendarDate(a.fecha) - parseCalendarDate(b.fecha)), [events]);
  // Solo se navega por los meses que tienen alguna fecha cargada.
  const months = useMemo(() => [...new Set(races.map(event => getMonthKey(event.fecha)))], [races]);
  if (!races.length) return null;

  const nowDate = new Date(now);
  const nextRace = races.find(event => getEventPhase(event, nowDate) === 'upcoming');
  const currentRace = races.find(event => getEventPhase(event, nowDate) === 'active') || nextRace || races.at(-1);
  const month = chosenMonth || getMonthKey(currentRace.fecha);
  const monthIndex = months.indexOf(month);
  const [year, monthNumber] = month.split('-').map(Number);
  const monthRaces = races.filter(event => getMonthKey(event.fecha) === month);
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const leadingDays = getWeekDay(year, monthNumber, 1);
  const cells = Array.from({ length: Math.ceil((leadingDays + daysInMonth) / 7) * 7 }, (_, index) => {
    const day = index - leadingDays + 1;
    return day >= 1 && day <= daysInMonth ? day : null;
  });
  const todayKey = getTodayKey(nowDate);
  const raceWeekDays = new Set(monthRaces.map(event => getWeekDay(year, monthNumber, getDatabaseDateParts(event.fecha).day)));
  // Los días de la semana en que se corre son más anchos, para que entren el trazado y el circuito.
  const columns = race => WEEK_DAYS.map((_, index) => `minmax(0, ${raceWeekDays.has(index) ? race : 1}fr)`).join(' ');
  const getRaceProps = event => ({ event, phase: getEventPhase(event, nowDate), next: event === nextRace, today: toDateInputValue(event.fecha) === todayKey, onSelect });

  return (
    <section id="calendario" className="relative isolate scroll-mt-20 overflow-hidden bg-[#08090b] py-12 sm:py-16" aria-labelledby="race-calendar-title">
      <div className="race-hero-grid pointer-events-none absolute inset-0 -z-10 opacity-20"/>
      <div className="mx-auto w-full max-w-[1600px] px-5 sm:px-8 lg:px-14 xl:px-20">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-3 border-l-2 border-yellow-300 bg-black/55 px-4 py-2 text-xs font-bold uppercase tracking-[0.22em] text-white"><CalendarDaysIcon className="h-5 w-5 text-yellow-300"/>Calendario de competiciones</div>
            <h2 id="race-calendar-title" aria-live="polite" className="mt-4 font-anton text-5xl uppercase leading-[0.92] text-white sm:text-6xl lg:text-7xl">{MONTHS[monthNumber - 1]} <span className="text-yellow-300">{year}</span></h2>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setChosenMonth(months[monthIndex - 1])} disabled={monthIndex <= 0} aria-label="Mes anterior con fechas" className="flex h-11 w-11 items-center justify-center border border-white/20 bg-black/50 text-white transition hover:border-yellow-300 hover:text-yellow-300 disabled:pointer-events-none disabled:opacity-30"><ChevronLeftIcon className="h-5 w-5"/></button>
            <button type="button" onClick={() => setChosenMonth(months[monthIndex + 1])} disabled={monthIndex >= months.length - 1} aria-label="Mes siguiente con fechas" className="flex h-11 w-11 items-center justify-center border border-white/20 bg-black/50 text-white transition hover:border-yellow-300 hover:text-yellow-300 disabled:pointer-events-none disabled:opacity-30"><ChevronRightIcon className="h-5 w-5"/></button>
            {month !== getMonthKey(currentRace.fecha) ? <button type="button" onClick={() => setChosenMonth(null)} className="h-11 border border-yellow-300/50 px-4 font-racing text-sm font-bold uppercase text-yellow-300 transition hover:bg-yellow-300 hover:text-black">Mes actual</button> : null}
          </div>
        </div>

        <div key={month} className="animate-fade-in">
          <div className="mt-8 hidden border-l border-t border-white/10 lg:grid" style={{ gridTemplateColumns: columns(2.6) }}>
            {WEEK_DAYS.map(([name], index) => <div key={name} className={`truncate border-b border-r border-white/10 bg-black/60 px-3 py-2.5 text-[11px] font-bold uppercase tracking-widest ${raceWeekDays.has(index) ? 'text-yellow-300' : 'text-gray-500'}`}>{name}</div>)}
            {cells.map((day, index) => {
              const dayRaces = day ? monthRaces.filter(event => getDatabaseDateParts(event.fecha).day === day) : [];
              const today = day && todayKey === `${month}-${String(day).padStart(2, '0')}`;
              return (
                <div key={index} className={`relative flex min-h-[92px] flex-col border-b border-r border-white/10 ${day ? 'bg-black/35' : 'bg-black/10'} ${today ? 'bg-racing-red/15' : ''}`}>
                  {today || dayRaces.includes(nextRace) ? <span className={`pointer-events-none absolute inset-0 z-10 border-[3px] ${today ? 'border-racing-red' : 'border-yellow-300'}`}/> : null}
                  {day ? <span className={`absolute left-2 top-2 z-10 flex h-7 min-w-7 items-center justify-center px-1 font-racing text-lg font-bold ${today ? 'bg-racing-red text-white' : dayRaces.length ? 'text-white' : 'text-gray-600'}`}>{day}</span> : null}
                  {today && !dayRaces.length ? <span className="flex flex-1 items-center justify-center pt-4 font-anton text-4xl uppercase leading-none text-racing-red xl:text-5xl">Hoy</span> : null}
                  {dayRaces.map(event => <DesktopRace key={event.id} {...getRaceProps(event)}/>)}
                </div>
              );
            })}
          </div>

          <div className="mt-6 grid border-l border-t border-white/10 lg:hidden" style={{ gridTemplateColumns: columns(1.5) }}>
            {WEEK_DAYS.map(([name, short], index) => <div key={name} className={`border-b border-r border-white/10 bg-black/60 py-2 text-center text-[10px] font-bold uppercase ${raceWeekDays.has(index) ? 'text-yellow-300' : 'text-gray-500'}`}>{short}</div>)}
            {cells.map((day, index) => {
              const dayRaces = day ? monthRaces.filter(event => getDatabaseDateParts(event.fecha).day === day) : [];
              const today = day && todayKey === `${month}-${String(day).padStart(2, '0')}`;
              return (
                <div key={index} className={`flex min-h-[54px] flex-col items-center gap-1 border-b border-r border-white/10 p-1 ${today ? 'bg-racing-red/15 ring-2 ring-inset ring-racing-red' : dayRaces.includes(nextRace) ? 'bg-yellow-300/10 ring-2 ring-inset ring-yellow-300' : dayRaces.length ? 'bg-white/[0.07]' : 'bg-black/30'}`}>
                  {day ? <span className={`px-1.5 font-racing text-sm font-bold ${today ? 'bg-racing-red text-white' : dayRaces.length ? 'text-white' : 'text-gray-600'}`}>{day}</span> : null}
                  {today ? <span className="font-anton text-sm uppercase leading-none text-racing-red">Hoy</span> : null}
                  {dayRaces.map(event => <img key={event.id} src={event.categoria_logo} alt={`${event.categoria}, fecha ${event.ronda}`} loading="lazy" className={`h-7 w-full object-contain ${getEventPhase(event, nowDate) === 'expired' ? 'opacity-55' : ''}`}/>)}
                </div>
              );
            })}
          </div>
          <div className="mt-4 grid gap-2 md:grid-cols-2 lg:hidden">{monthRaces.map(event => <MobileRace key={event.id} {...getRaceProps(event)}/>)}</div>
        </div>
      </div>
      <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-yellow-300 to-transparent"/>
    </section>
  );
}
