import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CV, finalForTop, ratioForDrop, ratioForTop, ratiosForRow } from './calculos';
import { format } from './campos';

const NOW = '#93c5fd';
const BEFORE = '#a1a1aa';
const GRID = '#2a2d35';
const MOUSE = '#f472b6'; // las líneas que siguen al mouse
const TEXT = '#d1d5db';

const niceStep = (max, count) => { const raw = max / count; const base = 10 ** Math.floor(Math.log10(raw)); return [1, 2, 2.5, 5, 10].map(item => item * base).find(item => item >= raw); };
const ticks = (max, count) => { const step = niceStep(max, count); return Array.from({ length: Math.floor(max / step + 0.001) + 1 }, (_, index) => index * step); };

const M = { left: 56, right: 20, top: 16, bottom: 28 };

/** El dibujo mide lo mismo que su lugar en la pantalla: así las letras no se agrandan ni se achican con el ancho. */
function Frame({ height, maxX, maxY, title, children, svgRef, rpmLines, ...events }) {
  const box = useRef(null);
  const [W, setWidth] = useState(600);
  useLayoutEffect(() => {
    const measure = () => setWidth(Math.max(240, Math.round(box.current.clientWidth)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);
  const x = value => M.left + (value / maxX) * (W - M.left - M.right);
  const y = value => height - M.bottom - (value / maxY) * (height - M.top - M.bottom);
  // Una línea cada 500 RPM, más marcada en los miles. Si no entran todos los números, quedan solo los miles.
  const tight = y(0) - y(500) < 17;
  const lines = rpmLines ? Array.from({ length: Math.floor(maxY / 500) + 1 }, (_, index) => index * 500) : [];
  return (
    <div ref={box}><svg ref={svgRef} viewBox={`0 0 ${W} ${height}`} height={height} role="img" aria-label={title} className="block w-full touch-none select-none" {...events}>
      {lines.map(value => { const whole = value % 1000 === 0; return <g key={`y${value}`}><line x1={M.left} x2={W - M.right} y1={y(value)} y2={y(value)} stroke={whole ? '#4b5060' : '#31343d'} />{whole || !tight ? <text x={M.left - 8} y={y(value) + 4} textAnchor="end" fontSize="13" fill={whole ? '#e5e7eb' : '#a1a1aa'}>{format(value)}</text> : null}</g>; })}
      {(rpmLines ? [] : ticks(maxY, 4)).map(value => <g key={`y${value}`}><line x1={M.left} x2={W - M.right} y1={y(value)} y2={y(value)} stroke={GRID} /><text x={M.left - 8} y={y(value) + 4} textAnchor="end" fontSize="14" fill={TEXT}>{format(value)}</text></g>)}
      {ticks(maxX, Math.min(10, Math.max(3, Math.floor(W / 75)))).map(value => <text key={`x${value}`} x={x(value)} y={height - 9} textAnchor="middle" fontSize="14" fill={TEXT}>{format(value)}</text>)}
      {children({ x, y })}
    </svg></div>
  );
}

const Legend = ({ changed }) => (
  <p className="flex gap-5 text-sm text-gray-300">
    <span className="flex items-center gap-2"><span className="h-0.5 w-6" style={{ background: NOW }} />Ahora</span>
    {changed ? <span className="flex items-center gap-2"><span className="w-6 border-t-2 border-dashed" style={{ borderColor: BEFORE }} />Antes</span> : null}
  </p>
);

/** Potencia y torque, uno al lado del otro si entran. Los puntos del torque se arrastran para arriba y para abajo. */
export function EngineCharts({ engine, before, changed, onPoint }) {
  const [hover, setHover] = useState(null);
  const [drag, setDrag] = useState(null); // { index, nm }
  const torqueSvg = useRef(null);
  const maxRpm = Math.ceil(Math.max(engine.limiter, before.limiter) * 1.04 / 500) * 500;
  const maxCv = Math.max(engine.peak.cv, before.peak.cv) * 1.12 || 1;
  const maxNm = Math.max(engine.peak.nm, before.peak.nm, ...engine.table.filter(([rpm]) => rpm >= 0 && rpm <= maxRpm).map(([, nm]) => nm)) * 1.12 || 1;
  const path = (source, value, x, y) => { const out = []; for (let rpm = Math.max(0, source.table[0]?.[0] || 0); rpm <= source.limiter; rpm += 50) out.push(`${x(rpm).toFixed(1)},${y(Math.max(0, value(source.torque(rpm), rpm))).toFixed(1)}`); return out.join(' '); };
  const place = (event, svg, height, max) => {
    const box = svg.getBoundingClientRect();
    const px = ((event.clientX - box.left) / box.width) * box.width;
    const py = ((event.clientY - box.top) / box.height) * height;
    return { rpm: Math.min(engine.limiter, Math.max(0, ((px - M.left) / (box.width - M.left - M.right)) * maxRpm)), value: Math.max(0, ((height - M.bottom - py) / (height - M.top - M.bottom)) * max) };
  };
  const charts = [
    { id: 'cv', title: 'Potencia', unit: 'CV', max: maxCv, height: 260, value: (nm, rpm) => (nm * rpm) / CV },
    { id: 'nm', title: 'Torque', unit: 'Nm', max: maxNm, height: 260, value: nm => nm },
  ];
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Legend changed={changed} />
        <p className="min-h-5 text-sm tabular-nums text-gray-200" aria-live="off">{drag ? `${format(engine.table[drag.index][0])} RPM: ${format(drag.nm, 1)} Nm` : hover ? `${format(hover)} RPM: ${format((engine.torque(hover) * hover) / CV, 1)} CV y ${format(engine.torque(hover), 1)} Nm` : 'Pasá el mouse para ver los valores'}</p>
      </div>
      <div className="grid gap-x-8 gap-y-5 lg:grid-cols-2">{charts.map(chart => (
        <figure key={chart.id}>
          <figcaption className="mb-1 font-semibold text-gray-100">{chart.title} en {chart.unit}, según las RPM</figcaption>
          <Frame height={chart.height} maxX={maxRpm} maxY={chart.max} title={`${chart.title} según las RPM`} svgRef={chart.id === 'nm' ? torqueSvg : undefined}
            onPointerMove={event => { const at = place(event, event.currentTarget, chart.height, chart.max); if (drag) setDrag({ ...drag, nm: at.value }); else setHover(Math.round(at.rpm / 10) * 10); }}
            onPointerLeave={() => setHover(null)}
            onPointerUp={() => { if (drag) { onPoint(drag.index, Math.round(drag.nm * 10) / 10); setDrag(null); } }}
            onPointerCancel={() => setDrag(null)}>
            {({ x, y }) => (
              <>
                <line x1={x(engine.limiter)} x2={x(engine.limiter)} y1={M.top} y2={chart.height - M.bottom} stroke="#f87171" strokeDasharray="4 4" />
                <text x={x(engine.limiter) - 6} y={chart.height - M.bottom - 9} textAnchor="end" fontSize="14" fill="#fca5a5">Limitador</text>
                {changed ? <polyline points={path(before, chart.value, x, y)} fill="none" stroke={BEFORE} strokeWidth="2" strokeDasharray="7 5" /> : null}
                <polyline points={path(engine, chart.value, x, y)} fill="none" stroke={NOW} strokeWidth="2.5" strokeLinejoin="round" />
                {hover && !drag ? <><line x1={x(hover)} x2={x(hover)} y1={M.top} y2={chart.height - M.bottom} stroke="#71717a" /><circle cx={x(hover)} cy={y(chart.value(engine.torque(hover), hover))} r="5" fill={NOW} stroke="#0b0b0d" strokeWidth="2" /></> : null}
                {chart.id === 'nm' ? engine.table.map(([rpm, nm], index) => (rpm < 0 || rpm > maxRpm ? null : (
                  <g key={`${rpm}-${index}`} className="cursor-ns-resize" onPointerDown={event => { event.preventDefault(); torqueSvg.current.setPointerCapture(event.pointerId); setDrag({ index, nm }); }}>
                    <circle cx={x(rpm)} cy={y(Math.max(0, drag?.index === index ? drag.nm : nm))} r="13" fill="transparent" />
                    <circle cx={x(rpm)} cy={y(Math.max(0, drag?.index === index ? drag.nm : nm))} r={drag?.index === index ? 7 : 4.5} fill="#0b0b0d" stroke={NOW} strokeWidth="2" />
                  </g>
                ))) : null}
              </>
            )}
          </Frame>
        </figure>
      ))}</div>
    </div>
  );
}

const BAND = '#4ade80';
const DAMAGE = '#f87171';
const HALO = { stroke: '#18181b', strokeWidth: 4, paintOrder: 'stroke' };

export const GearLegend = ({ changed, damage }) => (
  <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
    <Legend changed={changed} />
    <span className="flex items-center gap-2 text-sm text-gray-300"><span className="h-3 w-6" style={{ background: BAND, opacity: 0.35 }} />Zona fuerte del motor</span>
    <span className="flex items-center gap-2 text-sm text-gray-300">{damage.on ? <><span className="h-3 w-6" style={{ background: DAMAGE, opacity: 0.45 }} />El motor se daña desde {format(damage.rpm)} RPM</> : 'Este motor no se daña por vueltas'}</span>
  </div>
);

// El alto que entra en la pantalla junto con lo que lo rodea, para verlo siempre entero mientras se cambian las relaciones.
function useChartHeight() {
  const measure = () => (window.innerWidth < 1024 ? Math.max(230, Math.min(340, window.innerHeight * 0.38)) : Math.max(270, Math.min(460, window.innerHeight - 330)));
  const [height, setHeight] = useState(measure);
  useEffect(() => { const update = () => setHeight(measure()); window.addEventListener('resize', update); return () => window.removeEventListener('resize', update); }, []);
  return Math.round(height);
}

/**
 * RPM según la velocidad en cada marcha, pasando los cambios en el mejor punto.
 * Se arrastra: el punto de arriba de cada marcha (hasta dónde llega), el de abajo (a cuántas RPM entra)
 * y la barra del final, que estira o achica toda la caja. drag: { kind, number, ratio, offset, from }; number 0 es el final.
 * Con wholeRow se corre junta toda la fila del punto, y drag lleva además ratios: las relaciones de todas las marchas.
 */
export function GearChart({ engine, saved, gearbox, reference, changed, air, band, damage, wholeRow, drag, onDrag, onDone }) {
  const svg = useRef(null);
  const { limiter } = engine;
  const height = useChartHeight();
  const [mouseAt, setMouseAt] = useState(null); // { speed, rpm }: dónde está el mouse, para marcar esas RPM
  // La escala sale de la caja guardada: si siguiera al punto, se escaparía del mouse.
  const maxSpeed = Math.max(60, (air || 0) / 1.1, ...saved.gears.map(gear => gear.max), ...reference.gearbox.gears.map(gear => gear.max)) * 1.15;
  const maxRpm = Math.max(Math.max(limiter, reference.limiter) * 1.3, damage.on ? damage.rpm + 600 : 0);
  const saw = (box, top, x, y) => box.gears.filter(gear => gear.max > 0).flatMap((gear, index, list) => {
    const start = index ? list[index - 1].shiftSpeed : 0;
    const rpm = speed => (speed / gear.max) * top;
    const last = index === list.length - 1;
    return [[start, rpm(start)], last ? [gear.max, top] : [gear.shiftSpeed, gear.shift]];
  }).map(([speed, rpm]) => `${x(speed).toFixed(1)},${y(rpm).toFixed(1)}`).join(' ');
  const at = event => {
    const box = svg.current.getBoundingClientRect();
    return { speed: ((event.clientX - box.left - M.left) / (box.width - M.left - M.right)) * maxSpeed, rpm: ((height - M.bottom - (event.clientY - box.top)) / (height - M.top - M.bottom)) * maxRpm };
  };
  const pointsOf = (box, top) => box.gears.flatMap(({ number, ratio, max }, index) => {
    if (!(ratio > 0)) return [];
    const previous = box.gears[index - 1];
    return [{ number, kind: 'top', speed: max, rpm: top }, ...(previous?.drop ? [{ number, kind: 'drop', speed: previous.shiftSpeed, rpm: previous.drop }] : [])];
  });
  const points = pointsOf(gearbox, limiter);
  const last = gearbox.gears.at(-1);
  const start = (event, point) => {
    event.preventDefault();
    svg.current.setPointerCapture(event.pointerId);
    const mouse = at(event);
    onDrag({ number: point.number, kind: point.kind, from: point, offset: point.kind === 'drop' ? point.rpm - mouse.rpm : point.speed - mouse.speed, ratio: point.number === 0 ? saved.final : saved.ratios[point.number - 1], ...(wholeRow && point.number ? { ratios: saved.ratios } : {}) });
  };
  const move = event => {
    const mouse = at(event);
    const inside = mouse.rpm >= 0 && mouse.rpm <= maxRpm && mouse.speed >= 0 && mouse.speed <= maxSpeed;
    setMouseAt(inside ? mouse : null);
    if (!drag) return;
    const speed = Math.min(maxSpeed, mouse.speed + drag.offset);
    if (drag.ratios) {
      onDrag({ ...drag, ratios: ratiosForRow(engine, saved, drag.kind, drag.kind === 'top' ? speed - drag.from.speed : mouse.rpm + drag.offset - drag.from.rpm, maxSpeed) });
      return;
    }
    const ratio = drag.kind === 'final' ? finalForTop(engine, saved, Math.max(maxSpeed * 0.2, speed)) : drag.kind === 'top' ? ratioForTop(engine, saved, drag.number, speed) : ratioForDrop(engine, saved, drag.number, mouse.rpm + drag.offset);
    onDrag({ ...drag, ratio });
  };
  const now = drag?.number ? gearbox.gears[drag.number - 1] : null;
  const entry = drag?.number ? gearbox.gears[drag.number - 2]?.drop : null;
  const row = drag?.ratios ? points.filter(point => point.kind === drag.kind) : null;
  const was = drag?.kind === 'drop' ? `entraba a ${format(drag.from.rpm)} RPM` : `llegaba a ${format(drag?.from.speed)} km/h`;
  // Mientras se arrastra marca el punto y no el mouse: puede haber llegado a su límite.
  const held = drag?.number ? points.find(point => point.kind === drag.kind && point.number === drag.number) : drag ? { kind: 'top', speed: last?.max } : null;
  const markedRpm = drag ? (held?.kind === 'drop' ? held.rpm : null) : mouseAt ? Math.round(mouseAt.rpm / 10) * 10 : null;
  const markedSpeed = drag ? (held?.speed ?? null) : mouseAt?.speed ?? null;
  return (
    <div className="space-y-1">
      <Frame rpmLines height={height} maxX={maxSpeed} maxY={maxRpm} title="RPM según la velocidad en cada marcha" svgRef={svg} onPointerMove={move} onPointerLeave={() => setMouseAt(null)} onPointerUp={() => drag && onDone(drag)} onPointerCancel={() => { setMouseAt(null); onDrag(null); }}>
        {({ x, y }) => {
          const wide = x(maxSpeed) - x(0) > 440;
          const barY = y(limiter) - (wide ? 58 : 36);
          return (
            <>
              <rect x={x(0)} width={x(maxSpeed) - x(0)} y={y(band.high)} height={Math.max(0, y(band.low) - y(band.high))} fill={BAND} fillOpacity="0.1" />
              {damage.on ? (
                <g data-zone="damage">
                  <rect x={x(0)} width={x(maxSpeed) - x(0)} y={y(maxRpm)} height={Math.max(0, y(damage.rpm) - y(maxRpm))} fill={DAMAGE} fillOpacity="0.16" />
                  <line x1={x(0)} x2={x(maxSpeed)} y1={y(damage.rpm)} y2={y(damage.rpm)} stroke={DAMAGE} strokeWidth="2" />
                  <text x={x(maxSpeed) - 6} y={y(maxRpm) + 15} textAnchor="end" fontSize="14" fontWeight="700" fill="#fca5a5" {...HALO}>Se daña desde {format(damage.rpm)}</text>
                </g>
              ) : null}
              {air ? <><line x1={x(air)} x2={x(air)} y1={y(limiter)} y2={y(0)} stroke="#fbbf24" strokeDasharray="4 4" /><text x={x(air) - 6} y={y(0) - 9} textAnchor="end" fontSize="14" fill="#fcd34d" {...HALO}>{wide ? 'Máxima por el aire' : 'Aire'}: {format(air)}</text></> : null}
              {changed ? <polyline points={saw(reference.gearbox, reference.limiter, x, y)} fill="none" stroke={BEFORE} strokeWidth="2" strokeDasharray="7 5" /> : null}
              {changed ? pointsOf(reference.gearbox, reference.limiter).map(({ number, kind, speed, rpm }) => <circle key={`${kind}${number}`} cx={x(speed)} cy={y(rpm)} r="3.5" fill={BEFORE} />) : null}
              {gearbox.gears.map(gear => (gear.max > 0 ? <line key={gear.number} x1={x(0)} y1={y(0)} x2={x(gear.max)} y2={y(limiter)} stroke={NOW} strokeOpacity={drag?.number === gear.number ? 0.7 : 0.2} /> : null))}
              <polyline points={saw(gearbox, limiter, x, y)} fill="none" stroke={NOW} strokeWidth="2.5" strokeLinejoin="round" />

              {last?.max > 0 ? (
                <g data-point="final" className="cursor-ew-resize" onPointerDown={event => start(event, { number: 0, kind: 'final', speed: last.max, rpm: limiter })}>
                  <title>Final: estira o achica toda la caja</title>
                  <line x1={x(0)} x2={x(last.max)} y1={barY} y2={barY} stroke="#c4b5fd" strokeWidth="2" />
                  <rect x={x(last.max) - 16} y={barY - 16} width="32" height="32" fill="transparent" />
                  <rect x={x(last.max) - 8} y={barY - 8} width="16" height="16" fill={drag?.kind === 'final' ? '#c4b5fd' : '#0b0b0d'} stroke="#c4b5fd" strokeWidth="2" />
                  <text x={x(0) + 4} y={barY - 8} fontSize="15" fontWeight="700" fill="#ddd6fe">Final {format(gearbox.final, 3)}</text>
                </g>
              ) : null}

              {drag ? (() => {
                const from = row ? pointsOf(saved, limiter).filter(point => point.kind === drag.kind) : [drag.from];
                return <g pointerEvents="none">{from.map(({ number, speed, rpm }) => <circle key={number} cx={x(speed)} cy={drag.kind === 'final' ? barY : y(rpm)} r="6" fill="none" stroke="#e5e7eb" strokeWidth="2" strokeDasharray="3 3" />)}</g>;
              })() : null}

              {markedRpm === null ? null : (
                <g data-mark={Math.round(markedRpm)} pointerEvents="none">
                  <line x1={x(0)} x2={x(maxSpeed)} y1={y(markedRpm)} y2={y(markedRpm)} stroke={MOUSE} />
                  <rect x="1" y={y(markedRpm) - 10} width={M.left - 3} height="20" fill={MOUSE} />
                  <text x={M.left / 2} y={y(markedRpm) + 5} textAnchor="middle" fontSize="13" fontWeight="700" fill="#0b0b0d">{format(markedRpm)}</text>
                </g>
              )}
              {markedSpeed === null ? null : (
                <g data-mark-speed={Math.round(markedSpeed)} pointerEvents="none">
                  <line x1={x(markedSpeed)} x2={x(markedSpeed)} y1={y(maxRpm)} y2={y(0)} stroke={MOUSE} />
                  <rect x={x(markedSpeed) - 20} y={y(0) + 4} width="40" height="20" fill={MOUSE} />
                  <text x={x(markedSpeed)} y={y(0) + 19} textAnchor="middle" fontSize="13" fontWeight="700" fill="#0b0b0d">{format(markedSpeed)}</text>
                </g>
              )}

              {points.map(({ number, kind, speed, rpm }) => {
                const active = drag?.kind === kind && (Boolean(row) || drag.number === number);
                return (
                  <g key={`${kind}${number}`} data-point={`${kind}${number}`} className={kind === 'top' ? 'cursor-ew-resize' : 'cursor-ns-resize'} onPointerDown={event => start(event, { number, kind, speed, rpm })}>
                    <title>{kind === 'top' ? `Hasta dónde llega la ${number}ª` : `A cuántas RPM entra la ${number}ª`}</title>
                    <circle cx={x(speed)} cy={y(rpm)} r="14" fill="transparent" />
                    <circle cx={x(speed)} cy={y(rpm)} r={active ? 8 : 5.5} fill={active ? NOW : '#0b0b0d'} stroke={NOW} strokeWidth="2" />
                    {kind === 'top'
                      ? <><text x={x(speed)} y={y(rpm) - (wide ? 28 : 12)} textAnchor="middle" fontSize="15" fontWeight="700" fill="#e5e7eb">{number}ª</text>{wide ? <text x={x(speed)} y={y(rpm) - 12} textAnchor="middle" fontSize="14" fill={TEXT}>{format(speed)}</text> : null}</>
                      : <text x={x(speed)} y={y(rpm) + 22} textAnchor="middle" fontSize="14" fill="#e5e7eb" {...HALO}>{format(rpm)}</text>}
                  </g>
                );
              })}
            </>
          );
        }}
      </Frame>
      {/* Va abajo: arriba, al cambiar de largo, correría el gráfico mientras se arrastra. */}
      {row ? (
        <p className="min-h-10 text-sm font-semibold tabular-nums text-gray-100">{drag.kind === 'drop' ? 'Entran a' : 'Llegan a'} {row.map(({ number, speed, rpm }) => `${number}ª ${format(drag.kind === 'drop' ? rpm : speed)}`).join(' · ')} {drag.kind === 'drop' ? `RPM. La ${last.number}ª llega a ${format(last.max)} km/h` : 'km/h'} (antes {format(saved.gears.at(-1).max)})</p>
      ) : drag
        ? <p className="min-h-10 text-sm font-semibold tabular-nums text-gray-100">{drag.number
          ? <>{drag.number}ª: relación {format(now.ratio, 3)}{entry ? ` · entra a ${format(entry)} RPM` : ''}{now.drop ? ` · la ${drag.number + 1}ª entra a ${format(now.drop)} RPM` : ''} · llega a {format(now.max)} km/h</>
          : <>Final {format(gearbox.final, 3)} · la {last.number}ª llega a {format(last.max)} km/h</>} (antes {was})</p>
        : mouseAt ? <p className="min-h-10 text-sm font-semibold tabular-nums text-gray-100">{format(markedRpm)} RPM a {format(mouseAt.speed)} km/h</p>
        : <p className="min-h-10 text-sm text-gray-400">Arrastrá los puntos o la barra violeta, o cambiá los números: el gráfico se mueve con vos.</p>}
    </div>
  );
}
