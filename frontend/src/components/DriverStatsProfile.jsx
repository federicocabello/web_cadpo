import { CalendarDaysIcon, FlagIcon, MapPinIcon, TrophyIcon } from '@heroicons/react/24/outline';
import { TrophyIcon as TrophySolidIcon } from '@heroicons/react/24/solid';
import { CountryFlag } from './CountryFlag';
import { getCountryName } from '../data/countries';
import { formatInstagramHandle, getInstagramUrl } from '../utils/instagram';

const formatNumber = value => Number(value || 0).toLocaleString('es-AR', { maximumFractionDigits: 2 });
const formatPercent = (part, total) => (total ? `${Math.round((Number(part || 0) / Number(total)) * 100)}%` : '—');
const parseDay = value => {
  const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
};
const formatDay = (value, options = { day: '2-digit', month: 'short', year: 'numeric' }) => {
  const date = parseDay(value);
  return date ? date.toLocaleDateString('es-AR', options).replace('.', '') : '—';
};
const positionLabel = value => {
  const text = String(value ?? '').trim();
  if (!text) return '—';
  return /^\d+$/.test(text) ? `${text}°` : text.toUpperCase();
};
const positionTone = value => {
  const text = String(value ?? '').trim();
  if (text === '1') return 'text-yellow-300';
  if (text === '2') return 'text-gray-200';
  if (text === '3') return 'text-amber-600';
  return /^\d+$/.test(text) ? 'text-white' : 'text-gray-500';
};

function StatTile({ label, value, detail, highlight = false }) {
  return (
    <div className={`relative overflow-hidden border p-4 ${highlight ? 'border-yellow-300/30 bg-yellow-300/[0.06]' : 'border-racing-border bg-racing-dark/80'}`}>
      <p className={`font-racing text-3xl font-bold leading-none ${highlight ? 'text-yellow-300' : 'text-white'}`}>{value}</p>
      <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.16em] text-gray-400">{label}</p>
      {detail ? <p className="mt-1 text-[11px] text-gray-500">{detail}</p> : null}
    </div>
  );
}

function SectionTitle({ kicker, title }) {
  return (
    <div className="mb-4">
      <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-racing-red">{kicker}</p>
      <h4 className="mt-1 font-racing text-xl font-bold uppercase text-white">{title}</h4>
    </div>
  );
}

function FinishDistribution({ distribution, totals }) {
  const max = Math.max(1, ...distribution.map(item => item.cantidad));
  return (
    <section className="border border-racing-border bg-black/25 p-5">
      <SectionTitle kicker="Finales" title="Cómo llega a la bandera" />
      <div className="mb-5 grid grid-cols-3 gap-3 text-center">
        <div><p className="font-racing text-2xl font-bold text-white">{totals.mejor_llegada ? `${totals.mejor_llegada}°` : '—'}</p><p className="text-[10px] uppercase tracking-wider text-gray-500">Mejor llegada</p></div>
        <div><p className="font-racing text-2xl font-bold text-white">{totals.promedio_llegada ? `${String(totals.promedio_llegada).replace('.', ',')}°` : '—'}</p><p className="text-[10px] uppercase tracking-wider text-gray-500">Promedio</p></div>
        <div><p className="font-racing text-2xl font-bold text-white">{formatNumber(totals.finales_completadas)}</p><p className="text-[10px] uppercase tracking-wider text-gray-500">Finales con puesto</p></div>
      </div>
      {totals.finales_completadas ? (
        <div className="flex h-40 items-end gap-1.5" role="img" aria-label="Cantidad de finales terminadas en cada puesto">
          {distribution.map(item => (
            <div key={item.posicion} className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end" title={`${item.cantidad} ${item.cantidad === 1 ? 'final' : 'finales'} en el puesto ${item.posicion}`}>
              <span className="mb-1 text-[10px] font-bold text-gray-400 transition-colors group-hover:text-white">{item.cantidad || ''}</span>
              <div
                className={`w-full rounded-t-[4px] transition-colors ${item.posicion === '1' ? 'bg-yellow-300' : ['2', '3'].includes(item.posicion) ? 'bg-racing-red' : 'bg-racing-red/45 group-hover:bg-racing-red/70'}`}
                style={{ height: `${Math.max(item.cantidad ? 4 : 0, (item.cantidad / max) * 100)}%` }}
              />
              <span className="mt-1.5 text-[10px] font-bold text-gray-500">{item.posicion}</span>
            </div>
          ))}
        </div>
      ) : <p className="py-10 text-center text-sm text-gray-500">Todavía no tiene finales con puesto cargado.</p>}
    </section>
  );
}

