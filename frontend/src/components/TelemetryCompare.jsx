import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowPathIcon, ChartBarIcon, ComputerDesktopIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { telemetryApi } from '../services/api';
import { compareLaps, formatDelta, formatLapMs, gearLabel } from '../utils/telemetry';

// Colores categóricos validados para fondo oscuro (slot 1 azul, slot 2 naranja).
const COLOR_A = '#3987e5';
const COLOR_B = '#d95926';
const MARGIN = { top: 8, right: 12, bottom: 20, left: 46 };

const useElementWidth = () => {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
};

const niceTicks = (min, max, count = 4) => {
  const span = max - min || 1;
  const rough = span / count;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map(f => f * magnitude).find(candidate => candidate >= rough) || rough;
  const ticks = [];
  for (let value = Math.ceil(min / step) * step; value <= max + step * 1e-6; value += step) ticks.push(Number(value.toFixed(6)));
  return ticks;
};

function TelemetryChart({ title, note, series, distance, height = 130, hoverIndex, onHover, format, stepped = false, deltaFill = false, domain }) {
  const [ref, width] = useElementWidth();
  const points = distance.length;
  const plotWidth = Math.max(10, width - MARGIN.left - MARGIN.right);
  const plotHeight = height - MARGIN.top - MARGIN.bottom;

  const geometry = useMemo(() => {
    let min = Infinity;
    let max = -Infinity;
    series.forEach(item => item.values.forEach(value => {
      if (value < min) min = value;
      if (value > max) max = value;
    }));
    if (domain) [min, max] = domain(min, max);
    if (min === max) { min -= 1; max += 1; }
    const pad = (max - min) * 0.06;
    min -= pad;
    max += pad;
    const xAt = index => MARGIN.left + (index / (points - 1)) * plotWidth;
    const yAt = value => MARGIN.top + (1 - (value - min) / (max - min)) * plotHeight;
    const path = values => values.map((value, index) => {
      const x = xAt(index).toFixed(1);
      const y = yAt(value).toFixed(1);
      if (index === 0) return `M${x},${y}`;
      return stepped ? `H${x}V${y}` : `L${x},${y}`;
    }).join('');
    return { min, max, xAt, yAt, paths: series.map(item => path(item.values)), yTicks: niceTicks(min, max) };
  }, [series, points, plotWidth, plotHeight, stepped, domain]);

  const xTicks = useMemo(() => {
    const total = distance[points - 1] || 0;
    return niceTicks(0, total, Math.max(3, Math.floor(plotWidth / 110)))
      .filter(meters => meters <= total)
      .map(meters => {
        let index = distance.findIndex(value => value >= meters);
        if (index < 0) index = points - 1;
        return { meters, index };
      });
  }, [distance, points, plotWidth]);

  const handlePointer = event => {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - rect.left - MARGIN.left) / plotWidth;
    onHover(Math.max(0, Math.min(points - 1, Math.round(ratio * (points - 1)))));
  };

  const zeroY = geometry.min < 0 && geometry.max > 0 ? geometry.yAt(0) : null;
  const clipId = `clip-${title.replace(/\W+/g, '')}`;

  return (
    <div className="border-t border-white/10 pt-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-1">
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-gray-400">{title}{note ? <span className="ml-2 normal-case tracking-normal text-gray-600">{note}</span> : null}</p>
        <div className="flex flex-wrap items-center gap-x-4 text-xs tabular-nums text-gray-200">
          {hoverIndex !== null && series.map(item => (
            <span key={item.name} className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} aria-hidden="true" />
              <span className="text-gray-500">{item.name}</span>
              <strong className="font-semibold text-white">{format(item.values[hoverIndex])}</strong>
            </span>
          ))}
        </div>
      </div>
      <div ref={ref} className="w-full">
        {width > 0 && (
          <svg
            width={width}
            height={height}
            className="block touch-none select-none"
            onPointerMove={handlePointer}
            onPointerDown={handlePointer}
            onPointerLeave={() => onHover(null)}
            role="img"
            aria-label={title}
          >
            {geometry.yTicks.map(tick => (
              <g key={tick}>
                <line x1={MARGIN.left} x2={MARGIN.left + plotWidth} y1={geometry.yAt(tick)} y2={geometry.yAt(tick)} stroke="rgba(255,255,255,0.06)" />
                <text x={MARGIN.left - 6} y={geometry.yAt(tick) + 3} textAnchor="end" fontSize="10" fill="#8a8a8a">{format(tick, true)}</text>
              </g>
            ))}
            {xTicks.map(tick => (
              <text key={tick.meters} x={geometry.xAt(tick.index)} y={height - 5} textAnchor="middle" fontSize="10" fill="#6f6f6f">{tick.meters} m</text>
            ))}
            {zeroY !== null && <line x1={MARGIN.left} x2={MARGIN.left + plotWidth} y1={zeroY} y2={zeroY} stroke="rgba(255,255,255,0.35)" />}
            {deltaFill && zeroY !== null && (
              <>
                <defs>
                  <clipPath id={`${clipId}-up`}><rect x={MARGIN.left} y={MARGIN.top} width={plotWidth} height={zeroY - MARGIN.top} /></clipPath>
                  <clipPath id={`${clipId}-down`}><rect x={MARGIN.left} y={zeroY} width={plotWidth} height={MARGIN.top + plotHeight - zeroY} /></clipPath>
                </defs>
                <path d={`${geometry.paths[0]}L${geometry.xAt(points - 1)},${zeroY}L${geometry.xAt(0)},${zeroY}Z`} fill={COLOR_A} fillOpacity="0.22" clipPath={`url(#${clipId}-up)`} />
                <path d={`${geometry.paths[0]}L${geometry.xAt(points - 1)},${zeroY}L${geometry.xAt(0)},${zeroY}Z`} fill={COLOR_B} fillOpacity="0.22" clipPath={`url(#${clipId}-down)`} />
              </>
            )}
            {geometry.paths.map((path, index) => (
              <path key={series[index].name} d={path} fill="none" stroke={series[index].color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            ))}
            {hoverIndex !== null && (
              <g pointerEvents="none">
                <line x1={geometry.xAt(hoverIndex)} x2={geometry.xAt(hoverIndex)} y1={MARGIN.top} y2={MARGIN.top + plotHeight} stroke="rgba(255,255,255,0.55)" />
                {series.map(item => (
                  <circle key={item.name} cx={geometry.xAt(hoverIndex)} cy={geometry.yAt(item.values[hoverIndex])} r="4" fill={item.color} stroke="#111" strokeWidth="2" />
                ))}
              </g>
            )}
          </svg>
        )}
      </div>
    </div>
  );
}

