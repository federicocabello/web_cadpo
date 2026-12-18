import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDownIcon, ArrowUpIcon, CalendarDaysIcon, CheckBadgeIcon, ExclamationTriangleIcon, CheckCircleIcon, ChevronDownIcon, ChevronUpIcon, ClockIcon, FlagIcon, TrophyIcon, UserGroupIcon, XCircleIcon } from '@heroicons/react/24/outline';
import { useSearchParams } from 'react-router-dom';
import { championshipsApi, eventsApi, resultsApi, telemetryApi } from '../services/api';
import TelemetryCompare, { telemetrySessionRoles } from '../components/TelemetryCompare';
import { driverNameKey } from '../utils/driverSurname';
import { formatCalendarDate, parseCalendarDate } from '../utils/calendarDate';
import { buildAssettoSanctionLabel, getAssettoSanctionItems } from '../utils/assettoResults';
import { ballastColumns, computeDriverBallast, qualyBallast } from '../utils/ballast';

const pointsFields = ['presentismo', 'pts_qualy_sprint', 'pts_sprint', 'pts_qualy_final', 'pts_final'];
const getPoints = result => pointsFields.reduce((total, field) => {
  const value = Number(String(result[field] ?? 0).replace(',', '.'));
  return total + (Number.isFinite(value) ? value : 0);
}, 0);
// Desempate: más victorias en finales, luego más segundos puestos, y así sucesivamente.
const compareFinalPositions = (a, b) => {
  const lastPosition = Math.max(0, ...Object.keys(a).map(Number), ...Object.keys(b).map(Number));
  for (let position = 1; position <= lastPosition; position += 1) {
    const difference = (b[position] || 0) - (a[position] || 0);
    if (difference) return difference;
  }
  return 0;
};
const formatPoints = value => Number(value || 0).toLocaleString('es-AR', { maximumFractionDigits: 2 });
const parseBallast = value => {
  const ballast = Number(String(value ?? 0).replace(',', '.'));
  return Number.isFinite(ballast) ? Math.trunc(ballast) : 0;
};
const formatBallast = value => {
  const ballast = parseBallast(value);
  if (ballast === 0) return '—';
  return `${ballast > 0 ? '+' : ''}${ballast.toLocaleString('es-AR', { maximumFractionDigits: 0 })} KG`;
};
const ballastColor = value => {
  const ballast = parseBallast(value);
  if (ballast < 0) return 'text-emerald-300';
  if (ballast > 0) return 'text-orange-300';
  return 'text-gray-600';
};
const roundBallastColor = value => parseBallast(value) !== 0 ? 'text-emerald-300' : 'text-gray-600';
const getAppealStatus = (value, now) => {
  const deadline = value ? parseCalendarDate(value) : null;
  if (!deadline) return null;
  const difference = deadline.getTime() - now;
  if (difference <= 0) return { expired: true, countdown: 'Plazo finalizado', deadline };

  const totalMinutes = Math.max(1, Math.ceil(difference / 60000));
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  const parts = [];
  if (days > 0) parts.push(`${days} ${days === 1 ? 'día' : 'días'}`);
  if (hours > 0) parts.push(`${hours} ${hours === 1 ? 'hora' : 'horas'}`);
  if (minutes > 0) parts.push(`${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}`);
  return { expired: false, countdown: parts.join(' · '), deadline };
};
// Provisoria: cargada directamente del servidor de carreras, publicada y todavía sin confirmar.
const getRoundStatus = event => {
  const visible = event?.resultados_visibles == null || Number(event.resultados_visibles) === 1;
  const confirmed = Number(event?.resultados_confirmados) === 1;
  return { visible, confirmed, provisional: visible && Boolean(event?.provisorios_cargados) && !confirmed };
};
const numericPosition = value => {
  const normalized = String(value ?? '').trim();
  return /^\d+$/.test(normalized) && Number(normalized) > 0 ? Number(normalized) : null;
};
const resultOrder = result => numericPosition(result.pos_final)
  ?? numericPosition(result.pos_sprint)
  ?? numericPosition(result.pos_qualy_final)
  ?? numericPosition(result.pos_qualy_sprint)
  ?? Number.MAX_SAFE_INTEGER;
