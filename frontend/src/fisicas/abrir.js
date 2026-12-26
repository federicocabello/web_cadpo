// Toma la carpeta, el data.acd o el ZIP que elige o arrastra el usuario. Solo se leen los archivos de físicas.
import { openAcd, openFiles, openZip } from './datos';

const wanted = name => /^data\.acd$|\.(ini|lut|rto|txt|csv)$/i.test(name);
const reader = file => async () => new Uint8Array(await file.arrayBuffer());

const openOne = async file => {
  const bytes = await reader(file)();
  if (/\.zip$/i.test(file.name)) return openZip(bytes);
  if (/\.acd$/i.test(file.name)) return openFiles([{ path: 'data.acd', read: async () => bytes }]);
  throw new Error('Ese archivo no sirve. Tiene que ser data.acd o un ZIP con la carpeta data.');
};

// La carpeta elegida y, si está, su carpeta data.
async function fromHandle(root) {
  const files = [];
  const list = async (directory, path) => {
    for await (const entry of directory.values()) {
      if (entry.kind === 'file') { if (wanted(entry.name)) files.push({ path: `${path}/${entry.name}`, read: reader(await entry.getFile()) }); }
      else if (path === root.name && entry.name.toLowerCase() === 'data') await list(entry, `${path}/${entry.name}`);
    }
  };
  await list(root, root.name);
  return openFiles(files);
}

const depth = path => path.split('/').length;
const inside = path => depth(path) === 2 || (depth(path) === 3 && path.split('/')[1].toLowerCase() === 'data');

/** Abre la ventana para elegir la carpeta. Devuelve null si se cerró sin elegir. */
export async function pickFolder() {
  if (window.showDirectoryPicker) {
    const root = await window.showDirectoryPicker({ id: 'fisicas-ac' }).catch(error => { if (error.name === 'AbortError') return null; throw error; });
    return root && fromHandle(root);
  }
  const input = Object.assign(document.createElement('input'), { type: 'file', webkitdirectory: true });
  const chosen = await new Promise(resolve => { input.onchange = () => resolve([...input.files]); input.oncancel = () => resolve([]); input.click(); });
  if (!chosen.length) return null;
  return openFiles(chosen.filter(file => wanted(file.name) && inside(file.webkitRelativePath)).map(file => ({ path: file.webkitRelativePath, read: reader(file) })));
}

export const openFile = openOne;

/** Lo que se arrastró: una carpeta, data.acd, un ZIP o los archivos sueltos de data. */
export async function openDrop(transfer) {
  const dropped = [...transfer.files];
  const entries = [...transfer.items].map(item => item.webkitGetAsEntry?.()).filter(Boolean);
  const folder = entries.find(entry => entry.isDirectory);
  if (!folder) {
    if (dropped.length === 1) return openOne(dropped[0]);
    return openFiles(dropped.filter(file => wanted(file.name)).map(file => ({ path: file.name, read: reader(file) })));
  }
  const files = [];
  const list = async (directory, path) => {
    const source = directory.createReader();
    for (;;) { // el navegador entrega de a 100
      const batch = await new Promise((resolve, reject) => { source.readEntries(resolve, reject); });
      if (!batch.length) break;
      for (const entry of batch) {
        if (entry.isDirectory) { if (path === folder.name && entry.name.toLowerCase() === 'data') await list(entry, `${path}/${entry.name}`); }
        else if (wanted(entry.name)) files.push({ path: `${path}/${entry.name}`, read: async () => reader(await new Promise((resolve, reject) => { entry.file(resolve, reject); }))() });
      }
    }
  };
  await list(folder, folder.name);
  return openFiles(files);
}

export const openPacked = (bytes, folder) => ({ car: openAcd(bytes, folder), other: null });

export function download(bytes, name) {
  const url = URL.createObjectURL(new Blob([bytes]));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
