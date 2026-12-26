// Lee y escribe las físicas de un auto de Assetto Corsa: data.acd, la carpeta data o un ZIP.
// Todo pasa en la computadora: no se sube nada. Lo que no se toca se devuelve byte por byte igual.
import { unzipSync, zipSync } from 'three/examples/jsm/libs/fflate.module.js';

// Clave de data.acd: sale del nombre de la carpeta del auto.
export function createKey(folder) {
  const id = folder.toLowerCase();
  const c = index => id.charCodeAt(index);
  const n = id.length;
  let [n1, n2, n3, n4, n5, n6, n7, n8] = [0, 0, 0, 0x1683, 0x42, 0x65, 0xab, 0xab];
  for (let i = 0; i < n; i += 1) n1 = (n1 + c(i)) | 0;
  for (let i = 0; i < n - 1; i += 2) n2 = (Math.imul(n2, c(i)) - c(i + 1)) | 0;
  for (let i = 1; i < n - 3; i += 3) n3 = (((Math.imul(n3, c(i)) / (c(i + 1) + 0x1b)) | 0) - 0x1b - c(i - 1)) | 0;
  for (let i = 1; i < n; i += 1) n4 = (n4 - c(i)) | 0;
  for (let i = 1; i < n - 4; i += 4) n5 = (Math.imul(Math.imul(c(i) + 0xf, n5), c(i - 1) + 0xf) + 0x16) | 0;
  for (let i = 0; i < n - 2; i += 2) n6 = (n6 - c(i)) | 0;
  for (let i = 0; i < n - 2; i += 2) n7 = (n7 % c(i)) | 0;
  for (let i = 0; i < n - 1; i += 1) n8 = (((n8 / c(i)) | 0) + c(i + 1)) | 0;
  return [n1, n2, n3, n4, n5, n6, n7, n8].map(value => String(value & 0xff)).join('-');
}

const latin = bytes => { let out = ''; for (let i = 0; i < bytes.length; i += 8192) out += String.fromCharCode(...bytes.subarray(i, i + 8192)); return out; };

// Devuelve [{ name, bytes }] en el orden del archivo, y el encabezado si lo trae.
export function readAcd(bytes, folder) {
  const key = createKey(folder);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const header = view.getInt32(0, true) === -1111 ? bytes.slice(0, 8) : null;
  const entries = [];
  let at = header ? 8 : 0;
  while (at < view.byteLength) {
    const nameLength = view.getInt32(at, true);
    const name = latin(bytes.subarray(at + 4, at + 4 + nameLength));
    at += 4 + nameLength;
    const size = view.getInt32(at, true);
    at += 4;
    if (nameLength <= 0 || size < 0 || at + size * 4 > view.byteLength) throw new Error('El archivo data.acd está dañado o cortado.');
    const content = new Uint8Array(size);
    for (let index = 0; index < size; index += 1) content[index] = view.getInt32(at + index * 4, true) - key.charCodeAt(index % key.length);
    at += size * 4;
    entries.push({ name, bytes: content });
  }
  return { entries, header };
}

export function writeAcd(entries, folder, header = null) {
  const key = createKey(folder);
  const total = entries.reduce((sum, { name, bytes }) => sum + 8 + name.length + bytes.length * 4, header ? 8 : 0);
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  let at = 0;
  if (header) { out.set(header); at = 8; }
  entries.forEach(({ name, bytes }) => {
    view.setInt32(at, name.length, true); at += 4;
    for (let index = 0; index < name.length; index += 1) out[at + index] = name.charCodeAt(index);
    at += name.length;
    view.setInt32(at, bytes.length, true); at += 4;
    for (let index = 0; index < bytes.length; index += 1) view.setInt32(at + index * 4, (bytes[index] + key.charCodeAt(index % key.length)) & 0xff, true);
    at += bytes.length * 4;
  });
  return out;
}

const isText = name => /\.(ini|lut|rto|txt|csv)$/i.test(name);

// Texto ida y vuelta sin perder nada: UTF-8 si lo es de verdad; si no, un carácter por byte.
function decode(bytes) {
  try { return { text: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes), utf8: true }; } catch { return { text: latin(bytes), utf8: false }; }
}
function encode(text, utf8) {
  if (utf8 || [...text].some(letter => letter.codePointAt(0) > 255)) return new TextEncoder().encode(text);
  return Uint8Array.from(text, letter => letter.charCodeAt(0));
}

/**
 * Auto cargado. `original` y los cambios son { 'car.ini': texto }, con los nombres en minúscula.
 * `entries` guarda cada archivo como vino (incluso los que no son texto) para devolverlo igual.
 */
function createCar(entries, { folder = '', header = null, source }) {
  const original = {};
  const list = entries.map(({ name, bytes }) => {
    const id = name.toLowerCase();
    if (!isText(name)) return { id, name, bytes };
    const { text, utf8 } = decode(bytes);
    original[id] = text;
    return { id, name, bytes, utf8 };
  });
  if (!original['car.ini'] || !/\[\w+\]/.test(original['car.ini'])) return null;
  return { folder, header, source, entries: list, original };
}

