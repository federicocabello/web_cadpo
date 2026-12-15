import { useEffect, useRef, useState } from 'react';
import {
  CalendarDaysIcon,
  ChartBarIcon,
  CheckBadgeIcon,
  FlagIcon,
  MagnifyingGlassIcon,
  MapPinIcon,
  RectangleStackIcon,
  SparklesIcon,
  StarIcon,
  TrophyIcon,
  UserGroupIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { CountryFlag } from '../components/CountryFlag';
import DriverStatsProfile from '../components/DriverStatsProfile';
import { statisticsApi } from '../services/api';
import { formatInstagramHandle } from '../utils/instagram';

const heroCounters = [
  { key: 'carreras_disputadas', label: 'Carreras disputadas', icon: FlagIcon },
  { key: 'campeonatos_disputados', label: 'Campeonatos', icon: TrophyIcon },
  { key: 'pilotos_con_carreras', label: 'Pilotos que corrieron', icon: UserGroupIcon },
  { key: 'titulos_definidos', label: 'Títulos definidos', icon: CheckBadgeIcon },
];

const detailCounters = [
  { key: 'finales_ganadas', label: 'Finales corridas', icon: FlagIcon },
  { key: 'series', label: 'Series corridas', icon: RectangleStackIcon },
  { key: 'poles', label: 'Poles', icon: SparklesIcon },
  { key: 'participaciones', label: 'Largadas', icon: ChartBarIcon },
  { key: 'circuitos_visitados', label: 'Circuitos visitados', icon: MapPinIcon },
  { key: 'categorias', label: 'Categorías', icon: RectangleStackIcon },
  { key: 'temporadas', label: 'Años con carreras', icon: CalendarDaysIcon },
  { key: 'pilotos_ganadores', label: 'Ganadores distintos', icon: StarIcon },
  { key: 'pilotos_con_podio', label: 'Pilotos con podio', icon: TrophyIcon },
  { key: 'campeones_distintos', label: 'Campeones distintos', icon: CheckBadgeIcon },
];

const rankingTabs = [
  { key: 'topWinners', label: 'Victorias', unit: 'finales', detail: driver => `${driver.podios} podios · ${driver.poles} poles` },
  { key: 'topPodiums', label: 'Podios', unit: 'podios', detail: driver => `${driver.victorias} victorias · ${driver.carreras} carreras` },
  { key: 'topPoles', label: 'Poles', unit: 'poles', detail: driver => `${driver.victorias} victorias · ${driver.series_ganadas} series` },
  { key: 'topRaces', label: 'Carreras', unit: 'carreras', detail: driver => `${driver.campeonatos} campeonatos · ${driver.victorias} victorias` },
];

const formatNumber = value => Number(value || 0).toLocaleString('es-AR', { maximumFractionDigits: 2 });
const formatDate = value => value
  ? new Date(String(value).replace(' ', 'T')).toLocaleDateString('es-AR', { day: '2-digit', month: 'long', year: 'numeric' })
  : 'el primer campeonato registrado';

const prefersReducedMotion = () => typeof window !== 'undefined'
  && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Marca un elemento como visible la primera vez que entra en pantalla.
function useInView(threshold = 0.2) {
  const ref = useRef(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element || inView) return undefined;
    if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return undefined;
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setInView(true);
        observer.disconnect();
      }
    }, { threshold });
    observer.observe(element);
    return () => observer.disconnect();
  }, [inView, threshold]);
  return [ref, inView];
}

// Cuenta de 0 al valor final cuando el número se vuelve visible.
function useCountUp(target, active, duration = 1600) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    const end = Number(target) || 0;
    if (!active) return undefined;
    if (prefersReducedMotion()) {
      setValue(end);
      return undefined;
    }
    let frame;
    const start = performance.now();
    const tick = now => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - progress) ** 3;
      setValue(end * eased);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, active, duration]);
  return value;
}

function Reveal({ children, delay = 0, className = '' }) {
  const [ref, inView] = useInView(0.12);
  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={`transition-all duration-700 ease-out motion-reduce:transition-none ${inView ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0'} ${className}`}
    >
      {children}
    </div>
  );
}

function Counter({ value, active, className = '' }) {
  const current = useCountUp(value, active);
  return <span className={`tabular-nums ${className}`}>{Math.round(current).toLocaleString('es-AR')}</span>;
}