function TrackMap({ analysis, hoverIndex, onHover }) {
  const [ref, width] = useElementWidth();
  const { a, b, miniSectors } = analysis;

  const geometry = useMemo(() => {
    const xs = a.x;
    const zs = a.z;
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minZ = Math.min(...zs);
    const maxZ = Math.max(...zs);
    const size = Math.max(10, width);
    const height = Math.min(420, Math.max(220, size * ((maxZ - minZ) / Math.max(1, maxX - minX))));
    const scale = Math.min((size - 24) / Math.max(1, maxX - minX), (height - 24) / Math.max(1, maxZ - minZ));
    const offsetX = (size - (maxX - minX) * scale) / 2;
    const offsetY = (height - (maxZ - minZ) * scale) / 2;
    const project = (x, z) => [offsetX + (x - minX) * scale, offsetY + (z - minZ) * scale];
    const segments = miniSectors.map(sector => {
      const coords = [];
      for (let i = sector.start; i <= sector.end; i += 1) coords.push(project(xs[i], zs[i]).map(value => value.toFixed(1)).join(','));
      return { ...sector, d: `M${coords.join('L')}` };
    });
    return { height, project, segments };
  }, [a, miniSectors, width]);

  const handlePointer = event => {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    let best = 0;
    let bestDistance = Infinity;
    for (let i = 0; i < a.x.length; i += 4) {
      const [x, y] = geometry.project(a.x[i], a.z[i]);
      const distance = (x - px) ** 2 + (y - py) ** 2;
      if (distance < bestDistance) { bestDistance = distance; best = i; }
    }
    onHover(bestDistance < 900 ? best : null);
  };

  const hoverA = hoverIndex !== null ? geometry.project(a.x[hoverIndex], a.z[hoverIndex]) : null;
  const hoverB = hoverIndex !== null ? geometry.project(b.x[hoverIndex], b.z[hoverIndex]) : null;
  const start = geometry.project(a.x[0], a.z[0]);

  return (
    <div ref={ref} className="w-full">
      {width > 0 && (
        <svg width={width} height={geometry.height} className="block touch-none" onPointerMove={handlePointer} onPointerLeave={() => onHover(null)} role="img" aria-label="Mapa del circuito coloreado según quién es más rápido en cada tramo">
          {geometry.segments.map(segment => (
            <path key={segment.index} d={segment.d} fill="none" strokeWidth="6" strokeLinecap="round" stroke={Math.abs(segment.gain) < 0.005 ? '#6f6f6f' : segment.gain > 0 ? COLOR_A : COLOR_B}>
              <title>{`Tramo ${segment.index + 1} (${Math.round(segment.fromMeters)}–${Math.round(segment.toMeters)} m): ${Math.abs(segment.gain) < 0.005 ? 'parejos' : `${segment.gain > 0 ? 'A' : 'B'} gana ${Math.abs(segment.gain).toFixed(3)} s`}`}</title>
            </path>
          ))}
          <rect x={start[0] - 5} y={start[1] - 5} width="10" height="10" fill="#fff" stroke="#111" strokeWidth="2" />
          {hoverA && <circle cx={hoverA[0]} cy={hoverA[1]} r="6" fill={COLOR_A} stroke="#111" strokeWidth="2" />}
          {hoverB && <circle cx={hoverB[0]} cy={hoverB[1]} r="6" fill={COLOR_B} stroke="#111" strokeWidth="2" />}
        </svg>
      )}
    </div>
  );
}