export function exportEntries(car, files) {
  const known = new Set(car.entries.map(entry => entry.id));
  const added = Object.keys(files).filter(id => !known.has(id)).map(id => ({ name: id, bytes: encode(files[id], false) }));
  return [...car.entries.map(({ id, name, bytes, utf8 }) => ({ name, bytes: id in files && files[id] !== car.original[id] ? encode(files[id], utf8) : bytes })), ...added];
}

export const buildAcd = (car, files, folder) => writeAcd(exportEntries(car, files), folder, car.header);
// El ZIP trae la carpeta data lista para copiar adentro de la carpeta del auto.
export const buildZip = (car, files) => zipSync(Object.fromEntries(exportEntries(car, files).map(({ name, bytes }) => [`data/${name}`, bytes])));

const NOT_A_CAR = 'Ahí no hay físicas de un auto. Elegí la carpeta del auto, su carpeta data, el archivo data.acd o un ZIP con alguno de ellos.';
export class NeedsFolderName extends Error {}

export function openAcd(bytes, folder) {
  let content = null;
  try { content = readAcd(bytes, folder); } catch { content = null; }
  const car = content && createCar(content.entries, { folder, header: content.header, source: 'data.acd' });
  if (!car) throw new NeedsFolderName(folder);
  return car;
}

/**
 * Arma el auto a partir de archivos con su ruta: [{ path: 'mi_auto/data/car.ini', read: async () => bytes }].
 * Devuelve { car, other }: other es la otra versión si la carpeta trae data.acd y data con contenido distinto.
 */
export async function openFiles(files) {
  const parts = path => path.split(/[\\/]/).filter(Boolean);
  const leaf = file => parts(file.path).at(-1).toLowerCase();
  const packed = files.filter(file => leaf(file) === 'data.acd').sort((a, b) => parts(a.path).length - parts(b.path).length)[0];
  const main = files.filter(file => leaf(file) === 'car.ini').sort((a, b) => parts(a.path).length - parts(b.path).length)[0];
  if (!packed && !main) throw new Error(NOT_A_CAR);

  let loose = null;
  if (main) {
    const base = parts(main.path).slice(0, -1);
    const prefix = base.join('/').toLowerCase();
    const inside = files.filter(file => parts(file.path).slice(0, -1).join('/').toLowerCase() === prefix);
    const entries = await Promise.all(inside.map(async file => ({ name: parts(file.path).at(-1), bytes: await file.read() })));
    const folder = base.at(-1)?.toLowerCase() === 'data' ? base.at(-2) || '' : '';
    loose = createCar(entries.sort((a, b) => a.name.localeCompare(b.name)), { folder, source: 'data' });
  }
  if (packed) {
    const folder = parts(packed.path).at(-2) || '';
    const bytes = await packed.read();
    if (!folder) throw Object.assign(new NeedsFolderName(''), { bytes });
    try {
      const car = openAcd(bytes, folder);
      const different = loose && Object.keys({ ...car.original, ...loose.original }).some(id => car.original[id] !== loose.original[id]);
      return { car, other: different ? { ...loose, folder } : null };
    } catch (error) {
      if (!(error instanceof NeedsFolderName)) throw error;
      if (loose) return { car: { ...loose, folder }, other: null };
      throw Object.assign(error, { bytes });
    }
  }
  if (!loose) throw new Error(NOT_A_CAR);
  return { car: loose, other: null };
}

export function openZip(bytes) {
  let content;
  try { content = unzipSync(bytes, { filter: file => !file.name.endsWith('/') && (/(^|[\\/])data\.acd$/i.test(file.name) || isText(file.name)) }); } catch { throw new Error('No se pudo abrir el ZIP. Fijate que no esté dañado; los .rar y .7z no se pueden leer.'); }
  return openFiles(Object.entries(content).map(([path, data]) => ({ path, read: async () => data })));
}

// ---------- Archivos .ini ----------
const EOL = /(\r\r\n|\r\n|\n|\r)/;
export const lineBreak = text => text.match(EOL)?.[0] || '\r\n';
const SECTION = /^\s*\[([^\]]+)\]/;
// clave, igual, valor, y el comentario o los espacios del final.
const ENTRY = /^(\s*)([^=;[\]]+?)(\s*=[ \t]*)(.*?)(\s*(?:(?:;|\/\/).*)?)$/;

const cache = new Map();
/** [{ name: 'ENGINE_DATA', values: [{ key, value, comment }] }], en el orden del archivo. */
export function readIni(text = '') {
  if (cache.has(text)) return cache.get(text);
  const sections = [];
  const byName = new Map();
  let current = null;
  text.split(EOL).forEach((line, index) => {
    if (index % 2) return;
    const header = line.match(SECTION);
    if (header) {
      const name = header[1].trim().toUpperCase();
      current = byName.get(name);
      if (!current) { current = { name, values: [] }; byName.set(name, current); sections.push(current); }
      return;
    }
    const entry = current && !/^\s*(;|\/\/)/.test(line) && line.match(ENTRY);
    if (!entry) return;
    const key = entry[2].trim().toUpperCase();
    if (!current.values.some(item => item.key === key)) current.values.push({ key, value: entry[4], comment: entry[5].replace(/^\s*(;|\/\/)\s*/, '').trim() });
  });
  if (cache.size > 200) cache.clear();
  cache.set(text, sections);
  return sections;
}

