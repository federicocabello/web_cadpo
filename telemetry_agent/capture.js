'use strict';

// Captura cruda de todo lo que llega por UDP desde el servidor de AC.
// Sirve para analizar después, en local, qué datos conviene guardar y mostrar.
//
// Formato: archivo gzip con registros consecutivos:
//   float64 LE  hora de llegada (ms desde 1970)
//   uint16  LE  largo del paquete
//   bytes       paquete UDP tal cual lo mandó el servidor
// Un archivo por servidor, por día y por arranque del agente:
//   <dir>/<servidor>/<AAAA-MM-DD>_<HHMMSS>.cadpocap.gz
// (si el agente se corta de golpe, ese archivo queda con el final incompleto y no afecta a los demás).

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const HEADER_BYTES = 10;
const FILE_SUFFIX = '.cadpocap.gz';
const FLUSH_MS = 10000;
const DAY_MS = 24 * 60 * 60 * 1000;

const slugify = value => String(value || 'servidor')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'servidor';

const pad = number => String(number).padStart(2, '0');
const localDay = time => {
  const date = new Date(time);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};
const localClock = time => {
  const date = new Date(time);
  return `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
};

const encodeRecord = (buffer, time) => {
  const header = Buffer.alloc(HEADER_BYTES);
  header.writeDoubleLE(time, 0);
  header.writeUInt16LE(buffer.length, 8);
  return Buffer.concat([header, buffer]);
};

class CaptureWriter {
  constructor({ dir, serverName, keepDays = 14, log = () => {}, now = Date.now }) {
    this.dir = path.join(dir, slugify(serverName));
    this.keepDays = keepDays;
    this.log = log;
    this.now = now;
    this.day = null;
    this.gzip = null;
    this.file = null;
    this.bytes = 0;
    fs.mkdirSync(this.dir, { recursive: true });
    this.flushTimer = setInterval(() => this.gzip && this.gzip.flush(), FLUSH_MS);
    this.flushTimer.unref?.();
    this.cleanup();
    this.cleanupTimer = setInterval(() => this.cleanup(), 6 * 60 * 60 * 1000);
    this.cleanupTimer.unref?.();
  }

  open(day, time) {
    this.close();
    this.day = day;
    let file = path.join(this.dir, `${day}_${localClock(time)}${FILE_SUFFIX}`);
    for (let n = 2; fs.existsSync(file); n += 1) file = path.join(this.dir, `${day}_${localClock(time)}-${n}${FILE_SUFFIX}`);
    this.file = file;
    this.gzip = zlib.createGzip({ level: 6 });
    this.output = fs.createWriteStream(this.file, { flags: 'wx' });
    this.output.on('error', error => this.log(`Captura: no se pudo escribir ${this.file}: ${error.message}`));
    this.gzip.pipe(this.output);
  }

  write(buffer, time = this.now()) {
    const day = localDay(time);
    if (day !== this.day) this.open(day, time);
    this.gzip.write(encodeRecord(buffer, time));
    this.bytes += buffer.length + HEADER_BYTES;
  }

  // Cierra el archivo actual; la promesa se resuelve cuando quedó escrito en disco.
  close() {
    const { gzip, output } = this;
    this.gzip = null;
    this.output = null;
    if (!gzip) return Promise.resolve();
    return new Promise(resolve => {
      output.once('close', resolve);
      output.once('error', resolve);
      gzip.end();
    });
  }

  stop() {
    clearInterval(this.flushTimer);
    clearInterval(this.cleanupTimer);
    return this.close();
  }

  cleanup() {
    if (!(this.keepDays > 0)) return;
    const limit = localDay(this.now() - this.keepDays * DAY_MS);
    for (const name of fs.readdirSync(this.dir)) {
      if (!name.endsWith(FILE_SUFFIX)) continue;
      const day = name.slice(0, 10);
      if (day < limit) {
        fs.rmSync(path.join(this.dir, name), { force: true });
        this.log(`Captura: borrado ${name} (más de ${this.keepDays} días)`);
      }
    }
  }
}

// Lee un archivo de captura completo. Tolera un final cortado (agente cerrado de golpe).
const readCapture = file => {
  const raw = fs.readFileSync(file);
  let data;
  try {
    data = zlib.gunzipSync(raw);
  } catch {
    data = zlib.gunzipSync(raw, { finishFlush: zlib.constants.Z_SYNC_FLUSH });
  }
  const records = [];
  let offset = 0;
  while (offset + HEADER_BYTES <= data.length) {
    const time = data.readDoubleLE(offset);
    const length = data.readUInt16LE(offset + 8);
    if (offset + HEADER_BYTES + length > data.length) break;
    records.push({ time, buffer: data.subarray(offset + HEADER_BYTES, offset + HEADER_BYTES + length) });
    offset += HEADER_BYTES + length;
  }
  return records;
};

module.exports = { CaptureWriter, readCapture, encodeRecord, slugify, localDay, FILE_SUFFIX };
