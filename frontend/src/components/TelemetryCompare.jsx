import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowPathIcon, ChartBarIcon, ChevronDownIcon, ComputerDesktopIcon, EyeIcon, EyeSlashIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { circuitsApi, telemetryApi } from '../services/api';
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
              <span className="font-bold uppercase text-gray-200">{item.name}</span>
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

// Índices del remuestreo (spline 0..1) donde empieza y termina cada sector.
const sectorRanges = (sectorCuts, points) => {
  const cuts = (sectorCuts || []).filter(value => value > 0 && value < 1);
  if (!cuts.length) return [];
  const edges = [0, ...cuts.map(value => Math.round(value * (points - 1))), points - 1];
  return edges.slice(0, -1).map((start, index) => ({ index, start, end: edges[index + 1] }));
};

const lastName = name => (String(name || '').trim().split(/\s+/).pop() || '').toUpperCase();

const SECTOR_COLORS = ['#22d3ee', '#fcd34d', '#34d399'];
// Bolitas del mapa en colores que no se confunden con el trazado azul y naranja.
const MAP_DOT_A = '#ffffff';
const MAP_DOT_B = '#e879f9';

function TrackMap({ analysis, sectors = [], hoverIndex, onHover, showA = true, showB = true }) {
  const single = !(showA && showB);
  const singleColor = showA ? COLOR_A : COLOR_B;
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
    // Marca perpendicular a la pista en cada corte de sector, con la etiqueta al costado.
    const markers = sectors.slice(1).map(sector => {
      const i = sector.start;
      const [x1, y1] = project(xs[Math.max(0, i - 3)], zs[Math.max(0, i - 3)]);
      const [x2, y2] = project(xs[Math.min(xs.length - 1, i + 3)], zs[Math.min(xs.length - 1, i + 3)]);
      const [cx, cy] = project(xs[i], zs[i]);
      const length = Math.hypot(x2 - x1, y2 - y1) || 1;
      const nx = -(y2 - y1) / length;
      const ny = (x2 - x1) / length;
      // La etiqueta va del lado de afuera, sin salirse del dibujo.
      const lx = Math.min(size - 12, Math.max(12, cx + nx * 22));
      const ly = Math.min(height - 6, Math.max(14, cy + ny * 22 + 4));
      return { index: sector.index, cx, cy, nx, ny, lx, ly };
    });
    const [p0x, p0y] = project(xs[0], zs[0]);
    const [p1x, p1y] = project(xs[Math.min(4, xs.length - 1)], zs[Math.min(4, xs.length - 1)]);
    const finishAngle = (Math.atan2(p1y - p0y, p1x - p0x) * 180) / Math.PI + 90;
    return { height, project, segments, markers, finishAngle };
  }, [a, miniSectors, sectors, width]);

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
            <path key={segment.index} d={segment.d} fill="none" strokeWidth="6" strokeLinecap="round" stroke={single ? singleColor : Math.abs(segment.gain) < 0.005 ? '#6f6f6f' : segment.gain > 0 ? COLOR_A : COLOR_B}>
              {!single && <title>{`Tramo ${segment.index + 1} (${Math.round(segment.fromMeters)}–${Math.round(segment.toMeters)} m): ${Math.abs(segment.gain) < 0.005 ? 'parejos' : `${segment.gain > 0 ? 'A' : 'B'} gana ${Math.abs(segment.gain).toFixed(3)} s`}`}</title>}
            </path>
          ))}
          {geometry.markers.map(marker => (
            <g key={marker.index} pointerEvents="none">
              <line x1={marker.cx - marker.nx * 11} y1={marker.cy - marker.ny * 11} x2={marker.cx + marker.nx * 11} y2={marker.cy + marker.ny * 11} stroke="#111" strokeWidth="5" strokeLinecap="round" />
              <line x1={marker.cx - marker.nx * 10} y1={marker.cy - marker.ny * 10} x2={marker.cx + marker.nx * 10} y2={marker.cy + marker.ny * 10} stroke={SECTOR_COLORS[marker.index] || '#fff'} strokeWidth="2.5" strokeLinecap="round" />
              <text x={marker.lx} y={marker.ly} textAnchor="middle" fontSize="11" fontWeight="700" fill={SECTOR_COLORS[marker.index] || '#fff'} stroke="#111" strokeWidth="3" paintOrder="stroke">S{marker.index + 1}</text>
            </g>
          ))}
          <g pointerEvents="none" aria-label="Meta">
            <g transform={`translate(${start[0]},${start[1]}) rotate(${geometry.finishAngle})`}>
              <rect x="-14" y="-5" width="28" height="10" fill="#fff" stroke="#111" strokeWidth="2" />
              {Array.from({ length: 7 }, (_, col) => [0, 1].map(row => ((col + row) % 2 ? null : (
                <rect key={`${col}-${row}`} x={-14 + col * 4} y={-5 + row * 5} width="4" height="5" fill="#111" />
              ))))}
            </g>
          </g>
          {showA && hoverA && <circle cx={hoverA[0]} cy={hoverA[1]} r="7" fill={MAP_DOT_A} stroke="#111" strokeWidth="2.5" />}
          {showB && hoverB && <circle cx={hoverB[0]} cy={hoverB[1]} r="7" fill={MAP_DOT_B} stroke="#111" strokeWidth="2.5" />}
        </svg>
      )}
    </div>
  );
}

