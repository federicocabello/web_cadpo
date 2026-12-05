import { useEffect, useRef, useState } from 'react';
import { worldPoint, wrap } from '../utils/circuitLine';

const VIEW_DISTANCE = 420;
const EYE_HEIGHT = 1.9;
const NEAR = 1.2;

const lineColor = accel => (accel < -2.5 ? '#ff3b4b' : accel > 0.6 ? '#2ee66b' : '#ffd21f');

const draw = (context, width, height, line, lap, fraction) => {
  const focal = width * 0.62;
  const horizon = height * 0.44;
  const eye = worldPoint(line, fraction);
  const ahead = worldPoint(line, fraction + 14 / line.length);
  const behind = worldPoint(line, fraction - 4 / line.length);
  const span = Math.hypot(ahead.x - behind.x, ahead.z - behind.z) || 1;
  const forward = { x: (ahead.x - behind.x) / span, z: (ahead.z - behind.z) / span };
  const slope = (ahead.y - behind.y) / span;

  const sky = context.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#123a66');
  sky.addColorStop(1, '#9cc3dd');
  context.fillStyle = sky;
  context.fillRect(0, 0, width, horizon + 1);
  context.fillStyle = '#2f5a2a';
  context.fillRect(0, horizon, width, height - horizon);

  // Secciones transversales de la pista, de cerca a lejos.
  const step = line.length / line.count;
  const startIndex = Math.floor(fraction * line.count);
  const rows = [];
  for (let k = -1; k * step < VIEW_DISTANCE; k += k * step < 60 ? 0.5 : 1) {
    const f = (startIndex + k) / line.count;
    const p = worldPoint(line, f);
    const before = worldPoint(line, f - 1 / line.count);
    const after = worldPoint(line, f + 1 / line.count);
    const size = Math.hypot(after.x - before.x, after.z - before.z) || 1;
    rows.push({ f, k, p, side: { x: -(after.z - before.z) / size, z: (after.x - before.x) / size } });
  }
  const project = (row, offset, lift = 0) => {
    const dx = row.p.x + row.side.x * offset - eye.x;
    const dz = row.p.z + row.side.z * offset - eye.z;
    const depth = dx * forward.x + dz * forward.z;
    const lateral = dz * forward.x - dx * forward.z;
    const rise = row.p.y + lift - eye.y - EYE_HEIGHT - slope * depth;
    return { depth, x: width / 2 + (lateral / Math.max(NEAR, depth)) * focal, y: horizon - (rise / Math.max(NEAR, depth)) * focal };
  };
  const quad = (a, b, from, to, color, solid = true) => {
    const corners = [project(a, from(a)), project(a, to(a)), project(b, to(b)), project(b, from(b))];
    context.fillStyle = color;
    context.beginPath();
    corners.forEach((point, index) => (index ? context.lineTo(point.x, point.y) : context.moveTo(point.x, point.y)));
    context.fill();
    // Tapa la unión entre tramos, que el suavizado deja como una raya.
    if (solid) { context.strokeStyle = color; context.lineWidth = 1; context.stroke(); }
  };

  // Arboleda decorativa: siempre en el mismo lugar para dar sensación de avance.
  const drawTrees = row => {
    const index = Math.round(wrap(row.f) * line.count) % line.count;
    const seed = (index * 7919) % 101;
    if (index % 4 !== 0 || seed < 25) return;
    const base = project(row, seed % 2 ? -row.p.left - 20 - (seed % 17) : row.p.right + 20 + (seed % 17));
    if (base.depth < 6) return;
    const scale = focal / base.depth;
    const tall = scale * (5 + (seed % 5));
    context.fillStyle = '#3b2c1e';
    context.fillRect(base.x - scale * 0.2, base.y - tall * 0.4, scale * 0.4, tall * 0.4);
    context.fillStyle = seed % 3 ? '#234a20' : '#2c5626';
    context.beginPath();
    context.ellipse(base.x, base.y - tall * 0.66, tall * 0.34, tall * 0.42, 0, 0, Math.PI * 2);
    context.fill();
  };

  for (let i = rows.length - 2; i >= 0; i -= 1) {
    const a = rows[i];
    const b = rows[i + 1];
    if (project(b, 0).depth < NEAR) continue;
    const band = Math.floor(wrap(a.f) * line.count / 2) % 2;
    const inCorner = line.corners.some(corner => wrap(a.f) >= corner.from - 0.003 && wrap(a.f) <= corner.to + 0.003);
    const kerb = Math.floor(wrap(a.f) * line.count) % 2 ? '#e63946' : '#f2f2f2';
    quad(a, b, row => -row.p.left - 14, row => row.p.right + 14, band ? '#3a6b33' : '#33602d');
    quad(a, b, row => -row.p.left - 0.9, row => row.p.right + 0.9, inCorner ? kerb : '#d9d9d9');
    quad(a, b, row => -row.p.left - (inCorner ? 0 : -0.1), row => row.p.right + (inCorner ? 0 : -0.1), band ? '#3d3f45' : '#383a40');
    context.globalAlpha = 0.62;
    quad(a, b, () => -0.4, () => 0.4, lineColor(lap.atFraction(wrap(a.f)).accel), false);
    context.globalAlpha = 1;
    if (Number.isInteger(a.k)) drawTrees(a);
  }

  // Carteles de curva y pórticos de meta y sector, del más lejano al más cercano.
  const distanceTo = target => wrap(target - fraction) * line.length;
  const rowAt = target => {
    const p = worldPoint(line, target);
    const before = worldPoint(line, target - 1 / line.count);
    const after = worldPoint(line, target + 1 / line.count);
    const size = Math.hypot(after.x - before.x, after.z - before.z) || 1;
    return { p, side: { x: -(after.z - before.z) / size, z: (after.x - before.x) / size } };
  };
  const gates = [{ at: 0, text: 'META', color: '#e63946' }, ...line.sectors.slice(1).map(sector => ({ at: sector.from, text: `SECTOR ${sector.n}`, color: '#111' }))];
  const signs = [...gates.map(gate => ({ ...gate, gate: true })), ...line.corners.map(corner => ({ at: corner.from, text: corner.name || `${corner.n}`, corner }))]
    .map(sign => ({ ...sign, distance: distanceTo(sign.at) })).filter(sign => sign.distance > 3 && sign.distance < 330).sort((a, b) => b.distance - a.distance);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  signs.forEach(sign => {
    const row = rowAt(sign.at);
    if (project(row, 0).depth < 3) return;
    if (sign.gate) {
      const left = project(row, -row.p.left - 1.5, 0);
      const right = project(row, row.p.right + 1.5, 0);
      const scale = focal / project(row, 0).depth;
      const beam = scale * 1.3;
      context.strokeStyle = '#b9bcc4';
      context.lineWidth = Math.max(1, scale * 0.25);
      context.beginPath();
      context.moveTo(left.x, left.y); context.lineTo(left.x, left.y - scale * 6.2);
      context.moveTo(right.x, right.y); context.lineTo(right.x, right.y - scale * 6.2);
      context.stroke();
      const top = Math.min(left.y, right.y) - scale * 6.2;
      context.fillStyle = sign.color;
      context.fillRect(left.x, top, right.x - left.x, beam);
      if (beam > 9) {
        context.fillStyle = '#fff';
        context.font = `700 ${beam * 0.8}px Rajdhani, sans-serif`;
        context.fillText(sign.text, (left.x + right.x) / 2, top + beam * 0.54);
      }
      return;
    }
    // El cartel va del lado de afuera de la curva.
    const base = project(row, sign.corner.dir === 'D' ? -row.p.left - 3.5 : row.p.right + 3.5);
    const scale = focal / base.depth;
    const size = scale * 1.9;
    if (size < 5) return;
    context.font = `700 ${size * 0.72}px Rajdhani, sans-serif`;
    const label = `${sign.corner.dir === 'D' ? '›' : '‹'} ${sign.text}`;
    const panel = Math.max(size * 1.5, context.measureText(label).width + size * 0.6);
    context.fillStyle = '#777';
    context.fillRect(base.x - scale * 0.08, base.y - scale * 1.6, scale * 0.16, scale * 1.6);
    context.fillStyle = '#ffd21f';
    context.fillRect(base.x - panel / 2, base.y - scale * 1.6 - size, panel, size);
    context.fillStyle = '#000';
    context.fillText(label, base.x, base.y - scale * 1.6 - size * 0.46);
  });
};

// Vista desde el auto, dibujada con el recorrido, el ancho y la altura de la pista.
export default function CircuitOnboard({ line, lap, fraction }) {
  const canvasRef = useRef(null);
  const [size, setSize] = useState(null);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      setSize({ width: Math.round(entry.contentRect.width * ratio), height: Math.round(entry.contentRect.height * ratio) });
    });
    observer.observe(canvasRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!size?.width) return;
    const canvas = canvasRef.current;
    if (canvas.width !== size.width) canvas.width = size.width;
    if (canvas.height !== size.height) canvas.height = size.height;
    draw(canvas.getContext('2d'), size.width, size.height, line, lap, fraction);
  }, [size, line, lap, fraction]);

  return <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" role="img" aria-label="Vista desde el auto"/>;
}
