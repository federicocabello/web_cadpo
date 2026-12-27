// Abre la carpeta de un auto de Assetto Corsa en la computadora del piloto. Nada se sube a internet.
import { createKey } from '../fisicas/datos';
import { readCar } from './acData';

const text = new TextDecoder('windows-1252');
const useful = name => /\.(ini|lut|rto)$/i.test(name);

export function readAcd(buffer, folder) {
  const key = createKey(folder);
  const view = new DataView(buffer);
  const files = {};
  let at = view.getInt32(0, true) === -1111 ? 8 : 0;
  while (at < view.byteLength) {
    const nameLength = view.getInt32(at, true);
    const name = text.decode(new Uint8Array(buffer, at + 4, nameLength));
    at += 4 + nameLength;
    const size = view.getInt32(at, true);
    at += 4;
    if (useful(name)) {
      const bytes = new Uint8Array(size);
      for (let index = 0; index < size; index += 1) bytes[index] = view.getInt32(at + index * 4, true) - key.charCodeAt(index % key.length);
      files[name.toLowerCase()] = text.decode(bytes);
    }
    at += size * 4;
  }
  return files;
}

const finish = (files, folder) => ({ id: folder, car: readCar(files, folder) });
const NOT_A_CAR = 'Esa carpeta no parece la de un auto: tiene que tener adentro la carpeta data o el archivo data.acd.';

async function fromHandle(folder) {
  const read = async directory => {
    const files = {};
    for await (const entry of directory.values()) if (entry.kind === 'file' && useful(entry.name)) files[entry.name.toLowerCase()] = text.decode(await (await entry.getFile()).arrayBuffer());
    return files;
  };
  const data = await folder.getDirectoryHandle('data').catch(() => null);
  if (data) return finish(await read(data), folder.name);
  const packed = await folder.getFileHandle('data.acd').catch(() => null);
  if (packed) {
    const files = readAcd(await (await packed.getFile()).arrayBuffer(), folder.name);
    if (!files['car.ini']) throw new Error('No se pudo leer data.acd. Fijate que la carpeta conserve el nombre original del mod.');
    return finish(files, folder.name);
  }
  const files = await read(folder);
  if (!files['car.ini']) throw new Error(NOT_A_CAR);
  return finish(files, folder.name);
}

// Devuelve null si se cerró la ventana sin elegir.
export async function pickCar() {
  if (window.showDirectoryPicker) {
    const folder = await window.showDirectoryPicker({ id: 'autos-ac' }).catch(error => { if (error.name === 'AbortError') return null; throw error; });
    return folder && fromHandle(folder);
  }
  const input = Object.assign(document.createElement('input'), { type: 'file', webkitdirectory: true });
  const chosen = await new Promise(resolve => { input.onchange = () => resolve([...input.files]); input.oncancel = () => resolve([]); input.click(); });
  if (!chosen.length) return null;
  const parts = file => file.webkitRelativePath.split('/');
  const folder = parts(chosen[0])[0];
  const inData = chosen.filter(file => useful(file.name) && (parts(file).length === 2 || (parts(file).length === 3 && parts(file)[1].toLowerCase() === 'data')));
  const packed = chosen.find(file => file.name.toLowerCase() === 'data.acd' && parts(file).length === 2);
  if (inData.some(file => file.name.toLowerCase() === 'car.ini')) return finish(Object.fromEntries(await Promise.all(inData.map(async file => [file.name.toLowerCase(), text.decode(await file.arrayBuffer())]))), folder);
  if (packed) return finish(readAcd(await packed.arrayBuffer(), folder), folder);
  throw new Error(NOT_A_CAR);
}
