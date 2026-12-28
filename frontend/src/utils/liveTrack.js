import { liveTimingApi } from '../services/api';
import { matchDrawing, readDrawing } from './trackFiles';

// Los autos se dibujan con un pequeño atraso para que el movimiento entre dos posiciones sea continuo.
const PLAYBACK_DELAY_MS = 2000;
const SAME_TRACK_METERS = 30;
const PIT_LANE_METERS = 80;
const SAME_DRAWING_ERROR = 2.4;

// Límites de la pista del servidor, en metros del juego.
const mapBounds = map => ({
  x0: -map.offsetX, x1: (map.width - map.padding * 2) * map.scale - map.offsetX,
  z0: -map.offsetZ, z1: (map.height - map.padding * 2) * map.scale - map.offsetZ,
});

// El servidor puede seguir con la fecha anterior: los autos solo se muestran si es este circuito.
export const isSameTrack = (line, map) => {
  const bounds = mapBounds(map);
  const different = Object.keys(bounds).filter(key => Math.abs(bounds[key] - line.bounds[key]) >= SAME_TRACK_METERS);
  if (!different.length) return true;
  // El mapa del servidor incluye la calle de boxes, que puede sobresalir del recorrido por un solo lado.
  const [side] = different;
  const overhang = (bounds[side] - line.bounds[side]) * (side.endsWith('0') ? -1 : 1);
  return different.length === 1 && overhang > 0 && overhang < PIT_LANE_METERS;
};

const readImage = url => new Promise((resolve, reject) => {
  const image = new Image();
  image.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    try { resolve(context.getImageData(0, 0, canvas.width, canvas.height)); } catch (error) { reject(error); }
  };
  image.onerror = () => reject(new Error('No se pudo leer la imagen'));
  image.src = url;
});

const isWhite = (data, i) => data[i + 3] > 150 && data[i] + data[i + 1] + data[i + 2] > 600;

// Dibujo del PNG de la web, para mostrarlo sin los márgenes vacíos de la imagen y ubicar los autos.
const drawings = new Map();
export const loadDrawing = url => {
  if (!drawings.has(url)) {
    drawings.set(url, readImage(url).then(image => {
      const drawing = readDrawing(image);
      return drawing ? { ...drawing, url, imageWidth: image.width, imageHeight: image.height, unit: Math.max(drawing.box.width, drawing.box.height) / 100 } : null;
    }).catch(() => { drawings.delete(url); return null; }));
  }
  return drawings.get(url);
};

// Ubica los autos sobre el PNG de la web comparándolo con el mapa del servidor, aunque esté girado.
// Devuelve null si los dibujos no son de la misma pista.
const placeOnDrawing = async (drawingUrl, championshipId, map) => {
  const [drawing, server] = await Promise.all([loadDrawing(drawingUrl), readImage(liveTimingApi.mapUrl(championshipId, map.key))]);
  if (!drawing) return null;
  const points = { x: [], z: [] };
  for (let i = 0; i < server.width * server.height; i += 1) {
    if (!isWhite(server.data, i * 4)) continue;
    points.x.push((i % server.width - map.padding) * map.scale - map.offsetX);
    points.z.push((Math.floor(i / server.width) - map.padding) * map.scale - map.offsetZ);
  }
  if (points.x.length < 500) return null;
  const { giro, error } = matchDrawing(drawing, points);
  if (error > SAME_DRAWING_ERROR) return null;

  const cos = Math.cos((giro * Math.PI) / 180);
  const sin = Math.sin((giro * Math.PI) / 180);
  const turn = (x, z) => ({ x: x * cos - z * sin, y: x * sin + z * cos });
  const box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  points.x.forEach((x, i) => {
    const p = turn(x, points.z[i]);
    box.x0 = Math.min(box.x0, p.x); box.x1 = Math.max(box.x1, p.x);
    box.y0 = Math.min(box.y0, p.y); box.y1 = Math.max(box.y1, p.y);
  });
  const { box: target } = drawing;
  const scale = Math.max(target.width, target.height) / Math.max(box.x1 - box.x0, box.y1 - box.y0);
  return {
    project: (x, z) => {
      const p = turn(x, z);
      return { x: target.x + target.width / 2 + (p.x - (box.x0 + box.x1) / 2) * scale, y: target.y + target.height / 2 + (p.y - (box.y0 + box.y1) / 2) * scale };
    },
  };
};

const placements = new Map();
export const loadPlacement = (drawingUrl, championshipId, map) => {
  const key = `${drawingUrl}|${map.key}`;
  if (!placements.has(key)) {
    placements.set(key, placeOnDrawing(drawingUrl, championshipId, map).catch(() => { placements.delete(key); return null; }));
  }
  return placements.get(key);
};

// Posición de un auto en un instante del servidor, interpolada entre las dos muestras más cercanas.
export const carPosition = (samples, serverNow) => {
  const time = serverNow - PLAYBACK_DELAY_MS;
  const next = samples.findIndex(sample => sample[0] >= time);
  if (next <= 0) { const sample = samples[next === 0 ? 0 : samples.length - 1]; return { x: sample[1], z: sample[2] }; }
  const a = samples[next - 1];
  const b = samples[next];
  // Un salto grande es un regreso a boxes, no un movimiento.
  if (Math.hypot(b[1] - a[1], b[2] - a[2]) > 250) return { x: b[1], z: b[2] };
  const t = (time - a[0]) / (b[0] - a[0]);
  return { x: a[1] + (b[1] - a[1]) * t, z: a[2] + (b[2] - a[2]) * t };
};