function CircuitWins({ items }) {
  const max = Math.max(1, ...items.map(item => item.victorias));
  return (
    <section className="border border-racing-border bg-black/25 p-5">
      <SectionTitle kicker="Victorias" title="Circuitos donde ganó" />
      {items.length ? (
        <ul className="space-y-3">
          {items.map(item => (
            <li key={item.idcircuito}>
              <div className="flex items-center gap-2 text-sm">
                <CountryFlag country={item.pais} className="shrink-0 text-base" />
                <span className="min-w-0 flex-1 truncate text-gray-200">{item.circuito}{item.variante ? <span className="ml-1.5 text-xs text-gray-500">{item.variante}</span> : null}</span>
                <span className="font-racing font-bold text-yellow-300">{item.victorias}</span>
              </div>
              <div className="mt-1.5 h-1 overflow-hidden bg-white/5"><div className="h-full bg-yellow-300/70" style={{ width: `${(item.victorias / max) * 100}%` }} /></div>
            </li>
          ))}
        </ul>
      ) : <p className="py-10 text-center text-sm text-gray-500">Todavía no ganó una final.</p>}
    </section>
  );
}

function RecentRaces({ races }) {
  return (
    <section className="border border-racing-border bg-black/25">
      <div className="px-5 pt-5"><SectionTitle kicker="Actividad" title="Últimas carreras" /></div>
      {races.length ? (
        <ul className="divide-y divide-racing-border">
          {races.map(race => (
            <li key={`${race.idcampeonato}-${race.ronda}`} className="grid grid-cols-[52px_minmax(0,1fr)_auto] items-center gap-3 px-5 py-3">
              <div className="text-center leading-tight">
                <p className="font-racing text-lg font-bold text-white">{formatDay(race.fecha, { day: '2-digit' })}</p>
                <p className="text-[10px] uppercase text-gray-500">{formatDay(race.fecha, { month: 'short', year: '2-digit' })}</p>
              </div>
              <div className="flex min-w-0 items-center gap-3">
                {race.categoria_logo ? <img src={race.categoria_logo} alt="" className="h-8 w-8 shrink-0 object-contain" /> : null}
                <div className="min-w-0">
                  <p className="line-clamp-2 text-sm font-semibold leading-snug text-white sm:line-clamp-1">{race.circuito || 'Circuito sin cargar'}</p>
                  <p className="truncate text-xs text-gray-500">{race.categoria} · T{race.temporada} · Fecha {race.ronda}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 text-center">
                <div className="hidden sm:block"><p className="text-[9px] uppercase text-gray-500">Clas.</p><p className={`font-racing text-sm font-bold ${positionTone(race.pos_qualy_final)}`}>{positionLabel(race.pos_qualy_final)}</p></div>
                <div className="hidden sm:block"><p className="text-[9px] uppercase text-gray-500">Sprint</p><p className={`font-racing text-sm font-bold ${positionTone(race.pos_sprint)}`}>{positionLabel(race.pos_sprint)}</p></div>
                <div><p className="text-[9px] uppercase text-gray-500">Final</p><p className={`font-racing text-lg font-bold ${positionTone(race.pos_final)}`}>{positionLabel(race.pos_final)}</p></div>
                <div className="w-14 text-right"><p className="text-[9px] uppercase text-gray-500">Puntos</p><p className="font-racing text-sm font-bold text-yellow-300">{formatNumber(race.puntos)}</p></div>
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="px-5 pb-8 text-center text-sm text-gray-500">Sin carreras cargadas.</p>}
    </section>
  );
}

function ChampionshipCard({ item }) {
  const status = item.excluido
    ? { label: 'Excluido', className: 'border-red-400/40 bg-red-500/10 text-red-300' }
    : item.campeon
      ? { label: 'Campeón', className: 'border-yellow-300/50 bg-yellow-300/15 text-yellow-200' }
      : item.en_curso
        ? { label: 'En curso', className: 'border-emerald-400/40 bg-emerald-400/10 text-emerald-300' }
        : null;
  return (
    <article className={`flex flex-col border p-4 ${item.campeon ? 'border-yellow-300/35 bg-gradient-to-br from-yellow-300/[0.08] to-transparent' : 'border-racing-border bg-racing-dark/70'}`}>
      <div className="flex items-start gap-3">
        {item.categoria_logo ? <img src={item.categoria_logo} alt="" className="h-11 w-11 shrink-0 object-contain" /> : <TrophyIcon className="h-9 w-9 shrink-0 text-racing-red" />}
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-white">{item.categoria}</p>
          <p className="text-xs text-gray-500">Temporada {item.temporada} · {item.anio}</p>
        </div>
        <div className="text-right">
          <p className={`font-racing text-2xl font-bold leading-none ${item.posicion === 1 ? 'text-yellow-300' : item.posicion && item.posicion <= 3 ? 'text-white' : 'text-gray-300'}`}>{item.posicion ? `${item.posicion}°` : '—'}</p>
          {item.participantes ? <p className="mt-1 text-[10px] text-gray-500">de {item.participantes}</p> : null}
        </div>
      </div>
      {status ? <span className={`mt-3 inline-flex w-fit items-center gap-1 border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${status.className}`}>{item.campeon && !item.excluido ? <TrophySolidIcon className="h-3 w-3" /> : null}{status.label}</span> : null}
      <dl className="mt-4 grid grid-cols-5 gap-1 border-t border-racing-border pt-3 text-center">
        {[['Fechas', item.carreras], ['Gan.', item.victorias], ['Podios', item.podios], ['Poles', item.poles], ['Pts', formatNumber(item.puntos)]].map(([label, value]) => (
          <div key={label}><dt className="text-[9px] uppercase text-gray-500">{label}</dt><dd className={`font-racing text-sm font-bold ${label === 'Pts' ? 'text-yellow-300' : 'text-white'}`}>{value}</dd></div>
        ))}
      </dl>
    </article>
  );
}

export default function DriverStatsProfile({ stats }) {
  const { driver, totals } = stats;
  const finals = totals.finales_completadas;
  const championships = stats.championships || [];
  const location = [driver.localidad, driver.provincia].filter(Boolean).join(', ');
  const seasons = new Set(championships.map(item => item.anio)).size;

  return (
    <div className="space-y-6">
      <header className="relative overflow-hidden border border-racing-border bg-gradient-to-r from-racing-red/[0.14] via-racing-dark to-racing-dark p-5 sm:p-7">
        <div className="pointer-events-none absolute -right-6 -top-10 select-none font-racing text-[9rem] font-bold leading-none text-white/[0.03] sm:text-[12rem]" aria-hidden="true">{totals.campeonatos_ganados || ''}</div>
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <CountryFlag country={driver.nacionalidad} className="text-3xl" />
              <h3 className="min-w-0 break-words font-racing text-3xl font-bold uppercase leading-tight text-white sm:text-4xl">{driver.nombre}</h3>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-gray-400">
              {location ? <span className="inline-flex items-center gap-1.5"><MapPinIcon className="h-4 w-4 text-racing-red" />{location}</span> : null}
              {driver.nacionalidad ? <span className="inline-flex items-center gap-1.5"><FlagIcon className="h-4 w-4 text-racing-red" />{getCountryName(driver.nacionalidad)}</span> : null}
              {driver.ig ? <a href={getInstagramUrl(driver.ig)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-racing-red transition-colors hover:text-white"><span className="font-bold">@</span>{formatInstagramHandle(driver.ig).replace(/^@/, '')}</a> : null}
            </div>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 border border-white/10 bg-black/30 px-3 py-2 text-gray-300"><CalendarDaysIcon className="h-4 w-4 text-racing-red" />Debut <strong className="text-white">{formatDay(totals.debut)}</strong></span>
            <span className="inline-flex items-center gap-1.5 border border-white/10 bg-black/30 px-3 py-2 text-gray-300"><FlagIcon className="h-4 w-4 text-racing-red" />Última carrera <strong className="text-white">{formatDay(totals.ultima_carrera)}</strong></span>
            {seasons ? <span className="inline-flex items-center gap-1.5 border border-white/10 bg-black/30 px-3 py-2 text-gray-300"><strong className="text-white">{seasons}</strong> {seasons === 1 ? 'año' : 'años'} con carreras</span> : null}
          </div>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
        <StatTile label="Títulos" value={formatNumber(totals.campeonatos_ganados)} highlight={totals.campeonatos_ganados > 0} detail={`${formatNumber(totals.campeonatos_disputados)} campeonatos`} />
        <StatTile label="Finales ganadas" value={formatNumber(totals.victorias)} detail={`${formatPercent(totals.victorias, finals)} de las finales`} />
        <StatTile label="Podios" value={formatNumber(totals.podios)} detail={`${formatPercent(totals.podios, finals)} de las finales`} />
        <StatTile label="Poles" value={formatNumber(totals.poles)} />
        <StatTile label="Series ganadas" value={formatNumber(totals.series_ganadas)} />
        <StatTile label="Carreras" value={formatNumber(totals.carreras_disputadas)} />
        <StatTile label="Campeonatos" value={formatNumber(totals.campeonatos_disputados)} />
        <StatTile label="Puntos" value={formatNumber(totals.puntos)} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2 2xl:grid-cols-[1.1fr_0.9fr_1.4fr]">
        <FinishDistribution distribution={stats.finishDistribution || []} totals={totals} />
        <CircuitWins items={stats.circuitWins || []} />
        <div className="lg:col-span-2 2xl:col-span-1"><RecentRaces races={stats.recentRaces || []} /></div>
      </div>

      {stats.manualTitles?.length ? (
        <section>
          <SectionTitle kicker="Palmarés" title={`Títulos históricos (${stats.manualTitles.length})`} />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {stats.manualTitles.map(title => (
              <article key={title.id} className="flex items-center gap-3 border border-yellow-300/35 bg-gradient-to-br from-yellow-300/[0.08] to-transparent p-4">
                {title.categoria_logo ? <img src={title.categoria_logo} alt="" className="h-10 w-11 shrink-0 object-contain" loading="lazy" /> : <TrophySolidIcon className="h-8 w-8 shrink-0 text-yellow-300" />}
                <span className="min-w-0"><strong className="block truncate text-white">{title.categoria}</strong><span className="block truncate text-xs text-gray-400">{[title.detalle, title.anio].filter(Boolean).join(" · ")}</span><span className="mt-1 inline-flex items-center gap-1 border border-yellow-300/40 bg-yellow-300/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-yellow-200"><TrophySolidIcon className="h-3 w-3" />Campeón</span></span>
              </article>
            ))}
          </div>
          <p className="mt-3 text-xs text-gray-600">Títulos de campeonatos cuyos resultados no están cargados en la web.</p>
        </section>
      ) : null}

      <section>
        <SectionTitle kicker="Trayectoria" title={`Campeonatos disputados (${championships.length})`} />
        {championships.length ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {championships.map(item => <ChampionshipCard key={item.idcampeonato} item={item} />)}
          </div>
        ) : <p className="border border-racing-border p-8 text-center text-sm text-gray-500">Todavía no corrió ningún campeonato.</p>}
        <p className="mt-3 text-xs text-gray-600">La posición es la que ocupa en la tabla de puntos de cada campeonato; en los que están en curso puede cambiar.</p>
      </section>
    </div>
  );
}
