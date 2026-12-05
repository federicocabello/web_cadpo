// Convierte los archivos de una pista de Assetto Corsa en el recorrido que usa la web.
// Alcanza con ai\fast_lane.ai; data\sections.ini define las curvas y, si los trae, los sectores.

const MIN_STEP = 8; // metros entre puntos
const MAX_POINTS = 1500;

const readAiLine = async blob => {
  const view = new DataView(await blob.arrayBuffer());
  if (view.byteLength < 20 || view.getInt32(0, true) !== 7) throw new Error('El archivo fast_lane.ai no tiene un formato válido.');
  const count = view.getInt32(4, true);
  if (count < 50 || 16 + count * 20 + 4 > view.byteLength) throw new Error('El archivo fast_lane.ai está incompleto.');
  const float = offset => view.getFloat32(offset, true);
  let offset = 16;
  const points = [];
  for (let i = 0; i < count; i += 1, offset += 20) points.push({ x: float(offset), y: float(offset + 4), z: float(offset + 8), d: float(offset + 12) });
  const extra = view.getInt32(offset, true);
  offset += 4;
  for (let i = 0; i < count && extra === count && offset + 72 <= view.byteLength; i += 1, offset += 72) {
    Object.assign(points[i], { v: float(offset), left: float(offset + 20), right: float(offset + 24) });
  }
  return points;
};

// Curvas del sections.ini, sin las rectas. El número lo da el orden: "T1", "Curva 1" o "1" no son nombres.
const readSections = text => String(text || '').split(/\[SECTION_\d+\]/i).slice(1).map(block => ({
  from: Number(block.match(/^\s*IN\s*=\s*([\d.]+)/im)?.[1]),
  to: Number(block.match(/^\s*OUT\s*=\s*([\d.]+)/im)?.[1]),
  name: (block.match(/^\s*TEXT[ \t]*=[ \t]*(.*?)[ \t]*$/im)?.[1] || '').replace(/^(T|Curva)?\s*\d+\s*/i, ''),
})).filter(section => section.from >= 0 && section.to > section.from && section.to <= 1 && !/recta|meta|straight/i.test(section.name))
  .sort((a, b) => a.from - b.from);

// Cortes de sector guardados como comentario: "; SECTORES=0.2467,0.7412".
const readSectors = text => {
  const cuts = (String(text || '').match(/^\s*;\s*SECTORES\s*=\s*([\d.,\s]+?)\s*$/im)?.[1] || '').split(',').map(Number);
  return cuts.every((cut, i) => cut > (cuts[i - 1] ?? 0.02) && cut < 0.98) ? cuts : [];
};

const smooth = (values, radius) => values.map((_, index) => {
  let sum = 0;
  for (let k = -radius; k <= radius; k += 1) sum += values[(index + k + values.length) % values.length];
  return sum / (radius * 2 + 1);
});

const resample = raw => {
  const last = raw.at(-1);
  const gap = Math.hypot(raw[0].x - last.x, raw[0].z - last.z);
  if (gap > 80) throw new Error('El fast_lane.ai no cierra la vuelta: tiene que empezar y terminar en la meta.');
  const length = last.d + gap;
  const closed = [...raw, { ...raw[0], d: length }];
  const count = Math.min(MAX_POINTS, Math.round(length / MIN_STEP));
  const points = [];
  let k = 0;
  for (let i = 0; i < count; i += 1) {
    const d = (length * i) / count;
    while (k < closed.length - 2 && closed[k + 1].d <= d) k += 1;
    const a = closed[k]; const b = closed[k + 1];
    const t = b.d > a.d ? (d - a.d) / (b.d - a.d) : 0;
    const mix = key => (a[key] || 0) + ((b[key] || 0) - (a[key] || 0)) * t;
    points.push({ x: mix('x'), y: mix('y'), z: mix('z'), v: mix('v'), left: mix('left'), right: mix('right') });
  }
  return { points, length };
};

