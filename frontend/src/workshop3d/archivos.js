// Qué archivos hacen falta del mod. La carpeta trae skins, sonidos, animaciones y demás: nada de eso se lee ni se sube.
export const DATA = ['suspensions.ini', 'car.ini', 'tyres.ini', 'flames.ini', 'drivetrain.ini', 'setup.ini', 'aero.ini', 'brakes.ini', 'electronics.ini', 'engine.ini'];
const TABLE = /\.(lut|rto)$/i; // las listas de relaciones y la temperatura de las gomas
const IMAGE = /\.(dds|png|jpe?g)$/i;
const MAX_DEPTH = 3;
const MAX_FILES = 5000;

const folderOf = path => path.slice(0, path.lastIndexOf('/') + 1).toLowerCase();

// entries: [{ file, path }], con path desde la carpeta elegida inclusive ("mod/data/car.ini"); suelto, solo el nombre.
// Devuelve el modelo, sus .ini (o el data.acd si falta alguno), las tablas del data y, solo con un FBX, las imágenes que puede usar.
export function pickNeeded(entries) {
  const largest = extension => entries.filter(({ file }) => extension.test(file.name) && !/collider/i.test(file.name)).sort((x, y) => y.file.size - x.file.size)[0];
  const main = largest(/\.kn5$/i) || largest(/\.fbx$/i);
  if (!main) return { needed: [], tables: [], folder: '' };
  const base = folderOf(main.path);
  // Primero lo que está al lado del modelo: puede haber copias viejas en otras carpetas.
  const find = (name, places) => places.map(place => entries.find(({ path }) => path.toLowerCase() === `${place}${name}`)).find(Boolean);
  const data = DATA.map(name => find(name, [`${base}data/`, base])).filter(Boolean);
  const packed = data.length < DATA.length ? find('data.acd', [base]) : null;
  const images = /\.fbx$/i.test(main.file.name) ? entries.filter(({ file, path }) => IMAGE.test(file.name) && path.toLowerCase().startsWith(base) && !/\/(skins|ui)\//i.test(path)) : [];
  return {
    needed: [main, ...data, packed, ...images].filter(Boolean).map(({ file }) => file),
    tables: entries.filter(({ file, path }) => TABLE.test(file.name) && [`${base}data/`, base].includes(folderOf(path))).map(({ file }) => file),
    folder: main.path.split('/').slice(-2, -1)[0] || '', // data.acd se lee con el nombre de la carpeta del mod
  };
}

export const canPickFolder = () => typeof window !== 'undefined' && 'showDirectoryPicker' in window;

// Abre la carpeta sin cargarla entera, como hace <input webkitdirectory>. null si se cancela.
export async function pickFolder() {
  let root;
  try { root = await window.showDirectoryPicker({ id: 'mod-taller', mode: 'read' }); } catch (error) {
    if (error.name === 'AbortError') return null;
    throw error;
  }
  const entries = [];
  const walk = async (folder, path, depth) => {
    for await (const handle of folder.values()) {
      if (entries.length >= MAX_FILES) throw new Error('Esa carpeta tiene demasiados archivos. Elegí la carpeta de un solo auto.');
      if (handle.kind === 'file') {
        if (/\.(kn5|fbx|ini|acd|lut|rto)$/i.test(handle.name) || IMAGE.test(handle.name)) entries.push({ file: await handle.getFile(), path: `${path}${handle.name}` });
      } else if (depth < MAX_DEPTH && !/^(skins|ui|sfx|animations)$/i.test(handle.name)) await walk(handle, `${path}${handle.name}/`, depth + 1);
    }
  };
  await walk(root, `${root.name}/`, 1);
  return entries;
}

// El modelo se guarda comprimido (.gz): ocupa la mitad y no pierde nada. boveda.js lo abre. Un navegador viejo lo sube sin comprimir.
export async function packModel(file) {
  if (!window.CompressionStream) return file;
  const packed = await new Response(file.stream().pipeThrough(new CompressionStream('gzip'))).blob();
  return new File([packed], file.name, { type: 'model/gltf-binary' });
}

export const entriesOf = files => [...files].map(file => ({ file, path: file.webkitRelativePath || file.name }));
