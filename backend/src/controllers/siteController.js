// Ajustes generales del sitio (qué botones del menú se muestran) y la sección Wrapped:
// una galería de imágenes por año con una canción de fondo, que se habilita desde Administración.
const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const pool = require('../config/db');
const publicDir = require('../utils/publicDir');

const wrappedRoot = path.join(publicDir, 'media', 'wrapped');
// Claves que se pueden prender o apagar y su valor si nunca se tocaron.
const SETTINGS = { pinturas: true, wrapped: false, taller: false, club: true, placa_wrapped: false, placa_historico: false };
// Placas del Inicio que anuncian el Wrapped del año y el histórico: textos y fechas (ISO en UTC, vacías = sin límite).
const TEXT_SETTINGS = {
  placa_wrapped_texto: { fallback: 'Ya disponible Wrapped 2026', max: 45, required: true },
  placa_wrapped_detalle: { fallback: 'Mirá el resumen del año', max: 60 },
  placa_wrapped_desde: { fallback: '', date: true },
  placa_wrapped_hasta: { fallback: '', date: true },
  placa_historico_texto: { fallback: 'Ya disponible Wrapped histórico', max: 45, required: true },
  placa_historico_detalle: { fallback: 'Todas las temporadas de CADPO', max: 60 },
  placa_historico_desde: { fallback: '', date: true },
  placa_historico_hasta: { fallback: '', date: true },
};

