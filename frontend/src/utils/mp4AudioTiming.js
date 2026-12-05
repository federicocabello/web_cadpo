const CONTAINERS = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl']);

const readBoxes = (view, start, end) => {
  const boxes = [];
  let position = start;
  while (position + 8 <= end) {
    const type = String.fromCharCode(...new Uint8Array(view.buffer, position + 4, 4));
    let size = view.getUint32(position);
    if (size === 1) size = Number(view.getBigUint64(position + 8));
    if (size === 0) size = end - position;
    if (size < 8 || position + size > end) break;
    boxes.push({ type, start: position, end: position + size, children: CONTAINERS.has(type) ? readBoxes(view, position + 8, position + size) : [] });
    position += size;
  }
  return boxes;
};

const findBox = (boxes, ...path) => path.reduce((box, type) => box?.children.find(child => child.type === type), { children: boxes });

// Tabla de pares (cantidad, valor) desarmada en un valor por muestra.
const readRuns = (view, box) => {
  const values = [];
  const entries = view.getUint32(box.start + 12);
  for (let entry = 0; entry < entries; entry += 1) {
    const position = box.start + 16 + entry * 8;
    const count = view.getUint32(position);
    const value = view.getInt32(position + 4);
    for (let sample = 0; sample < count; sample += 1) values.push(value);
  }
  return values;
};

// mediabunny 1.66.5 repite en todo el audio el primer hueco que encuentra y lo compensa con la tabla ctts.
// Se escucha bien de corrido, pero al saltar a un minuto el navegador busca el sonido en otra parte del archivo.
// Reescribe los tiempos reales en el mismo lugar, sin mover ningún otro byte.
export const fixMp4AudioTiming = buffer => {
  const view = new DataView(buffer);
  const moov = readBoxes(view, 0, buffer.byteLength).find(box => box.type === 'moov');
  for (const trak of moov?.children.filter(box => box.type === 'trak') || []) {
    const table = findBox([trak], 'trak', 'mdia', 'minf', 'stbl');
    const stts = findBox([trak], 'trak', 'mdia', 'minf', 'stbl', 'stts');
    const ctts = findBox([trak], 'trak', 'mdia', 'minf', 'stbl', 'ctts');
    const isAudio = Boolean(findBox([trak], 'trak', 'mdia', 'minf', 'smhd'));
    if (!isAudio || !stts || !ctts || ctts.start !== stts.end) continue;

    const durations = readRuns(view, stts);
    const offsets = readRuns(view, ctts);
    if (!durations.length || durations.length !== offsets.length || offsets[0] !== 0) continue;

    let decodeTime = 0;
    const times = durations.map((duration, index) => {
      const time = decodeTime + offsets[index];
      decodeTime += duration;
      return time;
    });
    const runs = [];
    let ordered = true;
    times.forEach((time, index) => {
      const delta = index + 1 < times.length ? times[index + 1] - time : durations[index];
      if (delta < 0) ordered = false;
      const last = runs.at(-1);
      if (last?.delta === delta) last.count += 1;
      else runs.push({ count: 1, delta });
    });

    const cslg = table.children.find(box => box.type === 'cslg' && box.start === ctts.end);
    const end = cslg ? cslg.end : ctts.end;
    const size = 16 + runs.length * 8;
    const free = end - stts.start - size;
    if (!ordered || free < 8) continue;

    view.setUint32(stts.start, size);
    view.setUint32(stts.start + 12, runs.length);
    runs.forEach(({ count, delta }, index) => {
      view.setUint32(stts.start + 16 + index * 8, count);
      view.setUint32(stts.start + 20 + index * 8, delta);
    });
    new Uint8Array(buffer, stts.start + size, free).fill(0);
    view.setUint32(stts.start + size, free);
    new Uint8Array(buffer, stts.start + size + 4, 4).set([102, 114, 101, 101]); // "free"
  }
  return buffer;
};
