import { circuitsApi, telemetryApi } from '../services/api';

export const SECTOR_COLORS = ['#ff3b4b', '#22b8ff', '#ffd21f', '#35d07f', '#c084fc'];

// Convierte el recorrido guardado (Administración > Circuitos > Recorrido) para dibujarlo.
export const buildLine = data => {
  const angle = (data.giro * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const count = data.x.length;
  const world = data.x.map((x, i) => ({ x: x / 10, y: data.y[i] / 10, z: data.z[i] / 10, left: data.izq[i] / 10, right: data.der[i] / 10 }));
  const project = (x, z) => ({ x: x * cos - z * sin, y: x * sin + z * cos });
  const map = world.map(p => project(p.x, p.z));
  const worldX = world.map(p => p.x);
  const worldZ = world.map(p => p.z);
  const xs = map.map(p => p.x);
  const ys = map.map(p => p.y);
  const box = { x: Math.min(...xs), y: Math.min(...ys) };
  box.width = Math.max(...xs) - box.x;
  box.height = Math.max(...ys) - box.y;
  const cuts = [0, ...data.sectores, 1];
  return {
    id: data.id, length: data.largo, count, world, map, box, project,
    bounds: { x0: Math.min(...worldX), x1: Math.max(...worldX), z0: Math.min(...worldZ), z1: Math.max(...worldZ) },
    aiSpeed: data.v, corners: data.curvas,
    sectors: data.sectores.length ? cuts.slice(0, -1).map((from, index) => ({ n: index + 1, from, to: cuts[index + 1] })) : [],
  };
};

const cache = new Map();
export const loadCircuitLine = circuitId => {
  if (!cache.has(circuitId)) {
    cache.set(circuitId, circuitsApi.getLayout(circuitId)
      .then(({ data }) => (data?.data ? buildLine(data.data) : null))
      .catch(() => { cache.delete(circuitId); return null; }));
  }
  return cache.get(circuitId);
};
export const forgetCircuitLine = circuitId => cache.delete(circuitId);

export const wrap = value => ((value % 1) + 1) % 1;

const interpolate = (points, fraction, keys) => {
  const position = wrap(fraction) * points.length;
  const index = Math.floor(position) % points.length;
  const next = points[(index + 1) % points.length];
  const t = position - Math.floor(position);
  return Object.fromEntries(keys.map(key => [key, points[index][key] + (next[key] - points[index][key]) * t]));
};

export const mapPoint = (line, fraction) => interpolate(line.map, fraction, ['x', 'y']);
export const worldPoint = (line, fraction) => interpolate(line.world, fraction, ['x', 'y', 'z', 'left', 'right']);

export const mapDirection = (line, fraction) => {
  const a = mapPoint(line, fraction - 5 / line.length);
  const b = mapPoint(line, fraction + 5 / line.length);
  return Math.atan2(b.y - a.y, b.x - a.x);
};

// Lugar para el cartel de cada sector: junto a su tramo, lo más cerca posible de la mitad y sin tapar la pista ni otro cartel.
// `width` y `height` son el tamaño del cartel y `gap` el espacio libre hasta el centro de la pista.
export const placeSectorLabels = (line, width, height, gap) => {
  const track = Array.from({ length: 400 }, (_, index) => mapPoint(line, index / 400));
  const { box } = line;
  const placed = [];
  line.sectors.forEach(sector => {
    let best = null;
    for (let step = 1; step < 20; step += 1) {
      const fraction = sector.from + ((sector.to - sector.from) * step) / 20;
      const point = mapPoint(line, fraction);
      const normal = mapDirection(line, fraction) + Math.PI / 2;
      for (const side of [1, -1]) {
        for (let distance = gap; distance <= gap + width; distance += gap / 4) {
          const x = point.x + Math.cos(normal) * side * distance;
          const y = point.y + Math.sin(normal) * side * distance;
          const inside = x - width / 2 >= box.x - gap && x + width / 2 <= box.x + box.width + gap && y - height / 2 >= box.y - gap && y + height / 2 <= box.y + box.height + gap;
          const overlaps = placed.some(other => Math.abs(other.x - x) < width && Math.abs(other.y - y) < height * 1.5);
          const score = distance / gap + Math.abs(step - 10) * 0.12;
          if (!inside || overlaps || (best && score >= best.score)) continue;
          const clear = track.every(p => Math.hypot(Math.max(0, Math.abs(p.x - x) - width / 2), Math.max(0, Math.abs(p.y - y) - height / 2)) >= gap * 0.9);
          if (clear) best = { n: sector.n, x, y, score };
        }
      }
    }
    if (best) placed.push(best);
  });
  return placed;
};

export const nearestFraction = (line, point) => {
  let best = 0;
  let distance = Infinity;
  line.map.forEach((p, index) => {
    const d = (p.x - point.x) ** 2 + (p.y - point.y) ** 2;
    if (d < distance) { distance = d; best = index; }
  });
  return best / line.count;
};

export const sectionPath = (line, from, to) => {
  const start = mapPoint(line, from);
  const end = to >= 1 ? line.map[0] : mapPoint(line, to);
  const inner = line.map.filter((_, index) => index / line.count > from && index / line.count < to);
  return [start, ...inner, end].map((p, index) => `${index ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');
};

// Una vuelta es una lista ordenada de { f: posición 0..1, t: segundos, v: km/h, g: marcha }.
const createLap = (points, duration, details) => {
  const search = (key, value) => {
    let low = 0;
    let high = points.length - 1;
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (points[middle][key] <= value) low = middle; else high = middle;
    }
    const a = points[low];
    const b = points[high];
    const ratio = b[key] > a[key] ? Math.min(1, Math.max(0, (value - a[key]) / (b[key] - a[key]))) : 0;
    const mix = field => a[field] + (b[field] - a[field]) * ratio;
    return { f: mix('f'), t: mix('t'), v: mix('v'), g: ratio < 0.5 ? a.g : b.g, accel: (b.v - a.v) / 3.6 / Math.max(0.05, b.t - a.t) };
  };
  return { duration, points, atTime: time => search('t', time), atFraction: fraction => search('f', fraction), ...details };
};

// Sin vueltas reales se usa el ritmo de la IA solo para mover el auto; no se muestran velocidades.
export const buildPaceLap = line => {
  const step = line.length / line.count;
  const points = [];
  let t = 0;
  for (let i = 0; i <= line.count; i += 1) {
    const v = Math.max(40, line.aiSpeed[i % line.count]);
    points.push({ f: i / line.count, t, v, g: 0 });
    t += step / (v / 3.6);
  }
  return createLap(points, points.at(-1).t, { real: false });
};

const buildRealLap = (line, lap) => {
  const raw = lap.samples;
  const points = [];
  let last = -Infinity;
  let gear = raw.g.find(value => value > 1) || 2;
  raw.t.forEach((time, i) => {
    const f = raw.s[i] / 100000;
    if (f <= last) return;
    last = f;
    // En el instante del cambio el juego informa punto muerto: se conserva la marcha anterior.
    if (raw.g[i] > 1) gear = raw.g[i];
    points.push({ f, t: time / 1000, v: Math.hypot(raw.vx[i], raw.vy[i], raw.vz[i]) / 100 * 3.6, g: gear });
  });
  if (points.length < 50 || points[0].f > 0.02 || points.at(-1).f < 0.98) return null;

  // El servidor puede seguir con otra pista o variante: la vuelta solo sirve si pasa por este circuito.
  const far = raw.s.filter((s, i) => {
    const p = worldPoint(line, s / 100000);
    return Math.hypot(p.x - raw.x[i] / 10, p.z - raw.z[i] / 10) > 35;
  }).length;
  if (far / raw.s.length > 0.05) return null;
  return createLap(points, lap.lapTimeMs / 1000, { real: true, driverName: lap.driverName, lapTimeMs: lap.lapTimeMs });
};

// Abreviaturas con las que se nombran los autos de una categoría: "TN Clase 2" → tnc2; "Zonal Clase 2" → zc2, zonalc2 o tzc2.
const categoryCodes = category => {
  const words = String(category || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z0-9]+/g) || [];
  const at = words.indexOf('clase');
  const name = at < 0 ? words : words.slice(0, at);
  const suffix = at < 0 ? '' : `c${words.slice(at + 1).join('')}`;
  const short = name.length === 1 && name[0].length <= 3 ? name[0] : name.map(word => (/[0-9]/.test(word) ? word : word[0])).join('');
  return [short, `t${short}`, `s${short}`, name.join('')].map(code => code + suffix);
};

// Varias categorías comparten servidor y circuito: solo sirven las vueltas con autos de la categoría.
// Los autos que no siguen el formato cadpo_<categoría>_t<temporada>_<auto> no se pueden distinguir y se aceptan.
export const isCategoryCar = (carModel, category) => {
  const code = String(carModel || '').toLowerCase().match(/^cadpo_([a-z0-9]+)_t[0-9]+/)?.[1];
  return !code || categoryCodes(category).includes(code);
};

export const loadReferenceLap = async (line, championshipId, category) => {
  try {
    const { data } = await telemetryApi.getLaps(championshipId, 'all');
    const best = (data.laps || []).find(lap => lap.valid && !lap.cuts && lap.sampleCount >= 50 && isCategoryCar(lap.carModel, category));
    if (!best) return null;
    const { data: lap } = await telemetryApi.getLap(best.id);
    return buildRealLap(line, lap);
  } catch {
    return null;
  }
};

export const summarizeSection = (line, lap, from, to) => {
  const inside = lap.points.filter(point => point.f >= from && point.f <= to);
  const speeds = [lap.atFraction(from).v, ...inside.map(point => point.v), lap.atFraction(to).v];
  return {
    meters: Math.round((to - from) * line.length),
    corners: line.corners.filter(corner => corner.apex >= from && corner.apex < to).length,
    seconds: (to >= 1 ? lap.duration : lap.atFraction(to).t) - (from <= 0 ? 0 : lap.atFraction(from).t),
    max: Math.max(...speeds),
    min: Math.min(...speeds),
  };
};
