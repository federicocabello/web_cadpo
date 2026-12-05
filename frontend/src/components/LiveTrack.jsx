import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import useOutsideTap from '../hooks/useOutsideTap';
import { championshipsApi, liveTimingApi } from '../services/api';
import { driverNameKey, withSurnames } from '../utils/driverSurname';
import { mergeLiveTimingDrivers, sortLiveTimingDrivers } from '../utils/liveTimingDrivers';
import { formatLapMs } from '../utils/telemetry';
import { carPosition, loadDrawing, loadPlacement } from '../utils/liveTrack';

const ACTIVE_POLL_MS = 1000;
const IDLE_POLL_MS = 15000;
const CONNECTING_POLL_MS = 2500;
const MANY_CARS = 12;
const COMPACT_ROWS_FROM = 16;
const LABELS_MS = 300;
const TIMING_POLL_MS = 5000;
const RISE_POLLS = 3; // consultas durante las que se ve la flecha de quien subió
const INITIAL_LABEL = { opacity: 0 };
const CAR_COLORS = ['#e63946', '#22b8ff', '#ffd21f', '#35d07f', '#c084fc', '#ff8a1f', '#ff6bb5', '#5eead4'];
// Los primeros autos usan colores elegidos; el resto, tonos repartidos para que no se repitan.
const carColor = id => CAR_COLORS[id] || `hsl(${Math.round(id * 137.5) % 360} 80% ${id % 2 ? 72 : 55}%)`;

// Inscriptos del campeonato, para mostrar el nombre registrado y la marca del auto de cada piloto.
const enrolledByChampionship = new Map();
const loadEnrolled = championshipId => {
  if (!enrolledByChampionship.has(championshipId)) {
    enrolledByChampionship.set(championshipId, championshipsApi.getEnrolled(championshipId)
      .then(({ data }) => new Map((data.data || []).map(driver => [driverNameKey(driver.nombre), driver])))
      .catch(() => { enrolledByChampionship.delete(championshipId); return new Map(); }));
  }
  return enrolledByChampionship.get(championshipId);
};

// Consulta los autos mientras el elemento esté a la vista. Sin autos, pregunta cada tanto.
// Con `withPits` también incluye a los conectados que están en boxes.
export function useLiveCars(championshipId, elementRef, withPits) {
  const [live, setLive] = useState(null);

  useEffect(() => {
    if (!championshipId || !elementRef.current) return undefined;
    let active = true;
    let visible = false;
    let timer = 0;
    let attempts = 0;
    const poll = async () => {
      clearTimeout(timer);
      if (!active || !visible || document.hidden) return;
      let data = null;
      try { data = (await liveTimingApi.getCars(championshipId)).data.data; } catch { /* se reintenta más tarde */ }
      const inPits = withPits && Array.isArray(data?.pits) ? data.pits.map(car => ({ ...car, pits: true })) : [];
      const cars = data?.map ? [...data.cars, ...inPits] : [];
      const enrolled = cars.length ? await loadEnrolled(championshipId) : null;
      if (!active) return;
      setLive(cars.length ? { ...data, cars: withSurnames(cars.map(car => {
        const driver = enrolled.get(driverNameKey(car.name));
        return { ...car, gameName: car.name, name: driver?.nombre || car.name, logo: driver?.auto_logo || '' };
      })), championshipId, offset: data.now - Date.now() } : null);
      attempts += 1;
      clearTimeout(timer);
      timer = setTimeout(poll, cars.length ? ACTIVE_POLL_MS : data && !data.map && attempts < 4 ? CONNECTING_POLL_MS : IDLE_POLL_MS);
    };
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) poll(); });
    observer.observe(elementRef.current);
    document.addEventListener('visibilitychange', poll);
    return () => { active = false; clearTimeout(timer); observer.disconnect(); document.removeEventListener('visibilitychange', poll); };
  }, [championshipId, elementRef, withPits]);

  return live?.championshipId === championshipId ? live : null;
}

const BADGE = 10;
const CarBadge = ({ car }) => <circle r={BADGE - 1} fill={carColor(car.id)} stroke="#fff" strokeWidth="2"/>;