export const iniSection = (text, section) => readIni(text).find(item => item.name === section);
export const iniValue = (text, section, key) => iniSection(text, section)?.values.find(item => item.key === key)?.value;
// Algunos mods escriben la coma como decimal.
export const toNumber = (value, fallback = NaN) => { const number = parseFloat(String(value ?? '').replace(',', '.')); return Number.isFinite(number) ? number : fallback; };
export const iniNumber = (text, section, key, fallback = NaN) => toNumber(iniValue(text, section, key), fallback);

/** Cambia un valor sin tocar nada más del archivo; si no estaba, lo agrega en su sección. */
export function setIni(text, section, key, value) {
  const pieces = text.split(EOL);
  const breakLine = lineBreak(text);
  let current = '';
  let last = -1;
  let found = false;
  for (let index = 0; index < pieces.length; index += 2) {
    const header = pieces[index].match(SECTION);
    if (header) { current = header[1].trim().toUpperCase(); if (current === section) last = index; continue; }
    if (current !== section) continue;
    if (pieces[index].trim()) last = index;
    if (/^\s*(;|\/\/)/.test(pieces[index])) continue;
    const entry = pieces[index].match(ENTRY);
    if (entry?.[2].trim().toUpperCase() !== key) continue;
    pieces[index] = `${entry[1]}${entry[2]}${entry[3]}${value}${entry[5]}`;
    found = true;
  }
  if (found) return pieces.join('');
  if (last >= 0) { pieces.splice(last + 1, 0, breakLine, `${key}=${value}`); return pieces.join(''); }
  return `${text}${!text || /[\r\n]$/.test(text) ? '' : breakLine}${breakLine}[${section}]${breakLine}${key}=${value}${breakLine}`;
}

export function removeIni(text, section, key) {
  const pieces = text.split(EOL);
  let current = '';
  for (let index = 0; index < pieces.length; index += 2) {
    const header = pieces[index].match(SECTION);
    if (header) { current = header[1].trim().toUpperCase(); continue; }
    if (current !== section || /^\s*(;|\/\/)/.test(pieces[index]) || pieces[index].match(ENTRY)?.[2].trim().toUpperCase() !== key) continue;
    pieces.splice(index, 2);
    index -= 2;
  }
  return pieces.join('');
}

export function removeSection(text, section) {
  const pieces = text.split(EOL);
  const out = [];
  let current = '';
  for (let index = 0; index < pieces.length; index += 2) {
    const header = pieces[index].match(SECTION);
    if (header) current = header[1].trim().toUpperCase();
    if (current !== section) out.push(pieces[index], pieces[index + 1] || '');
  }
  return out.join('');
}

// ---------- Tablas .lut y .rto ----------
const ROW = /^(\s*)([^|;]+?)(\s*\|\s*)([^;|]*?)(\s*(?:(?:;|\/\/).*)?)$/;
const isRow = line => { const row = line.match(ROW); return row && Number.isFinite(toNumber(row[4])) ? row : null; };

/** Filas [x, y]; con labels (los .rto), x queda como texto. */
export function readTable(text = '', labels = false) {
  return text.split(EOL).filter((_, index) => index % 2 === 0).map(isRow).filter(Boolean)
    .map(row => [labels ? row[2].trim() : toNumber(row[2]), toNumber(row[4])]).filter(([x]) => labels || Number.isFinite(x));
}
// Solo si todas las líneas son pares x|y (hay mapas de motor con más columnas, que van como texto).
export const isTable = text => { const lines = text.split(EOL).filter((line, index) => index % 2 === 0 && line.trim() && !/^\s*(;|\/\/)/.test(line)); return lines.length > 0 && lines.every(isRow); };

const same = (a, b) => a === b || Math.abs(Number(a) - Number(b)) < 1e-9;
export function writeTable(text, rows, labels = false) {
  const pieces = text.split(EOL);
  const at = pieces.map((line, index) => (index % 2 === 0 && isRow(line) ? index : -1)).filter(index => index >= 0);
  if (at.length === rows.length) {
    const before = readTable(text, labels);
    at.forEach((position, index) => {
      const row = pieces[position].match(ROW);
      const [x, y] = rows[index];
      if (same(before[index]?.[0], x) && same(before[index]?.[1], y)) return;
      pieces[position] = `${row[1]}${same(before[index]?.[0], x) ? row[2] : x}${row[3]}${y}${row[5]}`;
    });
    return pieces.join('');
  }
  const breakLine = lineBreak(text);
  return rows.map(([x, y]) => `${x}|${y}`).join(breakLine) + breakLine;
}

export const round = (value, digits = 3) => Number(Number(value).toFixed(digits));