// El grip ronda entre 90% y 100%: escalones más finos arriba, donde está casi siempre.
const gripColor = grip => {
  // Mismo número entero que se muestra (99,9% = 99%).
  const value = Math.floor(Number(grip) * 100 + 1e-9);
  if (!Number.isFinite(value) || value <= 0) return '#6b7280';
  if (value >= 100) return '#34d399';
  if (value >= 99) return '#a3e635';
  if (value >= 98) return '#facc15';
  if (value >= 96) return '#fb923c';
  if (value >= 93) return '#f87171';
  return '#e11d48';
};

function GripTag({ grip, className = '' }) {
  const label = formatGrip(grip);
  return <span className={`shrink-0 text-[10px] font-bold uppercase tabular-nums ${className}`} style={{ color: gripColor(grip) }}>GRIP {label || '—'}</span>;
}

const formatGrip = grip => (Number.isFinite(grip) && grip > 0
  ? `${Math.floor(grip * 100 + 1e-9)}%`
  : '');

// Solo vueltas válidas; cada piloto con sus vueltas de mejor a peor y la marca de su auto.
// En el historial de la fecha (withCuts) entran también las vueltas con cortes, marcadas,
// y la lista de vueltas va en el orden en que se dieron (1, 2, 3...).
const lapOrder = (x, y) => (new Date(x.sessionStartedAt || x.createdAt || 0) - new Date(y.sessionStartedAt || y.createdAt || 0))
  || ((Number(x.lapNumber) || 0) - (Number(y.lapNumber) || 0))
  || (x.id - y.id);

const driverOptionsFromLaps = (laps, carFor, withCuts = false) => {
  const drivers = new Map();
  laps
    .filter(lap => lap.valid || withCuts)
    .forEach(lap => {
      const key = `${lap.driverGuid}|${lap.carModel}`;
      if (!drivers.has(key)) drivers.set(key, { key, guid: lap.driverGuid, name: lap.driverName, carModel: lap.carModel, car: carFor?.(lap.driverGuid, lap.driverName) || null, laps: [] });
      drivers.get(key).laps.push(lap);
    });
  return [...drivers.values()]
    .map(driver => {
      const sorted = [...driver.laps].sort((x, y) => x.lapTimeMs - y.lapTimeMs);
      // La mejor es la mejor vuelta limpia; si solo tiene vueltas con corte, la más rápida de esas.
      const best = sorted.find(lap => lap.valid) || sorted[0];
      if (!withCuts) return { ...driver, laps: sorted, best };
      // `fastest` es la vuelta limpia más rápida del piloto en la tanda: va en morado en la lista.
      return { ...driver, laps: [...driver.laps].sort(lapOrder), best, fastest: sorted.find(lap => lap.valid) || null, numbered: true };
    })
    .sort((x, y) => (Number(!x.best.valid) - Number(!y.best.valid)) || (x.best.lapTimeMs - y.best.lapTimeMs));
};

