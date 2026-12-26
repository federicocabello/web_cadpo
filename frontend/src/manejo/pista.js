// Circuitos. El de prueba es inventado; los demás salen de un archivo de medidas (carpeta pistas).
import { CatmullRomCurve3, Vector3 } from 'three';

const POINTS = [
  [-230, 0], [-100, 0], [50, 0], [200, 0], [300, 6], [362, 45], [378, 110], [370, 175], [335, 215], [292, 200], [268, 150],
  [232, 108], [180, 108], [135, 145], [85, 172], [35, 160], [-10, 128], [-60, 132], [-95, 172], [-140, 218], [-205, 235], [-275, 210], [-318, 150], [-325, 80], [-292, 22],
];

function invented() {
  const curve = new CatmullRomCurve3(POINTS.map(([x, z]) => new Vector3(x, 0, z)), true, 'centripetal');
  curve.arcLengthDivisions = 2000;
  const largo = curve.getLength();
  const count = Math.round(largo / 2);
  const eje = curve.getSpacedPoints(count).slice(0, count).map(({ x, z }) => [x, z]);
  const largada = eje.reduce((best, [x, z], index) => (Math.hypot(x + 60, z) < Math.hypot(eje[best][0] + 60, eje[best][1]) ? index : best), 0);
  return { largo, eje, largada };
}

const inside = ([x, z], ring) => ring.reduce((odd, [x1, z1], index) => {
  const [x2, z2] = ring[(index + 1) % ring.length];
  return (z1 > z) !== (z2 > z) && x < ((x2 - x1) * (z - z1)) / (z2 - z1) + x1 ? !odd : odd;
}, false);

// Esquinas de un edificio [centro x, centro z, largo, ancho, giro].
export const corners = ([x, z, long, wide, turn]) => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => [
  x + (a * long * Math.cos(turn) - b * wide * Math.sin(turn)) / 2, z + (a * long * Math.sin(turn) + b * wide * Math.cos(turn)) / 2,
]);

export function createTrack(data = null) {
  const { eje: axis, largo: length, largada: start, ...rest } = data || invented();
  const count = axis.length;
  const eje = data ? axis.map((_, index) => [0, 1].map(part => Array.from({ length: 9 }, (__, step) => axis[(index + step - 4 + count) % count][part]).reduce((sum, value) => sum + value, 0) / 9)) : axis;
  // Los anchos vienen redondeados: se promedian 24 metros para cada lado y los bordes no quedan quebrados.
  const width = (list, index) => (list ? Array.from({ length: 25 }, (_, step) => list[(index + step - 12 + count) % count]).reduce((sum, value) => sum + value, 0) / 25 : 5.5);
  const samples = eje.map(([x, z], index) => {
    const [before, after] = [eje[(index - 1 + count) % count], eje[(index + 1) % count]];
    const [dx, dz] = [after[0] - before[0], after[1] - before[1]];
    const size = Math.hypot(dx, dz);
    // left y right: del centro a cada borde. kerb: ancho del piano. runoff: asfalto que sigue después del borde.
    return { x, z, dx: dx / size, dz: dz / size, heading: Math.atan2(-dz, dx), left: width(rest.izq, index), right: width(rest.der, index), kerbLeft: rest.pianoIzq?.[index] ?? 0, kerbRight: rest.pianoDer?.[index] ?? 0, runoffLeft: rest.franjaIzq?.[index] ?? 0, runoffRight: rest.franjaDer?.[index] ?? 0 };
  });
  // Curvatura: positiva hacia la izquierda.
  samples.forEach((sample, index) => {
    const [before, after] = [samples[(index - 3 + count) % count], samples[(index + 3) % count]];
    sample.bend = Math.atan2(Math.sin(after.heading - before.heading), Math.cos(after.heading - before.heading)) / ((6 * length) / count);
  });
  // En el circuito inventado los pianos van en las curvas, un poco antes y un poco después.
  if (!data) samples.forEach((sample, index) => { if (Array.from({ length: 13 }, (_, step) => samples[(index + step - 6 + count) % count]).some(near => Math.abs(near.bend) > 1 / 110)) sample.kerbLeft = sample.kerbRight = 1.1; });

  const extra = (rest.extra || []).map(rings => {
    const [xs, zs] = [rings[0].map(point => point[0]), rings[0].map(point => point[1])];
    return { rings, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] };
  });
  const paved = (x, z) => extra.some(({ rings, box }) => x > box[0] && z > box[1] && x < box[2] && z < box[3] && inside([x, z], rings[0]) && !rings.slice(1).some(hole => inside([x, z], hole)));

  // Lo que frena al auto si se lo lleva por delante.
  const walls = [...(rest.gomas || []), ...(rest.alambre || []), ...(rest.paredes || [])].flatMap(line => line.slice(1).map((point, index) => [...line[index], ...point]));
  Object.values(rest.edificios || {}).flat().forEach(building => { const ring = corners(building); ring.forEach((point, index) => walls.push([...point, ...ring[(index + 1) % 4]])); });

  // Punto más cercano, buscando alrededor del último conocido.
  const nearest = (x, z, from) => {
    let [best, distance] = [from ?? 0, Infinity];
    const search = reach => {
      for (let offset = -reach; offset <= reach; offset += 1) {
        const index = ((from ?? 0) + offset + count * 2) % count;
        const gap = (samples[index].x - x) ** 2 + (samples[index].z - z) ** 2;
        if (gap < distance) { distance = gap; best = index; }
      }
    };
    search(25);
    if (from === null || from === undefined || distance > 40 ** 2) search(count); // lejos de la pista (boxes, circuito corto) busca en toda la vuelta
    return best;
  };
  // Distancia al eje de la pista, positiva hacia la derecha.
  const offsetAt = (x, z, index) => { const sample = samples[index]; return (x - sample.x) * -sample.dz + (z - sample.z) * sample.dx; };
  const surface = (x, z, index) => {
    const [offset, sample] = [offsetAt(x, z, index), samples[index]];
    const [side, kerb, runoff] = offset < 0 ? [-offset - sample.left, sample.kerbLeft, sample.runoffLeft] : [offset - sample.right, sample.kerbRight, sample.runoffRight];
    if (side < 0) return 'asfalto';
    if (side < kerb) return 'piano';
    return side < runoff || paved(x, z) ? 'asfalto' : 'pasto';
  };
  return { ...rest, extra, samples, count, length, start, walls, real: Boolean(data), nearest, offsetAt, surface };
}