// Las fechas llegan de MySQL como "AAAA-MM-DD HH:MM:SS" (hora de Argentina).
const formatSessionDate = value => {
  const match = String(value || '').match(/^\d{4}-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  return match ? `${match[2]}/${match[1]} ${match[3]}:${match[4]}` : '';
};

const driverOptionsFromLaps = laps => {
  const drivers = new Map();
  laps.forEach(lap => {
    const key = `${lap.driverGuid}|${lap.carModel}`;
    if (!drivers.has(key)) drivers.set(key, { key, guid: lap.driverGuid, name: lap.driverName, carModel: lap.carModel, laps: [] });
    drivers.get(key).laps.push(lap);
  });
  return [...drivers.values()]
    .map(driver => {
      const sorted = [...driver.laps].sort((x, y) => x.lapTimeMs - y.lapTimeMs);
      const best = sorted.find(lap => lap.valid) || sorted[0];
      return { ...driver, laps: sorted, best };
    })
    .sort((x, y) => x.best.lapTimeMs - y.best.lapTimeMs);
};

function LapPicker({ label, color, drivers, lapId, onChange }) {
  const current = drivers.find(driver => driver.laps.some(lap => lap.id === lapId));
  return (
    <div className="min-w-0 flex-1 border border-white/10 bg-black/40 p-3">
      <p className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400">
        <span className="h-3 w-3 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" /> {label}
      </p>
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_170px]">
        <select
          value={current?.key || ''}
          onChange={event => {
            const driver = drivers.find(item => item.key === event.target.value);
            if (driver) onChange(driver.best.id);
          }}
          className="input-field min-w-0 py-2 text-sm"
          aria-label={`Piloto ${label}`}
        >
          {drivers.map((driver, index) => (
            <option key={driver.key} value={driver.key}>{index + 1}. {driver.name} · {formatLapMs(driver.best.lapTimeMs)}</option>
          ))}
        </select>
        <select value={lapId || ''} onChange={event => onChange(Number(event.target.value))} className="input-field py-2 text-sm tabular-nums" aria-label={`Vuelta ${label}`}>
          {(current?.laps || []).map(lap => (
            <option key={lap.id} value={lap.id}>V{lap.lapNumber} · {formatLapMs(lap.lapTimeMs)}{lap.valid ? '' : ' · cortes'}</option>
          ))}
        </select>
      </div>
      {current ? <p className="mt-2 truncate text-xs text-gray-500">{current.carModel}</p> : null}
    </div>
  );
}

