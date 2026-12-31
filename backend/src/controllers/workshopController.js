// Taller de puesta a punto: qué campeonatos y autos se muestran, el modelo 3D de cada auto y sus texturas.
// La sección se prende o apaga con el ajuste "taller" (siteController). Los ajustes que se pueden tocar
// salen del formulario de inscripción de cada campeonato (inscripciones_config.ajustes_liberados).
const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const pool = require('../config/db');
const ensureRegistrationFormVisibility = require('../utils/ensureRegistrationFormVisibility');
const { parseSetupAdjustments } = require('../utils/setupAdjustments');
const { readSettings } = require('./siteController');
const { chunkedUpload } = require('./replaysController');
const { isValidSession } = require('../utils/adminSessions');
const vault = require('../services/workshopVault');
const { readRims, keepRims } = require('../utils/modelRims');

// Todo lo del 3D está fuera de las carpetas públicas y sale solo cifrado, por sendFile. El box está en
// backend/taller3d (no se sube a GitHub); lo que se carga desde Administración, en la carpeta privada, junto a las pinturas.
const includedDir = path.join(__dirname, '../../taller3d');
const uploadsRoot = process.env.PRIVATE_UPLOADS_DIR ? path.resolve(process.env.PRIVATE_UPLOADS_DIR) : path.resolve(__dirname, '../../storage');

const TEXTURES = ['carroceria', 'vidrios', 'llantas'];
const MAX_MODEL_SIZE = 80 * 1024 * 1024;