// Autos en vivo dentro de un SVG. `project` pasa de metros del juego a coordenadas del dibujo.
// Los apellidos se acomodan alrededor de cada auto y se ocultan mientras no haya lugar; el de `focusId` se ve siempre.
export function LiveCars({ live: connected, project, focusId: selectedId = null }) {
  // Un conectado que todavía no salió a pista puede no tener posición.
  const live = useMemo(() => ({ ...connected, cars: connected.cars.filter(car => car.samples.length) }), [connected]);
  const focusId = live.cars.some(car => car.id === selectedId) ? selectedId : null;
  const nodes = useRef(new Map());
  const groupRef = useRef(null);
  const liveRef = useRef(live);
  const focusRef = useRef(focusId);
  const offsetRef = useRef(live.offset);
  useEffect(() => {
    liveRef.current = live;
    // El retraso de la red varía en cada consulta: se suaviza para que los autos no salten.
    const drift = live.offset - offsetRef.current;
    offsetRef.current = Math.abs(drift) > 1500 ? live.offset : offsetRef.current + drift * 0.1;
  }, [live]);

  useEffect(() => {
    let frame = 0;
    let labelsAt = 0;
    const sides = new Map();
    const placeLabels = points => {
      const scale = groupRef.current?.getScreenCTM()?.a;
      if (!scale) return;
      const { cars } = liveRef.current;
      const view = groupRef.current.ownerSVGElement.viewBox.baseVal;
      const margin = 14 / scale;
      const focused = focusRef.current;
      // Tamaños en píxeles de pantalla, para que se lean igual en un celular que en un monitor.
      const many = cars.length > MANY_CARS;
      const wide = view.width * scale > 480;
      const font = (many ? 13 : 16) / scale;
      const radius = (many ? (wide ? 10 : 8) : (wide ? 14 : 11)) / scale;
      cars.forEach(car => nodes.current.get(car.id)?.querySelector('.live-car-badge')?.setAttribute('transform', `scale(${(radius / BADGE) * (car.id === focused ? 1.3 : car.pits ? 0.7 : 1)})`));
      const taken = cars.map(car => { const p = points.get(car.id); return { id: car.id, x0: p.x - radius, x1: p.x + radius, y0: p.y - radius, y1: p.y + radius }; });
      const order = focused === null ? cars : [...cars].sort((a, b) => (b.id === focused) - (a.id === focused));
      order.forEach(car => {
        const label = nodes.current.get(car.id)?.querySelector('text');
        if (!label) return;
        const size = car.id === focused ? font * 1.25 : font;
        const width = car.surname.length * size * 0.47;
        const gap = radius * (car.id === focused ? 1.3 : 1) + size * 0.3;
        const slots = [[-width / 2, -gap], [-width / 2, gap + size * 0.75], [gap, size * 0.35], [-gap - width, size * 0.35]];
        const p = points.get(car.id);
        const boxOf = ([x, y]) => ({ id: car.id, x0: p.x + x, x1: p.x + x + width, y0: p.y + y - size * 0.8, y1: p.y + y + size * 0.1 });
        const isFree = slot => { const box = boxOf(slots[slot]); return box.x0 > view.x - margin && box.x1 < view.x + view.width + margin && !taken.some(other => other.id !== car.id && box.x0 < other.x1 && box.x1 > other.x0 && box.y0 < other.y1 && box.y1 > other.y0); };
        let side = [sides.get(car.id) ?? 0, 0, 1, 2, 3].find(isFree);
        if (side === undefined && car.id === focused) side = 0;
        label.style.opacity = side === undefined ? 0 : 1;
        label.setAttribute('font-size', size);
        label.setAttribute('stroke-width', size * 0.24);
        if (side === undefined) return;
        sides.set(car.id, side);
        label.style.transform = `translate(${slots[side][0]}px, ${slots[side][1]}px)`;
        taken.push(boxOf(slots[side]));
      });
    };
    const tick = now => {
      const points = new Map(liveRef.current.cars.map(car => {
        const position = carPosition(car.samples, Date.now() + offsetRef.current);
        return [car.id, project(position.x, position.z)];
      }));
      points.forEach((point, id) => nodes.current.get(id)?.setAttribute('transform', `translate(${point.x} ${point.y})`));
      if (now - labelsAt > LABELS_MS || focusRef.current !== focusId) { labelsAt = now; focusRef.current = focusId; placeLabels(points); }
      frame = requestAnimationFrame(tick);
    };
    focusRef.current = focusId;
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [project, focusId]);

  // Los de boxes se dibujan primero y el elegido último, para que quede por encima del resto.
  const cars = [...live.cars].sort((a, b) => (a.id === focusId) - (b.id === focusId) || Boolean(b.pits) - Boolean(a.pits));
  return <g ref={groupRef} className="pointer-events-none">{cars.map(car => <g key={car.id} ref={node => { if (node) nodes.current.set(car.id, node); else nodes.current.delete(car.id); }} className="transition-opacity duration-200" opacity={focusId === car.id ? 1 : focusId !== null ? 0.2 : car.pits ? 0.6 : 1}>
    <g className="live-car-badge" transform="scale(0)">
      {focusId === car.id ? <circle r={BADGE * 1.4} fill="none" stroke={carColor(car.id)} strokeWidth="3" className="live-car-ring"/> : null}
      <CarBadge car={car}/>
    </g>
    <text fill="#fff" stroke="#000" paintOrder="stroke" strokeLinejoin="round" fontWeight="700" className="live-car-label font-display" style={INITIAL_LABEL}>{car.surname}</text>
  </g>)}</g>;
}

export function LiveBadge({ className = '' }) {
  return <div className={`flex justify-center font-racing text-xs font-bold uppercase tracking-wider text-white ${className}`}>
    <span className="inline-flex items-center gap-2 bg-racing-red px-2.5 py-1"><span className="h-2 w-2 animate-pulse rounded-full bg-white"/>En vivo</span>
  </div>;
}

// Posición y mejor vuelta de cada piloto en la tabla de Tiempos en vivo. Se actualiza mientras lleguen autos en vivo.
function useTimingTable(live) {
  const [table, setTable] = useState(() => new Map());
  const requestedAt = useRef(-Infinity);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    if (performance.now() - requestedAt.current < TIMING_POLL_MS) return;
    requestedAt.current = performance.now();
    liveTimingApi.get(live.championshipId).then(({ data }) => {
      const drivers = sortLiveTimingDrivers(mergeLiveTimingDrivers(data.data?.stored, data.data?.connected));
      if (!mounted.current) return;
      setTable(previous => new Map(drivers.map((driver, index) => {
        const key = driverNameKey(driver.name);
        const before = previous.get(key);
        const position = index + 1;
        // Solo cuenta como subida si mejoró su tiempo, no si otro piloto salió de la tabla.
        const rose = before && position < before.position && driver.bestLap > 0 && (!before.bestLap || driver.bestLap < before.bestLap);
        const rise = rose ? RISE_POLLS : before && position <= before.position ? Math.max(0, before.rise - 1) : 0;
        return [key, { position, bestLap: driver.bestLap, rise }];
      })));
    }).catch(() => { /* se conserva la tabla anterior */ });
  }, [live]);
  return table;
}

