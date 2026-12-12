const fs = require('fs/promises');

// Pasa el índice (moov) de un MP4/MOV al principio del archivo para que el navegador
// pueda empezar a reproducirlo sin descargarlo entero. No recodifica: solo mueve el
// bloque y corrige los desplazamientos de las muestras. Si el archivo ya está bien o
// tiene una estructura que no conviene tocar, lo deja como está.

const readBoxes = (buffer, start, end) => {
  const boxes = [];
  let offset = start;
  while (offset + 8 <= end) {
    let size = buffer.readUInt32BE(offset);
    const type = buffer.toString('latin1', offset + 4, offset + 8);
    let header = 8;
    if (size === 1) {
      if (offset + 16 > end) return null;
      size = Number(buffer.readBigUInt64BE(offset + 8));
      header = 16;
    } else if (size === 0) {
      size = end - offset;
    }
    if (size < header || offset + size > end) return null;
    boxes.push({ type, start: offset, size, header });
    offset += size;
  }
  return offset === end ? boxes : null;
};

const containerTypes = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl']);

// Suma `delta` a cada desplazamiento de stco/co64 dentro de moov (modifica el buffer).
const shiftChunkOffsets = (buffer, start, end, delta) => {
  const boxes = readBoxes(buffer, start, end);
  if (!boxes) return false;
  for (const box of boxes) {
    const body = box.start + box.header;
    if (containerTypes.has(box.type)) {
      if (!shiftChunkOffsets(buffer, body, box.start + box.size, delta)) return false;
    } else if (box.type === 'stco') {
      const count = buffer.readUInt32BE(body + 4);
      for (let index = 0; index < count; index += 1) {
        const position = body + 8 + index * 4;
        const value = buffer.readUInt32BE(position) + delta;
        if (value > 0xffffffff) return false;
        buffer.writeUInt32BE(value, position);
      }
    } else if (box.type === 'co64') {
      const count = buffer.readUInt32BE(body + 4);
      for (let index = 0; index < count; index += 1) {
        const position = body + 8 + index * 8;
        buffer.writeBigUInt64BE(buffer.readBigUInt64BE(position) + BigInt(delta), position);
      }
    }
  }
  return true;
};

const moveMoovToFront = buffer => {
  const boxes = readBoxes(buffer, 0, buffer.length);
  if (!boxes) return null;
  const moovIndex = boxes.findIndex(box => box.type === 'moov');
  const mdatIndex = boxes.findIndex(box => box.type === 'mdat');
  if (moovIndex < 0 || mdatIndex < 0 || moovIndex < mdatIndex) return null;
  if (boxes.some(box => box.type === 'moof')) return null;

  const moovBox = boxes[moovIndex];
  const moov = Buffer.from(buffer.subarray(moovBox.start, moovBox.start + moovBox.size));
  if (!shiftChunkOffsets(moov, moovBox.header, moov.length, moovBox.size)) return null;

  const parts = [];
  boxes.forEach((box, index) => {
    if (index === moovIndex) return;
    if (index === mdatIndex) parts.push(moov);
    parts.push(buffer.subarray(box.start, box.start + box.size));
  });
  return Buffer.concat(parts);
};

const applyMp4FastStart = async filePath => {
  try {
    const original = await fs.readFile(filePath);
    const result = moveMoovToFront(original);
    if (!result) return false;
    const temporary = `${filePath}.faststart`;
    await fs.writeFile(temporary, result);
    await fs.rename(temporary, filePath);
    return true;
  } catch (error) {
    console.warn('No se pudo optimizar el video para reproducción inmediata:', error.message);
    return false;
  }
};

module.exports = { applyMp4FastStart, moveMoovToFront };