const normalizedPositionStatus = value => String(value ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .trim()
  .toLocaleUpperCase('es-AR');
const lapPosition = value => {
  const match = normalizedPositionStatus(value).match(/^\(?\s*(\d+)\s*V(?:UELTAS?)?\s*\)?$/);
  return match ? Number(match[1]) : null;
};
const positionStatusOrder = value => {
  const status = normalizedPositionStatus(value);
  if (lapPosition(value) !== null) return 1;
  if (status === 'DQ' || status.includes('EXCLUSION')) return 2;
  if (!status || status === 'S/TIEMPO' || status === 'SIN TIEMPO') return 3;
  if (status === 'NO LARGO') return 4;
  return 3;
};
const displayPosition = value => {
  const position = numericPosition(value);
  if (position) return `${position}°`;
  return String(value ?? '').trim() || '—';
};
const displayPoints = value => {
  const points = Number(String(value ?? 0).replace(',', '.')) || 0;
  return points ? formatPoints(points) : '—';
};
const hasResultData = result => [
  result.pos_qualy_sprint,
  result.pos_sprint,
  result.pos_qualy_final,
  result.pos_final,
].some(value => String(value ?? '').trim())
  || ['desc_sancion_qualy_sprint', 'desc_sancion_sprint', 'desc_sancion_qualy_final', 'desc_sancion_final'].some(field => String(result[field] || '').trim())
  || pointsFields.some(field => Number(String(result[field] ?? 0).replace(',', '.')) !== 0)
  || ['pole_sprint', 'ganador_sprint', 'pole_final', 'ganador_final', 'campeon'].some(field => Boolean(Number(result[field])));

const parseSanctionDetails = value => {
  if (!value) return {};
  if (typeof value === 'object' && !Array.isArray(value)) return value;
  try { return JSON.parse(value) || {}; } catch { return {}; }
};

const legacySanctionReplayTime = value => {
  const match = String(value || '').match(/MINUTO\s+(\d+)\s*[:.,]\s*(\d+)/i);
  if (!match) return Number.MAX_SAFE_INTEGER;
  return (Number(match[1]) * 60) + Math.min(59, Number(match[2]));
};

const isNoSanctionText = value => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLocaleUpperCase('es-AR')
  .includes('NO HAY SANCION');

const isFulfilledWarning = value => value === true
  || Number(value) === 1
  || ['TRUE', 'CUMPLIDA', 'CUMPLIDO'].includes(String(value || '').trim().toLocaleUpperCase('es-AR'));

const warningProgressionKey = (result, sessionKey, sanctionIndex) => (
  `${result.id || `${result.idpiloto}-${result.ronda}`}:${sessionKey}:${sanctionIndex}`
);

const StopwatchIcon = ({ className = '' }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true"><path d="M9 2h6M12 2v3M18.4 6.6l1.4-1.4"/><circle cx="12" cy="14" r="7"/><path d="M12 10v4l2.7 1.7"/></svg>;
const CheckeredFlagIcon = ({ className = '' }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true"><path d="M5 21V4M5 5h14l-2 4 2 4H5"/><path d="M5 5h3.5v4H5zM12 5h3.5v4H12zM8.5 9H12v4H8.5zM15.5 9H19v4h-3.5z" fill="currentColor" stroke="none"/></svg>;

const ChartBarSmallIcon = props => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" {...props}><path strokeLinecap="round" strokeLinejoin="round" d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>
);

// Desplegable del encabezado con imagen en cada opción (logo de la categoría o trazado del circuito).
const HeaderDropdown = ({ label, icon: Icon, value, options, onChange, imageClass = 'h-7 w-9' }) => {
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
    : <span className={`${className} flex shrink-0 items-center justify-center text-racing-red`}><Icon className="h-4 w-4"/></span>);
  return (
    <div ref={rootRef} className="relative min-w-0">
      <button type="button" onClick={() => setOpen(value => !value)} aria-haspopup="listbox" aria-expanded={open} aria-label={label}
        className={`group flex h-14 w-full min-w-0 items-center gap-3 border bg-black/40 pl-4 pr-11 text-left transition-colors hover:border-white/30 ${open ? 'border-racing-red bg-black/60' : 'border-white/10'}`}>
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
                  className={`flex w-full items-center gap-3 px-4 py-2 text-left text-sm transition-colors ${selected ? 'bg-racing-red/15 text-white' : 'text-gray-300 hover:bg-white/5 hover:text-white'}`}>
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
};

const SessionSection = ({ title, sessionKey, items, positionField, pointsField, sanctionField, selectedPilotId, onSelectPilot, warningProgressions, onTelemetry = null }) => {
  const isClassification = sessionKey.startsWith('qualy');
  // Kilos de la tanda: en carrera, los de la posición (escala) y los de sanción; en clasificación solo hay de sanción.
  // La columna aparece solo si alguien tuvo kilos en esta tanda.
  const sessionBallast = result => (isClassification
    ? { position: 0, sanction: qualyBallast(result, sessionKey) }
    : { position: parseBallast(result[`kg_${sessionKey}`]), sanction: parseBallast(result[`kg_sancion_${sessionKey}`]) });
  const showBallast = items.some(result => { const ballast = sessionBallast(result); return ballast.position || ballast.sanction; });
  const signedKilos = value => `${value > 0 ? '+' : ''}${value.toLocaleString('es-AR')}`;
  const sortedItems = [...items].sort((a, b) => {
    if (!positionField) return resultOrder(a) - resultOrder(b);
    const positionA = numericPosition(a[positionField]);
    const positionB = numericPosition(b[positionField]);
    if (positionA !== null && positionB !== null) return positionA - positionB;
    if (positionA !== null) return -1;
    if (positionB !== null) return 1;
    const statusDifference = positionStatusOrder(a[positionField]) - positionStatusOrder(b[positionField]);
    if (statusDifference) return statusDifference;
    const lapsA = lapPosition(a[positionField]);
    const lapsB = lapPosition(b[positionField]);
    if (lapsA !== null && lapsB !== null && lapsA !== lapsB) return lapsB - lapsA;
    return String(a.piloto || '').localeCompare(String(b.piloto || ''), 'es-AR', { sensitivity: 'base' });
  });

  return (
    <section className="overflow-hidden border border-racing-border bg-black/20">
      <header className="border-b border-violet-950/35 bg-gradient-to-r from-[#1b1025] via-[#09070c] to-black px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 font-racing text-lg font-bold uppercase tracking-wide text-white">{isClassification ? <StopwatchIcon className="h-5 w-5 shrink-0 text-violet-300"/> : <CheckeredFlagIcon className="h-5 w-5 shrink-0 text-violet-300"/>}<span>{title}</span></h3>
          {onTelemetry ? <button type="button" onClick={onTelemetry} className="hidden shrink-0 items-center gap-1.5 border border-orange-300 bg-[#d95926] px-2.5 py-1 font-racing text-[11px] font-bold uppercase text-white shadow-[0_0_14px_rgba(217,89,38,0.3)] transition-colors hover:bg-[#ef6a33] md:inline-flex"><ChartBarSmallIcon className="h-4 w-4"/>Ver telemetría</button> : null}
        </div>
      </header>
      <table className="w-full text-xs sm:text-sm">
        <thead className="bg-black/25 text-[9px] uppercase tracking-wider text-gray-500"><tr>{positionField ? <th className="w-20 min-w-20 px-2 py-2 text-center sm:w-24 sm:min-w-24">Pos.</th> : null}<th className="px-2 py-2 text-left sm:px-3">Piloto</th>{showBallast ? <th className="w-20 px-1 py-2 text-center sm:w-24">Kg</th> : null}<th className="w-16 px-2 py-2 text-right sm:w-20 sm:px-3">Puntos</th></tr></thead>
        <tbody className="divide-y divide-racing-border">{sortedItems.map(result => {
          const selected = String(selectedPilotId) === String(result.idpiloto);
          const position = numericPosition(result[positionField]);
          const legacySanction = String(result[sanctionField] || '').trim();
          const legacySanctions = legacySanction.split(/\s*\|\s*/).filter(Boolean).sort((a, b) => legacySanctionReplayTime(a) - legacySanctionReplayTime(b));
          const sanctionItems = getAssettoSanctionItems({ items: parseSanctionDetails(result.sanciones_detalle)?.[sessionKey] || [] });
          const structuredSanctions = sanctionItems.filter(sanction => !sanction.noSanction);
          const legacyAppliedSanctions = legacySanctions.filter(sanction => !isNoSanctionText(sanction));
          const hasResolution = Boolean(sanctionItems.length || legacySanctions.length);
          const sanctioned = Boolean(structuredSanctions.length || legacyAppliedSanctions.length);
          const resolvedWithoutSanction = hasResolution && !sanctioned;
          const appliedSanctionCount = sanctionItems.length ? structuredSanctions.length : legacyAppliedSanctions.length;
          const ballast = sessionBallast(result);
          return <tr key={`${title}-${result.id}`} className={sanctioned ? 'bg-gradient-to-r from-red-500/20 via-red-500/[0.07] to-transparent' : selected ? 'bg-gradient-to-r from-green-500/20 via-green-500/[0.08] to-transparent' : ''}>
            {positionField ? <td className="w-20 min-w-20 whitespace-nowrap px-2 py-2 text-center sm:w-24 sm:min-w-24"><strong className={`whitespace-nowrap font-racing text-sm sm:text-base ${sanctioned ? 'text-red-400' : position === 1 ? 'text-yellow-300' : position === 2 ? 'text-gray-200' : position === 3 ? 'text-amber-600' : 'text-white'}`}>{displayPosition(result[positionField])}</strong></td> : null}
            <td className="p-0"><button type="button" onClick={() => onSelectPilot(result.idpiloto)} aria-pressed={selected} className="flex w-full min-w-0 items-start gap-2 px-3 py-2 text-left">{result.auto_logo ? <img src={result.auto_logo} alt="" className="mt-0.5 h-6 w-8 shrink-0 object-contain"/> : null}<div className="min-w-0 flex-1"><span className={`block truncate font-semibold ${sanctioned ? 'text-red-400' : 'text-gray-200'}`}>{result.piloto}</span>{selected && hasResolution ? <div className={`mt-2 border-l-2 pl-2 text-[10px] leading-relaxed ${sanctioned ? 'border-red-500' : 'border-racing-border'}`}>{sanctionItems.length ? sanctionItems.map((sanction, index) => {
              const progression = warningProgressions.get(warningProgressionKey(result, sessionKey, index));
              return <div key={`${result.id}-${sessionKey}-sanction-${index}`} className={`${index ? `mt-2 border-t pt-2 ${sanction.noSanction ? 'border-racing-border' : 'border-red-500/20'}` : ''} ${sanction.noSanction ? 'text-cyan-200' : 'text-red-200'}`}>
                <p>{!sanction.noSanction ? <strong className="text-red-400">Sanción {sanctionItems.slice(0, index + 1).filter(item => !item.noSanction).length}: </strong> : null}{buildAssettoSanctionLabel(sanction)}</p>
                {progression ? <div className="mt-1.5 space-y-1">
                  <p className="font-bold uppercase tracking-wide text-amber-200">Apercibimientos: {progression.previous} → {progression.current} AP</p>
                  {progression.reachedLevels.map(level => <p key={`${result.id}-${sessionKey}-${index}-warning-${level.cantidad}`} className="border-l-2 border-amber-300 bg-amber-300/10 px-2 py-1 font-semibold text-amber-200"><strong className="text-amber-300">Sanción al alcanzar {level.cantidad} AP:</strong> {level.sancion}</p>)}
                </div> : null}
              </div>;
            }) : legacySanctions.map((sanction, index) => { const noSanction = isNoSanctionText(sanction); const sanctionNumber = legacySanctions.slice(0, index + 1).filter(item => !isNoSanctionText(item)).length; return <p key={`${result.id}-${sessionKey}-legacy-${index}`} className={`${index ? `mt-2 border-t pt-2 ${noSanction ? 'border-racing-border' : 'border-red-500/20'}` : ''} ${noSanction ? 'text-cyan-200' : 'text-red-200'}`}>{!noSanction ? <strong className="text-red-400">Sanción {sanctionNumber}: </strong> : null}{noSanction ? sanction.toLocaleUpperCase('es-AR') : sanction}</p>; })}</div> : null}</div>{sanctioned ? <span className="shrink-0 border border-red-400/40 bg-red-500/10 px-2 py-0.5 text-[8px] font-bold uppercase tracking-wide text-red-300">{appliedSanctionCount > 1 ? `${appliedSanctionCount} sanciones` : 'Sanción'}</span> : resolvedWithoutSanction ? <span className="shrink-0 border border-cyan-300/40 bg-cyan-400/10 px-2 py-0.5 text-[8px] font-bold uppercase tracking-wide text-cyan-200">Sin sanción</span> : null}</button></td>
            {showBallast ? <td className="w-20 whitespace-nowrap px-1 py-2 text-center font-racing sm:w-24">{ballast.position || ballast.sanction ? <span className="inline-flex items-center justify-center gap-1.5 leading-none">{ballast.position ? <span className={`text-sm font-bold sm:text-base ${ballast.position > 0 ? 'text-cyan-300' : 'text-emerald-300'}`} title={ballast.position > 0 ? 'Kilos por la posición' : 'Descarga de kilos por la posición'}>{signedKilos(ballast.position)}<span className="ml-0.5 text-[10px] font-normal sm:text-[11px]">KG</span></span> : null}{ballast.sanction ? <span className="text-sm font-bold text-red-400 sm:text-base" title="Kilos de sanción">{signedKilos(ballast.sanction)}<span className="ml-0.5 text-[10px] font-normal sm:text-[11px]">KG</span></span> : null}</span> : <span className="text-gray-700">—</span>}</td> : null}
            <td className={`px-3 py-2 text-right font-racing text-lg font-bold ${sanctioned ? 'text-red-300' : 'text-white'}`}>{displayPoints(result[pointsField])}</td>
          </tr>;
        })}</tbody>
      </table>
    </section>
  );
};

const EventBannerGallery = ({ banners = [], round }) => {
  if (!banners.length) return null;
  return <div className="space-y-4 border-b border-racing-border bg-black/35 p-3 sm:p-5">
    {banners.map((banner, index) => <figure key={banner.filename || banner.url} className="relative mx-auto w-full overflow-hidden border border-racing-border bg-black">
      <img src={banner.url} alt={`Banner ${index + 1} del resultado de la fecha ${round}`} className="block h-auto max-h-[760px] w-full object-contain"/>
    </figure>)}
  </div>;
};

const AppealStatusBadge = ({ status }) => {
  const normalized = String(status || 'pendiente').toLowerCase();
  if (normalized === 'aprobada') return <span className="inline-flex shrink-0 items-center gap-1 border border-emerald-400/35 bg-emerald-500/10 px-2 py-1 text-[8px] font-bold uppercase tracking-wider text-emerald-300"><CheckCircleIcon className="h-3.5 w-3.5"/>Aprobada</span>;
  if (normalized === 'denegada') return <span className="inline-flex shrink-0 items-center gap-1 border border-red-400/35 bg-red-500/10 px-2 py-1 text-[8px] font-bold uppercase tracking-wider text-red-300"><XCircleIcon className="h-3.5 w-3.5"/>Denegada</span>;
  return <span className="inline-flex shrink-0 items-center gap-1 border border-amber-300/30 bg-amber-300/[0.07] px-2 py-1 text-[8px] font-bold uppercase tracking-wider text-amber-200"><ClockIcon className="h-3.5 w-3.5"/>Pendiente</span>;
};

const AppealColumn = ({ title, items, onOpenVideo }) => <div className="overflow-hidden border border-blue-400/20 bg-black/25">
  <h4 className="border-b border-blue-400/20 bg-blue-400/[0.07] px-4 py-2 font-racing text-sm font-bold uppercase tracking-wider text-blue-200">{title}</h4>
  <div className="divide-y divide-racing-border">{items.map(appeal => <article key={appeal.id} className="px-4 py-3">
    <div className="flex min-w-0 items-center justify-between gap-3"><span className="inline-flex min-w-0 items-center gap-1.5"><img src="/corredor.png" alt="" className="h-5 w-5 shrink-0 object-contain"/><strong className="truncate text-sm text-white">{appeal.piloto}</strong></span><AppealStatusBadge status={appeal.estado}/></div>
    <p className="mt-2 break-words text-xs leading-relaxed text-gray-300 sm:text-sm"><strong className="font-bold text-blue-200">MOTIVO:</strong> <span className="whitespace-pre-wrap uppercase">{appeal.motivo}</span></p>
    {appeal.video ? <button type="button" onClick={event => onOpenVideo(appeal, event.currentTarget)} className="mt-3 border border-blue-300/35 bg-blue-400/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-blue-200 transition hover:border-blue-200 hover:bg-blue-400/20 hover:text-white">Ver video</button> : null}
  </article>)}</div>
</div>;

export default function Results() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedChampionshipId = searchParams.get('campeonato') || '';
  const [championships, setChampionships] = useState([]);
  const [results, setResults] = useState([]);
  const [events, setEvents] = useState([]);
  const [selectedRound, setSelectedRound] = useState('');
  const [selectedPilotId, setSelectedPilotId] = useState(null);
  const [warningLevels, setWarningLevels] = useState([]);
  const [warningDrivers, setWarningDrivers] = useState([]);
  const [debutBallasts, setDebutBallasts] = useState({});
  const [enrolledDrivers, setEnrolledDrivers] = useState([]);
  const [showBallastTable, setShowBallastTable] = useState(false);
  const [appeals, setAppeals] = useState([]);
  const [practiceSanctions, setPracticeSanctions] = useState([]);
  const [activeAppealVideo, setActiveAppealVideo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([championshipsApi.getAll(), resultsApi.getAll(), eventsApi.getAll()])
      .then(([championshipsResponse, resultsResponse, eventsResponse]) => {
        if (!active) return;
        setChampionships(championshipsResponse.data.data || []);
        setResults(resultsResponse.data.data || []);
        setEvents(eventsResponse.data.data || []);
        setError('');
      })
      .catch(requestError => {
        if (active) setError(requestError.response?.data?.error || 'No se pudieron cargar los resultados.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const championshipsWithResults = useMemo(() => championships
    .map(championship => {
      const championshipResults = results.filter(result => String(result.idcampeonato) === String(championship.id));
      const latestResultDate = championshipResults.reduce((latest, result) =>
        Math.max(latest, parseCalendarDate(result.fecha)?.getTime() || 0), 0);
      return {
        ...championship,
        resultCount: championshipResults.length,
        resultRounds: new Set(championshipResults.map(result => String(result.ronda))).size,
        latestResultDate,
      };
    })
    .filter(championship => championship.resultCount > 0)
    .sort((a, b) => b.latestResultDate - a.latestResultDate || Number(b.id) - Number(a.id)), [championships, results]);

  useEffect(() => {
    if (loading || !championshipsWithResults.length) return;
    const requestedExists = championshipsWithResults.some(championship => String(championship.id) === String(requestedChampionshipId));
    if (!requestedExists) setSearchParams({ campeonato: String(championshipsWithResults[0].id) }, { replace: true });
  }, [championshipsWithResults, loading, requestedChampionshipId, setSearchParams]);

  const selectedChampionship = championshipsWithResults.find(championship =>
    String(championship.id) === String(requestedChampionshipId)) || championshipsWithResults[0] || null;

  useEffect(() => {
    let active = true;
    if (!selectedChampionship?.id) {
      setWarningLevels([]);
      setWarningDrivers([]);
      setDebutBallasts({});
      setEnrolledDrivers([]);
      return undefined;
    }
    Promise.all([
      championshipsApi.getWarnings(selectedChampionship.id),
      championshipsApi.getDebutBallasts(selectedChampionship.id),
      championshipsApi.getEnrolled(selectedChampionship.id),
    ])
      .then(([warningsResponse, debutResponse, enrolledResponse]) => {
        if (!active) return;
        setWarningLevels(warningsResponse.data.data?.niveles || []);
        setWarningDrivers(warningsResponse.data.data?.pilotos || []);
        setDebutBallasts(Object.fromEntries((debutResponse.data.data || []).map(row => [String(row.idpiloto), row.kilos])));
        setEnrolledDrivers(enrolledResponse.data.data || []);
      })
      .catch(() => {
        if (active) { setWarningLevels([]); setWarningDrivers([]); setDebutBallasts({}); setEnrolledDrivers([]); }
      });
    return () => { active = false; };
  }, [selectedChampionship?.id]);

  const selectedResults = useMemo(() => selectedChampionship
    ? results.filter(result => String(result.idcampeonato) === String(selectedChampionship.id))
    : [], [results, selectedChampionship]);

  const warningProgressions = useMemo(() => {
    const progressions = new Map();
    const accumulatedByDriver = new Map();
    const levels = warningLevels
      .map(level => ({ ...level, cantidad: Math.max(0, Math.trunc(Number(level.cantidad) || 0)) }))
      .filter(level => level.cantidad > 0)
      .sort((a, b) => a.cantidad - b.cantidad);
    // Los AP de las sanciones de entrenamiento se suman antes de las tandas de su fecha.
    const pendingPractice = new Map();
    [...practiceSanctions].sort((a, b) => Number(a.ronda) - Number(b.ronda) || Number(a.id) - Number(b.id)).forEach(sanction => {
      const key = String(sanction.idpiloto);
      if (!pendingPractice.has(key)) pendingPractice.set(key, []);
      pendingPractice.get(key).push(sanction);
    });
    const applyPractice = (driverKey, start, upToRound) => {
      let accumulated = start;
      const pending = pendingPractice.get(driverKey) || [];
      while (pending.length && Number(pending[0].ronda) <= upToRound) {
        const sanction = pending.shift();
        const added = Math.max(0, Math.trunc(Number(sanction.apercibimientos) || 0));
        if (!added) continue;
        progressions.set(`practice-${sanction.id}`, {
          previous: accumulated,
          current: accumulated + added,
          reachedLevels: levels.filter(level => level.cantidad > accumulated && level.cantidad <= accumulated + added),
        });
        accumulated += added;
      }
      return accumulated;
    };
    const orderedResults = [...selectedResults].sort((a, b) => {
      const roundDifference = (Number(a.ronda) || 0) - (Number(b.ronda) || 0);
      if (roundDifference) return roundDifference;
      const dateDifference = (parseCalendarDate(a.fecha)?.getTime() || 0) - (parseCalendarDate(b.fecha)?.getTime() || 0);
      if (dateDifference) return dateDifference;
      return Number(a.id || 0) - Number(b.id || 0);
    });

    orderedResults.forEach(result => {
      const driverKey = String(result.idpiloto);
      let accumulated = applyPractice(driverKey, accumulatedByDriver.get(driverKey) || 0, Number(result.ronda) || 0);
      const sanctionDetails = parseSanctionDetails(result.sanciones_detalle);

      [
        { sessionKey: 'sprint', warningField: 'aps_sprint' },
        { sessionKey: 'final', warningField: 'aps_final' },
      ].forEach(({ sessionKey, warningField }) => {
        const sanctions = getAssettoSanctionItems({ items: sanctionDetails?.[sessionKey] || [] });
        let detailedWarnings = 0;

        sanctions.forEach((sanction, index) => {
          const addedWarnings = sanction.noSanction
            ? 0
            : Math.max(0, Math.trunc(Number(sanction.warnings) || 0));
          if (!addedWarnings) return;

          const previous = accumulated;
          const current = previous + addedWarnings;
          progressions.set(warningProgressionKey(result, sessionKey, index), {
            previous,
            current,
            reachedLevels: levels.filter(level => level.cantidad > previous && level.cantidad <= current),
          });
          accumulated = current;
          detailedWarnings += addedWarnings;
        });

        const savedWarnings = Math.max(0, Math.trunc(Number(result[warningField]) || 0));
        if (savedWarnings > detailedWarnings) accumulated += savedWarnings - detailedWarnings;
      });

      accumulatedByDriver.set(driverKey, accumulated);
    });
    pendingPractice.forEach((pending, driverKey) => {
      if (pending.length) accumulatedByDriver.set(driverKey, applyPractice(driverKey, accumulatedByDriver.get(driverKey) || 0, Infinity));
    });

    return progressions;
  }, [practiceSanctions, selectedResults, warningLevels]);

  const practiceKilosByDriverRound = useMemo(() => {
    const totals = new Map();
    practiceSanctions.forEach(sanction => {
      const key = `${sanction.idpiloto}-${sanction.ronda}`;
      totals.set(key, (totals.get(key) || 0) + parseBallast(sanction.kilos));
    });
    return totals;
  }, [practiceSanctions]);

  const rounds = useMemo(() => {
    const grouped = new Map();
    selectedResults.forEach(result => {
      const key = String(result.ronda);
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(result);
    });
    return [...grouped.entries()]
      .filter(([round, items]) => {
        const event = events.find(item => selectedChampionship
          && String(item.idcampeonato) === String(selectedChampionship.id)
          && String(item.ronda) === String(round));
        const hiddenWithSavedRows = items.length > 0 && Number(event?.resultados_visibles) === 0;
        return hiddenWithSavedRows || items.some(hasResultData);
      })
      .sort(([a], [b]) => Number(b) - Number(a))
      .map(([round, items]) => ({
        round,
        ...getRoundStatus(events.find(item => selectedChampionship
          && String(item.idcampeonato) === String(selectedChampionship.id)
          && String(item.ronda) === String(round))),
        items: [...items].sort((a, b) => resultOrder(a) - resultOrder(b)
          || String(a.piloto || '').localeCompare(String(b.piloto || ''), 'es-AR', { sensitivity: 'base' })),
      }));
  }, [events, selectedChampionship, selectedResults]);

  // Al entrar a un campeonato (o cambiarlo) queda elegida su última fecha con resultados.
  // Se recuerda a qué campeonato pertenece la fecha elegida: el cambio de campeonato llega
  // por la URL un instante después, y sin esto quedaba la fecha del campeonato anterior.
  const roundChampionshipRef = useRef('');
  useEffect(() => {
    const championshipId = String(selectedChampionship?.id || '');
    if (!rounds.length) { setSelectedRound(''); return; }
    if (roundChampionshipRef.current !== championshipId || !rounds.some(item => String(item.round) === String(selectedRound))) {
      roundChampionshipRef.current = championshipId;
      setSelectedRound(String(rounds[0].round));
    }
  }, [rounds, selectedChampionship?.id, selectedRound]);

  const selectedRoundData = rounds.find(item => String(item.round) === String(selectedRound)) || rounds[0] || null;
  const selectedEvent = useMemo(() => events.find(event => selectedChampionship
    && String(event.idcampeonato) === String(selectedChampionship.id)
    && String(event.ronda) === String(selectedRoundData?.round)) || null, [events, selectedChampionship, selectedRoundData?.round]);
  const [telemetryRoles, setTelemetryRoles] = useState(new Set());
  const [telemetryRole, setTelemetryRole] = useState('');
  useEffect(() => {
    setTelemetryRoles(new Set());
    const championshipId = selectedChampionship?.id;
    const round = selectedRoundData?.round;
    if (!championshipId || !round) return undefined;
    let active = true;
    telemetryApi.getLaps(championshipId, { round, summary: true })
      .then(response => {
        if (!active) return;
        const roles = telemetrySessionRoles(response.data?.sessions || [], Number(selectedEvent?.vueltas_sprint) > 0);
        const available = new Set([...roles.values()].filter(Boolean));
        if (Number(response.data?.practiceLaps) > 0) available.add('practice');
        setTelemetryRoles(available);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [selectedChampionship?.id, selectedRoundData?.round, selectedEvent?.vueltas_sprint]);
  const telemetryCarFor = useCallback((guid, name) => {
    const registration = enrolledDrivers.find(item => driverNameKey(item.nombre) === driverNameKey(name));
    const logo = registration?.auto_logo || '';
    const model = registration?.modelo || '';
    return logo || model ? { logo, model } : null;
  }, [enrolledDrivers]);
  const resultDetailsVisible = selectedEvent?.resultados_visibles == null
    || Number(selectedEvent.resultados_visibles) === 1;
  const appealStatus = getAppealStatus(selectedEvent?.limite_apelaciones, now);
  const sprintAppeals = appeals.filter(appeal => ['qualy_sprint', 'sprint'].includes(appeal.tanda));
  const finalAppeals = appeals.filter(appeal => ['qualy_final', 'final'].includes(appeal.tanda));
  const openAppealVideo = (appeal, button) => {
    // En celulares se abre como panel desde abajo; en pantallas más grandes, junto al botón.
    if (window.innerWidth < 640) {
      setActiveAppealVideo({ ...appeal, placement: 'sheet' });
      return;
    }
    const navbarHeight = Math.max(0, document.querySelector('nav')?.getBoundingClientRect().bottom || 0);
    let rect = button.getBoundingClientRect();
    // Si no entra completo ni arriba ni abajo (monitores bajos), se corre la página para darle lugar debajo del botón.
    const neededHeight = 470;
    if (window.innerHeight - rect.bottom - 20 < neededHeight && rect.top - navbarHeight - 20 < neededHeight) {
      window.scrollBy({ top: rect.top - navbarHeight - 12, behavior: 'instant' });
      rect = button.getBoundingClientRect();
    }
    const width = Math.min(520, window.innerWidth - 24);
    const left = window.scrollX + Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    const roomBelow = window.innerHeight - rect.bottom - 20;
    const roomAbove = rect.top - navbarHeight - 20;
    const placement = roomBelow >= 420 || roomBelow >= roomAbove ? 'below' : 'above';
    setActiveAppealVideo({
      ...appeal,
      placement,
      left,
      top: window.scrollY + (placement === 'below' ? rect.bottom + 8 : rect.top - 8),
      width,
      maxHeight: Math.max(240, placement === 'below' ? roomBelow : roomAbove),
    });
  };

  // El cuadro flotante se cierra con Escape o si cambia el ancho de la ventana (quedaría mal ubicado).
  useEffect(() => {
    if (!activeAppealVideo) return undefined;
    const initialWidth = window.innerWidth;
    const onKeyDown = event => { if (event.key === 'Escape') setActiveAppealVideo(null); };
    const onResize = () => { if (window.innerWidth !== initialWidth) setActiveAppealVideo(null); };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
    };
  }, [activeAppealVideo]);

  useEffect(() => {
    let active = true;
    if (!selectedChampionship?.id || !selectedRoundData?.round) {
      setAppeals([]);
      return undefined;
    }
    resultsApi.getAppeals({ idcampeonato: selectedChampionship.id, ronda: selectedRoundData.round })
      .then(response => { if (active) setAppeals(response.data.data || []); })
      .catch(() => { if (active) setAppeals([]); });
    return () => { active = false; };
  }, [selectedChampionship?.id, selectedRoundData?.round]);

  // Sanciones de los entrenamientos: el apartado aparece solo si la fecha tiene alguna.
  useEffect(() => {
    let active = true;
    setPracticeSanctions([]);
    if (!selectedChampionship?.id) return undefined;
    resultsApi.getPracticeSanctions({ idcampeonato: selectedChampionship.id })
      .then(response => { if (active) setPracticeSanctions(response.data.data || []); })
      .catch(() => { if (active) setPracticeSanctions([]); });
    return () => { active = false; };
  }, [selectedChampionship?.id]);
  const roundPracticeSanctions = practiceSanctions.filter(sanction => selectedRoundData && Number(sanction.ronda) === Number(selectedRoundData.round));

  useEffect(() => setSelectedPilotId(null), [selectedChampionship?.id, selectedRound]);
  useEffect(() => setShowBallastTable(false), [selectedChampionship?.id]);

  // Arma la tabla de puntos sumando las fechas que se le pasan.
  const buildStandings = useCallback(roundList => {
    const totals = new Map();
    enrolledDrivers.forEach(driver => {
      totals.set(String(driver.idpiloto), {
        idpiloto: driver.idpiloto,
        piloto: driver.nombre,
        ig: driver.ig,
        auto_logo: driver.auto_logo,
        marca: driver.marca,
        modelo: driver.modelo,
        puntos: 0,
        fechas: 0,
        puntosPorFecha: {},
        puestosFinal: {},
        detallePorFecha: {},
        campeon: false,
        excluido: Boolean(Number(driver.excluido)),
      });
    });
    // Una fecha oculta está en revisión: no suma hasta que se publica.
    roundList.flatMap(round => round.items).forEach(result => {
      const key = String(result.idpiloto);
      const current = totals.get(key) || {
        idpiloto: result.idpiloto,
        piloto: result.piloto,
        ig: result.ig,
        auto_logo: result.auto_logo,
        marca: result.marca,
        modelo: result.modelo,
        puntos: 0,
        fechas: 0,
        puntosPorFecha: {},
        puestosFinal: {},
        detallePorFecha: {},
        campeon: false,
        excluido: Boolean(Number(result.excluido)),
      };
      current.piloto = result.piloto || current.piloto;
      current.ig = result.ig || current.ig;
      current.auto_logo = result.auto_logo || current.auto_logo;
      current.marca = result.marca || current.marca;
      current.modelo = result.modelo || current.modelo;
      current.excluido = current.excluido || Boolean(Number(result.excluido));
      const roundPoints = getPoints(result);
      current.puntos += roundPoints;
      current.fechas += 1;
      const finalPosition = Number(String(result.pos_final ?? '').trim());
      if (Number.isInteger(finalPosition) && finalPosition > 0) current.puestosFinal[finalPosition] = (current.puestosFinal[finalPosition] || 0) + 1;
      current.puntosPorFecha[String(result.ronda)] = (current.puntosPorFecha[String(result.ronda)] || 0) + roundPoints;
      const roundKey = String(result.ronda);
      const roundDetail = current.detallePorFecha[roundKey] || { presentismo: 0, qualy: 0, sprint: 0, final: 0, points: 0 };
      roundDetail.presentismo += Number(String(result.presentismo ?? 0).replace(',', '.')) || 0;
      roundDetail.qualy += (Number(String(result.pts_qualy_sprint ?? 0).replace(',', '.')) || 0)
        + (Number(String(result.pts_qualy_final ?? 0).replace(',', '.')) || 0);
      roundDetail.sprint += Number(String(result.pts_sprint ?? 0).replace(',', '.')) || 0;
      roundDetail.final += Number(String(result.pts_final ?? 0).replace(',', '.')) || 0;
      roundDetail.points += roundPoints;
      current.detallePorFecha[roundKey] = roundDetail;
      current.campeon = current.campeon || Boolean(Number(result.campeon));
      totals.set(key, current);
    });
    let classifiedPosition = 0;
    return [...totals.values()]
      .map(standing => ({ ...standing, puntosOriginales: standing.puntos, puntos: standing.excluido ? 0 : standing.puntos }))
      .sort((a, b) => Number(a.excluido) - Number(b.excluido)
        || Number(b.campeon) - Number(a.campeon)
        || b.puntos - a.puntos
        || compareFinalPositions(a.puestosFinal, b.puestosFinal)
        || String(a.piloto).localeCompare(String(b.piloto), 'es-AR', { sensitivity: 'base' }))
      .map(standing => ({ ...standing, posicion: standing.excluido ? null : ++classifiedPosition }));
  }, [enrolledDrivers]);

  // Una fecha oculta está en revisión: no suma hasta que se publica.
  const visibleRounds = useMemo(() => rounds.filter(round => round.visible), [rounds]);
  const standings = useMemo(() => buildStandings(visibleRounds), [buildStandings, visibleRounds]);

  // Puestos ganados (positivo) o perdidos (negativo) en el campeonato con la última fecha. Solo se muestran cuando esa fecha ya está
  // confirmada: se compara la tabla con y sin ella. `rounds` viene de la más nueva a la más vieja.
  const positionChanges = useMemo(() => {
    const changes = new Map();
    const [latest, ...previous] = visibleRounds;
    if (!latest?.confirmed || !previous.length) return changes;
    const before = new Map(buildStandings(previous).map(standing => [String(standing.idpiloto), standing.posicion]));
    standings.forEach(standing => {
      const old = before.get(String(standing.idpiloto));
      if (standing.posicion && old && old !== standing.posicion) changes.set(String(standing.idpiloto), old - standing.posicion);
    });
    return changes;
  }, [buildStandings, standings, visibleRounds]);

  const ballastRounds = useMemo(() => {
    const orderedRounds = [...rounds].sort((a, b) => Number(a.round) - Number(b.round));
    const configuredLastRound = Number(selectedChampionship?.rondas) || 0;
    const lastRound = configuredLastRound || Math.max(0, ...orderedRounds.map(round => Number(round.round) || 0));
    return orderedRounds.filter(round => Number(round.round) !== lastRound);
  }, [rounds, selectedChampionship?.rondas]);

  const ballastStandings = useMemo(() => {
    return standings.filter(standing => !standing.excluido).map(standing => {
      const debutBallast = parseBallast(debutBallasts[String(standing.idpiloto)]);
      const { total, byRound: ballastByRound } = computeDriverBallast({
        debut: debutBallast,
        rounds: ballastRounds.map(round => ({
          round: round.round,
          result: round.items.find(item => String(item.idpiloto) === String(standing.idpiloto)),
          practiceKilos: practiceKilosByDriverRound.get(`${standing.idpiloto}-${round.round}`) || 0,
        })),
      });
      return { ...standing, ballastByRound, debutBallast, ballastTotal: total };
    }).sort((a, b) => String(a.piloto || '').localeCompare(String(b.piloto || ''), 'es-AR', { sensitivity: 'base' }));
  }, [ballastRounds, debutBallasts, practiceKilosByDriverRound, standings]);

  const pendingWarningsByDriver = useMemo(() => new Map(warningDrivers.map(driver => [
    String(driver.idpiloto),
    (driver.sanciones_alcanzadas || []).filter(sanction => !isFulfilledWarning(sanction.cumplida)),
  ])), [warningDrivers]);
  const warningTotalsByDriver = useMemo(() => new Map(warningDrivers.map(driver => [
    String(driver.idpiloto),
    Number(driver.apercibimientos || 0),
  ])), [warningDrivers]);
  const ballastTotalsByDriver = useMemo(() => new Map(ballastStandings.map(standing => [
    String(standing.idpiloto),
    standing.ballastTotal,
  ])), [ballastStandings]);

  const totalRounds = useMemo(() => [...rounds]
    .sort((a, b) => Number(a.round) - Number(b.round))
    .map(round => {
      const event = events.find(item => String(item.idcampeonato) === String(selectedChampionship?.id)
        && String(item.ronda) === String(round.round));
      return {
        ...round,
        location: round.items[0]?.circuito_localidad || event?.localidad || 'Sin localidad',
      };
    }), [events, rounds, selectedChampionship?.id]);
  const provisionalStandings = rounds.some(round => round.provisional);
  const remainingRounds = Math.max(0, Number(selectedChampionship?.rondas || 0) - rounds.length);
  const championshipFinished = selectedChampionship?.status === 'completed' || (Number(selectedChampionship?.rondas || 0) > 0 && remainingRounds === 0);
  const championshipLeaderPoints = standings.find(standing => !standing.excluido)?.puntos || 0;
  const togglePilot = pilotId => setSelectedPilotId(current => String(current) === String(pilotId) ? null : pilotId);

  const changeChampionship = event => {
    setSelectedRound('');
    setSearchParams({ campeonato: event.target.value });
  };

  if (loading) return <div className="flex min-h-[65vh] items-center justify-center"><div className="h-11 w-11 animate-spin rounded-full border-2 border-racing-red border-t-transparent"/></div>;

  return (
    <main className="mx-auto min-h-[70vh] w-full max-w-[1800px] animate-fade-in px-4 py-6 sm:px-6 lg:px-8">
      {error ? <div className="card-glass p-12 text-center"><TrophyIcon className="mx-auto h-14 w-14 text-gray-600"/><p className="mt-4 text-gray-400">{error}</p></div> : !championshipsWithResults.length ? (
        <div className="card-glass p-12 text-center"><TrophyIcon className="mx-auto h-14 w-14 text-racing-red"/><h1 className="mt-4 font-racing text-2xl font-bold uppercase">Todavía no hay resultados publicados</h1><p className="mt-2 text-gray-400">Cuando se guarde una fecha desde administración aparecerá automáticamente aquí.</p></div>
      ) : <div className="space-y-7">
        <section className="relative z-30 border border-racing-border border-l-4 border-l-racing-red bg-[linear-gradient(110deg,#1d0b0d_0%,#0f0f12_45%,#0b0b0d_100%)] px-4 py-4 sm:px-6 sm:py-5">
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true"><div className="absolute -left-10 top-1/2 h-48 w-48 -translate-y-1/2 rounded-full bg-racing-red/10 blur-3xl" /></div>
          <div className={`relative grid gap-3 md:items-center lg:gap-5 ${telemetryRoles.size ? 'md:grid-cols-[minmax(0,1fr)_minmax(250px,320px)_minmax(280px,380px)_auto]' : 'md:grid-cols-[minmax(0,1fr)_minmax(250px,320px)_minmax(280px,380px)]'}`}>
            <div className="flex min-w-0 items-center gap-4">
              {selectedChampionship?.categoria_logo ? <img src={selectedChampionship.categoria_logo} alt="" className="h-16 w-20 shrink-0 object-contain drop-shadow-[0_0_18px_rgba(0,0,0,0.6)] sm:h-20 sm:w-28"/> : <TrophyIcon className="h-12 w-12 shrink-0 text-racing-red"/>}
              <div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-[0.24em] text-racing-red">Resultados oficiales</p><h1 className="truncate font-racing text-2xl font-bold uppercase leading-tight text-white sm:text-3xl">{selectedChampionship?.categoria}</h1><p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Temporada {selectedChampionship?.temporada} · {selectedChampionship?.anio}</p></div>
            </div>
            <HeaderDropdown label="Campeonato" icon={TrophyIcon} imageClass="h-8 w-11" value={selectedChampionship?.id || ''} onChange={value => changeChampionship({ target: { value } })} options={championshipsWithResults.map(championship => ({ value: championship.id, image: championship.categoria_logo || '', label: `${championship.categoria} · T${championship.temporada} · ${championship.anio}` }))}/>
            <HeaderDropdown label="Fecha" icon={CalendarDaysIcon} imageClass="h-8 w-11" value={selectedRoundData?.round || ''} onChange={value => setSelectedRound(String(value))} options={rounds.map(item => { const first = item.items[0]; const roundEvent = events.find(event => selectedChampionship && String(event.idcampeonato) === String(selectedChampionship.id) && String(event.ronda) === String(item.round)); return { value: item.round, image: roundEvent?.circuito_trazado_url || '', label: `Fecha ${item.round} · ${first.circuito}` }; })}/>
            {telemetryRoles.size ? <button type="button" onClick={() => setTelemetryRole('open')} className="hidden h-14 items-center justify-center gap-2 border border-orange-300 bg-[#d95926] px-5 font-racing text-sm font-bold uppercase text-white shadow-[0_0_25px_rgba(217,89,38,0.3)] transition-colors hover:bg-[#ef6a33] md:inline-flex"><ChartBarSmallIcon className="h-5 w-5"/>Telemetría de la fecha</button> : null}
          </div>
        </section>

        {selectedRoundData ? <section className="overflow-hidden rounded-lg border border-racing-border border-t-2 border-t-racing-red/60 bg-racing-card">
          <header className="relative min-h-40 overflow-hidden border-b border-racing-border bg-racing-gray px-5 py-6 sm:min-h-44 sm:px-6">
            {selectedRoundData.items[0].circuito_imagen ? <img src={selectedRoundData.items[0].circuito_imagen} alt="" className="absolute inset-0 h-full w-full object-cover opacity-45" onError={event => { event.currentTarget.style.display = 'none'; }}/> : null}
            <div className="absolute inset-0 bg-gradient-to-r from-black via-black/80 to-black/35"/>
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/30"/>
            <div className="relative z-10 flex min-h-28 items-center justify-between gap-5 sm:min-h-32">
              <div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-[0.24em] text-racing-red">Resultado de la fecha {selectedRoundData.round}</p><h2 className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1 font-racing text-2xl font-bold uppercase text-white drop-shadow-[0_3px_10px_rgba(0,0,0,0.9)] sm:text-3xl"><span>{selectedRoundData.items[0].circuito}</span>{selectedRoundData.items[0].variante ? <span className="text-[10px] font-bold tracking-[0.14em] text-yellow-300 sm:text-xs">Variante {selectedRoundData.items[0].variante}</span> : null}</h2><div className="mt-3 flex items-center gap-2 text-sm text-gray-200"><CalendarDaysIcon className="h-5 w-5 text-racing-red"/>{formatCalendarDate(selectedRoundData.items[0].fecha, { day: '2-digit', month: 'long', year: 'numeric' })}</div></div>
              {selectedRoundData.items[0].circuito_trazado ? <img src={selectedRoundData.items[0].circuito_trazado} alt={`Trazado de ${selectedRoundData.items[0].circuito}`} className="h-24 w-28 shrink-0 object-contain drop-shadow-[0_12px_25px_rgba(0,0,0,0.95)] sm:h-32 sm:w-44" onError={event => { event.currentTarget.style.display = 'none'; }}/> : null}
            </div>
          </header>
          {Number(selectedEvent?.resultados_confirmados) === 1 && resultDetailsVisible ? <div className="flex items-center gap-3 border-b border-emerald-300/30 bg-emerald-400/[0.08] px-5 py-3 sm:px-6"><CheckBadgeIcon className="h-7 w-7 shrink-0 text-emerald-300"/><div><p className="text-[10px] font-bold uppercase tracking-[0.22em] text-emerald-300">Resultados confirmados</p><p className="mt-0.5 text-xs text-gray-300 sm:text-sm">Los resultados de esta fecha son definitivos y ya no habrá más modificaciones.</p></div></div> : null}
          {selectedRoundData.provisional && !appealStatus ? <div className="flex items-center gap-3 border-b border-amber-300/30 bg-amber-300/[0.08] px-5 py-3 sm:px-6"><ClockIcon className="h-7 w-7 shrink-0 text-amber-200"/><div><p className="text-[10px] font-bold uppercase tracking-[0.22em] text-amber-200">Resultados provisorios</p><p className="mt-0.5 text-xs text-gray-300 sm:text-sm">Así terminó la fecha en pista. Todavía no se revisaron las maniobras: las posiciones y los puntos pueden cambiar.</p></div></div> : null}
          {appealStatus && resultDetailsVisible && Number(selectedEvent?.resultados_confirmados) !== 1 ? <><div className={`flex flex-col gap-2 border-b px-5 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-6 ${appealStatus.expired ? 'border-red-400/25 bg-red-500/[0.06]' : 'border-amber-300/25 bg-amber-300/[0.07]'}`}>
            <div className="flex items-center gap-3">
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${appealStatus.expired ? 'border-red-400/40 bg-red-500/10 text-red-300' : 'border-amber-300/40 bg-amber-300/10 text-amber-200'}`}><ClockIcon className="h-4 w-4" /></span>
              <div><p className={`text-[9px] font-bold uppercase tracking-[0.22em] ${appealStatus.expired ? 'text-red-300' : 'text-amber-200'}`}>Apelaciones y reclamos</p><p className="mt-1 text-sm text-gray-300">{appealStatus.expired ? 'El período finalizó y ya no se reciben reclamos.' : 'Tiempo disponible para presentar una apelación.'}</p></div>
            </div>
            <div className="shrink-0 sm:text-right">
              <p className={`font-racing text-lg font-bold uppercase tabular-nums sm:text-xl ${appealStatus.expired ? 'text-red-300' : 'text-white'}`}>{appealStatus.countdown}</p>
            </div>
          </div><div className="w-full border-b border-orange-400/35 bg-orange-500/10 px-5 py-2 text-center text-[10px] font-semibold uppercase tracking-[0.08em] text-orange-300 sm:px-6 sm:text-xs">Resultados sujetos a evaluación de apelaciones y revisiones</div></> : null}
          {resultDetailsVisible ? <>
            <EventBannerGallery banners={selectedEvent?.banners || []} round={selectedRoundData.round}/>
            {roundPracticeSanctions.length ? <section className="mx-4 mt-4 overflow-hidden border border-orange-400/30 bg-black/20 sm:mx-5 sm:mt-5">
              <header className="border-b border-orange-400/25 bg-gradient-to-r from-[#2a1608] via-[#0c0805] to-black px-4 py-3">
                <h3 className="flex items-center gap-2 font-racing text-lg font-bold uppercase tracking-wide text-white"><ExclamationTriangleIcon className="h-5 w-5 shrink-0 text-orange-300"/><span>Sanciones en entrenamientos</span></h3>
              </header>
              <ul className="divide-y divide-racing-border">{roundPracticeSanctions.map(sanction => { const progression = warningProgressions.get(`practice-${sanction.id}`); return <li key={sanction.id} className="flex flex-col gap-1 px-4 py-2.5 text-xs sm:flex-row sm:items-start sm:gap-3 sm:text-sm"><strong className="shrink-0 text-white sm:w-56">{sanction.piloto}</strong><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-1.5">{Number(sanction.apercibimientos) ? <span className="border border-amber-300/30 bg-amber-300/10 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-300">{sanction.apercibimientos} AP</span> : null}{Number(sanction.kilos) ? <span className="border border-cyan-300/35 bg-cyan-300/10 px-1.5 py-0.5 text-[9px] font-bold uppercase text-cyan-300">+{sanction.kilos} KG de lastre</span> : null}<span className="whitespace-pre-wrap break-words uppercase text-red-200">{sanction.sancion}</span></div>{progression?.reachedLevels.map(level => <p key={level.cantidad} className="mt-1.5 border-l-2 border-amber-300 bg-amber-300/10 px-2 py-1 text-[11px] font-semibold text-amber-200"><strong className="text-amber-300">Sanción al alcanzar {level.cantidad} AP:</strong> {level.sancion}</p>)}</div></li>; })}</ul>
            </section> : null}
            <div className="grid gap-5 p-4 md:grid-cols-2 sm:p-5 lg:gap-6">
              <SessionSection title="Clasificación Sprint" sessionKey="qualy_sprint" items={selectedRoundData.items} positionField="pos_qualy_sprint" pointsField="pts_qualy_sprint" sanctionField="desc_sancion_qualy_sprint" selectedPilotId={selectedPilotId} onSelectPilot={togglePilot} warningProgressions={warningProgressions}/>
              <SessionSection title="Sprint" sessionKey="sprint" items={selectedRoundData.items} positionField="pos_sprint" pointsField="pts_sprint" sanctionField="desc_sancion_sprint" selectedPilotId={selectedPilotId} onSelectPilot={togglePilot} warningProgressions={warningProgressions}/>
              <SessionSection title="Clasificación Final" sessionKey="qualy_final" items={selectedRoundData.items} positionField="pos_qualy_final" pointsField="pts_qualy_final" sanctionField="desc_sancion_qualy_final" selectedPilotId={selectedPilotId} onSelectPilot={togglePilot} warningProgressions={warningProgressions}/>
              <SessionSection title="Final" sessionKey="final" items={selectedRoundData.items} positionField="pos_final" pointsField="pts_final" sanctionField="desc_sancion_final" selectedPilotId={selectedPilotId} onSelectPilot={togglePilot} warningProgressions={warningProgressions}/>
            </div>
          </> : <div className="flex min-h-64 flex-col items-center justify-center border-t border-[#3030a1]/60 bg-[linear-gradient(180deg,rgba(48,48,161,0.24),rgba(10,10,35,0.3))] px-6 py-10 text-center">
            <div className="relative flex h-28 w-28 items-center justify-center sm:h-32 sm:w-32">
              <span className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-r-[#3030a1] border-t-[#8585ff] shadow-[0_0_26px_rgba(48,48,161,0.48)]" />
              <span className="absolute inset-2 animate-[spin_2.8s_linear_infinite_reverse] rounded-full border border-transparent border-b-[#6666d6]/70 border-l-[#3030a1]/60" />
              <img src="/torre-de-control.png" alt="Torre de control" className="relative z-10 h-20 w-20 object-contain drop-shadow-[0_0_16px_rgba(48,48,161,0.5)] sm:h-24 sm:w-24" />
            </div>
            <p className="mt-6 font-racing text-xl font-bold uppercase tracking-[0.24em] text-[#9898ff] drop-shadow-[0_0_12px_rgba(48,48,161,0.65)] sm:text-2xl">Resultados en proceso</p>
          </div>}
          {sprintAppeals.length || finalAppeals.length ? <section className="border-t border-blue-400/25 bg-blue-400/[0.035] p-4 sm:p-5"><header className="mb-4"><p className="text-[9px] font-bold uppercase tracking-[0.22em] text-blue-300">Revisión deportiva</p><h3 className="font-racing text-xl font-bold uppercase text-white sm:text-2xl">Apelaciones de la fecha</h3></header><div className="grid gap-3 md:grid-cols-2">{sprintAppeals.length ? <AppealColumn title="Sprint" items={sprintAppeals} onOpenVideo={openAppealVideo}/> : null}{finalAppeals.length ? <AppealColumn title="Final" items={finalAppeals} onOpenVideo={openAppealVideo}/> : null}</div></section> : null}
        </section> : null}

        <section className="overflow-hidden rounded-lg border border-racing-border border-t-2 border-t-yellow-300/40 bg-racing-card">
          <header className="flex flex-wrap items-center justify-between gap-4 border-b border-racing-border bg-racing-gray px-5 py-5 sm:px-6"><div><p className="text-[10px] font-bold uppercase tracking-[0.22em] text-yellow-300">Posiciones del campeonato</p><h2 className="mt-1 font-racing text-2xl font-bold uppercase text-white">Tabla total</h2></div><div className="flex flex-wrap items-center gap-2"><span className="flex items-center gap-2 border border-white/10 bg-black/30 px-3 py-2 text-xs text-gray-400"><FlagIcon className="h-4 w-4 text-racing-red"/>{rounds.length} fecha{rounds.length === 1 ? '' : 's'} disputada{rounds.length === 1 ? '' : 's'}</span>{provisionalStandings ? null : <span className={`flex items-center gap-2 border px-3 py-2 text-xs font-bold uppercase ${championshipFinished ? 'border-green-500/30 bg-green-500/10 text-green-300' : 'border-yellow-300/30 bg-yellow-300/10 text-yellow-200'}`}>{championshipFinished ? 'Campeonato finalizado' : `${remainingRounds} fecha${remainingRounds === 1 ? '' : 's'} restante${remainingRounds === 1 ? '' : 's'}`}</span>}<span className="flex items-center gap-2 border border-white/10 bg-black/30 px-3 py-2 text-xs text-gray-400"><UserGroupIcon className="h-4 w-4 text-racing-red"/>{standings.length} pilotos</span></div></header>
          <div className="w-full overflow-hidden">
            <table className="w-full table-fixed border-collapse text-[10px] xl:text-xs">
              <colgroup>
                <col className="w-12 xl:w-14"/>
                <col className="w-52 lg:w-64 xl:w-80 2xl:w-96"/>
                {totalRounds.flatMap(round => [
                  <col key={`${round.round}-col-p`}/>,
                  <col key={`${round.round}-col-q`}/>,
                  <col key={`${round.round}-col-s`}/>,
                  <col key={`${round.round}-col-f`}/>,
                ])}
                <col className="w-20 xl:w-24"/>
                <col className="w-20 xl:w-28"/>
              </colgroup>
              <thead>
                <tr className="bg-black/45 uppercase tracking-wider text-gray-500">
                  <th rowSpan={2} className="whitespace-nowrap border border-racing-border px-1 py-3 text-center">Pos.</th>
                  <th rowSpan={2} className="border border-racing-border px-3 py-3 text-left">Piloto</th>
                  {totalRounds.map(round => <th key={round.round} colSpan={4} title={`Fecha ${round.round} · ${round.location}`} className="border border-racing-border px-1 py-2 text-center font-racing text-[10px] leading-tight text-gray-300 xl:text-xs"><span>Fecha {round.round}<span className="block truncate text-[9px] text-gray-500">{round.location}</span></span></th>)}
                  <th rowSpan={2} className="border border-cyan-400/30 bg-cyan-400/10 px-1 py-3 text-center text-cyan-300">Total</th>
                  <th rowSpan={2} className="border border-racing-border px-1 py-3 text-center">Diferencia</th>
                </tr>
                <tr className="bg-black/30 text-[10px] uppercase text-gray-500">
                  {totalRounds.flatMap(round => [
                    <th key={`${round.round}-p`} className="border border-racing-border px-0.5 py-2" title="Presentismo">P</th>,
                    <th key={`${round.round}-q`} className="border border-racing-border px-0.5 py-2" title="Clasificación">Q</th>,
                    <th key={`${round.round}-s`} className="border border-racing-border px-0.5 py-2" title="Sprint">S</th>,
                    <th key={`${round.round}-f`} className="border border-racing-border px-0.5 py-2" title="Final">F</th>,
                  ])}
                </tr>
              </thead>
              <tbody>{standings.map(standing => {
            const difference = standing.excluido ? 0 : Math.max(0, championshipLeaderPoints - standing.puntos);
            const selected = String(selectedPilotId) === String(standing.idpiloto);
            const pendingWarnings = pendingWarningsByDriver.get(String(standing.idpiloto)) || [];
            const activePendingWarnings = pendingWarnings.filter(sanction => !isFulfilledWarning(sanction.cumplida));
            const warningTotal = warningTotalsByDriver.get(String(standing.idpiloto)) || 0;
            const ballastTotal = ballastTotalsByDriver.get(String(standing.idpiloto)) || 0;
            const positionChange = standing.excluido ? 0 : positionChanges.get(String(standing.idpiloto)) || 0;
            return <tr key={standing.idpiloto} className={standing.excluido ? 'bg-black text-gray-600' : standing.campeon ? 'standing-champion-row' : activePendingWarnings.length ? 'bg-gradient-to-r from-red-500/[0.09] to-transparent' : selected ? 'bg-gradient-to-r from-green-500/20 via-green-500/[0.08] to-transparent' : ''}>
              <td className={`border px-2 py-2 text-center font-racing font-bold ${standing.excluido ? 'border-racing-border bg-black text-gray-700' : standing.campeon ? 'standing-champion-cell border-yellow-400/40 text-yellow-300' : standing.posicion === 1 ? 'border-racing-border bg-yellow-400/10 text-yellow-300' : standing.posicion === 2 ? 'border-racing-border bg-slate-300/10 text-slate-200' : standing.posicion === 3 ? 'border-racing-border bg-orange-700/10 text-orange-400' : 'border-racing-border text-gray-400'}`}>{standing.excluido ? <span className="text-xl">—</span> : <span className="flex flex-col items-center justify-center gap-1">
                {standing.campeon ? <TrophyIcon className="standing-champion-trophy h-6 w-6" strokeWidth={1.8} aria-hidden="true" /> : null}
                <span className={standing.campeon ? 'text-base leading-none' : 'text-xl leading-none'}>{standing.posicion}°</span>
                {positionChange ? <span className={`inline-flex items-center gap-0.5 rounded-sm px-1.5 py-0.5 font-racing text-[11px] leading-none ${positionChange > 0 ? 'bg-emerald-400/10 text-emerald-400' : 'bg-red-500/10 text-red-400'}`} title={`${positionChange > 0 ? 'Subió' : 'Bajó'} ${Math.abs(positionChange)} ${Math.abs(positionChange) === 1 ? 'puesto' : 'puestos'} con la última fecha`}>{positionChange > 0 ? <ArrowUpIcon className="h-3 w-3" strokeWidth={3} aria-hidden="true" /> : <ArrowDownIcon className="h-3 w-3" strokeWidth={3} aria-hidden="true" />}{Math.abs(positionChange)}</span> : null}
              </span>}</td>
              <td className="border border-racing-border p-0"><button type="button" onClick={() => togglePilot(standing.idpiloto)} aria-pressed={selected} className="flex w-full min-w-0 items-start gap-2 px-2 py-2 text-left xl:gap-3 xl:px-3">{standing.auto_logo ? <img src={standing.auto_logo} alt={`Logo de ${standing.marca || 'la marca'}`} className="mt-0.5 h-8 w-10 shrink-0 object-contain xl:h-9 xl:w-12"/> : <span className="h-8 w-10 shrink-0 xl:h-9 xl:w-12"/>}<div className="min-w-0 flex-1"><span className="flex min-w-0 flex-wrap items-center gap-1 xl:gap-2"><strong className={standing.excluido ? 'min-w-0 text-gray-500' : standing.campeon ? 'min-w-0 text-yellow-100' : 'min-w-0 text-white'}>{standing.piloto}</strong>{standing.campeon ? <span className="standing-champion-badge inline-flex shrink-0 items-center gap-1 px-2.5 py-0.5 text-[8px] font-bold uppercase tracking-[0.18em] text-black"><TrophyIcon className="h-3 w-3" strokeWidth={2.4} aria-hidden="true" />Campeón</span> : null}</span>{!standing.excluido && (warningTotal || ballastTotal) ? <span className="mt-1 flex flex-wrap items-center gap-1.5">{warningTotal ? <span className="shrink-0 border border-amber-300/30 bg-amber-300/10 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-300">{warningTotal} AP</span> : null}{ballastTotal ? <span className="shrink-0 border border-cyan-300/35 bg-cyan-300/10 px-1.5 py-0.5 text-[9px] font-bold uppercase text-cyan-300">{formatBallast(ballastTotal)}</span> : null}</span> : null}<span className="mt-1 block text-[10px] uppercase tracking-wide text-gray-500 xl:text-[11px]">{standing.modelo || '—'}</span>{!standing.excluido && activePendingWarnings.map(sanction => <span key={sanction.cantidad} className="mt-1.5 block whitespace-normal break-words text-[9px] font-bold uppercase leading-snug text-red-400 xl:text-[10px]">Sanción pendiente ({sanction.cantidad} AP): <span className="font-normal normal-case text-red-300">{sanction.sancion}</span></span>)}</div></button></td>
              {standing.excluido ? <td colSpan={(totalRounds.length * 4) + 2} className="border border-racing-border bg-black px-4 py-2 text-center"><strong className="font-racing text-sm font-bold uppercase tracking-[0.24em] text-gray-300">Excluido</strong></td> : <>{totalRounds.flatMap(round => {
                const detail = standing.detallePorFecha[String(round.round)];
                if (!detail || detail.points === 0) return [<td key={`${standing.idpiloto}-${round.round}-absent`} colSpan={4} className="border border-red-500/20 bg-red-500/[0.06] px-3 py-2 text-center font-racing text-[10px] font-bold tracking-[0.18em] text-red-500">AUSENTE</td>];
                const pointCell = value => Number(value) ? formatPoints(value) : '';
                return [
                  <td key={`${standing.idpiloto}-${round.round}-p`} className="border border-racing-border px-0.5 py-2 text-center font-racing text-xs text-white xl:text-sm">{pointCell(detail.presentismo)}</td>,
                  <td key={`${standing.idpiloto}-${round.round}-q`} className="border border-racing-border px-0.5 py-2 text-center font-racing text-xs text-white xl:text-sm">{pointCell(detail.qualy)}</td>,
                  <td key={`${standing.idpiloto}-${round.round}-s`} className="border border-racing-border px-0.5 py-2 text-center font-racing text-xs text-white xl:text-sm">{pointCell(detail.sprint)}</td>,
                  <td key={`${standing.idpiloto}-${round.round}-f`} className="border border-racing-border px-0.5 py-2 text-center font-racing text-xs text-white xl:text-sm">{pointCell(detail.final)}</td>,
                ];
              })}
              <td className={standing.campeon ? 'border border-yellow-400/40 bg-yellow-400/[0.12] px-1 py-2 text-center' : 'border border-cyan-400/30 bg-cyan-400/[0.08] px-1 py-2 text-center'}><strong className={`font-racing text-base font-bold xl:text-xl ${standing.campeon ? 'text-yellow-300' : 'text-cyan-300'}`}>{formatPoints(standing.puntos)}</strong><span className="ml-0.5 text-[8px] uppercase text-gray-500 xl:text-[9px]">pts</span></td>
              <td className="border border-racing-border px-1 py-2 text-center">{difference === 0 ? null : <><strong className="font-racing text-sm font-bold text-racing-red xl:text-lg">{formatPoints(difference)}</strong><span className="ml-0.5 text-[8px] uppercase text-gray-500 xl:text-[9px]">pts</span></>}</td></>}
            </tr>;
          })}</tbody>
            </table>
          </div>
        </section>

        <section className="overflow-hidden rounded-lg border border-racing-border border-t-2 border-t-orange-400/50 bg-racing-card">
          <header className="flex flex-wrap items-center justify-between gap-4 border-b border-racing-border bg-racing-gray px-5 py-5 sm:px-6">
            <div><p className="text-[10px] font-bold uppercase tracking-[0.22em] text-orange-300">Control de peso</p><h2 className="mt-1 font-racing text-2xl font-bold uppercase text-white">Tabla de lastres</h2></div>
            <div className="flex flex-wrap items-center justify-end gap-4"><button type="button" onClick={() => setShowBallastTable(current => !current)} className="inline-flex items-center gap-2 border border-orange-400/30 bg-orange-400/10 px-4 py-2 text-xs font-bold uppercase tracking-wide text-orange-200 transition hover:border-orange-300 hover:bg-orange-400/20" aria-expanded={showBallastTable}>{showBallastTable ? <><ChevronUpIcon className="h-4 w-4"/>Ocultar tabla</> : <><ChevronDownIcon className="h-4 w-4"/>Mostrar tabla</>}</button></div>
          </header>
          {showBallastTable ? <div className="overflow-x-auto">
            <table className="w-max min-w-full border-collapse text-xs">
              <thead>
                <tr className="bg-black/35 text-[10px] uppercase tracking-wider text-gray-500">
                  <th rowSpan={2} className="min-w-52 border border-racing-border px-3 py-3 text-left">Piloto</th>
                  <th rowSpan={2} className="w-20 min-w-20 max-w-20 border border-orange-400/30 bg-orange-400/10 px-1 py-3 text-center text-[9px] leading-tight text-orange-200">Total de lastre</th>
                  <th rowSpan={2} className="w-16 min-w-16 border border-racing-border px-2 py-3 text-center text-[9px] font-normal text-gray-600">Debut</th>
                  {ballastRounds.map(round => <th key={`ballast-${round.round}`} colSpan={ballastColumns.length} className="border border-racing-border px-3 py-3 text-center text-gray-300">Fecha {round.round}</th>)}
                </tr>
                <tr className="bg-black/25 text-[9px] uppercase tracking-wider text-gray-500">
                  {ballastRounds.flatMap(round => ballastColumns.map(column => <th key={`${round.round}-${column.key}`} title={column.title} className={`min-w-14 border px-2 py-2 ${column.sanction ? 'border-red-500/30 bg-red-500/[0.06] text-red-400' : 'border-racing-border'}`}>{column.label}</th>))}
                </tr>
              </thead>
              <tbody>
                {ballastStandings.map((standing, index) => <tr key={`ballast-${standing.idpiloto}`} className={index % 2 ? 'bg-black/10' : ''}>
                  <td className="border border-racing-border px-3 py-3"><div className="flex min-w-0 items-center gap-2">{standing.auto_logo ? <img src={standing.auto_logo} alt="" className="h-8 w-10 shrink-0 object-contain"/> : null}<div className="min-w-0"><strong className="block truncate text-white">{standing.piloto}</strong><span className="block truncate text-[10px] uppercase text-gray-500">{standing.modelo || '—'}</span></div></div></td>
                  <td className={`w-20 min-w-20 max-w-20 whitespace-nowrap border border-orange-400/30 bg-orange-400/[0.09] px-1 py-3 text-center font-racing text-lg font-bold ${ballastColor(standing.ballastTotal)}`}>{formatBallast(standing.ballastTotal)}</td>
                  <td className={`w-16 min-w-16 border border-racing-border px-2 py-3 text-center font-racing text-xs ${parseBallast(standing.debutBallast) ? 'text-gray-400' : 'text-gray-700'}`}>{formatBallast(standing.debutBallast)}</td>
                  {ballastRounds.flatMap(round => {
                    const detail = standing.ballastByRound[String(round.round)];
                    return ballastColumns.map(column => {
                      const value = detail?.[column.key];
                      const color = column.sanction
                        ? (parseBallast(value) !== 0 ? 'border-red-500/25 bg-red-500/[0.05] text-red-400' : 'border-racing-border text-gray-600')
                        : `border-racing-border ${roundBallastColor(value)}`;
                      // Si la descarga se recortó para no quedar en negativo, se muestra lo que daba la posición.
                      const nominal = column.nominal ? detail?.[column.nominal] : value;
                      const capped = parseBallast(nominal) !== parseBallast(value);
                      return <td key={`${standing.idpiloto}-${round.round}-${column.key}`} title={capped ? `Por posición: ${formatBallast(nominal)}. Llegó con ${formatBallast(detail?.before)}, así que descargó ${formatBallast(value)}.` : undefined} className={`border px-2 py-3 text-center font-racing text-sm ${color}`}>{formatBallast(value)}{capped ? <span className="block text-[9px] text-gray-500 line-through">{formatBallast(nominal)}</span> : null}</td>;
                    });
                  })}
                </tr>)}
              </tbody>
            </table>
          </div> : null}
        </section>
      </div>}
      {activeAppealVideo ? createPortal(<>{activeAppealVideo.placement === 'sheet' ? <div className="fixed inset-0 z-[79] bg-black/60" onClick={() => setActiveAppealVideo(null)} aria-hidden="true"/> : null}<section role="dialog" aria-modal={activeAppealVideo.placement === 'sheet'} aria-label={`Video de la apelación de ${activeAppealVideo.piloto}`} style={activeAppealVideo.placement === 'sheet' ? undefined : { left: activeAppealVideo.left, top: activeAppealVideo.top, width: activeAppealVideo.width, maxHeight: activeAppealVideo.maxHeight, transform: activeAppealVideo.placement === 'above' ? 'translateY(-100%)' : undefined }} className={`z-[80] flex flex-col overflow-hidden border border-blue-300/35 bg-[#111827] shadow-[0_24px_80px_rgba(0,0,0,0.75)] ${activeAppealVideo.placement === 'sheet' ? 'fixed inset-x-0 bottom-0 max-h-[88dvh] rounded-t-2xl pb-[env(safe-area-inset-bottom)]' : 'absolute rounded-2xl'}`}>
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-blue-300/20 bg-blue-400/[0.08] px-4 py-3">
            <span className="inline-flex min-w-0 items-center gap-2"><img src="/corredor.png" alt="" className="h-6 w-6 shrink-0 object-contain"/><strong className="truncate text-sm text-white">{activeAppealVideo.piloto}</strong></span>
            <span className="ml-auto flex shrink-0 items-center gap-2"><AppealStatusBadge status={activeAppealVideo.estado}/>
            <button type="button" onClick={() => setActiveAppealVideo(null)} aria-label="Cerrar video" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/25 text-xl leading-none text-gray-300 transition hover:border-white/35 hover:text-white">×</button></span>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4"><p className="mb-3 break-words text-xs leading-relaxed text-gray-300 sm:text-sm"><strong className="font-bold text-blue-200">MOTIVO:</strong> <span className="whitespace-pre-wrap uppercase">{activeAppealVideo.motivo}</span></p><video src={activeAppealVideo.video} controls autoPlay muted preload="metadata" onLoadedMetadata={event => { event.currentTarget.muted = true; event.currentTarget.volume = 0; }} onVolumeChange={event => { if (!event.currentTarget.muted || event.currentTarget.volume !== 0) { event.currentTarget.muted = true; event.currentTarget.volume = 0; } }} className="max-h-[45dvh] w-full rounded-lg bg-black sm:max-h-[42vh]" aria-label={`Video sin sonido de la apelación de ${activeAppealVideo.piloto}`}>Tu navegador no puede reproducir este video.</video></div>
        </section></>, document.body) : null}
      {telemetryRole && selectedChampionship?.id && selectedRoundData?.round ? (
        <TelemetryCompare
          key={`${selectedChampionship.id}-${selectedRoundData.round}-${telemetryRole}`}
          championshipId={selectedChampionship.id}
          event={selectedEvent}
          round={selectedRoundData.round}
          initialRole=""
          carFor={telemetryCarFor}
          onClose={() => setTelemetryRole('')}
        />
      ) : null}
    </main>
  );
}