// Busca las curvas en la línea o, si se indican sus tramos, mide esas.
const findCorners = (points, length, sections) => {
  const n = points.length;
  const step = length / n;
  const turn = points.map((p, i) => {
    const a = points[(i - 1 + n) % n]; const b = points[(i + 1) % n];
    const angle = Math.atan2(b.z - p.z, b.x - p.x) - Math.atan2(p.z - a.z, p.x - a.x);
    return Math.atan2(Math.sin(angle), Math.cos(angle));
  });
  const curvature = smooth(turn, 2).map(value => value / step);
  const groups = sections.map(({ from, to, name }) => ({ name, from: Math.round(from * n), to: Math.min(n - 1, Math.round(to * n)), start: from, end: to }));
  if (!groups.length) curvature.forEach((value, i) => {
    if (Math.abs(value) < 1 / 230) return;
    const sign = Math.sign(value);
    const last = groups.at(-1);
    if (last && last.sign === sign && i - last.to <= 5) last.to = i;
    else groups.push({ sign, from: i, to: i });
  });
  return groups.map(group => {
    let angle = 0; let apex = group.from;
    for (let i = group.from; i <= group.to; i += 1) {
      angle += curvature[i] * step;
      if (Math.abs(curvature[i]) > Math.abs(curvature[apex])) apex = i;
    }
    return { name: group.name || '', from: group.start ?? group.from / n, apex: apex / n, to: group.end ?? group.to / n, dir: angle > 0 ? 'D' : 'I', angle: Math.round(Math.abs(angle) * 180 / Math.PI) };
  }).filter(corner => sections.length || corner.angle >= 18);
};

const round = value => Number(value.toFixed(4));

// Los .ini pueden venir en UTF-8 o en la codificación de Windows.
export const readText = async blob => {
  const bytes = await blob.arrayBuffer();
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('windows-1252').decode(bytes); }
};

// Sin sectores en los archivos, conserva los del recorrido anterior si es la misma pista o propone tres
// partes iguales para ajustar a mano. También conserva los nombres escritos en el panel.
export const completeTrackData = (track, previous) => {
  const same = previous && Math.abs(previous.largo - track.largo) < track.largo * 0.03;
  const gap = (a, b) => Math.min(Math.abs(a - b), 1 - Math.abs(a - b));
  const oldName = corner => previous.curvas.filter(old => old.name && old.dir === corner.dir && gap(old.apex, corner.apex) < 0.012)
    .sort((a, b) => gap(a.apex, corner.apex) - gap(b.apex, corner.apex))[0]?.name || '';
  let sectorSource = 'partes';
  if (track.sectores.length) sectorSource = 'archivo';
  else if (same && previous.sectores.length) sectorSource = 'anterior';
  return {
    sectorSource,
    data: {
      ...track,
      sectores: { archivo: track.sectores, anterior: previous?.sectores, partes: [0.3333, 0.6667] }[sectorSource],
      curvas: same ? track.curvas.map(corner => ({ ...corner, name: corner.name || oldName(corner) })) : track.curvas,
    },
  };
};

// `files`: { ai: Blob, sections: texto }
export const buildTrackData = async ({ ai, sections = '' }, { pista = '', variante = '', giro = 0 } = {}) => {
  const { points, length } = resample(await readAiLine(ai));
  // La IA informa el lateral hasta el límite físico; se acota a un ancho de calzada creíble.
  const width = key => smooth(points.map(p => Math.min(7.5, Math.max(2, p[key] || 5))), 3).map(value => Math.round(value * 10));
  return {
    pista, variante, giro,
    largo: Math.round(length),
    sectores: readSectors(sections),
    curvas: findCorners(points, length, readSections(sections)).map((corner, index) => ({
      n: index + 1, name: corner.name, from: round(corner.from), apex: round(corner.apex), to: round(corner.to), dir: corner.dir, angle: corner.angle,
    })),
    x: points.map(p => Math.round(p.x * 10)), y: points.map(p => Math.round(p.y * 10)), z: points.map(p => Math.round(p.z * 10)),
    izq: width('left'), der: width('right'),
    v: points.map(p => Math.max(0, Math.round(p.v * 3.6))),
  };
};