function HeroCounter({ item, value, index }) {
  const [ref, inView] = useInView(0.3);
  const Icon = item.icon;
  return (
    <article
      ref={ref}
      style={{ transitionDelay: `${index * 90}ms` }}
      className={`group relative overflow-hidden border border-racing-border bg-racing-card/80 p-5 transition-all duration-700 ease-out hover:border-racing-red/50 motion-reduce:transition-none sm:p-6 ${inView ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0'}`}
    >
      <span className="absolute inset-x-0 top-0 h-[3px] origin-left bg-racing-red transition-transform duration-1000 ease-out" style={{ transform: `scaleX(${inView ? 1 : 0})`, transitionDelay: `${index * 90 + 200}ms` }} />
      <Icon className="absolute -right-3 -top-3 h-24 w-24 text-white/[0.03] transition-transform duration-700 group-hover:scale-110" />
      <Icon className="h-6 w-6 text-racing-red" />
      <p className="mt-4 font-racing text-4xl font-bold leading-none text-white sm:text-5xl"><Counter value={value} active={inView} /></p>
      <p className="mt-2 text-xs font-semibold uppercase tracking-wider text-gray-400">{item.label}</p>
    </article>
  );
}

function DetailCounter({ item, value, index }) {
  const [ref, inView] = useInView(0.3);
  const Icon = item.icon;
  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${index * 50}ms` }}
      className={`flex items-center gap-3 border border-racing-border bg-racing-dark/60 px-3 py-3 sm:px-4 transition-all duration-500 ease-out motion-reduce:transition-none ${inView ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'}`}
    >
      <Icon className="hidden h-5 w-5 shrink-0 text-racing-red/80 sm:block" />
      <div className="min-w-0">
        <p className="font-racing text-xl font-bold leading-tight text-white sm:text-2xl"><Counter value={value} active={inView} /></p>
        <p className="text-[10px] font-semibold uppercase leading-tight tracking-wider text-gray-500">{item.label}</p>
      </div>
    </div>
  );
}

function SectionTitle({ eyebrow, title, children }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 border-b border-racing-border px-5 py-4 sm:px-6">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-racing-red">{eyebrow}</p>
        <h2 className="mt-1 font-racing text-xl font-bold uppercase text-white sm:text-2xl">{title}</h2>
      </div>
      {children}
    </div>
  );
}