let schemaPromise;
const ensureSchema = () => {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await ensureRegistrationFormVisibility();
      await pool.query(`
        CREATE TABLE IF NOT EXISTS taller_campeonatos (
          idcampeonato INT NOT NULL,
          visible TINYINT(1) NOT NULL DEFAULT 0,
          autos VARCHAR(1000) NOT NULL DEFAULT '[]',
          sonido VARCHAR(255) NULL,
          sonido_nombre VARCHAR(255) NULL,
          PRIMARY KEY (idcampeonato)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS taller_autos (
          idauto INT NOT NULL,
          modelo VARCHAR(500) NULL,
          carroceria VARCHAR(500) NULL,
          vidrios VARCHAR(500) NULL,
          llantas VARCHAR(500) NULL,
          PRIMARY KEY (idauto)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      const [columns] = await pool.query("SHOW COLUMNS FROM taller_autos LIKE 'abre_adelante'");
      if (!columns.length) await pool.query('ALTER TABLE taller_autos ADD COLUMN abre_adelante TINYINT(1) NOT NULL DEFAULT 1');
      // Juegos de llantas que trae el modelo, cuál se ve y el archivo que recibe el público, armado solo con ese juego.
      const [rimColumns] = await pool.query("SHOW COLUMNS FROM taller_autos LIKE 'llantas_juegos'");
      if (!rimColumns.length) await pool.query('ALTER TABLE taller_autos ADD COLUMN llantas_juegos TEXT NULL, ADD COLUMN llantas_elegidas VARCHAR(100) NULL, ADD COLUMN modelo_visible VARCHAR(500) NULL');
    })().catch(error => { schemaPromise = null; throw error; });
  }
  return schemaPromise;
};

const parseIds = value => {
  let list = value;
  if (typeof list === 'string') {
    try { list = JSON.parse(list); } catch { list = []; }
  }
  return [...new Set((Array.isArray(list) ? list : []).map(item => Number(item?.id ?? item)).filter(id => Number.isInteger(id) && id > 0))];
};

const parseRims = value => {
  try { const list = JSON.parse(value || '[]'); return Array.isArray(list) ? list : []; } catch { return []; }
};

const describeCar = (car, files) => ({
  id: car.id,
  marca: car.marca,
  modelo: car.modelo,
  logo: car.logo,
  archivo: Boolean(files?.modelo), // si tiene modelo: el archivo se pide aparte
  abre_adelante: files ? Boolean(Number(files.abre_adelante)) : true, // si en el taller se saca la trompa o se levanta el capot
  juegos_llantas: parseRims(files?.llantas_juegos), // vacío si el modelo trae uno solo
  juego_llantas: files?.llantas_elegidas || null,
  texturas: Object.fromEntries(TEXTURES.map(name => [name, files?.[name] || null])),
});

// Campeonatos con formulario que todavía no terminaron, con todos sus autos.
const readChampionships = async () => {
  await ensureSchema();
  const [rows] = await pool.query(`
    SELECT c.id, c.temporada, c.anio, cat.categoria, cat.logo AS categoria_logo, cfg.autos_habilitados, cfg.ajustes_liberados,
           COALESCE(t.visible, 0) AS visible, t.autos AS autos_taller, t.sonido, t.sonido_nombre
    FROM inscripciones_config cfg
    JOIN campeonatos c ON c.id = cfg.idcampeonato
    JOIN categorias cat ON cat.id = c.idcategoria
    LEFT JOIN taller_campeonatos t ON t.idcampeonato = c.id
    LEFT JOIN calendario cal ON cal.idcampeonato = c.id
    GROUP BY c.id, cat.id, cfg.idcampeonato, t.idcampeonato
    HAVING MAX(cal.fecha) IS NULL OR MAX(cal.fecha) >= CURDATE()
    ORDER BY MIN(cal.fecha) IS NULL, MIN(cal.fecha), c.id
  `);
  const carIds = [...new Set(rows.flatMap(row => parseIds(row.autos_habilitados)))];
  if (!carIds.length) return [];
  const [[cars], [files]] = await Promise.all([
    pool.query('SELECT a.id, a.modelo, am.marca, am.logo FROM autos a JOIN autos_marcas am ON am.id = a.marca WHERE a.id IN (?) ORDER BY am.marca, a.modelo', [carIds]),
    pool.query('SELECT * FROM taller_autos WHERE idauto IN (?)', [carIds]),
  ]);
  const filesOf = new Map(files.map(row => [Number(row.idauto), row]));
  return rows.map(row => {
    const enabled = parseIds(row.autos_habilitados);
    const shown = parseIds(row.autos_taller);
    return {
      id: row.id,
      categoria: row.categoria,
      categoria_logo: row.categoria_logo,
      temporada: row.temporada,
      anio: row.anio,
      visible: Boolean(Number(row.visible)),
      sonido: row.sonido ? `sonido/${row.id}` : null,
      sonido_nombre: row.sonido_nombre,
      ajustes: parseSetupAdjustments(row.ajustes_liberados),
      autos: cars.filter(car => enabled.includes(car.id)).map(car => describeCar(car, filesOf.get(car.id))).map(car => ({ ...car, visible: car.archivo && shown.includes(car.id) })),
    };
  });
};

const getPublic = async (req, res, next) => {
  try {
    if (!(await readSettings()).taller) return res.json({ data: { activo: false, campeonatos: [] } });
    const championships = (await readChampionships())
      .filter(item => item.visible)
      .map(({ visible, sonido_nombre, ...item }) => ({ ...item, autos: item.autos.filter(car => car.visible && car.archivo) }))
      .filter(item => item.autos.length);
    res.json({ data: { activo: true, campeonatos: championships } });
  } catch (error) { next(error); }
};

const getAdmin = async (req, res, next) => {
  try {
    res.json({ data: await readChampionships() });
  } catch (error) { next(error); }
};

const saveChampionship = async (req, res, next) => {
  try {
    const championship = (await readChampionships()).find(item => item.id === Number(req.params.id));
    if (!championship) return res.status(404).json({ error: 'El campeonato terminó o todavía no tiene formulario' });
    const wanted = parseIds(req.body.autos);
    const cars = championship.autos.filter(car => wanted.includes(car.id));
    const missing = cars.filter(car => !car.archivo);
    if (missing.length) return res.status(400).json({ error: `Primero subí el modelo 3D de ${missing.map(car => `${car.marca} ${car.modelo}`).join(', ')}` });
    await pool.query(
      'INSERT INTO taller_campeonatos (idcampeonato, visible, autos) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE visible = VALUES(visible), autos = VALUES(autos)',
      [championship.id, req.body.visible === true ? 1 : 0, JSON.stringify(cars.map(car => car.id))],
    );
    res.json({ data: await readChampionships() });
  } catch (error) { next(error); }
};

// --- Archivos de cada auto ---
const carDirectory = id => path.join(uploadsRoot, 'taller', 'autos', String(id));
const uploadedPath = (id, filename) => (/^[\w-]+\.\w+$/.test(filename || '') ? path.join(carDirectory(id), filename) : null);
const removeFile = async (id, filename) => {
  const file = uploadedPath(id, filename);
  if (!file) return;
  await fs.unlink(file).catch(error => { if (error.code !== 'ENOENT') throw error; });
};

// Borra lo que quedó suelto en la carpeta del auto. Lo recién llegado se deja: puede ser de otra subida que todavía no se anotó.
const cleanDirectory = async id => {
  const [[files]] = await pool.query('SELECT * FROM taller_autos WHERE idauto = ?', [id]);
  const used = ['modelo', 'modelo_visible', ...TEXTURES].map(column => files?.[column]);
  const names = await fs.readdir(carDirectory(id)).catch(error => { if (error.code === 'ENOENT') return []; throw error; });
  await Promise.all(names.filter(name => !used.includes(name) && uploadedPath(id, name)).map(async name => {
    const file = uploadedPath(id, name);
    if (Date.now() - (await fs.stat(file)).mtimeMs > 10 * 60 * 1000) await removeFile(id, name);
  }));
};

const findCar = async id => {
  await ensureSchema();
  const [[car]] = await pool.query('SELECT id FROM autos WHERE id = ?', [Number(id)]);
  if (!car) throw Object.assign(new Error('Auto no encontrado'), { statusCode: 404 });
  return car.id;
};
// column sale siempre de una lista fija, nunca de lo que manda el navegador.
const storeFile = async (id, column, value) => {
  const [[previous]] = await pool.query('SELECT * FROM taller_autos WHERE idauto = ?', [id]);
  await pool.query(`INSERT INTO taller_autos (idauto, ${column}) VALUES (?, ?) ON DUPLICATE KEY UPDATE ${column} = VALUES(${column})`, [id, value]);
  await removeFile(id, previous?.[column]);
};

const initModel = async (req, res, next) => {
  try {
    const id = await findCar(req.params.id);
    const size = Number(req.body.tamano);
    const totalChunks = Number(req.body.total_chunks);
    const chunkSize = Number(req.body.chunk_size);
    if (size > MAX_MODEL_SIZE) return res.status(413).json({ error: 'El modelo preparado no puede superar 80 MB' });
    if (!Number.isSafeInteger(size) || size < 1 || !Number.isInteger(chunkSize) || chunkSize < 1024 || chunkSize > 8 * 1024 * 1024 || Math.ceil(size / chunkSize) !== totalChunks) {
      return res.status(400).json({ error: 'Los datos del modelo no son válidos' });
    }
    await chunkedUpload.cleanupStaleChunkUploads();
    const uploadId = crypto.randomBytes(20).toString('hex');
    await fs.writeFile(chunkedUpload.chunkPartPath(uploadId), Buffer.alloc(0), { flag: 'wx' });
    await fs.writeFile(chunkedUpload.chunkMetadataPath(uploadId), JSON.stringify({
      uploadId, workshopCarId: id, originalName: 'modelo.glb', expectedSize: size, totalChunks, chunkSize, nextChunk: 0, receivedBytes: 0,
    }), { flag: 'wx' });
    res.status(201).json({ data: { uploadId } });
  } catch (error) { next(error); }
};

const completeModel = async (req, res, next) => {
  try {
    const id = await findCar(req.params.id);
    const metadata = await chunkedUpload.readChunkMetadata(req.params.uploadId);
    if (metadata.workshopCarId !== id) return res.status(400).json({ error: 'La subida no corresponde a este auto' });
    const partPath = chunkedUpload.chunkPartPath(metadata.uploadId);
    if (metadata.nextChunk !== metadata.totalChunks || (await fs.stat(partPath)).size !== metadata.expectedSize) {
      return res.status(409).json({ error: 'El modelo todavía no terminó de subirse' });
    }
    // Suele llegar comprimido con gzip: así se guarda y se entrega, y lo abre el navegador.
    const now = Date.now();
    const filename = `modelo-${now}.glb`;
    const uploaded = await fs.readFile(partPath);
    let rims;
    try { rims = await readRims(uploaded); } catch (error) { console.error('Taller 3D, modelo ilegible:', error.message); return res.status(400).json({ error: 'El archivo no es un modelo válido' }); }
    const visible = rims.names.length ? `visible-${now}.glb` : null;
    await fs.mkdir(carDirectory(id), { recursive: true });
    if (visible) await fs.writeFile(path.join(carDirectory(id), visible), await keepRims(uploaded, rims.chosen));
    await chunkedUpload.moveUploadedFile(partPath, path.join(carDirectory(id), filename));
    await fs.unlink(chunkedUpload.chunkMetadataPath(metadata.uploadId)).catch(() => {});
    await storeFile(id, 'modelo', filename);
    await storeFile(id, 'modelo_visible', visible);
    await pool.query('UPDATE taller_autos SET llantas_juegos = ?, llantas_elegidas = ? WHERE idauto = ?', [visible ? JSON.stringify(rims.names) : null, rims.chosen, id]);
    // Reemplazar el auto: empieza de cero, sin las texturas ni la elección del anterior. Sigue marcado en sus campeonatos.
    if (req.body?.reemplazar === true) {
      for (const texture of TEXTURES) await storeFile(id, texture, null);
      await pool.query('UPDATE taller_autos SET abre_adelante = 1 WHERE idauto = ?', [id]);
    }
    await cleanDirectory(id).catch(error => console.error('Taller 3D, no se pudo limpiar la carpeta del auto:', error.message));
    res.status(201).json({ data: await readChampionships() });
  } catch (error) { next(error); }
};

// Todo lo subido, también de campeonatos terminados y lo que haya quedado en el disco sin usarse.
const listModels = async (req, res, next) => {
  try {
    await ensureSchema();
    const folders = await fs.readdir(path.join(uploadsRoot, 'taller', 'autos')).catch(error => { if (error.code === 'ENOENT') return []; throw error; });
    const [[rows], [shownIn]] = await Promise.all([
      pool.query('SELECT * FROM taller_autos'),
      pool.query(`SELECT t.autos, t.visible, c.temporada, cat.categoria FROM taller_campeonatos t
        JOIN campeonatos c ON c.id = t.idcampeonato JOIN categorias cat ON cat.id = c.idcategoria ORDER BY cat.categoria, c.temporada`),
    ]);
    const filesOf = new Map(rows.map(row => [Number(row.idauto), row]));
    const ids = [...new Set([...filesOf.keys(), ...folders.filter(name => /^[1-9]\d{0,8}$/.test(name)).map(Number)])];
    if (!ids.length) return res.json({ data: [] });
    const [cars] = await pool.query('SELECT a.id, a.modelo, am.marca, am.logo FROM autos a JOIN autos_marcas am ON am.id = a.marca WHERE a.id IN (?)', [ids]);
    const carOf = new Map(cars.map(car => [Number(car.id), car]));
    const list = await Promise.all(ids.map(async id => {
      const files = filesOf.get(id);
      const names = await fs.readdir(carDirectory(id)).catch(error => { if (error.code === 'ENOENT') return []; throw error; });
      const sizes = await Promise.all(names.map(name => fs.stat(path.join(carDirectory(id), name)).then(stat => stat.size, () => 0)));
      const car = carOf.get(id);
      return {
        id,
        nombre: car ? `${car.marca} ${car.modelo}` : `Auto ${id} (ya no está en la lista de autos)`,
        logo: car?.logo || null,
        archivo: Boolean(files?.modelo),
        falta: Boolean(files?.modelo) && !names.includes(files.modelo), // anotado, pero el archivo no está en el servidor
        texturas: TEXTURES.filter(name => files?.[name]),
        tamano: sizes.reduce((total, size) => total + size, 0),
        subido: Number(files?.modelo?.match(/^modelo-(\d+)/)?.[1]) || null,
        campeonatos: shownIn.filter(row => files?.modelo && parseIds(row.autos).includes(id)).map(row => ({ nombre: `${row.categoria} T${row.temporada}`, visible: Boolean(Number(row.visible)) })),
      };
    }));
    res.json({ data: list.filter(item => item.archivo || item.texturas.length || item.tamano).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')) });
  } catch (error) { next(error); }
};

// Elimina todo lo subido de un auto. El orden permite repetirlo si algo falla a mitad de camino.
const removeModel = async (req, res, next) => {
  try {
    await ensureSchema();
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Auto no válido' });
    // Sin modelo, el auto deja de mostrarse.
    const [rows] = await pool.query('SELECT idcampeonato, autos FROM taller_campeonatos');
    for (const row of rows) {
      const cars = parseIds(row.autos);
      if (cars.includes(id)) await pool.query('UPDATE taller_campeonatos SET autos = ? WHERE idcampeonato = ?', [JSON.stringify(cars.filter(car => car !== id)), row.idcampeonato]);
    }
    await fs.rm(carDirectory(id), { recursive: true, force: true });
    await pool.query('DELETE FROM taller_autos WHERE idauto = ?', [id]);
    res.json({ data: await readChampionships() });
  } catch (error) { next(error); }
};

const setFrontOpening = async (req, res, next) => {
  try {
    if (typeof req.body.abre !== 'boolean') return res.status(400).json({ error: 'Indicá si se abre o no' });
    const id = await findCar(req.params.id);
    await pool.query('INSERT INTO taller_autos (idauto, abre_adelante) VALUES (?, ?) ON DUPLICATE KEY UPDATE abre_adelante = VALUES(abre_adelante)', [id, req.body.abre ? 1 : 0]);
    res.json({ data: await readChampionships() });
  } catch (error) { next(error); }
};

// Cambia las llantas que se ven, con los juegos que ya trae el modelo subido.
const setRims = async (req, res, next) => {
  try {
    const id = await findCar(req.params.id);
    const [[files]] = await pool.query('SELECT * FROM taller_autos WHERE idauto = ?', [id]);
    const chosen = req.body.llantas;
    if (typeof chosen !== 'string' || !parseRims(files?.llantas_juegos).includes(chosen)) return res.status(400).json({ error: 'El modelo no trae esas llantas' });
    const model = await fs.readFile(uploadedPath(id, files.modelo)).catch(error => { if (error.code === 'ENOENT') return null; throw error; });
    if (!model) return res.status(404).json({ error: 'El modelo no está en el servidor. Subilo de nuevo.' });
    const filename = `visible-${Date.now()}.glb`;
    await fs.writeFile(path.join(carDirectory(id), filename), await keepRims(model, chosen));
    await storeFile(id, 'modelo_visible', filename);
    await pool.query('UPDATE taller_autos SET llantas_elegidas = ? WHERE idauto = ?', [chosen, id]);
    res.json({ data: await readChampionships() });
  } catch (error) { next(error); }
};

const setTexture = async (req, res, next) => {
  try {
    if (!TEXTURES.includes(req.params.tipo)) return res.status(400).json({ error: 'Textura desconocida' });
    if (!req.file) return res.status(400).json({ error: 'Elegí una imagen' });
    const id = await findCar(req.params.id);
    const filename = `${req.params.tipo}-${Date.now()}${path.extname(req.file.originalname).toLowerCase()}`;
    await fs.mkdir(carDirectory(id), { recursive: true });
    await fs.writeFile(path.join(carDirectory(id), filename), req.file.buffer);
    await storeFile(id, req.params.tipo, filename);
    res.json({ data: await readChampionships() });
  } catch (error) { next(error); }
};

const removeTexture = async (req, res, next) => {
  try {
    if (!TEXTURES.includes(req.params.tipo)) return res.status(400).json({ error: 'Textura desconocida' });
    await storeFile(await findCar(req.params.id), req.params.tipo, null);
    res.json({ data: await readChampionships() });
  } catch (error) { next(error); }
};

// --- Sonido del motor: un MP3 por campeonato ---
const soundsDir = path.join(uploadsRoot, 'taller', 'sonidos');
const soundPath = filename => (/^[\w-]+\.mp3$/.test(filename || '') ? path.join(soundsDir, filename) : null);
const storeSound = async (id, filename, name) => {
  const [[previous]] = await pool.query('SELECT sonido FROM taller_campeonatos WHERE idcampeonato = ?', [id]);
  await pool.query('INSERT INTO taller_campeonatos (idcampeonato, sonido, sonido_nombre) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE sonido = VALUES(sonido), sonido_nombre = VALUES(sonido_nombre)', [id, filename, name]);
  const old = soundPath(previous?.sonido);
  if (old) await fs.unlink(old).catch(error => { if (error.code !== 'ENOENT') throw error; });
};
const setSound = async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Elegí un archivo MP3' });
    // Un MP3 empieza con "ID3" o con el comienzo de un cuadro de audio.
    const { buffer } = req.file;
    if (buffer.toString('latin1', 0, 3) !== 'ID3' && !(buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0)) return res.status(400).json({ error: 'El archivo no es un MP3 válido' });
    const championship = (await readChampionships()).find(item => item.id === Number(req.params.id));
    if (!championship) return res.status(404).json({ error: 'El campeonato terminó o todavía no tiene formulario' });
    const filename = `motor-${championship.id}-${Date.now()}.mp3`;
    await fs.mkdir(soundsDir, { recursive: true });
    await fs.writeFile(path.join(soundsDir, filename), buffer);
    await storeSound(championship.id, filename, Buffer.from(req.file.originalname, 'latin1').toString('utf8').slice(0, 250));
    res.json({ data: await readChampionships() });
  } catch (error) { next(error); }
};
const removeSound = async (req, res, next) => {
  try {
    await ensureSchema();
    await storeSound(Number(req.params.id), null, null);
    res.json({ data: await readChampionships() });
  } catch (error) { next(error); }
};

// --- Entrega cifrada ---
const SHARED = {
  arranque: 'arranque.mp3', taller: 'taller.glb', alineacion: 'alineacion.glb', reflejos: 'reflejos.hdr', piso_color: 'piso_color.webp',
  piso_aspereza: 'piso_aspereza.webp', piso_luz: 'piso_luz.webp', local_luz: 'local_luz.webp', afuera: 'afuera.webp',
};
const sessionLimit = vault.createLimit(40);
const fileLimit = vault.createLimit(250);

// Solo desde las páginas de la web: ni pegando la dirección ni desde otro sitio.
const fromSite = req => {
  const site = req.get('sec-fetch-site');
  return site ? site === 'same-origin' : Boolean(req.get('origin') || req.get('referer'));
};
const isAdmin = req => isValidSession((req.get('authorization') || '').replace(/^Bearer /, ''));

const openSession = (req, res, next) => {
  try {
    if (!fromSite(req)) return res.status(403).json({ error: 'No disponible' });
    if (!sessionLimit(req.ip)) return res.status(429).json({ error: 'Demasiados pedidos. Probá de nuevo en unos minutos.' });
    res.set('Cache-Control', 'no-store').json({ data: vault.openSession(req.body.clave, { ip: req.ip, admin: isAdmin(req) }) });
  } catch (error) { next(error); }
};

// Dónde está un archivo: 'taller' o 'auto/<id>/<modelo o textura>'. Los nombres salen siempre de listas fijas.
const findFile = async (name, admin) => {
  if (Object.hasOwn(SHARED, name)) return path.join(includedDir, SHARED[name]);
  const [, championshipId] = String(name).match(/^sonido\/(\d{1,9})$/) || [];
  if (championshipId) {
    await ensureSchema();
    const [[row]] = await pool.query('SELECT sonido, visible FROM taller_campeonatos WHERE idcampeonato = ?', [Number(championshipId)]);
    return row && (admin || Number(row.visible)) ? soundPath(row.sonido) : null;
  }
  const [, idText, part] = String(name).match(/^auto\/(\d{1,9})\/(\w+)$/) || [];
  const id = Number(idText);
  if (!id) return null;
  if (!admin) {
    const shown = (await readChampionships()).some(item => item.visible && item.autos.some(car => car.id === id && car.visible));
    if (!shown) return null;
  }
  await ensureSchema();
  const [[files]] = await pool.query('SELECT * FROM taller_autos WHERE idauto = ?', [id]);
  if (part === 'modelo') return uploadedPath(id, files?.modelo_visible || files?.modelo);
  if (part === 'completo') return admin ? uploadedPath(id, files?.modelo) : null; // con todos los juegos de llantas
  return TEXTURES.includes(part) ? uploadedPath(id, files?.[part]) : null;
};

const sendFile = async (req, res, next) => {
  try {
    const session = fromSite(req) && vault.readSession(req.body.pase, req.ip);
    if (!session) return res.status(401).json({ error: 'No disponible' });
    if (!fileLimit(req.ip)) return res.status(429).json({ error: 'Demasiados pedidos. Probá de nuevo en unos minutos.' });
    if (!session.admin && !(await readSettings()).taller) return res.status(404).json({ error: 'No disponible' });
    const file = await findFile(String(req.body.archivo || ''), session.admin);
    const data = file && await fs.readFile(file).catch(error => { if (error.code === 'ENOENT') { console.error('Taller 3D, falta el archivo:', file); return null; } throw error; });
    if (!data) return res.status(404).json({ error: 'No disponible' });
    res.set({ 'Cache-Control': 'no-store, no-transform', 'Content-Type': 'application/octet-stream', 'X-Robots-Tag': 'noindex' });
    res.send(vault.encrypt(data, session.key));
  } catch (error) { next(error); }
};

module.exports = { setSound, removeSound, openSession, sendFile, getPublic, getAdmin, saveChampionship, initModel, completeModel, listModels, removeModel, setFrontOpening, setRims, setTexture, removeTexture };