function Dropdown({ label, value, options, onChange, renderValue, className = '' }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const listRef = useRef(null);
  const current = options.find(option => option.value === value);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = event => { if (!rootRef.current?.contains(event.target)) setOpen(false); };
    const onKey = event => { if (event.key === 'Escape') { event.stopPropagation(); setOpen(false); } };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey, true);
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`relative min-w-0 ${className}`}>
      <button
        type="button"
        onClick={() => setOpen(previous => !previous)}
        className="input-field flex w-full min-w-0 items-center justify-between gap-2 py-2 text-left text-sm"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
      >
        <span className="min-w-0 truncate">{current ? renderValue(current) : '—'}</span>
        <ChevronDownIcon className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul ref={listRef} role="listbox" aria-label={label} className="absolute left-0 right-0 z-30 mt-1 max-h-52 overflow-y-auto border border-white/15 bg-[#121212] py-1 shadow-2xl">
          {options.map(option => (
            <li key={option.value} role="option" aria-selected={option.value === value}>
              <button
                type="button"
                onClick={() => { onChange(option.value); setOpen(false); }}
                className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm tabular-nums transition-colors ${option.value === value ? 'bg-white/10 text-white' : 'text-gray-300 hover:bg-white/5 hover:text-white'}`}
              >
                {option.content}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function CarBrand({ car }) {
  if (!car?.logo && !car?.model) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5" title={car.model || ''}>
      {car.logo ? <img src={car.logo} alt="" className="h-4 w-7 object-contain" /> : null}
      {car.model ? <span className="text-[10px] font-bold uppercase text-gray-400">{car.model}</span> : null}
    </span>
  );
}

// Nombre de cada tanda: prácticas juntas; clasificaciones y carreras en orden dentro de la fecha.
// Rol de cada clasificación/carrera dentro de la fecha (qualy_sprint, sprint, qualy_final, final),
// con los mismos nombres que usa Resultados.
export const telemetrySessionRoles = (sessions, sprintFormat) => {
  const qualifyings = sessions.filter(item => item.type === 2);
  const races = sessions.filter(item => item.type === 3);
  const sprint = sprintFormat || qualifyings.length === 2 || races.length === 2;
  const roles = new Map();
  qualifyings.forEach((item, index) => roles.set(item.key, sprint ? ['qualy_sprint', 'qualy_final'][index] || '' : (index === 0 ? 'qualy_final' : '')));
  races.forEach((item, index) => roles.set(item.key, sprint ? ['sprint', 'final'][index] || '' : (index === 0 ? 'final' : '')));
  return roles;
};

const sessionTabs = (laps, sessions, sprintFormat) => {
  const tabs = [];
  if (laps.some(lap => Number(lap.sessionType) === 1)) tabs.push({ key: 'practice', role: 'practice', label: 'Prácticas' });
  const roles = telemetrySessionRoles(sessions, sprintFormat);
  const qualifyings = sessions.filter(item => item.type === 2);
  const races = sessions.filter(item => item.type === 3);
  // Con dos clasificaciones o dos carreras en la fecha, el formato es Sprint + Final.
  const sprint = sprintFormat || qualifyings.length === 2 || races.length === 2;
  const label = item => {
    if (item.type === 2) {
      const index = qualifyings.indexOf(item);
      if (sprint) return ['Clasificación Sprint', 'Clasificación Final'][index] || `Clasificación ${index + 1}`;
      return qualifyings.length > 1 ? `Clasificación ${index + 1}` : 'Clasificación';
    }
    const index = races.indexOf(item);
    if (sprint) return ['Sprint', 'Final'][index] || `Carrera ${index + 1}`;
    return races.length > 1 ? `Carrera ${index + 1}` : 'Carrera';
  };
  sessions
    .filter(item => item.type === 2 || item.type === 3)
    .forEach(item => tabs.push({ key: item.key, role: roles.get(item.key) || '', label: label(item) }));
  return tabs;
};

function CutTag({ lap, className = '' }) {
  if (lap.valid) return null;
  const cuts = Number(lap.cuts) || 0;
  return <span className={`shrink-0 border border-red-400/50 bg-red-500/15 px-1 text-[9px] font-bold uppercase tracking-wider text-red-300 ${className}`}>{cuts > 1 ? `${cuts} cortes` : 'Corte'}</span>;
}

function LapPicker({ label, color, drivers, lapId, onChange, visible = true, canHide = true, onToggle }) {
  const current = drivers.find(driver => driver.laps.some(lap => lap.id === lapId));
  const driverOptions = drivers.map((driver, index) => ({
    value: driver.key,
    driver,
    content: <><span className="w-6 shrink-0 text-right text-gray-500">{index + 1}.</span><span className="min-w-0 flex-1 truncate">{driver.name}</span><CarBrand car={driver.car} /><span className="w-[68px] shrink-0 text-right">{formatLapMs(driver.best.lapTimeMs)}</span><CutTag lap={driver.best} /></>,
  }));
  // En Resultados: número de vuelta, la más rápida limpia en morado y las que tienen corte en rojo.
  const lapColor = lap => {
    if (!current?.numbered) return '';
    if (!lap.valid) return 'text-red-400';
    return lap.id === current.fastest?.id ? 'font-bold text-purple-400' : '';
  };
  const lapNumber = lap => (current?.numbered && lap.lapNumber ? <span className="w-8 shrink-0 text-gray-500">V{lap.lapNumber}</span> : null);
  const lapOptions = (current?.laps || []).map(lap => ({
    value: lap.id,
    lap,
    content: <>{lapNumber(lap)}<span className={`flex-1 whitespace-nowrap ${lapColor(lap)}`}>{formatLapMs(lap.lapTimeMs)}</span><CutTag lap={lap} /><GripTag grip={lap.grip} /></>,
  }));
  return (
    <div className={`min-w-0 flex-1 border bg-black/40 p-3 transition-colors ${visible ? 'border-white/10' : 'border-dashed border-white/10'}`}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className={`flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.2em] ${visible ? 'text-gray-400' : 'text-gray-600'}`}>
          <span className="h-3 w-3 rounded-full transition-opacity" style={{ backgroundColor: color, opacity: visible ? 1 : 0.3 }} aria-hidden="true" /> {label}
          {!visible && <span className="tracking-normal normal-case text-gray-500">oculta</span>}
        </p>
        <button
          type="button"
          onClick={onToggle}
          disabled={visible && !canHide}
          aria-pressed={visible}
          title={visible ? (canHide ? `Ocultar ${label}` : 'Tiene que quedar al menos una vuelta visible') : `Mostrar ${label}`}
          className={`inline-flex min-h-7 items-center gap-1.5 border px-2 text-[10px] font-bold uppercase tracking-wider transition-[transform,colors] duration-150 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 ${visible ? 'border-white/15 text-gray-300 [@media(hover:hover)]:hover:border-white/40 [@media(hover:hover)]:hover:text-white' : 'border-white/30 bg-white/10 text-white'}`}
        >
          {visible ? <EyeIcon className="h-3.5 w-3.5" /> : <EyeSlashIcon className="h-3.5 w-3.5" />}
          {visible ? 'Ocultar' : 'Mostrar'}
        </button>
      </div>
      <div className={`grid gap-2 transition-opacity ${drivers[0]?.numbered ? 'sm:grid-cols-[minmax(0,1fr)_280px]' : 'sm:grid-cols-[minmax(0,1fr)_230px]'} ${visible ? '' : 'opacity-50'}`}>
        <Dropdown
          label={`Piloto ${label}`}
          value={current?.key || ''}
          options={driverOptions}
          onChange={key => { const driver = drivers.find(item => item.key === key); if (driver) onChange(driver.best.id); }}
          renderValue={option => <span className="flex min-w-0 items-center gap-2"><span className="min-w-0 truncate">{drivers.indexOf(option.driver) + 1}. {option.driver.name}</span><CarBrand car={option.driver.car} /><span className="shrink-0 text-gray-300">· {formatLapMs(option.driver.best.lapTimeMs)}</span></span>}
        />
        <Dropdown
          label={`Vuelta ${label}`}
          value={lapId || ''}
          options={lapOptions}
          onChange={id => onChange(Number(id))}
          renderValue={option => <span className="inline-flex items-center gap-1 tabular-nums">{lapNumber(option.lap)}<span className={lapColor(option.lap)}>{formatLapMs(option.lap.lapTimeMs)}</span> <CutTag lap={option.lap} /> <GripTag grip={option.lap.grip} className="ml-1" /></span>}
        />
      </div>
    </div>
  );
}

// Traza tipo velocidad que se repite exacto cada 1200 px, para que el desplazamiento no tenga cortes.
const tracePath = (phase, amplitude, base) => {
  const points = [];
  for (let x = 0; x <= 2400; x += 12) {
    const k = (x / 1200) * Math.PI * 2;
    const y = base - amplitude * (0.55 * Math.sin(k * 3 + phase) + 0.3 * Math.sin(k * 7 + phase * 2) + 0.15 * Math.sin(k * 13 + phase * 3));
    points.push(`${x === 0 ? 'M' : 'L'}${x},${y.toFixed(1)}`);
  }
  return points.join('');
};
const HEADER_TRACE_A = tracePath(0.4, 34, 78);
const HEADER_TRACE_B = tracePath(1.1, 28, 92);
const HEADER_BARS = Array.from({ length: 18 }, (_, index) => ({ index, height: 18 + ((index * 37) % 46), delay: (index * 0.13) % 1.6 }));

function TelemetryHeader({ event, track, trackConfig, sessionLabel = '' }) {
  const circuit = event?.circuito || track || '';
  const variant = event?.variante ? `Variante ${event.variante}` : trackConfig || '';
  return (
    <div className="relative overflow-hidden px-3 pt-4 sm:px-6">
      <div className="telemetry-header-bg pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.05)_1px,transparent_1px)] bg-[size:40px_40px]" />
        <svg className="telemetry-header-trace absolute left-0 top-2 h-[150px] w-[2400px]" viewBox="0 0 2400 150" preserveAspectRatio="none">
          <path d={HEADER_TRACE_A} fill="none" stroke={COLOR_A} strokeWidth="2" strokeOpacity="0.7" />
          <path d={HEADER_TRACE_B} fill="none" stroke={COLOR_B} strokeWidth="2" strokeOpacity="0.7" />
        </svg>
        <div className="absolute bottom-6 right-6 hidden items-end gap-1.5 md:flex">
          {HEADER_BARS.map(bar => (
            <span key={bar.index} className="telemetry-header-bar w-2 bg-gradient-to-t from-[#d95926]/10 to-[#d95926]/60" style={{ height: bar.height, animationDelay: `${bar.delay}s` }} />
          ))}
        </div>
        <div className="telemetry-header-scan absolute inset-y-0 w-px bg-gradient-to-b from-transparent via-white/60 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-r from-racing-card via-racing-card/70 to-transparent" />
      </div>
      <div className="relative flex items-center gap-4 pb-10 pr-24 pt-1">
        {event?.categoria_logo ? <img src={event.categoria_logo} alt={event.categoria || ''} className="h-14 w-16 shrink-0 object-contain sm:h-16 sm:w-20" /> : null}
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.24em] text-[#d95926]"><ChartBarIcon className="h-4 w-4" /> Telemetría{event?.categoria ? <span className="text-gray-400">· {event.categoria}</span> : null}{sessionLabel ? <span className="border border-cyan-300/60 bg-cyan-400/15 px-2 py-0.5 tracking-[0.18em] text-cyan-200">{sessionLabel}</span> : null}</p>
          <h2 className="mt-1 truncate font-racing text-2xl font-bold uppercase text-white sm:text-3xl">{circuit}</h2>
          {variant ? <p className="text-sm font-semibold uppercase tracking-wider text-gray-400">{variant}</p> : null}
        </div>
      </div>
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

function TelemetryComparator({ championshipId, event = null, round = null, initialRole = '', carFor = null, initialGuid = '', initialName = '', onClose }) {
  const [listing, setListing] = useState(null);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState('');
  const [lapAId, setLapAId] = useState(null);
  const [lapBId, setLapBId] = useState(null);
  const [showA, setShowA] = useState(true);
  const [showB, setShowB] = useState(true);
  const single = !(showA && showB);
  const [lapDetails, setLapDetails] = useState({});
  const [detailError, setDetailError] = useState('');
  const [hoverIndex, setHoverIndex] = useState(null);
  const cache = useRef(new Map());
  const [sectorCuts, setSectorCuts] = useState([]);
  const [tab, setTab] = useState('');

  // Cortes de sector del recorrido cargado para el circuito de la fecha.
  useEffect(() => {
    if (!event?.idcircuito) return undefined;
    let cancelled = false;
    circuitsApi.getLayout(event.idcircuito)
      .then(response => { if (!cancelled) setSectorCuts(response.data?.data?.sectores || []); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [event?.idcircuito]);

  const loadList = useCallback(async () => {
    setLoadingList(true);
    setListError('');
    try {
      const response = await telemetryApi.getLaps(championshipId, { round });
      setListing(response.data);
    } catch (error) {
      setListError(error.response?.data?.error || 'No se pudo cargar la telemetría');
    } finally {
      setLoadingList(false);
    }
  }, [championshipId, round]);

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

  const tabs = useMemo(
    () => sessionTabs(listing?.laps || [], listing?.sessions || [], Number(event?.vueltas_sprint) > 0),
    [listing, event?.vueltas_sprint],
  );
  // Por defecto, la última tanda con vueltas (durante la fecha, la que se está corriendo).
  // Por defecto, la tanda pedida (desde Resultados) o la última con vueltas.
  const activeTab = tabs.some(item => item.key === tab) ? tab
    : (tabs.find(item => initialRole && item.role === initialRole) || tabs[tabs.length - 1])?.key || '';
  const tabLaps = useMemo(() => (listing?.laps || []).filter(lap => (
    activeTab === 'practice' ? Number(lap.sessionType) === 1 : lap.sessionKey === activeTab
  )), [listing, activeTab]);
  const drivers = useMemo(() => driverOptionsFromLaps(tabLaps, carFor, Boolean(round)), [tabLaps, carFor, round]);

  // Selección inicial: A = la mejor vuelta de todas, B = la mejor del piloto elegido en la tabla
  // (si no hay o es el mismo que A, el segundo más rápido).
  useEffect(() => {
    if (!drivers.length) return;
    const allIds = new Set(drivers.flatMap(driver => driver.laps.map(lap => lap.id)));
    if (lapAId && allIds.has(lapAId) && lapBId && allIds.has(lapBId)) return;
    const leader = drivers[0];
    // El piloto tocado en la tabla, por Steam ID o, si no lo tiene, por nombre.
    const wantedName = initialName.trim().toLowerCase();
    const isPicked = driver => (initialGuid && driver.guid === initialGuid)
      || (!initialGuid && wantedName && driver.name.trim().toLowerCase() === wantedName);
    const picked = drivers.find(driver => isPicked(driver) && driver.key !== leader.key);
    const rival = picked || drivers[1];
    setLapAId(leader.best.id);
    setLapBId(rival ? rival.best.id : ([...leader.laps].sort((x, y) => x.lapTimeMs - y.lapTimeMs).find(lap => lap.id !== leader.best.id) || leader.best).id);
  }, [drivers, initialGuid, initialName, lapAId, lapBId]);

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

  const surnameA = lastName(lapA?.driverName) || 'A';
  const surnameB = lastName(lapB?.driverName) || 'B';
  const nameA = surnameA;
  const nameB = surnameB === surnameA ? `${surnameB} (B)` : surnameB;

  const charts = useMemo(() => {
    if (!analysis) return [];
    const { a, b, delta } = analysis;
    const symmetric = (min, max) => { const limit = Math.max(Math.abs(min), Math.abs(max), 0.05); return [-limit, limit]; };
    return [
      { title: 'Diferencia de tiempo', note: `${surnameB} respecto de ${surnameA} · arriba de 0 gana ${surnameA}, abajo gana ${surnameB}`, series: [{ name: 'Δ', color: '#e8e8e8', values: delta }], format: (value, axis) => (axis ? value.toFixed(2) : `${formatDelta(value)} s`), deltaFill: true, domain: symmetric, height: 150 },
      { title: 'Velocidad', note: 'km/h', series: [{ name: nameA, color: COLOR_A, values: a.speed }, { name: nameB, color: COLOR_B, values: b.speed }], format: value => `${Math.round(value)}`, height: 190 },
      { title: 'Marcha', series: [{ name: nameA, color: COLOR_A, values: a.gear }, { name: nameB, color: COLOR_B, values: b.gear }], format: gearLabel, stepped: true, height: 110 },
      { title: 'RPM', series: [{ name: nameA, color: COLOR_A, values: a.rpm }, { name: nameB, color: COLOR_B, values: b.rpm }], format: (value, axis) => (axis ? `${Math.round(value / 100) / 10}k` : `${Math.round(value)}`), height: 120 },
      { title: 'Aceleración / frenado', note: 'G longitudinal, calculada desde la velocidad', series: [{ name: nameA, color: COLOR_A, values: a.longG }, { name: nameB, color: COLOR_B, values: b.longG }], format: value => value.toFixed(2), height: 130 },
    ]
      .filter(chart => !(single && chart.deltaFill))
      .map(chart => (chart.deltaFill ? chart : { ...chart, series: chart.series.filter(item => (item.color === COLOR_A ? showA : showB)) }));
  }, [analysis, nameA, nameB, surnameA, surnameB, single, showA, showB]);

  const keyMoments = useMemo(() => {
    if (!analysis) return [];
    return [...analysis.miniSectors]
      .filter(sector => Math.abs(sector.gain) >= 0.01)
      .sort((x, y) => Math.abs(y.gain) - Math.abs(x.gain))
      .slice(0, 5)
      .map(sector => ({
        ...sector,
        maxSpeedA: Math.max(...analysis.a.speed.slice(sector.start, sector.end + 1)),
        maxSpeedB: Math.max(...analysis.b.speed.slice(sector.start, sector.end + 1)),
      }));
  }, [analysis]);

  const sectors = useMemo(() => {
    if (!analysis) return [];
    return sectorRanges(sectorCuts, analysis.a.t.length).map(sector => {
      const timeA = analysis.a.t[sector.end] - analysis.a.t[sector.start];
      const timeB = analysis.b.t[sector.end] - analysis.b.t[sector.start];
      return { ...sector, timeA, timeB, diff: timeB - timeA };
    });
  }, [analysis, sectorCuts]);

  const sectorOf = index => {
    const found = sectors.find(sector => index >= sector.start && index < sector.end);
    return found ? found.index : null;
  };

  const hoverDistance = analysis && hoverIndex !== null ? Math.round(analysis.a.distance[hoverIndex]) : null;

  return (
    <div className="fixed inset-0 z-[200] overflow-y-auto bg-black/85 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Comparador de telemetría">
      <div className="mx-auto my-4 w-full max-w-[1500px] border border-racing-border bg-racing-card px-3 py-4 shadow-racing sm:my-8 sm:px-6">
        <div className="relative -mx-3 -mt-4 sm:-mx-6">
          <TelemetryHeader event={event} track={listing?.track} trackConfig={listing?.trackConfig} sessionLabel={tabs.find(item => item.key === activeTab)?.label || ''} />
          <div className="absolute right-3 top-4 flex items-center gap-2 sm:right-6">
            <button type="button" onClick={loadList} className="btn-secondary px-3 py-2" title="Actualizar vueltas" aria-label="Actualizar vueltas"><ArrowPathIcon className={`h-4 w-4 ${loadingList ? 'animate-spin' : ''}`} /></button>
            <button type="button" onClick={onClose} className="btn-secondary px-3 py-2" title="Cerrar" aria-label="Cerrar"><XMarkIcon className="h-5 w-5" /></button>
          </div>
        </div>

        {listError && <p className="mt-6 border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">{listError}</p>}

        {!loadingList && !listError && !drivers.length && (
          <div className="py-16 text-center">
            <ChartBarIcon className="mx-auto mb-3 h-10 w-10 text-gray-700" />
            <p className="font-racing text-lg font-bold uppercase text-gray-400">Todavía no hay vueltas con telemetría</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-gray-500">Las vueltas válidas de las prácticas aparecen acá apenas los pilotos completan una vuelta en el servidor de esta fecha.</p>
          </div>
        )}

        {drivers.length > 0 && (
          <>
            {round && tabs.length > 0 && (
              <div className="mt-2 flex items-center gap-3">
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-gray-400">Tanda</span>
                <Dropdown
                  label="Tanda"
                  className="w-64"
                  value={activeTab}
                  options={tabs.map(item => ({ value: item.key, content: <span className="font-racing text-xs font-bold uppercase">{item.label}</span> }))}
                  onChange={value => setTab(value)}
                  renderValue={option => <span className="font-racing text-xs font-bold uppercase text-white">{option.content}</span>}
                />
              </div>
            )}
            {!round && tabs.length > 1 && (
              <div className="mt-2 flex flex-wrap gap-2" role="tablist" aria-label="Tanda">
                {tabs.map(item => (
                  <button
                    key={item.key}
                    type="button"
                    role="tab"
                    aria-selected={item.key === activeTab}
                    onClick={() => setTab(item.key)}
                    className={`inline-flex min-h-8 items-center border px-3 font-racing text-xs font-bold uppercase transition-colors ${item.key === activeTab ? 'border-[#d95926] bg-[#d95926] text-white' : 'border-white/20 bg-black/40 text-gray-300 hover:border-[#d95926] hover:text-white'}`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
            <div className="mt-3 flex flex-col gap-3 lg:flex-row">
              <LapPicker label="Vuelta A" color={COLOR_A} drivers={drivers} lapId={lapAId} onChange={id => setLapAId(id)} visible={showA} canHide={showB} onToggle={() => setShowA(value => !value)} />
              <LapPicker label="Vuelta B" color={COLOR_B} drivers={drivers} lapId={lapBId} onChange={id => setLapBId(id)} visible={showB} canHide={showA} onToggle={() => setShowB(value => !value)} />
            </div>

            {detailError && <p className="mt-4 text-sm text-red-300">{detailError}</p>}
            {!analysis && !detailError && <div className="flex h-60 items-center justify-center"><div className="h-9 w-9 animate-spin rounded-full border-2 border-racing-red border-t-transparent" /></div>}

            {analysis && (
              <>

                <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
                  <div className="min-w-0">
                    {sectors.length > 0 && (
                      <div className="mb-3 grid gap-2 sm:grid-cols-3" aria-label="Sectores">
                        {sectors.map(sector => {
                          const even = Math.abs(sector.diff) < 0.005;
                          const winner = sector.diff > 0 ? 'A' : 'B';
                          return (
                            <div key={sector.index} className="flex items-center gap-3 border border-white/10 border-l-2 bg-black/40 px-3 py-1.5 text-xs tabular-nums" style={{ borderLeftColor: SECTOR_COLORS[sector.index] || '#fff' }}>
                              <span className="font-racing text-base font-bold leading-none" style={{ color: SECTOR_COLORS[sector.index] || '#fff' }}>S{sector.index + 1}</span>
                              <span className="flex min-w-0 flex-1 items-center gap-3">
                                {[[surnameA, COLOR_A, sector.timeA, 'A'], [surnameB, COLOR_B, sector.timeB, 'B']].filter(([, , , label]) => (label === 'A' ? showA : showB)).map(([name, color, time, label]) => (
                                  <span key={label} className="inline-flex items-center gap-1" title={name}>
                                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                                    <span className={single || (!even && winner === label) ? 'font-semibold text-white' : 'text-gray-400'}>{time.toFixed(3)}</span>
                                  </span>
                                ))}
                              </span>
                              {single ? null : even ? <span className="text-gray-500">parejos</span> : (
                                <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-white">
                                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: winner === 'A' ? COLOR_A : COLOR_B }} />
                                  <span className="font-bold">{winner === 'A' ? surnameA : surnameB}</span>
                                  +{Math.abs(sector.diff).toFixed(3)}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                    <p className="mb-1 h-4 px-1 text-[10px] font-bold uppercase tracking-[0.18em] text-gray-500">{hoverDistance !== null ? `Posición: ${hoverDistance} m` : 'Pasá el cursor por los gráficos para ver los valores'}</p>
                    {charts.map(chart => (
                      <TelemetryChart key={chart.title} {...chart} distance={analysis.a.distance} hoverIndex={hoverIndex} onHover={setHoverIndex} />
                    ))}
                  </div>

                  <aside className="space-y-4">
                    <div className="border border-white/10 bg-black/40 p-3">
                      <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-gray-400">{single ? `Recorrido de ${showA ? surnameA : surnameB}` : 'Dónde gana cada uno'}</p>
                      <TrackMap analysis={analysis} sectors={sectors} hoverIndex={hoverIndex} onHover={setHoverIndex} showA={showA} showB={showB} />
                      {!single && (
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-300">
                          <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-5 rounded-full" style={{ backgroundColor: COLOR_A }} /> Más rápido {surnameA}</span>
                          <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-5 rounded-full" style={{ backgroundColor: COLOR_B }} /> Más rápido {surnameB}</span>
                          <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-5 rounded-full bg-[#6f6f6f]" /> Parejos</span>
                        </div>
                      )}
                    </div>

                    {!single && (<div className="border border-white/10 bg-black/40 p-3">
                      <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-gray-400">Tramos con más diferencia</p>
                      {keyMoments.length ? (
                        <ol className="space-y-3">
                          {keyMoments.map(sector => {
                            const winner = sector.gain > 0 ? 'A' : 'B';
                            return (
                              <li key={sector.index}>
                                <button type="button" onClick={() => setHoverIndex(Math.round((sector.start + sector.end) / 2))} className="w-full border border-white/10 bg-white/[0.03] px-3 py-2.5 text-left text-sm transition-colors hover:border-white/40 hover:bg-white/[0.06]">
                                  <span className="flex items-center justify-between gap-3">
                                    <span className="text-gray-200">
                                      {Math.round(sector.fromMeters)}–{Math.round(sector.toMeters)} m
                                      {sectorOf(sector.start) !== null ? <span className="ml-1.5 text-xs font-bold" style={{ color: SECTOR_COLORS[sectorOf(sector.start)] }}>S{sectorOf(sector.start) + 1}</span> : null}
                                    </span>
                                    <span className="inline-flex shrink-0 items-center gap-1.5 font-semibold tabular-nums text-white">
                                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: winner === 'A' ? COLOR_A : COLOR_B }} />
                                      {winner === 'A' ? surnameA : surnameB} gana {Math.abs(sector.gain).toFixed(3)} s
                                    </span>
                                  </span>
                                  <span className="mt-1.5 grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-4 gap-y-0.5 text-xs tabular-nums">
                                    <span />
                                    <span className="text-right text-[10px] uppercase tracking-wider text-gray-500">Vel. mínima</span>
                                    <span className="text-right text-[10px] uppercase tracking-wider text-gray-500">Vel. máxima</span>
                                    {[[surnameA, COLOR_A, sector.minSpeedA, sector.maxSpeedA, sector.minSpeedB, sector.maxSpeedB], [surnameB, COLOR_B, sector.minSpeedB, sector.maxSpeedB, sector.minSpeedA, sector.maxSpeedA]].map(([name, color, min, max, otherMin, otherMax]) => (
                                      <span key={color} className="contents">
                                        <span className="inline-flex min-w-0 items-center gap-1.5 font-bold text-gray-300"><span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} /><span className="truncate">{name}</span></span>
                                        <span className={`text-right ${Math.round(min) > Math.round(otherMin) ? 'font-semibold text-white' : 'text-gray-400'}`}>{Math.round(min)} km/h</span>
                                        <span className={`text-right ${Math.round(max) > Math.round(otherMax) ? 'font-semibold text-white' : 'text-gray-400'}`}>{Math.round(max)} km/h</span>
                                      </span>
                                    ))}
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ol>
                      ) : <p className="text-sm text-gray-500">Las dos vueltas están muy parejas en todos los tramos.</p>}
                    </div>)}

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