// Mismo corte que la planilla de Tiempos en vivo (md), más los celulares en horizontal.
const PHONE_QUERY = '(max-width: 767px), (pointer: coarse) and (max-height: 500px)';

const useIsPhone = () => {
  const [isPhone, setIsPhone] = useState(() => window.matchMedia(PHONE_QUERY).matches);
  useEffect(() => {
    const query = window.matchMedia(PHONE_QUERY);
    const onChange = event => setIsPhone(event.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  return isPhone;
};

function DesktopOnlyNotice({ onClose }) {
  useEffect(() => {
    const onKey = event => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[200] flex overflow-y-auto bg-black/85 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="telemetry-desktop-only" onClick={onClose}>
      <div className="m-auto w-full max-w-sm border border-racing-border bg-racing-card px-5 py-6 text-center shadow-racing" onClick={event => event.stopPropagation()}>
        <ComputerDesktopIcon className="mx-auto h-12 w-12 text-sky-300" />
        <h2 id="telemetry-desktop-only" className="mt-3 font-racing text-2xl font-bold uppercase text-white">Telemetría solo en PC</h2>
        <p className="mt-2 text-sm text-gray-300">La telemetría únicamente se puede ver desde una PC de escritorio. Entrá a Tiempos en vivo desde tu computadora para comparar vueltas.</p>
        <button type="button" onClick={onClose} autoFocus className="btn-secondary mt-5 w-full justify-center px-4 py-3">Cerrar</button>
      </div>
    </div>
  );
}

// En celulares no se monta el comparador, así que tampoco se descargan las vueltas.
export default function TelemetryCompare(props) {
  const isPhone = useIsPhone();
  return isPhone ? <DesktopOnlyNotice onClose={props.onClose} /> : <TelemetryComparator {...props} />;
}

function TelemetryComparator({ championshipId, initialGuid = '', onClose }) {
  const [listing, setListing] = useState(null);
  const [session, setSession] = useState('');
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState('');
  const [lapAId, setLapAId] = useState(null);
  const [lapBId, setLapBId] = useState(null);
  const [lapDetails, setLapDetails] = useState({});
  const [detailError, setDetailError] = useState('');
  const [hoverIndex, setHoverIndex] = useState(null);
  const cache = useRef(new Map());

  const loadList = useCallback(async () => {
    setLoadingList(true);
    setListError('');
    try {
      const response = await telemetryApi.getLaps(championshipId, session);
      setListing(response.data);
    } catch (error) {
      setListError(error.response?.data?.error || 'No se pudo cargar la telemetría');
    } finally {
      setLoadingList(false);
    }
  }, [championshipId, session]);

  useEffect(() => { loadList(); }, [loadList]);

  useEffect(() => {
    const onKey = event => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  const drivers = useMemo(() => driverOptionsFromLaps(listing?.laps || []), [listing]);

  // Selección inicial: A = piloto elegido en la tabla, B = el más rápido que no sea A.
  useEffect(() => {
    if (!drivers.length) return;
    const allIds = new Set(drivers.flatMap(driver => driver.laps.map(lap => lap.id)));
    if (lapAId && allIds.has(lapAId) && lapBId && allIds.has(lapBId)) return;
    const mine = drivers.find(driver => driver.guid === initialGuid) || drivers[Math.min(1, drivers.length - 1)];
    const rival = drivers.find(driver => driver.key !== mine.key) || mine;
    const rivalLap = rival === mine ? (mine.laps[1] || mine.laps[0]) : rival.best;
    setLapAId(mine.best.id);
    setLapBId(rivalLap.id);
  }, [drivers, initialGuid, lapAId, lapBId]);

  useEffect(() => {
    let cancelled = false;
    [lapAId, lapBId].filter(Boolean).forEach(async id => {
      if (cache.current.has(id)) {
        setLapDetails(previous => (previous[id] ? previous : { ...previous, [id]: cache.current.get(id) }));
        return;
      }
      try {
        const response = await telemetryApi.getLap(id);
        cache.current.set(id, response.data);
        if (!cancelled) setLapDetails(previous => ({ ...previous, [id]: response.data }));
      } catch (error) {
        if (!cancelled) setDetailError(error.response?.data?.error || 'No se pudo cargar la vuelta');
      }
    });
    return () => { cancelled = true; };
  }, [lapAId, lapBId]);

  const lapA = lapDetails[lapAId];
  const lapB = lapDetails[lapBId];
  const analysis = useMemo(() => (lapA && lapB ? compareLaps(lapA, lapB) : null), [lapA, lapB]);

  const nameA = lapA ? `A · ${lapA.driverName}` : 'A';
  const nameB = lapB ? `B · ${lapB.driverName}` : 'B';

  const charts = useMemo(() => {
    if (!analysis) return [];
    const { a, b, delta } = analysis;
    const symmetric = (min, max) => { const limit = Math.max(Math.abs(min), Math.abs(max), 0.05); return [-limit, limit]; };
    return [
      { title: 'Diferencia de tiempo', note: 'B respecto de A · arriba de 0 gana A, abajo gana B', series: [{ name: 'Δ', color: '#e8e8e8', values: delta }], format: (value, axis) => (axis ? value.toFixed(2) : `${formatDelta(value)} s`), deltaFill: true, domain: symmetric, height: 150 },
      { title: 'Velocidad', note: 'km/h', series: [{ name: nameA, color: COLOR_A, values: a.speed }, { name: nameB, color: COLOR_B, values: b.speed }], format: value => `${Math.round(value)}`, height: 190 },
      { title: 'Marcha', series: [{ name: nameA, color: COLOR_A, values: a.gear }, { name: nameB, color: COLOR_B, values: b.gear }], format: gearLabel, stepped: true, height: 110 },
      { title: 'RPM', series: [{ name: nameA, color: COLOR_A, values: a.rpm }, { name: nameB, color: COLOR_B, values: b.rpm }], format: (value, axis) => (axis ? `${Math.round(value / 100) / 10}k` : `${Math.round(value)}`), height: 120 },
      { title: 'Aceleración / frenado', note: 'G longitudinal, calculada desde la velocidad', series: [{ name: nameA, color: COLOR_A, values: a.longG }, { name: nameB, color: COLOR_B, values: b.longG }], format: value => value.toFixed(2), height: 130 },
      { title: 'Aceleración lateral', note: 'G en curva, calculada desde la trayectoria', series: [{ name: nameA, color: COLOR_A, values: a.latG }, { name: nameB, color: COLOR_B, values: b.latG }], format: value => value.toFixed(2), height: 130 },
    ];
  }, [analysis, nameA, nameB]);

  const keyMoments = useMemo(() => {
    if (!analysis) return [];
    return [...analysis.miniSectors]
      .filter(sector => Math.abs(sector.gain) >= 0.01)
      .sort((x, y) => Math.abs(y.gain) - Math.abs(x.gain))
      .slice(0, 5);
  }, [analysis]);

  const sessions = listing?.sessions || [];
  const hoverDistance = analysis && hoverIndex !== null ? Math.round(analysis.a.distance[hoverIndex]) : null;

  return (
    <div className="fixed inset-0 z-[200] overflow-y-auto bg-black/85 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Comparador de telemetría">
      <div className="mx-auto my-4 w-full max-w-[1500px] border border-racing-border bg-racing-card px-3 py-4 shadow-racing sm:my-8 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.24em] text-racing-red"><ChartBarIcon className="h-4 w-4" /> Telemetría</p>
            <h2 className="mt-1 font-racing text-2xl font-bold uppercase text-white sm:text-3xl">Comparar vueltas</h2>
            {listing?.track ? <p className="text-sm text-gray-500">{[listing.track, listing.trackConfig].filter(Boolean).join(' · ')}</p> : null}
          </div>
          <div className="flex items-center gap-2">
            {sessions.length > 0 && (
              <select value={listing?.selectedSession || ''} onChange={event => { setSession(event.target.value); setLapAId(null); setLapBId(null); }} className="input-field max-w-[260px] py-2 text-sm" aria-label="Sesión">
                {sessions.map(item => (
                  <option key={item.key} value={item.key}>{[item.name || 'Sesión', formatSessionDate(item.startedAt || item.lastLapAt), `${item.laps} vtas`].filter(Boolean).join(' · ')}</option>
                ))}
                {sessions.length > 1 && <option value="all">Todas las sesiones en este circuito</option>}
              </select>
            )}
            <button type="button" onClick={loadList} className="btn-secondary px-3 py-2" title="Actualizar vueltas" aria-label="Actualizar vueltas"><ArrowPathIcon className={`h-4 w-4 ${loadingList ? 'animate-spin' : ''}`} /></button>
            <button type="button" onClick={onClose} className="btn-secondary px-3 py-2" title="Cerrar" aria-label="Cerrar"><XMarkIcon className="h-5 w-5" /></button>
          </div>
        </div>

        {listError && <p className="mt-6 border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">{listError}</p>}

        {!loadingList && !listError && !drivers.length && (
          <div className="py-16 text-center">
            <ChartBarIcon className="mx-auto mb-3 h-10 w-10 text-gray-700" />
            <p className="font-racing text-lg font-bold uppercase text-gray-400">Todavía no hay vueltas con telemetría</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-gray-500">Las vueltas aparecen acá apenas los pilotos completan una vuelta en el servidor de esta fecha.</p>
          </div>
        )}

        {drivers.length > 0 && (
          <>
            <div className="mt-5 flex flex-col gap-3 lg:flex-row">
              <LapPicker label="Vuelta A" color={COLOR_A} drivers={drivers} lapId={lapAId} onChange={id => setLapAId(id)} />
              <LapPicker label="Vuelta B" color={COLOR_B} drivers={drivers} lapId={lapBId} onChange={id => setLapBId(id)} />
            </div>

            {detailError && <p className="mt-4 text-sm text-red-300">{detailError}</p>}
            {!analysis && !detailError && <div className="flex h-60 items-center justify-center"><div className="h-9 w-9 animate-spin rounded-full border-2 border-racing-red border-t-transparent" /></div>}

            {analysis && (
              <>
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  {[{ lap: lapA, summary: analysis.summaryA, color: COLOR_A, label: 'A' }, { lap: lapB, summary: analysis.summaryB, color: COLOR_B, label: 'B' }].map(({ lap, summary, color, label }) => (
                    <div key={label} className="border-l-4 bg-black/40 px-4 py-3" style={{ borderColor: color }}>
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="font-racing text-lg font-bold uppercase text-white">{label} · {lap.driverName}</p>
                        <p className="font-racing text-2xl font-bold tabular-nums text-white">{formatLapMs(lap.lapTimeMs)}</p>
                      </div>
                      <dl className="mt-2 grid grid-cols-3 gap-x-4 gap-y-1 text-xs sm:grid-cols-6">
                        <div><dt className="text-gray-500">Vel. máx.</dt><dd className="font-semibold tabular-nums text-gray-100">{Math.round(summary.topSpeed)} km/h</dd></div>
                        <div><dt className="text-gray-500">Promedio</dt><dd className="font-semibold tabular-nums text-gray-100">{Math.round(summary.avgSpeed)} km/h</dd></div>
                        <div><dt className="text-gray-500">G lateral</dt><dd className="font-semibold tabular-nums text-gray-100">{summary.maxLatG.toFixed(2)}</dd></div>
                        <div><dt className="text-gray-500">G frenado</dt><dd className="font-semibold tabular-nums text-gray-100">{summary.maxBrakeG.toFixed(2)}</dd></div>
                        <div><dt className="text-gray-500">Cortes</dt><dd className={`font-semibold tabular-nums ${lap.cuts ? 'text-yellow-300' : 'text-gray-100'}`}>{lap.cuts}</dd></div>
                        <div><dt className="text-gray-500">Contactos</dt><dd className={`font-semibold tabular-nums ${lap.events?.length ? 'text-yellow-300' : 'text-gray-100'}`}>{lap.events?.length || 0}</dd></div>
                      </dl>
                    </div>
                  ))}
                </div>

                <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
                  <div className="min-w-0">
                    <p className="mb-1 h-4 px-1 text-[10px] font-bold uppercase tracking-[0.18em] text-gray-500">{hoverDistance !== null ? `Posición: ${hoverDistance} m` : 'Pasá el cursor por los gráficos para ver los valores'}</p>
                    {charts.map(chart => (
                      <TelemetryChart key={chart.title} {...chart} distance={analysis.a.distance} hoverIndex={hoverIndex} onHover={setHoverIndex} />
                    ))}
                  </div>

                  <aside className="space-y-4">
                    <div className="border border-white/10 bg-black/40 p-3">
                      <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-gray-400">Dónde gana cada uno</p>
                      <TrackMap analysis={analysis} hoverIndex={hoverIndex} onHover={setHoverIndex} />
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-300">
                        <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-5 rounded-full" style={{ backgroundColor: COLOR_A }} /> Más rápido A</span>
                        <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-5 rounded-full" style={{ backgroundColor: COLOR_B }} /> Más rápido B</span>
                        <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-5 rounded-full bg-[#6f6f6f]" /> Parejos</span>
                        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 border-2 border-black bg-white" /> Meta</span>
                      </div>
                    </div>

                    <div className="border border-white/10 bg-black/40 p-3">
                      <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-gray-400">Tramos con más diferencia</p>
                      {keyMoments.length ? (
                        <ol className="space-y-2">
                          {keyMoments.map(sector => {
                            const winner = sector.gain > 0 ? 'A' : 'B';
                            return (
                              <li key={sector.index}>
                                <button type="button" onClick={() => setHoverIndex(Math.round((sector.start + sector.end) / 2))} className="flex w-full items-center justify-between gap-3 border border-white/5 px-3 py-2 text-left text-sm hover:border-white/25">
                                  <span>
                                    <span className="block text-gray-200">{Math.round(sector.fromMeters)}–{Math.round(sector.toMeters)} m</span>
                                    <span className="block text-xs text-gray-500">Vel. mínima A {Math.round(sector.minSpeedA)} · B {Math.round(sector.minSpeedB)} km/h</span>
                                  </span>
                                  <span className="inline-flex shrink-0 items-center gap-1.5 font-semibold tabular-nums text-white">
                                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: winner === 'A' ? COLOR_A : COLOR_B }} />
                                    {winner} gana {Math.abs(sector.gain).toFixed(3)} s
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ol>
                      ) : <p className="text-sm text-gray-500">Las dos vueltas están muy parejas en todos los tramos.</p>}
                    </div>

                    {(lapA.events?.length > 0 || lapB.events?.length > 0) && (
                      <div className="border border-white/10 bg-black/40 p-3">
                        <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-gray-400">Contactos en la vuelta</p>
                        <ul className="space-y-1 text-sm text-gray-300">
                          {[['A', lapA], ['B', lapB]].flatMap(([label, lap]) => (lap.events || []).map((event, index) => (
                            <li key={`${label}-${index}`}>{label} · {(event.t / 1000).toFixed(1)} s · {event.type === 'car' ? `contra ${event.other || 'otro auto'}` : 'contra el entorno'} · {event.speed.toFixed(0)} km/h</li>
                          )))}
                        </ul>
                      </div>
                    )}

                    <p className="text-xs leading-relaxed text-gray-600">Datos enviados por el servidor unas {Math.round(1000 / (lapA.intervalMs || 100))} veces por segundo. Acelerador, freno y volante no se transmiten al servidor; las aceleraciones se calculan a partir de la velocidad y la trayectoria.</p>
                  </aside>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