// Devuelve el texto listo para guardar o null si no es válido.
const normalizeText = (key, value) => {
  const rule = TEXT_SETTINGS[key];
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (rule.date) {
    if (!text) return '';
    const date = new Date(text);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  return (rule.required && !text) || text.length > rule.max ? null : text;
};

let schemaPromise;
const ensureSchema = () => {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS sitio_ajustes (
          clave VARCHAR(60) NOT NULL,
          valor VARCHAR(255) NOT NULL,
          PRIMARY KEY (clave)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS wrapped_imagenes (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          anio SMALLINT UNSIGNED NOT NULL,
          imagen VARCHAR(500) NOT NULL,
          orden INT NOT NULL DEFAULT 0,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          KEY idx_wrapped_imagenes_anio (anio, orden)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS wrapped_canciones (
          anio SMALLINT UNSIGNED NOT NULL,
          archivo VARCHAR(500) NOT NULL,
          nombre VARCHAR(255) NOT NULL,
          PRIMARY KEY (anio)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      // Fecha de estreno de cada año (ISO en UTC). Hasta esa fecha el año se ve bloqueado con cuenta regresiva.
      await pool.query(`
        CREATE TABLE IF NOT EXISTS wrapped_estrenos (
          anio SMALLINT UNSIGNED NOT NULL,
          estreno VARCHAR(40) NOT NULL,
          PRIMARY KEY (anio)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
    })().catch(error => { schemaPromise = null; throw error; });
  }
  return schemaPromise;
};

const readSettings = async () => {
  await ensureSchema();
  const [rows] = await pool.query('SELECT clave, valor FROM sitio_ajustes');
  const stored = new Map(rows.map(row => [row.clave, row.valor]));
  return {
    ...Object.fromEntries(Object.entries(SETTINGS).map(([key, fallback]) => [key, stored.has(key) ? stored.get(key) === '1' : fallback])),
    ...Object.fromEntries(Object.entries(TEXT_SETTINGS).map(([key, { fallback }]) => [key, stored.has(key) ? stored.get(key) : fallback])),
  };
};

const getSettings = async (req, res, next) => {
  try {
    res.json({ data: await readSettings() });
  } catch (error) {
    next(error);
  }
};

const updateSettings = async (req, res, next) => {
  try {
    const changes = Object.entries(req.body || {})
      .filter(([key]) => Object.hasOwn(SETTINGS, key) || Object.hasOwn(TEXT_SETTINGS, key))
      .map(([key, value]) => [key, Object.hasOwn(SETTINGS, key) ? (value ? '1' : '0') : normalizeText(key, value)]);
    if (!changes.length) return res.status(400).json({ error: 'No hay ajustes para guardar' });
    if (changes.some(([, value]) => value === null)) return res.status(400).json({ error: 'Revisá los textos y las fechas de la placa' });
    const sent = Object.fromEntries(changes);
    if (['placa_wrapped', 'placa_historico'].some(key => sent[`${key}_desde`] && sent[`${key}_hasta`] && sent[`${key}_desde`] >= sent[`${key}_hasta`])) return res.status(400).json({ error: 'La fecha "hasta" tiene que ser posterior a la fecha "desde"' });
    await ensureSchema();
    for (const [key, value] of changes) {
      await pool.query('INSERT INTO sitio_ajustes (clave, valor) VALUES (?, ?) ON DUPLICATE KEY UPDATE valor = VALUES(valor)', [key, value]);
    }
    res.json({ data: await readSettings() });
  } catch (error) {
    next(error);
  }
};

// --- Wrapped ---
// El Wrapped histórico (todas las temporadas) se guarda como año 0 y en la carpeta "historico".
const HISTORIC = 0;
const toYear = value => {
  if (String(value).toLowerCase() === 'historico') return HISTORIC;
  const year = Number(value);
  return Number.isInteger(year) && (year === HISTORIC || (year >= 2000 && year <= 2100)) ? year : null;
};
const folderName = year => (Number(year) === HISTORIC || year === 'historico' ? 'historico' : String(year));
const yearDirectory = year => path.join(wrappedRoot, folderName(year));
const randomName = (prefix, originalName) => `${prefix}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${path.extname(originalName).toLowerCase()}`;

const writeFile = async (year, prefix, file) => {
  const filename = randomName(prefix, file.originalname);
  await fs.mkdir(yearDirectory(year), { recursive: true });
  await fs.writeFile(path.join(yearDirectory(year), filename), file.buffer);
  return `/media/wrapped/${folderName(year)}/${filename}`;
};

const removeFile = async value => {
  const match = String(value || '').match(/^\/media\/wrapped\/(\d{4}|historico)\/([^/]+)$/);
  if (!match) return;
  await fs.unlink(path.join(yearDirectory(match[1]), path.basename(match[2]))).catch(error => {
    if (error.code !== 'ENOENT') throw error;
  });
};

// Años con algo cargado, del más nuevo al más viejo.
const readWrapped = async () => {
  await ensureSchema();
  const [[images], [songs], [releases]] = await Promise.all([
    pool.query('SELECT id, anio, imagen, orden FROM wrapped_imagenes ORDER BY anio DESC, orden ASC, id ASC'),
    pool.query('SELECT anio, archivo, nombre FROM wrapped_canciones'),
    pool.query('SELECT anio, estreno FROM wrapped_estrenos'),
  ]);
  const years = new Map();
  const yearOf = anio => {
    if (!years.has(anio)) years.set(anio, { anio, historico: anio === HISTORIC, cancion: null, cancion_nombre: '', estreno: null, imagenes: [] });
    return years.get(anio);
  };
  images.forEach(row => yearOf(Number(row.anio)).imagenes.push({ id: row.id, imagen: row.imagen }));
  songs.forEach(row => Object.assign(yearOf(Number(row.anio)), { cancion: row.archivo, cancion_nombre: row.nombre }));
  releases.forEach(row => { yearOf(Number(row.anio)).estreno = row.estreno; });
  return [...years.values()].sort((a, b) => b.anio - a.anio);
};

const isLocked = year => Boolean(year.estreno) && Date.parse(year.estreno) > Date.now();

// Público: solo mientras la sección está habilitada. Un año sin estrenar se muestra bloqueado,
// sin mandar sus imágenes ni su canción; uno ya estrenado aparece solo si tiene imágenes.
const getWrapped = async (req, res, next) => {
  try {
    const settings = await readSettings();
    if (!settings.wrapped) return res.json({ data: { activo: false, anios: [] } });
    const years = (await readWrapped())
      .filter(year => isLocked(year) || year.imagenes.length)
      .map(year => (isLocked(year)
        ? { anio: year.anio, historico: year.historico, bloqueado: true, estreno: year.estreno, cancion: null, imagenes: [] }
        : { anio: year.anio, historico: year.historico, bloqueado: false, estreno: year.estreno, cancion: year.cancion, imagenes: year.imagenes }));
    res.json({ data: { activo: true, ahora: new Date().toISOString(), anios: years } });
  } catch (error) {
    next(error);
  }
};

const getWrappedAdmin = async (req, res, next) => {
  try {
    res.json({ data: { activo: (await readSettings()).wrapped, anios: await readWrapped() } });
  } catch (error) {
    next(error);
  }
};

const addImages = async (req, res, next) => {
  try {
    const year = toYear(req.params.anio);
    if (year === null) return res.status(400).json({ error: 'Año inválido' });
    const files = req.files || [];
    if (!files.length) return res.status(400).json({ error: 'Elegí al menos una imagen' });
    await ensureSchema();
    const [[last]] = await pool.query('SELECT COALESCE(MAX(orden), -1) AS orden FROM wrapped_imagenes WHERE anio = ?', [year]);
    let order = Number(last.orden) + 1;
    for (const file of files) {
      const image = await writeFile(year, 'imagen', file);
      await pool.query('INSERT INTO wrapped_imagenes (anio, imagen, orden) VALUES (?, ?, ?)', [year, image, order]);
      order += 1;
    }
    res.status(201).json({ data: await readWrapped() });
  } catch (error) {
    next(error);
  }
};

const removeImage = async (req, res, next) => {
  try {
    await ensureSchema();
    const [[image]] = await pool.query('SELECT id, imagen FROM wrapped_imagenes WHERE id = ?', [Number(req.params.id)]);
    if (!image) return res.status(404).json({ error: 'Imagen no encontrada' });
    await pool.query('DELETE FROM wrapped_imagenes WHERE id = ?', [image.id]);
    await removeFile(image.imagen);
    res.json({ data: await readWrapped() });
  } catch (error) {
    next(error);
  }
};

// Mueve una imagen un lugar antes o después dentro de su año.
const moveImage = async (req, res, next) => {
  try {
    await ensureSchema();
    const step = req.body?.direccion === 'arriba' ? -1 : 1;
    const [[image]] = await pool.query('SELECT id, anio FROM wrapped_imagenes WHERE id = ?', [Number(req.params.id)]);
    if (!image) return res.status(404).json({ error: 'Imagen no encontrada' });
    const [rows] = await pool.query('SELECT id FROM wrapped_imagenes WHERE anio = ? ORDER BY orden ASC, id ASC', [image.anio]);
    const ids = rows.map(row => row.id);
    const from = ids.indexOf(image.id);
    const to = from + step;
    if (to >= 0 && to < ids.length) {
      [ids[from], ids[to]] = [ids[to], ids[from]];
      for (const [index, id] of ids.entries()) await pool.query('UPDATE wrapped_imagenes SET orden = ? WHERE id = ?', [index, id]);
    }
    res.json({ data: await readWrapped() });
  } catch (error) {
    next(error);
  }
};

const setSong = async (req, res, next) => {
  try {
    const year = toYear(req.params.anio);
    if (year === null) return res.status(400).json({ error: 'Año inválido' });
    if (!req.file) return res.status(400).json({ error: 'Elegí una canción' });
    await ensureSchema();
    const [[previous]] = await pool.query('SELECT archivo FROM wrapped_canciones WHERE anio = ?', [year]);
    const song = await writeFile(year, 'cancion', req.file);
    const name = path.basename(req.file.originalname, path.extname(req.file.originalname)).slice(0, 250);
    await pool.query('INSERT INTO wrapped_canciones (anio, archivo, nombre) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE archivo = VALUES(archivo), nombre = VALUES(nombre)', [year, song, name]);
    if (previous) await removeFile(previous.archivo);
    res.json({ data: await readWrapped() });
  } catch (error) {
    next(error);
  }
};

const removeSong = async (req, res, next) => {
  try {
    const year = toYear(req.params.anio);
    if (year === null) return res.status(400).json({ error: 'Año inválido' });
    await ensureSchema();
    const [[song]] = await pool.query('SELECT archivo FROM wrapped_canciones WHERE anio = ?', [year]);
    if (song) {
      await pool.query('DELETE FROM wrapped_canciones WHERE anio = ?', [year]);
      await removeFile(song.archivo);
    }
    res.json({ data: await readWrapped() });
  } catch (error) {
    next(error);
  }
};

// Fecha de estreno: se guarda en UTC; sin fecha, el año queda visible apenas tiene imágenes.
const setRelease = async (req, res, next) => {
  try {
    const year = toYear(req.params.anio);
    if (year === null) return res.status(400).json({ error: 'Año inválido' });
    await ensureSchema();
    const value = req.body?.estreno;
    if (value === null || value === '' || value === undefined) {
      await pool.query('DELETE FROM wrapped_estrenos WHERE anio = ?', [year]);
    } else {
      const time = Date.parse(value);
      if (!Number.isFinite(time)) return res.status(400).json({ error: 'Fecha de estreno inválida' });
      await pool.query('INSERT INTO wrapped_estrenos (anio, estreno) VALUES (?, ?) ON DUPLICATE KEY UPDATE estreno = VALUES(estreno)', [year, new Date(time).toISOString()]);
    }
    res.json({ data: await readWrapped() });
  } catch (error) {
    next(error);
  }
};

module.exports = { readSettings, getSettings, updateSettings, getWrapped, getWrappedAdmin, addImages, removeImage, moveImage, setSong, removeSong, setRelease };