// Cuando cambia el orden, cada fila se desliza desde el lugar que ocupaba.
function useRowSlide(listRef, ids) {
  const previous = useRef(null);
  const order = ids.join();
  useLayoutEffect(() => {
    const before = previous.current;
    const current = order ? order.split(',') : [];
    previous.current = current;
    if (!before || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    [...listRef.current.children].forEach((row, index) => {
      const from = before.indexOf(current[index]);
      if (from < 0 || from === index) return;
      row.animate([{ transform: `translateY(${(from - index) * row.offsetHeight}px)` }, { transform: 'none' }], { duration: 1500, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
    });
  }, [listRef, order]);
}

// Columna con los pilotos conectados, en pista o en boxes, en el orden de Tiempos en vivo. Con muchos se achican las filas para que entren sin desplazar la lista.
export function LiveDrivers({ live, focusId, onHover, onSelect, onClear }) {
  const table = useTimingTable(live);
  const cars = live.cars.map(car => ({ ...car, ...table.get(driverNameKey(car.gameName)) })).sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity) || 0);
  const many = cars.length >= COMPACT_ROWS_FROM;
  const listRef = useRef(null);
  const panelRef = useRef(null);
  useOutsideTap(panelRef, onClear);
  useRowSlide(listRef, table.size ? cars.map(car => car.id) : []);
  return <aside ref={panelRef} className="live-drivers w-full shrink-0 bg-black/70 font-display backdrop-blur-md lg:w-56 xl:w-60" aria-label="Pilotos conectados">
    <div className="flex items-center gap-2 bg-racing-red px-3 py-1.5 text-white"><span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-white"/><span className="text-sm font-bold uppercase tracking-wide">En vivo</span><span className="ml-auto text-sm font-semibold tabular-nums">{live.cars.length} {live.cars.length === 1 ? 'conectado' : 'conectados'}</span></div>
    <ul ref={listRef} style={{ '--rows': cars.length }} className="live-drivers-list grid grid-cols-1 px-1 py-1.5">
      {cars.map(car => <li key={car.id} className={`relative min-w-0 ${car.rise ? 'live-driver-rise z-10' : ''}`}><button type="button" aria-pressed={focusId === car.id} title={car.name} onClick={() => onSelect(car.id)} onPointerEnter={event => { if (event.pointerType === 'mouse') onHover(car.id); }} onPointerLeave={() => onHover(null)} className={`flex h-full w-full items-center border-b border-white/10 px-1 text-left leading-none tabular-nums transition-colors gap-1.5 ${many ? 'text-sm lg:text-[13px]' : 'text-sm'} ${focusId === car.id ? 'bg-white/20' : 'hover:bg-white/10'}`}>
        <span className="flex w-2.5 shrink-0 justify-center">{car.rise ? <svg key={car.position} viewBox="0 0 10 10" className="live-driver-arrow h-2.5 w-2.5 fill-[#2ee66b]" role="img" aria-label="Subió de posición"><path d="M5 0 10 6H7v4H3V6H0Z"/></svg> : null}</span>
        <span className={`w-4 shrink-0 text-right font-bold ${car.rise ? 'text-[#2ee66b]' : 'text-gray-400'}`}>{car.position ?? '–'}</span>
        <span className="flex h-[85%] w-5 shrink-0 items-center justify-center">{car.logo ? <img src={car.logo} alt="" className="max-h-full max-w-full object-contain" onError={event => { event.currentTarget.style.display = 'none'; }}/> : null}</span>
        <span className={`min-w-0 flex-1 truncate font-semibold uppercase ${car.pits ? 'text-gray-400' : 'text-white'}`}>{car.surname}</span>
        {car.pits ? <span className="shrink-0 bg-white/15 px-1 py-0.5 text-[10px] font-bold text-gray-200">BOX</span> : null}
        <span className={`shrink-0 font-semibold ${!car.bestLap ? 'text-gray-500' : car.position === 1 ? 'text-[#c77dff]' : 'text-yellow-300'}`}>{car.bestLap ? formatLapMs(Math.round(car.bestLap / 1e6)) : 'S/TIEMPO'}</span>
      </button></li>)}
    </ul>
  </aside>;
}

export function useDrawing(url) {
  const [state, setState] = useState(null);
  useEffect(() => {
    if (!url) return undefined;
    let active = true;
    loadDrawing(url).then(drawing => { if (active) setState({ url, drawing }); });
    return () => { active = false; };
  }, [url]);
  return state?.url === url ? state : null;
}

// Circuito sin recorrido cargado: los autos se dibujan sobre el mismo PNG del trazado.
export function useDrawingPlacement(drawingUrl, live) {
  const [placement, setPlacement] = useState(null);
  const key = drawingUrl && live ? `${drawingUrl}|${live.map.key}` : '';
  const liveRef = useRef(live);
  useEffect(() => { liveRef.current = live; }, [live]);
  useEffect(() => {
    if (!key) return undefined;
    let active = true;
    loadPlacement(drawingUrl, liveRef.current.championshipId, liveRef.current.map).then(result => { if (active) setPlacement(result ? { key, ...result } : null); });
    return () => { active = false; };
  }, [key, drawingUrl]);
  return placement?.key === key ? placement : null;
}

export function TrackDrawing({ drawing, label, live, placement, focusId = null, className }) {
  const { box, unit } = drawing;
  const pad = unit * 4;
  return <svg viewBox={`${box.x - pad} ${box.y - pad} ${box.width + pad * 2} ${box.height + pad * 2}`} className={`overflow-visible ${className}`} role="img" aria-label={label}>
    <image href={drawing.url} width={drawing.imageWidth} height={drawing.imageHeight}/>
    {placement ? <LiveCars live={live} project={placement.project} focusId={focusId}/> : null}
  </svg>;
}