const GRID = 128;

// Distancia de cada celda al dibujo blanco del PNG, para comparar formas.
export const readDrawing = ({ data, width, height }) => {
  const white = (x, y) => { const i = (y * width + x) * 4; return data[i + 3] > 150 && data[i] + data[i + 1] + data[i + 2] > 600; };
  let x0 = width; let x1 = -1; let y0 = height; let y1 = -1;
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) if (white(x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 - x0 < 20 && y1 - y0 < 20) return null;
  const scale = (GRID - 20) / Math.max(x1 - x0, y1 - y0);
  const distance = new Float32Array(GRID * GRID).fill(999);
  for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) if (white(x, y)) distance[Math.floor(10 + (y - y0) * scale) * GRID + Math.floor(10 + (x - x0) * scale)] = 0;
  const cells = [];
  distance.forEach((value, i) => { if (value === 0 && i % 3 === 0) cells.push([i % GRID, Math.floor(i / GRID)]); });
  const relax = (i, j, inside) => { if (inside) distance[i] = Math.min(distance[i], distance[j] + 1); };
  for (let i = 0; i < GRID * GRID; i += 1) { relax(i, i - 1, i % GRID > 0); relax(i, i - GRID, i >= GRID); }
  for (let i = GRID * GRID - 1; i >= 0; i -= 1) { relax(i, i + 1, i % GRID < GRID - 1); relax(i, i + GRID, i < GRID * (GRID - 1)); }
  return { distance, cells, box: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }, width: (x1 - x0) * scale, height: (y1 - y0) * scale };
};

// Busca el giro con el que el recorrido coincide con el dibujo. `error` bajo (menos de 2) = misma pista.
export const matchDrawing = (drawing, track) => {
  const count = track.x.length;
  const samples = Array.from({ length: 160 }, (_, i) => Math.floor((i * count) / 160)).map(i => [track.x[i], track.z[i]]);
  const evaluate = degrees => {
    const cos = Math.cos(degrees * Math.PI / 180); const sin = Math.sin(degrees * Math.PI / 180);
    const turned = samples.map(([x, z]) => [x * cos - z * sin, x * sin + z * cos]);
    const xs = turned.map(p => p[0]); const ys = turned.map(p => p[1]);
    const x0 = Math.min(...xs); const x1 = Math.max(...xs); const y0 = Math.min(...ys); const y1 = Math.max(...ys);
    const scale = Math.max(drawing.width, drawing.height) / Math.max(x1 - x0, y1 - y0);
    const placed = turned.map(([x, y]) => [10 + drawing.width / 2 + (x - (x0 + x1) / 2) * scale, 10 + drawing.height / 2 + (y - (y0 + y1) / 2) * scale]);
    const clamp = value => Math.max(0, Math.min(GRID - 1, Math.round(value)));
    const forward = placed.reduce((sum, [x, y]) => sum + drawing.distance[clamp(y) * GRID + clamp(x)], 0) / placed.length;
    const backward = () => drawing.cells.reduce((sum, [x, y]) => sum + Math.sqrt(Math.min(...placed.map(p => (p[0] - x) ** 2 + (p[1] - y) ** 2))), 0) / drawing.cells.length;
    return { forward, backward };
  };
  const coarse = Array.from({ length: 120 }, (_, i) => ({ degrees: i * 3, value: evaluate(i * 3).forward })).sort((a, b) => a.value - b.value)[0];
  let best = { giro: 0, error: Infinity };
  for (let degrees = coarse.degrees - 3; degrees <= coarse.degrees + 3; degrees += 0.5) {
    const { forward, backward } = evaluate(degrees);
    const error = forward + backward();
    if (error < best.error) best = { giro: (degrees + 360) % 360, error };
  }
  // Diferencias de un par de grados son del dibujo, no un giro buscado.
  if (best.giro < 2 || best.giro > 358) best.giro = 0;
  return best;
};