function RacesByYear({ years }) {
  const [ref, inView] = useInView(0.25);
  const max = Math.max(1, ...years.map(year => Number(year.carreras) || 0));
  return (
    <section className="card-glass flex h-full flex-col overflow-hidden">
      <SectionTitle eyebrow="Actividad" title="Carreras por año" />
      <div ref={ref} className="flex flex-1 flex-col px-4 pb-5 pt-6 sm:px-6">
        <div className="flex h-56 items-end gap-1.5 sm:gap-3">
          {years.map((year, index) => {
            const races = Number(year.carreras) || 0;
            const height = Math.max(4, (races / max) * 100);
            return (
              <div key={year.anio} className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end" title={`${year.anio}: ${races} carreras en ${year.campeonatos} campeonatos`}>
                <span className={`mb-1 font-racing text-sm font-bold text-white transition-opacity duration-500 sm:text-base ${inView ? 'opacity-100' : 'opacity-0'}`} style={{ transitionDelay: `${index * 80 + 500}ms` }}>{races}</span>
                <div
                  className="w-full max-w-[96px] rounded-t-[4px] bg-gradient-to-t from-racing-red/70 to-racing-red transition-[height,filter] duration-1000 ease-out group-hover:brightness-125 motion-reduce:transition-none"
                  style={{ height: inView ? `${height}%` : '0%', transitionDelay: `${index * 80}ms` }}
                />
              </div>
            );
          })}
        </div>
        <div className="mt-2 flex gap-1.5 border-t border-racing-border pt-2 sm:gap-3">
          {years.map(year => (
            <div key={year.anio} className="min-w-0 flex-1 text-center">
              <span className="block text-[11px] font-semibold text-gray-400 sm:text-xs">{year.anio}</span>
              <span className="block text-[9px] uppercase text-gray-600 sm:text-[10px]">{year.campeonatos} camp.</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Rankings({ overview, onSelect }) {
  const [tab, setTab] = useState(rankingTabs[0].key);
  const [ref, inView] = useInView(0.15);
  const current = rankingTabs.find(item => item.key === tab);
  const rows = overview[tab] || [];
  const max = Math.max(1, ...rows.map(row => Number(row.valor) || 0));
  return (
    <section className="card-glass flex h-full flex-col overflow-hidden">
      <SectionTitle eyebrow="Ranking histórico" title={`Más ${current.label.toLowerCase()}`}>
        <div className="grid w-full grid-cols-4 gap-1 bg-racing-dark/70 p-1 sm:flex sm:w-auto" role="tablist">
          {rankingTabs.map(item => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={tab === item.key}
              onClick={() => setTab(item.key)}
              className={`whitespace-nowrap px-1 py-1.5 text-[10px] font-bold uppercase tracking-wide transition-colors sm:px-3 sm:text-xs sm:tracking-wider ${tab === item.key ? 'bg-racing-red text-white' : 'text-gray-400 hover:text-white'}`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </SectionTitle>
      <div ref={ref} key={tab} className="divide-y divide-racing-border">
        {rows.map((driver, index) => {
          const value = Number(driver.valor) || 0;
          return (
            <button
              key={driver.id}
              type="button"
              onClick={() => onSelect(driver)}
              className="group grid w-full grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-racing-red/[0.06] sm:grid-cols-[40px_minmax(0,1fr)_auto] sm:px-6"
            >
              <span className={`font-racing text-lg font-bold sm:text-xl ${index === 0 ? 'text-yellow-300' : index < 3 ? 'text-racing-red' : 'text-gray-500'}`}>{index + 1}</span>
              <span className="min-w-0">
                <span className="flex items-center gap-2">
                  <CountryFlag country={driver.nacionalidad} className="shrink-0 text-sm" />
                  <strong className="truncate text-white transition-colors group-hover:text-racing-red">{driver.nombre}</strong>
                </span>
                <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                  <span
                    className={`block h-full rounded-full transition-[width] duration-1000 ease-out motion-reduce:transition-none ${index === 0 ? 'bg-yellow-300' : 'bg-racing-red'}`}
                    style={{ width: inView ? `${(value / max) * 100}%` : '0%', transitionDelay: `${index * 60}ms` }}
                  />
                </span>
                <span className="mt-1 block truncate text-[11px] text-gray-500">{current.detail(driver)}</span>
              </span>
              <span className="text-right">
                <strong className="block font-racing text-xl text-white sm:text-2xl"><Counter value={value} active={inView} /></strong>
                <span className="text-[10px] uppercase text-gray-500">{current.unit}</span>
              </span>
            </button>
          );
        })}
        {!rows.length ? <p className="px-6 py-10 text-center text-sm text-gray-500">Todavía no hay datos.</p> : null}
      </div>
    </section>
  );
}

function Categories({ categories }) {
  return (
    <section className="card-glass flex h-full flex-col overflow-hidden">
      <SectionTitle eyebrow="Por categoría" title="Categorías corridas" />
      <div className="grid max-h-[560px] min-h-0 flex-1 content-start gap-px overflow-y-auto bg-racing-border xl:max-h-none">
        {categories.map((category, index) => (
          <Reveal key={category.id} delay={Math.min(index, 6) * 60} className="bg-racing-card">
            <div className="flex items-center gap-4 px-4 py-4 sm:px-5">
              <div className="flex h-12 w-14 shrink-0 items-center justify-center">
                {category.logo ? <img src={category.logo} alt="" className="max-h-12 max-w-14 object-contain" loading="lazy" /> : <TrophyIcon className="h-8 w-8 text-racing-red" />}
              </div>
              <div className="min-w-0 flex-1">
                <strong className="block truncate text-white" title={category.categoria}>{category.categoria}</strong>
                <div className="mt-1 grid grid-cols-3 gap-2 text-center">
                  {[['Carreras', category.carreras], ['Campeonatos', category.campeonatos], ['Pilotos', category.pilotos]].map(([label, value]) => (
                    <span key={label} className="bg-racing-dark/60 px-1 py-1">
                      <span className="block font-racing text-base font-bold leading-tight text-white">{formatNumber(value)}</span>
                      <span className="block text-[9px] uppercase tracking-wider text-gray-500">{label}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

function TopCircuits({ circuits }) {
  const [ref, inView] = useInView(0.2);
  const max = Math.max(1, ...circuits.map(circuit => Number(circuit.carreras) || 0));
  return (
    <section className="card-glass flex h-full flex-col overflow-hidden">
      <SectionTitle eyebrow="Escenarios" title="Circuitos más visitados" />
      <div ref={ref} className="flex flex-1 flex-col gap-2 px-4 py-4 sm:px-5">
        {circuits.map((circuit, index) => {
          const races = Number(circuit.carreras) || 0;
          return (
            <div key={circuit.id} className="group relative flex min-h-[64px] flex-1 flex-col justify-center overflow-hidden rounded-md border border-white/10 bg-racing-dark px-4 py-2.5">
              {circuit.imagen ? <img src={circuit.imagen} alt="" aria-hidden="true" loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-90 transition-transform duration-700 ease-out group-hover:scale-105 motion-reduce:transition-none" /> : null}
              <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/50 to-black/10" aria-hidden="true" />
              <div className="relative flex items-baseline justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0 font-racing text-sm font-bold text-gray-400">{index + 1}</span>
                  <CountryFlag country={circuit.pais} className="shrink-0 text-sm" />
                  <span className="truncate text-sm font-bold uppercase tracking-wide text-white [text-shadow:0_1px_6px_rgba(0,0,0,0.9)]" title={circuit.nombre}>{circuit.nombre}</span>
                </span>
                <span className="shrink-0 text-right font-racing text-lg font-bold leading-none text-white [text-shadow:0_1px_6px_rgba(0,0,0,0.9)]">{races} <span className="text-[10px] font-semibold uppercase text-gray-300">carreras</span></span>
              </div>
              <div className="relative mt-2 h-1.5 overflow-hidden rounded-full bg-white/15">
                <div className="h-full rounded-full bg-gradient-to-r from-racing-red/70 to-racing-red transition-[width] duration-1000 ease-out motion-reduce:transition-none" style={{ width: inView ? `${(races / max) * 100}%` : '0%', transitionDelay: `${index * 70}ms` }} />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

const podium = [
  { text: 'text-yellow-300', icon: 'text-yellow-300', row: 'bg-yellow-300/[0.07] shadow-[inset_3px_0_0_#fde047]' },
  { text: 'text-slate-200', icon: 'text-slate-300', row: 'bg-slate-300/[0.06] shadow-[inset_3px_0_0_#cbd5e1]' },
  { text: 'text-amber-600', icon: 'text-amber-600', row: 'bg-amber-700/[0.08] shadow-[inset_3px_0_0_#d97706]' },
];

// Todos los campeones con su cantidad de títulos; muestra 15 filas y el resto con scroll.
function TitlesTable({ champions, onSelect }) {
  const rowHeight = 68;
  return (
    <section className="card-glass overflow-hidden">
      <SectionTitle eyebrow="Palmarés" title="Tabla de títulos totales">
        <span className="text-sm text-gray-400">{champions.length} campeones</span>
      </SectionTitle>
      <div className="divide-y divide-racing-border overflow-y-auto" style={{ maxHeight: rowHeight * 15 }}>
        {champions.map((champion, index) => {
          const titles = Number(champion.titulos) || 0;
          const medal = podium[index];
          return (
            <button key={champion.id} type="button" onClick={() => onSelect(champion)} style={{ height: rowHeight }} className={`group grid w-full grid-cols-[32px_44px_minmax(0,1fr)_auto] items-center gap-3 px-4 text-left transition-colors hover:bg-racing-red/[0.06] sm:grid-cols-[44px_48px_minmax(0,1fr)_minmax(0,auto)_76px] sm:px-6 ${medal?.row || ''}`}>
              <span className={`font-racing text-lg font-bold sm:text-2xl ${medal?.text || 'text-gray-500'}`}>{index + 1}</span>
              {champion.categoria_logo ? <img src={champion.categoria_logo} alt="" className="h-10 w-11 object-contain" loading="lazy" /> : <TrophyIcon className="h-8 w-8 text-racing-red" />}
              <span className="min-w-0"><strong className={`block truncate transition-colors group-hover:text-racing-red ${medal ? medal.text : 'text-white'}`}>{champion.nombre}</strong><span className="block truncate text-xs text-gray-500">Último título · {champion.categoria} {champion.anio || String(champion.ultima_fecha || '').slice(0, 4)}</span></span>
              <span className="hidden max-w-[460px] flex-wrap justify-end gap-0.5 sm:flex" aria-hidden="true">
                {Array.from({ length: titles }).map((_, trophy) => <TrophyIcon key={trophy} className={`h-4 w-4 ${medal?.icon || 'text-yellow-300/70'}`} />)}
              </span>
              <span className="text-right"><strong className={`block font-racing text-xl sm:text-2xl ${medal?.text || 'text-white'}`}>{titles}</strong><span className="text-[10px] uppercase text-gray-500">{titles === 1 ? 'título' : 'títulos'}</span></span>
            </button>
          );
        })}
        {!champions.length ? <p className="px-6 py-10 text-center text-sm text-gray-500">Todavía no hay campeones.</p> : null}
      </div>
    </section>
  );
}

export default function Statistics() {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [selectedDriver, setSelectedDriver] = useState(null);
  const [driverStats, setDriverStats] = useState(null);
  const [driverLoading, setDriverLoading] = useState(false);
  const searchSectionRef = useRef(null);

  useEffect(() => {
    statisticsApi.getOverview()
      .then(response => setOverview(response.data.data))
      .catch(requestError => setError(requestError.response?.data?.error || 'No se pudieron cargar las estadísticas.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (selectedDriver || search.trim().length < 2) {
      setSuggestions([]);
      return undefined;
    }

    const timer = window.setTimeout(() => {
      statisticsApi.searchDrivers(search)
        .then(response => setSuggestions(response.data.data || []))
        .catch(() => setSuggestions([]));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search, selectedDriver]);

  const selectDriver = (driver, scroll = false) => {
    setSelectedDriver(driver);
    setSearch(driver.nombre);
    setSuggestions([]);
    setDriverLoading(true);
    setDriverStats(null);
    if (scroll) searchSectionRef.current?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
    statisticsApi.getDriver(driver.id)
      .then(response => setDriverStats(response.data.data))
      .catch(requestError => setError(requestError.response?.data?.error || 'No se pudieron cargar los datos del piloto.'))
      .finally(() => setDriverLoading(false));
  };
  const selectFromRanking = driver => selectDriver(driver, true);

  const clearDriver = () => {
    setSearch('');
    setSuggestions([]);
    setSelectedDriver(null);
    setDriverStats(null);
  };

  const summary = overview?.summary || {};

  return (
    <div className="animate-fade-in overflow-x-hidden">
      <div className="w-full max-w-none space-y-8 px-4 py-8 sm:px-6 lg:px-10 2xl:px-12">
        {loading ? (
          <div className="flex justify-center py-24"><div className="h-10 w-10 animate-spin rounded-full border-2 border-racing-red border-t-transparent" /></div>
        ) : error && !overview ? (
          <div className="card-glass p-10 text-center text-gray-400">{error}</div>
        ) : overview ? (
          <>
            <section className="relative overflow-hidden border border-racing-border bg-gradient-to-br from-racing-card via-racing-dark to-black px-5 py-7 sm:px-8 sm:py-9">
              <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-racing-red/20 blur-3xl" />
              <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-1/3 bg-[repeating-linear-gradient(135deg,transparent_0_14px,rgba(255,255,255,0.025)_14px_28px)] lg:block" />
              <Reveal className="relative">
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-racing-red">Historia CADPO</p>
                <h1 className="mt-1 font-racing text-3xl font-bold uppercase text-white sm:text-4xl lg:text-5xl">Estadísticas totales</h1>
                <p className="mt-2 text-sm text-gray-400">Desde el {formatDate(summary.fecha_inicio)} hasta hoy · {formatNumber(summary.puntos)} puntos repartidos</p>
              </Reveal>
              <div className="relative mt-7 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
                {heroCounters.map((item, index) => <HeroCounter key={item.key} item={item} value={summary[item.key]} index={index} />)}
              </div>
              <div className="relative mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
                {detailCounters.map((item, index) => <DetailCounter key={item.key} item={item} value={summary[item.key]} index={index} />)}
              </div>
            </section>

            <section ref={searchSectionRef} className="relative z-20 scroll-mt-24 flex flex-col gap-3 overflow-visible rounded-lg border border-sky-400/30 bg-gradient-to-r from-sky-500/[0.14] via-racing-card to-racing-card px-5 py-4 shadow-[inset_3px_0_0_#38bdf8] md:flex-row md:items-center md:gap-6 md:px-6">
              <div className="shrink-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-sky-300">Ficha individual</p>
                <h2 className="font-racing text-xl font-bold uppercase text-white">Buscar piloto</h2>
              </div>
              <p className="hidden text-sm text-gray-400 lg:block lg:max-w-xs">Buscá por nombre o Instagram, o tocá un piloto de cualquier ranking.</p>
              <div className="relative z-50 md:ml-auto md:w-full md:max-w-xl">
                <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-500" />
                <input
                  value={search}
                  onChange={event => { setSearch(event.target.value); setSelectedDriver(null); setDriverStats(null); }}
                  className="input-field pl-10 pr-10"
                  placeholder="Nombre del piloto o @instagram..."
                  autoComplete="off"
                />
                {search ? <button type="button" onClick={clearDriver} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white" aria-label="Limpiar piloto"><XMarkIcon className="h-5 w-5" /></button> : null}
                {suggestions.length ? (
                  <div className="absolute left-0 top-full z-[100] mt-2 max-h-80 w-full overflow-y-auto border border-racing-border bg-racing-dark shadow-[0_24px_60px_rgba(0,0,0,0.85)]">
                    {suggestions.map(driver => (
                      <button key={driver.id} type="button" onClick={() => selectDriver(driver)} className="flex w-full items-center gap-3 border-b border-racing-border px-4 py-3 text-left transition-colors hover:bg-racing-red/10">
                        <CountryFlag country={driver.nacionalidad} className="text-lg" />
                        <span className="min-w-0"><strong className="block truncate text-white">{driver.nombre}</strong><span className="text-xs text-gray-500">{[driver.localidad, driver.provincia].filter(Boolean).join(', ') || 'Sin localidad'}{driver.ig ? ` · ${formatInstagramHandle(driver.ig)}` : ''}</span></span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </section>

            {driverLoading ? <div className="flex justify-center py-12"><div className="h-8 w-8 animate-spin rounded-full border-2 border-racing-red border-t-transparent" /></div> : null}
            {driverStats && !driverLoading ? <section className="card-glass p-5 md:p-8"><DriverStatsProfile stats={driverStats} /></section> : null}

            <Reveal><RacesByYear years={overview.racesByYear || []} /></Reveal>

            <div className="grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] [&>*]:min-w-0">
              <Reveal className="h-full"><Rankings overview={overview} onSelect={selectFromRanking} /></Reveal>
              <Reveal delay={100} className="h-full"><TopCircuits circuits={overview.topCircuits || []} /></Reveal>
            </div>

            <div className="grid gap-6 xl:h-[720px] xl:grid-cols-2 [&>*]:min-h-0 [&>*]:min-w-0">
              <Reveal className="h-full"><Categories categories={overview.categories || []} /></Reveal>
              <Reveal delay={100} className="h-full">
                <section className="card-glass flex h-full flex-col overflow-hidden">
                  <SectionTitle eyebrow="Últimos campeonatos" title="Campeones recientes" />
                  <div className="max-h-[560px] min-h-0 flex-1 divide-y divide-racing-border overflow-y-auto xl:max-h-none">
                    {overview.champions.map(champion => (
                      <button key={champion.idcampeonato} type="button" onClick={() => selectFromRanking({ ...champion, id: champion.idpiloto })} className="group flex w-full items-center gap-4 px-4 py-3 text-left transition-colors hover:bg-racing-red/[0.06] sm:px-6">
                        {champion.categoria_logo ? <img src={champion.categoria_logo} alt="" className="h-10 w-11 shrink-0 object-contain" loading="lazy" /> : <TrophyIcon className="h-8 w-8 shrink-0 text-racing-red" />}
                        <span className="min-w-0 flex-1"><strong className="block truncate text-white transition-colors group-hover:text-racing-red">{champion.nombre}</strong><span className="block truncate text-xs text-gray-500">{champion.manual ? [champion.categoria, champion.detalle, champion.anio].filter(Boolean).join(' · ') : `${champion.categoria} · T${champion.temporada} · ${champion.anio}`}</span></span>
                        {champion.manual ? <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-gray-500" title="Título histórico sin resultados cargados en la web">Histórico</span> : <span className="shrink-0 font-racing font-bold text-yellow-300">{formatNumber(champion.puntos)} pts</span>}
                      </button>
                    ))}
                  </div>
                  <p className="border-t border-racing-border px-6 py-3 text-xs text-gray-600">Se prioriza el campeón marcado en Resultados; si no existe, se toma el mayor puntaje del campeonato finalizado. Los marcados como históricos son títulos de campeonatos cuyos resultados no están en la web.</p>
                </section>
              </Reveal>
            </div>

            <Reveal>
              <TitlesTable champions={overview.topChampions || []} onSelect={selectFromRanking} />
            </Reveal>
          </>
        ) : null}
      </div>
    </div>
  );
}
