import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FlagIcon, PauseIcon, PlayIcon, XMarkIcon } from '@heroicons/react/24/solid';
import CircuitOnboard from './CircuitOnboard';
import { LiveCars, LiveDrivers, LiveBadge, TrackDrawing, useDrawing, useDrawingPlacement, useLiveCars } from './LiveTrack';
import { buildPaceLap, loadCircuitLine, loadReferenceLap, mapDirection, mapPoint, nearestFraction, placeSectorLabels, SECTOR_COLORS, sectionPath, summarizeSection, wrap } from '../utils/circuitLine';
import { driverNameKey } from '../utils/driverSurname';
import { isSameTrack } from '../utils/liveTrack';
import { formatLapMs, gearLabel } from '../utils/telemetry';

const SPEEDS = [1, 2, 4];
const TRACK_SHADOW = 'w-full drop-shadow-[0_18px_35px_rgba(0,0,0,0.9)]';
const TRACK_SIZES = { hero: `${TRACK_SHADOW} max-w-[960px] max-h-[40vh] lg:max-h-[60vh]`, compact: `${TRACK_SHADOW} max-h-[26vh] lg:max-h-[230px]` };
const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const sectorAt = (line, fraction) => {
  const index = line.sectors.findIndex(sector => fraction >= sector.from && fraction < sector.to);
  return index < 0 ? 0 : index;
};
const colorAt = (line, fraction) => SECTOR_COLORS[sectorAt(line, fraction) % SECTOR_COLORS.length];
const unitOf = line => Math.max(line.box.width, line.box.height) / 100;
const viewBoxOf = (line, padding) => {
  const pad = unitOf(line) * padding;
  return `${line.box.x - pad} ${line.box.y - pad} ${line.box.width + pad * 2} ${line.box.height + pad * 2}`;
};
const Gate = ({ line, fraction, color, size }) => {
  const point = mapPoint(line, fraction);
  const angle = (mapDirection(line, fraction) * 180) / Math.PI;
  return <rect x={-size * 0.22} y={-size} width={size * 0.44} height={size * 2} fill={color} stroke="#000" strokeWidth={size * 0.1} transform={`translate(${point.x} ${point.y}) rotate(${angle})`}/>;
};

