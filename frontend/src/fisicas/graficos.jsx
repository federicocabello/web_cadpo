import { useRef, useState } from 'react';
import { CV } from './calculos';
import { format } from './campos';

const NOW = '#93c5fd';
const BEFORE = '#a1a1aa';
const GRID = '#2a2d35';
const TEXT = '#b3b8c2';

const niceStep = (max, count) => { const raw = max / count; const base = 10 ** Math.floor(Math.log10(raw)); return [1, 2, 2.5, 5, 10].map(item => item * base).find(item => item >= raw); };
const ticks = (max, count) => { const step = niceStep(max, count); return Array.from({ length: Math.floor(max / step + 0.001) + 1 }, (_, index) => index * step); };

const W = 860;
const M = { left: 52, right: 16, top: 16, bottom: 30 };

function Frame({ height, maxX, maxY, unitX, title, children, svgRef, ...events }) {
  const x = value => M.left + (value / maxX) * (W - M.left - M.right);
  const y = value => height - M.bottom - (value / maxY) * (height - M.top - M.bottom);
  return (
    <svg ref={svgRef} viewBox={`0 0 ${W} ${height}`} role="img" aria-label={title} className="block h-auto w-full touch-none select-none" {...events}>
      {ticks(maxY, 4).map(value => <g key={`y${value}`}><line x1={M.left} x2={W - M.right} y1={y(value)} y2={y(value)} stroke={GRID} /><text x={M.left - 8} y={y(value) + 4} textAnchor="end" fontSize="13" fill={TEXT}>{format(value)}</text></g>)}
      {ticks(maxX, 8).map(value => <text key={`x${value}`} x={x(value)} y={height - 9} textAnchor="middle" fontSize="13" fill={TEXT}>{format(value)}</text>)}
      <text x={W - M.right} y={M.top - 3} textAnchor="end" fontSize="13" fill={TEXT}>{unitX}</text>
      {children({ x, y })}
    </svg>
  );
}

const Legend = ({ changed }) => (
  <p className="flex gap-5 text-sm text-gray-300">
    <span className="flex items-center gap-2"><span className="h-0.5 w-6" style={{ background: NOW }} />Ahora</span>
    {changed ? <span className="flex items-center gap-2"><span className="w-6 border-t-2 border-dashed" style={{ borderColor: BEFORE }} />Antes</span> : null}
  </p>
);

/** Potencia y torque, uno arriba del otro. Los puntos del torque se arrastran para arriba y para abajo. */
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
    const px = ((event.clientX - box.left) / box.width) * W;
    const py = ((event.clientY - box.top) / box.height) * height;
    return { rpm: Math.min(engine.limiter, Math.max(0, ((px - M.left) / (W - M.left - M.right)) * maxRpm)), value: Math.max(0, ((height - M.bottom - py) / (height - M.top - M.bottom)) * max) };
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
      {charts.map(chart => (
        <figure key={chart.id}>
          <figcaption className="mb-1 text-sm font-semibold text-gray-100">{chart.title} ({chart.unit})</figcaption>
          <Frame height={chart.height} maxX={maxRpm} maxY={chart.max} unitX="RPM" title={`${chart.title} según las RPM`} svgRef={chart.id === 'nm' ? torqueSvg : undefined}
            onPointerMove={event => { const at = place(event, event.currentTarget, chart.height, chart.max); if (drag) setDrag({ ...drag, nm: at.value }); else setHover(Math.round(at.rpm / 10) * 10); }}
            onPointerLeave={() => setHover(null)}
            onPointerUp={() => { if (drag) { onPoint(drag.index, Math.round(drag.nm * 10) / 10); setDrag(null); } }}
            onPointerCancel={() => setDrag(null)}>
            {({ x, y }) => (
              <>
                <line x1={x(engine.limiter)} x2={x(engine.limiter)} y1={M.top} y2={chart.height - M.bottom} stroke="#f87171" strokeDasharray="4 4" />
                <text x={x(engine.limiter) - 6} y={M.top + 11} textAnchor="end" fontSize="12" fill="#fca5a5">Limitador</text>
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
      ))}
    </div>
  );
}

/** RPM según la velocidad en cada marcha, pasando los cambios en el mejor punto. */
export function GearChart({ gearbox, before, limiter, beforeLimiter, changed }) {
  const maxSpeed = Math.max(60, ...gearbox.gears.map(gear => gear.max), ...before.gears.map(gear => gear.max)) * 1.05;
  const maxRpm = Math.max(limiter, beforeLimiter) * 1.1;
  const saw = (box, top, x, y) => box.gears.filter(gear => gear.max > 0).flatMap((gear, index, list) => {
    const start = index ? list[index - 1].shiftSpeed : 0;
    const rpm = speed => (speed / gear.max) * top;
    const last = index === list.length - 1;
    return [[start, rpm(start)], last ? [gear.max, top] : [gear.shiftSpeed, gear.shift]];
  }).map(([speed, rpm]) => `${x(speed).toFixed(1)},${y(rpm).toFixed(1)}`).join(' ');
  return (
    <div className="space-y-2">
      <Legend changed={changed} />
      <Frame height={300} maxX={maxSpeed} maxY={maxRpm} unitX="km/h" title="RPM según la velocidad en cada marcha">
        {({ x, y }) => (
          <>
            {changed ? <polyline points={saw(before, beforeLimiter, x, y)} fill="none" stroke={BEFORE} strokeWidth="2" strokeDasharray="7 5" /> : null}
            {gearbox.gears.map(gear => (gear.max > 0 ? <line key={gear.number} x1={x(0)} y1={y(0)} x2={x(gear.max)} y2={y(limiter)} stroke={NOW} strokeOpacity="0.25" /> : null))}
            <polyline points={saw(gearbox, limiter, x, y)} fill="none" stroke={NOW} strokeWidth="2.5" strokeLinejoin="round" />
            {gearbox.gears.map(gear => (gear.max > 0 ? <text key={gear.number} x={x(gear.max)} y={y(limiter) - 7} textAnchor="middle" fontSize="14" fontWeight="700" fill="#e5e7eb">{gear.number}ª</text> : null))}
          </>
        )}
      </Frame>
    </div>
  );
}
