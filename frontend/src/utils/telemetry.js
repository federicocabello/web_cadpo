// Análisis de telemetría de vueltas registradas por el agente UDP del servidor de AC.
// Las vueltas se remuestrean sobre la posición en pista (spline 0..1) para poder
// comparar punto a punto dos vueltas con tiempos distintos.

export const GRID_POINTS = 1000;
export const MINI_SECTORS = 24;
const GRAVITY = 9.81;

export const formatLapMs = ms => {
  const value = Number(ms);
  if (!Number.isFinite(value) || value <= 0) return '--';
  const minutes = Math.floor(value / 60000);
  const seconds = Math.floor((value % 60000) / 1000);
  const millis = Math.round(value % 1000);
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
};

export const formatDelta = seconds => {
  if (!Number.isFinite(seconds)) return '--';
  const sign = seconds > 0.0005 ? '+' : seconds < -0.0005 ? '−' : '±';
  return `${sign}${Math.abs(seconds).toFixed(3)}`;
};

// Marcha de AC: 0 = reversa, 1 = neutral, 2 = primera.
export const gearLabel = value => {
  const gear = Math.round(value);
  if (gear <= 0) return 'R';
  if (gear === 1) return 'N';
  return String(gear - 1);
};

const smooth = (values, radius = 2) => values.map((_, index) => {
  let total = 0;
  let count = 0;
  for (let k = Math.max(0, index - radius); k <= Math.min(values.length - 1, index + radius); k += 1) {
    total += values[k];
    count += 1;
  }
  return total / count;
});

export const decodeLap = lap => {
  const raw = lap.samples;
  const length = raw.t.length;
  const t = raw.t.map(value => value / 1000);
  const s = [];
  let maxS = -Infinity;
  raw.s.forEach(value => {
    maxS = Math.max(maxS, value / 100000);
    s.push(maxS);
  });
  const x = raw.x.map(value => value / 10);
  const y = raw.y.map(value => value / 10);
  const z = raw.z.map(value => value / 10);
  const vx = raw.vx.map(value => value / 100);
  const vy = raw.vy.map(value => value / 100);
  const vz = raw.vz.map(value => value / 100);
  const speedMs = vx.map((value, i) => Math.hypot(value, vy[i], vz[i]));

  const distance = [0];
  for (let i = 1; i < length; i += 1) {
    distance.push(distance[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1], z[i] - z[i - 1]));
  }

  // Aceleraciones derivadas de la velocidad (diferencias centrales).
  const longG = [];
  const latG = [];
  for (let i = 0; i < length; i += 1) {
    const a = Math.max(0, i - 1);
    const b = Math.min(length - 1, i + 1);
    const dt = t[b] - t[a];
    if (dt <= 0) {
      longG.push(0);
      latG.push(0);
      continue;
    }
    const ax = (vx[b] - vx[a]) / dt;
    const az = (vz[b] - vz[a]) / dt;
    const v = Math.hypot(vx[i], vz[i]);
    longG.push((speedMs[b] - speedMs[a]) / dt / GRAVITY);
    latG.push(v > 3 ? (vx[i] * az - vz[i] * ax) / v / GRAVITY : 0);
  }

  return {
    t, s, x, z, distance,
    speed: speedMs.map(value => value * 3.6),
    gear: raw.g,
    rpm: raw.r,
    longG: smooth(smooth(longG)),
    latG: smooth(smooth(latG)),
  };
};

const interpolate = (sValues, values, target, stepped = false) => {
  let low = 0;
  let high = sValues.length - 1;
  if (target <= sValues[0]) return values[0];
  if (target >= sValues[high]) return values[high];
  while (high - low > 1) {
    const mid = (low + high) >> 1;
    if (sValues[mid] <= target) low = mid; else high = mid;
  }
  if (stepped) return values[low];
  const span = sValues[high] - sValues[low];
  const ratio = span > 0 ? (target - sValues[low]) / span : 0;
  return values[low] + (values[high] - values[low]) * ratio;
};

export const resampleLap = (decoded, points = GRID_POINTS) => {
  const grid = Array.from({ length: points }, (_, i) => i / (points - 1));
  const at = (key, stepped) => grid.map(target => interpolate(decoded.s, decoded[key], target, stepped));
  const t = at('t');
  const t0 = t[0];
  const distance = at('distance');
  const d0 = distance[0];
  return {
    grid,
    t: t.map(value => value - t0),
    distance: distance.map(value => value - d0),
    x: at('x'),
    z: at('z'),
    speed: at('speed'),
    gear: at('gear', true),
    rpm: at('rpm'),
    longG: at('longG'),
    latG: at('latG'),
  };
};

export const compareLaps = (lapA, lapB) => {
  const a = resampleLap(decodeLap(lapA));
  const b = resampleLap(decodeLap(lapB));
  const delta = a.t.map((value, i) => b.t[i] - value);
  const step = (a.grid.length - 1) / MINI_SECTORS;

  const miniSectors = Array.from({ length: MINI_SECTORS }, (_, index) => {
    const start = Math.round(index * step);
    const end = Math.round((index + 1) * step);
    const gain = delta[end] - delta[start];
    return {
      index,
      start,
      end,
      fromMeters: a.distance[start],
      toMeters: a.distance[end],
      // gain > 0: B tardó más en ese tramo, A ganó tiempo.
      gain,
      minSpeedA: Math.min(...a.speed.slice(start, end + 1)),
      minSpeedB: Math.min(...b.speed.slice(start, end + 1)),
    };
  });

  const summary = lap => ({
    topSpeed: Math.max(...lap.speed),
    avgSpeed: lap.speed.reduce((total, value) => total + value, 0) / lap.speed.length,
    maxLatG: Math.max(...lap.latG.map(Math.abs)),
    maxBrakeG: Math.abs(Math.min(...lap.longG)),
  });

  return { a, b, delta, miniSectors, summaryA: summary(a), summaryB: summary(b) };
};