// Trazado de la portada: un auto recorre el circuito y al tocarlo se abre el recorrido completo.
// Si hay autos girando en el servidor, se muestran esos en lugar del auto de muestra.
// Sin `onOpen` (Tiempos en vivo) no hay auto de muestra ni recorrido: solo sectores y autos en vivo.
function HeroTrack({ line, lap, live, size, label, focusId, onOpen }) {
  const svgRef = useRef(null);
  const carRef = useRef(null);
  const trailRefs = useRef([]);
  const [hovered, setHovered] = useState(-1);
  const unit = unitOf(line);
  const showsSample = Boolean(onOpen) && !live;
  const outline = useMemo(() => `${sectionPath(line, 0, 1)}Z`, [line]);
  const sections = useMemo(() => line.sectors.map(sector => sectionPath(line, sector.from, sector.to)), [line]);
  const sectorLabels = useMemo(() => (size === 'compact' ? placeSectorLabels(line, unit * 9, unit * 2, unit * 2.6) : []), [line, size, unit]);

  useEffect(() => {
    if (!showsSample) return undefined;
    let frame = 0;
    let previous = 0;
    let time = 0;
    const place = () => {
      const fraction = wrap(lap.atTime(time).f);
      const color = colorAt(line, fraction);
      const point = mapPoint(line, fraction);
      carRef.current?.setAttribute('transform', `translate(${point.x} ${point.y})`);
      trailRefs.current.forEach((dot, index) => {
        const trail = mapPoint(line, fraction - (index + 1) * 0.0045);
        dot?.setAttribute('cx', trail.x);
        dot?.setAttribute('cy', trail.y);
        dot?.setAttribute('fill', color);
      });
    };
    const tick = now => {
      time = (time + Math.min(0.1, (now - previous) / 1000) * 5) % lap.duration;
      previous = now;
      place();
      frame = requestAnimationFrame(tick);
    };
    place();
    if (prefersReducedMotion()) return undefined;
    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry.isIntersecting) { previous = performance.now(); frame = requestAnimationFrame(tick); }
    });
    observer.observe(svgRef.current);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, [line, lap, showsSample]);

  const sectorNumber = line.sectors[hovered]?.n;
  const sectorFromPointer = pointer => {
    if (!line.sectors.length) return -1;
    const matrix = svgRef.current.getScreenCTM().inverse();
    const point = new DOMPoint(pointer.clientX, pointer.clientY).matrixTransform(matrix);
    const fraction = nearestFraction(line, point);
    const closest = mapPoint(line, fraction);
    return Math.hypot(closest.x - point.x, closest.y - point.y) < unit * 7 ? sectorAt(line, fraction) : -1;
  };

  return <>
    <svg ref={svgRef} viewBox={viewBoxOf(line, 4)} className={`${TRACK_SIZES[size]} ${onOpen ? 'cursor-pointer' : ''} overflow-visible`} role="img" aria-label={label}
      onPointerMove={event => { if (event.pointerType === 'mouse') setHovered(sectorFromPointer(event)); }} onPointerLeave={() => setHovered(-1)} onClick={onOpen ? event => onOpen(sectorFromPointer(event)) : undefined}>
      <rect x={line.box.x - unit * 6} y={line.box.y - unit * 6} width={line.box.width + unit * 12} height={line.box.height + unit * 12} fill="transparent"/>
      <path d={outline} fill="none" stroke="#000" strokeOpacity="0.7" strokeWidth={unit * 3.6} strokeLinejoin="round"/>
      <path d={outline} pathLength="1" fill="none" stroke="#fff" strokeWidth={unit * 2.2} strokeLinejoin="round" className={size === 'hero' ? 'race-track-draw' : undefined}/>
      {sections.map((path, index) => <path key={index} d={path} fill="none" stroke={SECTOR_COLORS[index % SECTOR_COLORS.length]} strokeWidth={unit * 2.4} strokeLinejoin="round" className="transition-opacity duration-200" opacity={hovered === index ? 1 : 0}/>)}
      {line.sectors.slice(1).map(sector => <Gate key={sector.n} line={line} fraction={sector.from} color={SECTOR_COLORS[(sector.n - 1) % SECTOR_COLORS.length]} size={unit * 2.4}/>)}
      <Gate line={line} fraction={0} color="#e63946" size={unit * 2.8}/>
      {sectorLabels.map(label => <text key={label.n} x={label.x} y={label.y} textAnchor="middle" dominantBaseline="central" fill={SECTOR_COLORS[(label.n - 1) % SECTOR_COLORS.length]} stroke="#000" strokeWidth={unit * 0.5} paintOrder="stroke" strokeLinejoin="round" fontSize={unit * 2.3} fontWeight="700" opacity={sectorNumber === label.n ? 1 : 0} className="pointer-events-none font-display uppercase transition-opacity duration-200">Sector {label.n}</text>)}
      {live ? <LiveCars live={live} project={line.project} focusId={focusId}/> : null}
      {showsSample ? <>
        {Array.from({ length: 9 }, (_, index) => <circle key={index} ref={node => { trailRefs.current[index] = node; }} r={unit * (1.5 - index * 0.12)} opacity={0.8 - index * 0.08}/>)}
      <g ref={carRef}><circle r={unit * 3.6} fill="#e63946" opacity="0.25"/><circle r={unit * 2} fill="#e63946" stroke="#fff" strokeWidth={unit * 0.6}/></g>
      </> : null}
    </svg>
    {live && size === 'compact' ? <LiveBadge /> : null}
    {size === 'compact' ? null : <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 font-display text-base font-semibold text-white [text-shadow:0_1px_4px_#000]"><span className="tabular-nums">{(line.length / 1000).toLocaleString('es-AR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} km</span>{line.corners.length ? <span>{line.corners.length} curvas</span> : null}<button type="button" onClick={() => onOpen(-1)} className="event-action-button server-action-button server-action-dark inline-flex items-center gap-2 border border-racing-red/70 bg-black/80 px-4 py-2 font-racing text-xs font-bold uppercase tracking-wider text-white transition-colors hover:border-white sm:text-sm"><PlayIcon className="h-4 w-4 text-racing-red"/>{hovered >= 0 ? `Ver sector ${hovered + 1}` : 'Recorré el circuito'}</button></div>}
  </>;
}

function ExplorerMap({ line, fraction, selected, onSeek }) {
  const svgRef = useRef(null);
  const unit = unitOf(line);
  const base = useMemo(() => {
    const sections = line.sectors.length ? line.sectors : [{ n: 0, from: 0, to: 1 }];
    return <>
      <path d={`${sectionPath(line, 0, 1)}Z`} fill="none" stroke="#000" strokeWidth={unit * 4.4} strokeLinejoin="round"/>
      {sections.map((sector, index) => <path key={sector.n} d={sectionPath(line, sector.from, sector.to)} fill="none" stroke={line.sectors.length ? SECTOR_COLORS[index % SECTOR_COLORS.length] : '#fff'} strokeWidth={unit * 2.2} strokeLinejoin="round" opacity={selected < 0 || selected === index ? 1 : 0.2} className="transition-opacity duration-300"/>)}
      {line.sectors.slice(1).map(sector => <Gate key={sector.n} line={line} fraction={sector.from} color="#fff" size={unit * 1.9}/>)}
      <Gate line={line} fraction={0} color="#e63946" size={unit * 2.6}/>
      {line.corners.map(corner => {
        const point = mapPoint(line, corner.apex);
        const angle = mapDirection(line, corner.apex);
        const side = corner.dir === 'D' ? 1 : -1;
        const inSector = selected < 0 || sectorAt(line, corner.apex) === selected;
        return <g key={corner.n} transform={`translate(${point.x + Math.sin(angle) * side * unit * 5} ${point.y - Math.cos(angle) * side * unit * 5})`} opacity={inSector ? 1 : 0.25} className="pointer-events-none">
          <circle r={unit * 2.1} fill="#0a0a0a" stroke="#777" strokeWidth={unit * 0.25}/>
          <text textAnchor="middle" dominantBaseline="central" fill="#fff" fontSize={unit * 2.6} fontWeight="700" fontFamily="Rajdhani, sans-serif">{corner.n}</text>
        </g>;
      })}
    </>;
  }, [line, selected, unit]);

  const seek = event => {
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svgRef.current.getScreenCTM().inverse());
    onSeek(nearestFraction(line, point));
  };
  const car = mapPoint(line, fraction);
  return <svg ref={svgRef} viewBox={viewBoxOf(line, 9)} className="h-full w-full cursor-grab touch-none select-none active:cursor-grabbing" role="img" aria-label="Mapa del circuito. Arrastrá para mover el auto."
    onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); seek(event); }} onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) seek(event); }}>
    {base}
    <g transform={`translate(${car.x} ${car.y}) rotate(${(mapDirection(line, fraction) * 180) / Math.PI})`} className="pointer-events-none"><circle r={unit * 4} fill="#fff" opacity="0.2"/><path d={`M${unit * 2.9} 0L${-unit * 1.9} ${unit * 1.9}L${-unit * 0.9} 0L${-unit * 1.9} ${-unit * 1.9}Z`} fill="#fff" stroke="#000" strokeWidth={unit * 0.5} strokeLinejoin="round"/></g>
  </svg>;
}

// Barra de la vuelta: con telemetría real dibuja la velocidad; sin ella, solo los sectores.
function LapTimeline({ line, lap, fraction, selected, onSeek }) {
  const areas = useMemo(() => {
    const top = Math.max(...lap.points.map(point => point.v)) * 1.05;
    const sections = line.sectors.length ? line.sectors : [{ n: 0, from: 0, to: 1 }];
    return sections.map(sector => {
      const steps = Math.max(2, Math.round((sector.to - sector.from) * 260));
      const values = Array.from({ length: steps + 1 }, (_, i) => {
        const f = sector.from + ((sector.to - sector.from) * i) / steps;
        return `${(f * 1000).toFixed(1)} ${lap.real ? (100 - (lap.atFraction(f).v / top) * 100).toFixed(1) : 35}`;
      });
      return `M${sector.from * 1000} 100L${values.join('L')}L${sector.to * 1000} 100Z`;
    });
  }, [line, lap]);
  const seek = event => {
    const box = event.currentTarget.getBoundingClientRect();
    onSeek(Math.min(0.999, Math.max(0, (event.clientX - box.left) / box.width)));
  };
  return <div className="relative h-14 w-full cursor-ew-resize touch-none select-none border border-racing-border bg-black sm:h-16" role="slider" tabIndex={0} aria-label="Posición en la vuelta" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fraction * 100)}
    onKeyDown={event => { const move = { ArrowRight: 0.01, ArrowLeft: -0.01 }[event.key]; if (move) { event.preventDefault(); onSeek(wrap(fraction + move)); } }}
    onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); seek(event); }} onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) seek(event); }}>
    <svg viewBox="0 0 1000 100" preserveAspectRatio="none" className="h-full w-full">{areas.map((path, index) => <path key={index} d={path} fill={line.sectors.length ? SECTOR_COLORS[index % SECTOR_COLORS.length] : '#fff'} opacity={selected < 0 || selected === index ? 0.75 : 0.2}/>)}</svg>
    {lap.real ? <span className="pointer-events-none absolute left-2 top-1 text-[9px] font-bold uppercase tracking-wider text-gray-300 [text-shadow:0_1px_2px_#000]">Velocidad</span> : null}
    <span className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_8px_#fff]" style={{ left: `${fraction * 100}%` }}/>
  </div>;
}

function CircuitModal({ event, line, lap, initialSector, onClose }) {
  const [selected, setSelected] = useState(initialSector);
  const [time, setTime] = useState(() => (initialSector > 0 ? lap.atFraction(line.sectors[initialSector].from).t : 0));
  const [playing, setPlaying] = useState(() => !prefersReducedMotion());
  const [rate, setRate] = useState(1);
  const closeRef = useRef(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  const section = selected >= 0 ? line.sectors[selected] : { from: 0, to: 1 };
  const startTime = section.from > 0 ? lap.atFraction(section.from).t : 0;
  const endTime = section.to < 1 ? lap.atFraction(section.to).t : lap.duration;
  const summary = useMemo(() => summarizeSection(line, lap, section.from, section.to), [line, lap, section.from, section.to]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus({ preventScroll: true });
    const handleKeyboard = keyboardEvent => { if (keyboardEvent.key === 'Escape') onCloseRef.current(); };
    window.addEventListener('keydown', handleKeyboard);
    return () => { document.body.style.overflow = previousOverflow; window.removeEventListener('keydown', handleKeyboard); };
  }, []);

  useEffect(() => {
    if (!playing) return undefined;
    let frame = 0;
    let previous = performance.now();
    const tick = now => {
      const delta = Math.min(0.1, Math.max(0, now - previous) / 1000) * rate;
      previous = now;
      setTime(current => (current + delta >= endTime || current < startTime ? startTime : current + delta));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, rate, startTime, endTime]);

  const state = lap.atTime(time);
  const fraction = Math.min(0.9999, Math.max(0, state.f));
  const currentSector = sectorAt(line, fraction);
  const inCorner = line.corners.find(corner => fraction >= corner.from && fraction <= corner.to);
  const nextCorner = inCorner || line.corners.find(corner => corner.from > fraction) || line.corners[0];
  const cornerDistance = nextCorner && !inCorner ? Math.round((wrap(nextCorner.from - fraction) * line.length) / 10) * 10 : 0;

  const seek = value => {
    setPlaying(false);
    if (selected >= 0 && (value < section.from || value >= section.to)) setSelected(-1);
    setTime(Math.max(0, lap.atFraction(value).t));
  };
  const choose = index => {
    setSelected(index);
    setTime(index > 0 ? lap.atFraction(line.sectors[index].from).t : 0);
    setPlaying(true);
  };

  const goToCorner = corner => {
    setSelected(-1);
    setTime(Math.max(0, lap.atFraction(Math.max(0, corner.from - 140 / line.length)).t));
    setPlaying(true);
  };

  const facts = [
    ['Largo', `${summary.meters.toLocaleString('es-AR')} m`],
    ['Curvas', summary.corners],
    ...(lap.real ? [['Tiempo', selected < 0 ? formatLapMs(lap.lapTimeMs) : `${summary.seconds.toFixed(3)} s`], ['Máxima', `${Math.round(summary.max)} km/h`], ['Mínima', `${Math.round(summary.min)} km/h`]] : []),
  ];

  return createPortal(<div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/95 sm:p-4" role="dialog" aria-modal="true" aria-labelledby={`circuit-title-${event.id}`}>
    <button type="button" className="absolute inset-0 cursor-default" onClick={onClose} aria-label="Cerrar recorrido" tabIndex={-1}/>
    <section className="relative z-10 flex h-[100dvh] w-full max-w-[1500px] flex-col overflow-hidden border border-racing-red/40 bg-racing-dark shadow-[0_25px_90px_rgba(0,0,0,0.95)] sm:h-[94dvh]">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-racing-border bg-black px-3 py-2.5 sm:px-5 sm:py-3">
        <div className="min-w-0"><p className="text-[9px] font-bold uppercase tracking-[0.2em] text-racing-red sm:text-[10px]">Recorré el circuito{event.variante ? ` · Variante ${event.variante}` : ''}</p><h2 id={`circuit-title-${event.id}`} className="truncate font-racing text-lg font-bold uppercase text-white sm:text-2xl">{event.circuito}</h2></div>
        <button ref={closeRef} type="button" onClick={onClose} className="inline-flex h-10 w-10 shrink-0 items-center justify-center border border-racing-border text-gray-300 transition hover:border-racing-red hover:bg-racing-red hover:text-white" aria-label="Cerrar recorrido"><XMarkIcon className="h-5 w-5"/></button>
      </header>
      <div className="grid min-h-0 flex-1 content-start overflow-y-auto lg:grid-cols-[minmax(0,1.45fr)_minmax(340px,1fr)] lg:grid-rows-[minmax(0,1fr)] lg:content-stretch lg:overflow-hidden">
        <div className="flex min-h-0 flex-col border-racing-border lg:border-r">
          <div className="relative h-[34dvh] min-h-[220px] bg-[radial-gradient(circle_at_center,#1c1c1f,#080808)] lg:h-auto lg:flex-1"><div className="absolute inset-0 p-1 sm:p-3"><ExplorerMap line={line} fraction={fraction} selected={selected} onSeek={seek}/></div></div>
          <div className="shrink-0 space-y-2 border-t border-racing-border bg-black p-2.5 sm:p-3">
            <LapTimeline line={line} lap={lap} fraction={fraction} selected={selected} onSeek={seek}/>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => setPlaying(current => !current)} className="inline-flex h-10 items-center gap-2 bg-racing-red px-4 font-racing text-sm font-bold uppercase text-white transition-colors hover:bg-red-600">{playing ? <PauseIcon className="h-4 w-4"/> : <PlayIcon className="h-4 w-4"/>}{playing ? 'Pausar' : 'Andar'}</button>
              <div className="flex border border-racing-border" role="group" aria-label="Velocidad de reproducción">{SPEEDS.map(value => <button key={value} type="button" aria-pressed={rate === value} onClick={() => setRate(value)} className={`h-10 px-3 font-racing text-sm font-bold ${rate === value ? 'bg-white text-black' : 'text-gray-400 hover:text-white'}`}>x{value}</button>)}</div>
              <p className="ml-auto hidden text-xs text-gray-500 sm:block">Arrastrá el auto por el trazado</p>
            </div>
          </div>
        </div>
        <div className="flex min-h-0 flex-col lg:overflow-y-auto">
          <div className="relative aspect-[16/9] w-full shrink-0 overflow-hidden bg-black">
            <CircuitOnboard line={line} lap={lap} fraction={fraction}/>
            {line.sectors.length ? <span className="absolute left-2.5 top-2.5 px-2.5 py-1 font-racing text-xs font-bold uppercase text-black" style={{ background: colorAt(line, fraction) }}>Sector {currentSector + 1}</span> : null}
            {nextCorner ? <span className="absolute right-2.5 top-2.5 bg-black/75 px-2.5 py-1 text-right font-racing text-xs font-bold uppercase text-white"><span className="block">{nextCorner.dir === 'D' ? '↱' : '↰'} {nextCorner.name || `Curva ${nextCorner.n}`}</span><span className="block text-[10px] text-gray-400">{inCorner ? `a la ${nextCorner.dir === 'D' ? 'derecha' : 'izquierda'}` : `en ${cornerDistance} m`}</span></span> : null}
            {lap.real ? <div className="absolute bottom-2.5 right-2.5 flex items-end gap-3 bg-black/75 px-3 py-1.5 font-racing font-bold tabular-nums text-white"><span className="text-3xl leading-none sm:text-4xl">{Math.round(state.v)}<small className="ml-1 text-[10px] uppercase text-gray-400">km/h</small></span><span className="border-l border-white/20 pl-3 text-3xl leading-none text-yellow-300 sm:text-4xl">{gearLabel(state.g)}<small className="ml-0.5 text-[10px] text-gray-400">ª</small></span></div> : null}
            {lap.real ? <span className="absolute bottom-2.5 left-2.5 bg-black/75 px-2.5 py-1.5 font-racing text-base font-bold tabular-nums text-white">{formatLapMs(Math.max(1, time * 1000))}</span> : null}
          </div>
          <div className="space-y-3 p-3 sm:p-4">
            {line.sectors.length ? <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${line.sectors.length + 1}, minmax(0, 1fr))` }}>
              <button type="button" aria-pressed={selected < 0} onClick={() => choose(-1)} className={`border px-1 py-2.5 font-racing text-xs font-bold uppercase sm:text-sm ${selected < 0 ? 'border-white bg-white text-black' : 'border-racing-border bg-black text-gray-300 hover:border-white'}`}>Vuelta</button>
              {line.sectors.map((sector, index) => { const color = SECTOR_COLORS[index % SECTOR_COLORS.length]; return <button key={sector.n} type="button" aria-pressed={selected === index} onClick={() => choose(index)} className="border bg-black px-1 py-2.5 font-racing text-xs font-bold uppercase transition-colors sm:text-sm" style={selected === index ? { background: color, borderColor: color, color: '#000' } : { borderColor: `${color}66`, color }}>Sector {sector.n}</button>; })}
            </div> : null}
            <dl className="grid grid-cols-3 gap-1.5 xl:grid-cols-5">{facts.map(([name, value]) => <div key={name} className="border border-racing-border bg-black px-2 py-2 text-center"><dt className="text-[9px] font-bold uppercase tracking-wider text-gray-500">{name}</dt><dd className="mt-0.5 whitespace-nowrap font-racing text-sm font-bold tabular-nums text-white sm:text-base">{value}</dd></div>)}</dl>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-400"><span className="flex items-center gap-1.5"><i className="h-1.5 w-5 bg-[#2ee66b]"/>Acelera</span><span className="flex items-center gap-1.5"><i className="h-1.5 w-5 bg-[#ffd21f]"/>Mantiene</span><span className="flex items-center gap-1.5"><i className="h-1.5 w-5 bg-[#ff3b4b]"/>Frena</span></div>
            {line.corners.length ? <div><p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-gray-500">Tocá una curva para verla</p><div className="grid grid-cols-2 gap-1.5">{line.corners.filter(corner => selected < 0 || sectorAt(line, corner.apex) === selected).map(corner => { const active = nextCorner?.n === corner.n; return <button key={corner.n} type="button" onClick={() => goToCorner(corner)} className={`flex min-w-0 items-center gap-2 border bg-black px-2 py-1.5 text-left transition-colors hover:border-white ${active ? 'border-white' : 'border-racing-border'}`}><span className="flex h-6 w-6 shrink-0 items-center justify-center font-racing text-sm font-bold text-black" style={{ background: line.sectors.length ? colorAt(line, corner.apex) : '#fff' }}>{corner.n}</span><span className="min-w-0 flex-1 truncate text-xs text-gray-300">{corner.name || (corner.dir === 'D' ? 'Derecha' : 'Izquierda')}</span>{lap.real ? <span className="shrink-0 font-racing text-sm font-bold tabular-nums text-white">{Math.round(summarizeSection(line, lap, corner.from, corner.to).min)}<small className="ml-0.5 text-[9px] text-gray-500">km/h</small></span> : null}</button>; })}</div></div> : null}
            {lap.real ? <p className="flex items-start gap-2 border-l-2 border-racing-red bg-black px-3 py-2 text-sm text-gray-300"><FlagIcon className="mt-0.5 h-4 w-4 shrink-0 text-racing-red"/><span>Vuelta real de <strong className="text-white">{lap.driverName}</strong> en el servidor: {formatLapMs(lap.lapTimeMs)}</span></p> : null}
          </div>
        </div>
      </div>
    </section>
  </div>, document.body);
}

// `size="compact"` es la versión de Tiempos en vivo: más baja y sin el recorrido, que solo se abre desde el Inicio.
// `focusName` es el nombre en el juego del piloto a resaltar.
export default function CircuitExplorer({ event, size = 'hero', focusName = '' }) {
  const rootRef = useRef(null);
  const [track, setTrack] = useState(null);
  const [openSector, setOpenSector] = useState(null);
  const [hoveredCar, setHoveredCar] = useState(null);
  const [selectedCar, setSelectedCar] = useState(null);
  const [layoutChecked, setLayoutChecked] = useState(null);
  const { idcircuito, idcampeonato, categoria, circuito_trazado_url: drawingUrl } = event;
  const explorable = size !== 'compact';
  const live = useLiveCars(idcampeonato, rootRef, size !== 'compact');
  const ready = track?.id === idcircuito ? track : null;
  const drawing = useDrawing(ready || layoutChecked !== idcircuito ? '' : drawingUrl);
  const placement = useDrawingPlacement(ready ? '' : drawingUrl, live);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const line = await loadCircuitLine(idcircuito);
      if (!active) return;
      setLayoutChecked(idcircuito);
      if (!line) return;
      setTrack({ id: idcircuito, line, lap: buildPaceLap(line) });
      if (!explorable) return;
      const real = await loadReferenceLap(line, idcampeonato, categoria);
      if (active && real) setTrack({ id: idcircuito, line, lap: real });
    };
    load().catch(() => {});
    return () => { active = false; };
  }, [idcircuito, idcampeonato, categoria, explorable]);

  // Al soltar un piloto también se quita el resaltado del mouse, que sigue encima de su fila.
  const selectCar = id => {
    setSelectedCar(selectedCar === id ? null : id);
    if (selectedCar === id) setHoveredCar(null);
  };

  const label = `Trazado de ${event.circuito}`;
  const shown = ready ? (live && isSameTrack(ready.line, live.map) ? live : null) : placement && live;
  const focusKey = driverNameKey(focusName);
  const focusId = shown?.cars.find(car => (focusKey ? driverNameKey(car.gameName) === focusKey : car.id === (hoveredCar ?? selectedCar)))?.id ?? null;
  const drawn = <>
    {ready ? <HeroTrack size={size} line={ready.line} lap={ready.lap} live={shown} focusId={focusId} label={explorable ? `${label}. Tocá para recorrerlo.` : label} onOpen={explorable ? setOpenSector : undefined}/>
      : drawing?.drawing ? <><TrackDrawing drawing={drawing.drawing} label={label} live={live} placement={placement} focusId={focusId} className={`${placement ? '' : 'race-track-float'} ${TRACK_SIZES[size]}`}/>{shown && size === 'compact' ? <LiveBadge/> : null}</>
        : drawing ? <img src={drawingUrl} alt={label} className={`race-track-float object-contain ${TRACK_SIZES[size]}`} onError={event => { event.currentTarget.style.display = 'none'; }}/>
          : layoutChecked === idcircuito && !drawingUrl ? <FlagIcon className="h-28 w-28 text-white/15"/> : null}
  </>;
  const modal = ready && openSector !== null ? <CircuitModal key={ready.lap.real ? 'real' : 'pace'} event={event} line={ready.line} lap={ready.lap} initialSector={openSector} onClose={() => setOpenSector(null)}/> : null;

  if (size === 'compact') return <div ref={rootRef} className="flex w-full max-w-[1080px] flex-col items-center gap-3">{drawn}</div>;
  return <div ref={rootRef} className="flex w-full flex-col items-center gap-4 lg:min-h-[calc(100svh-var(--cadpo-header-height)-9rem)] lg:flex-row lg:gap-4 lg:[@media(min-height:900px)]:h-full lg:[@media(min-height:900px)]:pb-20">
    <div className="race-track-stage relative flex w-full min-w-0 flex-1 flex-col items-center gap-4">{drawn}</div>
    {shown ? <LiveDrivers live={shown} focusId={focusId} onHover={setHoveredCar} onSelect={selectCar} onClear={() => setSelectedCar(null)}/> : null}
    {modal}
  </div>;
}
