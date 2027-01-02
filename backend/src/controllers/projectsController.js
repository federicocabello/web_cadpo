const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const pool = require('../config/db');
const publicDir = require('../utils/publicDir');

const projectsRoot = path.join(publicDir, 'media', 'proyectos');
let schemaPromise;

const ensureSchema = () => {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS proyectos (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          tipo VARCHAR(20) NOT NULL,
          titulo VARCHAR(180) NOT NULL,
          descripcion TEXT NULL,
          activo TINYINT(1) NOT NULL DEFAULT 1,
          creado TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          actualizado TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          KEY idx_proyectos_tipo_activo (tipo, activo)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS proyecto_fotos (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          idproyecto INT UNSIGNED NOT NULL,
          imagen VARCHAR(500) NOT NULL,
          orden INT NOT NULL DEFAULT 0,
          creado TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          KEY idx_proyecto_fotos_proyecto (idproyecto)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      // Novedades que se le van sumando a un proyecto. Sus fotos van en proyecto_fotos, con idactualizacion.
      await pool.query(`
        CREATE TABLE IF NOT EXISTS proyecto_actualizaciones (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          idproyecto INT UNSIGNED NOT NULL,
          descripcion TEXT NULL,
          fecha DATETIME NOT NULL,
          creado TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          KEY idx_proyecto_actualizaciones_proyecto (idproyecto)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      const [column] = await pool.query("SHOW COLUMNS FROM proyecto_fotos LIKE 'idactualizacion'");
      if (!column.length) await pool.query('ALTER TABLE proyecto_fotos ADD COLUMN idactualizacion INT UNSIGNED NULL AFTER idproyecto');
    })().catch(error => { schemaPromise = null; throw error; });
  }
  return schemaPromise;
};

const normalizeText = value => String(value || '').trim();
const normalizeType = value => ['categoria', 'circuito'].includes(String(value || '').toLowerCase())
  ? String(value).toLowerCase()
  : '';
const projectDirectory = id => path.join(projectsRoot, String(Number(id)));

const writeImage = async (id, file) => {
  const extension = path.extname(file.originalname).toLowerCase();
  const filename = `foto-${Date.now()}-${crypto.randomBytes(8).toString('hex')}${extension}`;
  await fs.mkdir(projectDirectory(id), { recursive: true });
  await fs.writeFile(path.join(projectDirectory(id), filename), file.buffer);
  return `/media/proyectos/${Number(id)}/${filename}`;
};

const removeImage = async value => {
  const match = String(value || '').match(/^\/media\/proyectos\/(\d+)\/([^/]+)$/);
  if (!match) return;
  await fs.unlink(path.join(projectDirectory(match[1]), path.basename(match[2]))).catch(error => {
    if (error.code !== 'ENOENT') throw error;
  });
};

const loadProjects = async includeInactive => {
  await ensureSchema();
  const [projects] = await pool.query(`
    SELECT id, tipo, titulo, descripcion, activo, creado, actualizado
    FROM proyectos ${includeInactive ? '' : 'WHERE activo = 1'}
  `);
  if (!projects.length) return [];
  const ids = projects.map(project => project.id);
  const [photos] = await pool.query('SELECT id, idproyecto, idactualizacion, imagen, orden, creado FROM proyecto_fotos WHERE idproyecto IN (?)', [ids]);
  const [updates] = await pool.query('SELECT id, idproyecto, descripcion, fecha FROM proyecto_actualizaciones WHERE idproyecto IN (?)', [ids]);
  const newestFirst = field => (a, b) => String(b[field]).localeCompare(String(a[field])) || b.id - a.id;
  updates.sort(newestFirst('fecha'));
  // Las fotos de una actualización valen por la fecha de esa actualización, no por el día en que se subieron,
  // y entre ellas van en el orden en que se eligieron.
  const dates = new Map(updates.map(item => [item.id, item.fecha]));
  const dated = photos.map(photo => ({ ...photo, fecha: dates.get(photo.idactualizacion) || photo.creado }))
    .sort((a, b) => (a.idactualizacion && a.idactualizacion === b.idactualizacion ? a.orden - b.orden : newestFirst('fecha')(a, b)));
  return projects.map(project => {
    const own = updates.filter(item => item.idproyecto === project.id);
    return {
      ...project,
      activo: Boolean(project.activo),
      // Lo último que pasó con el proyecto: ordena la lista y decide el aviso NUEVO del menú.
      novedad: own[0]?.fecha > project.creado ? own[0].fecha : project.creado,
      fotos: dated.filter(photo => photo.idproyecto === project.id),
      actualizaciones: own,
    };
  }).sort((a, b) => a.tipo.localeCompare(b.tipo) || newestFirst('novedad')(a, b));
};

const getPublic = async (req, res, next) => {
  try { const data = await loadProjects(false); res.json({ data, total: data.length }); } catch (error) { next(error); }
};

const getAdmin = async (req, res, next) => {
  try { const data = await loadProjects(true); res.json({ data, total: data.length }); } catch (error) { next(error); }
};

const savePhotos = async (id, files, updateId = null) => {
  const [[last]] = await pool.query('SELECT COALESCE(MAX(orden), -1) AS orden FROM proyecto_fotos WHERE idproyecto = ?', [id]);
  for (let index = 0; index < files.length; index += 1) {
    const image = await writeImage(id, files[index]);
    await pool.query('INSERT INTO proyecto_fotos (idproyecto, idactualizacion, imagen, orden) VALUES (?, ?, ?, ?)', [id, updateId, image, Number(last.orden) + index + 1]);
  }
};

const create = async (req, res, next) => {
  try {
    await ensureSchema();
    const tipo = normalizeType(req.body.tipo);
    const titulo = normalizeText(req.body.titulo).toLocaleUpperCase('es-AR');
    if (!tipo || !titulo) return res.status(400).json({ error: 'Seleccioná el tipo e ingresá el título del proyecto' });
    const descripcion = normalizeText(req.body.descripcion);
    const activo = req.body.activo === 'false' || req.body.activo === '0' ? 0 : 1;
    const [result] = await pool.query('INSERT INTO proyectos (tipo, titulo, descripcion, activo) VALUES (?, ?, ?, ?)', [tipo, titulo, descripcion, activo]);
    await savePhotos(result.insertId, req.files || []);
    const data = (await loadProjects(true)).find(project => Number(project.id) === Number(result.insertId));
    res.status(201).json({ data, message: 'Proyecto creado correctamente' });
  } catch (error) { next(error); }
};

const update = async (req, res, next) => {
  try {
    await ensureSchema();
    const [[current]] = await pool.query('SELECT id FROM proyectos WHERE id = ?', [req.params.id]);
    if (!current) return res.status(404).json({ error: 'Proyecto no encontrado' });
    const tipo = normalizeType(req.body.tipo);
    const titulo = normalizeText(req.body.titulo).toLocaleUpperCase('es-AR');
    if (!tipo || !titulo) return res.status(400).json({ error: 'Seleccioná el tipo e ingresá el título del proyecto' });
    const descripcion = normalizeText(req.body.descripcion);
    const activo = req.body.activo === 'true' || req.body.activo === '1' ? 1 : 0;
    await pool.query('UPDATE proyectos SET tipo = ?, titulo = ?, descripcion = ?, activo = ? WHERE id = ?', [tipo, titulo, descripcion, activo, req.params.id]);
    await savePhotos(req.params.id, req.files || []);
    const data = (await loadProjects(true)).find(project => Number(project.id) === Number(req.params.id));
    res.json({ data, message: 'Proyecto actualizado correctamente' });
  } catch (error) { next(error); }
};

const loadProject = async id => (await loadProjects(true)).find(project => Number(project.id) === Number(id));

// El mes se elige en Administración ("2027-01"). El mes actual cuenta desde este momento, para que avise NUEVO;
// uno anterior queda el día 1. Si al editar no se cambia el mes, se conserva la fecha.
const resolveUpdateDate = async (month, current) => {
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)) return { error: 'Elegí el mes y el año de la actualización' };
  if (current?.startsWith(month)) return { date: current };
  const [[{ ahora }]] = await pool.query('SELECT NOW() AS ahora');
  const currentMonth = String(ahora).slice(0, 7);
  if (month > currentMonth) return { error: 'El mes de la actualización todavía no llegó' };
  return { date: month === currentMonth ? ahora : `${month}-01 00:00:00` };
};

const removeUpdateRows = async updateId => {
  const [photos] = await pool.query('SELECT imagen FROM proyecto_fotos WHERE idactualizacion = ?', [updateId]);
  await pool.query('DELETE FROM proyecto_fotos WHERE idactualizacion = ?', [updateId]);
  await pool.query('DELETE FROM proyecto_actualizaciones WHERE id = ?', [updateId]);
  for (const photo of photos) await removeImage(photo.imagen);
};

const createUpdate = async (req, res, next) => {
  try {
    await ensureSchema();
    const [[project]] = await pool.query('SELECT id FROM proyectos WHERE id = ?', [req.params.id]);
    if (!project) return res.status(404).json({ error: 'Proyecto no encontrado' });
    const descripcion = normalizeText(req.body.descripcion);
    const files = req.files || [];
    if (!descripcion && !files.length) return res.status(400).json({ error: 'Escribí una descripción o sumá al menos una foto' });
    const { date, error } = await resolveUpdateDate(normalizeText(req.body.mes));
    if (error) return res.status(400).json({ error });
    const [result] = await pool.query('INSERT INTO proyecto_actualizaciones (idproyecto, descripcion, fecha) VALUES (?, ?, ?)', [project.id, descripcion, date]);
    try {
      await savePhotos(project.id, files, result.insertId);
    } catch (photoError) {
      // Sin esto quedaría publicada a medias y, al reintentar, repetida.
      await removeUpdateRows(result.insertId).catch(() => {});
      throw photoError;
    }
    res.status(201).json({ data: await loadProject(project.id), message: 'Actualización agregada correctamente' });
  } catch (error) { next(error); }
};

const editUpdate = async (req, res, next) => {
  try {
    await ensureSchema();
    const [[current]] = await pool.query('SELECT id, idproyecto, fecha FROM proyecto_actualizaciones WHERE id = ? AND idproyecto = ?', [req.params.updateId, req.params.id]);
    if (!current) return res.status(404).json({ error: 'Actualización no encontrada' });
    const descripcion = normalizeText(req.body.descripcion);
    const files = req.files || [];
    const [[photos]] = await pool.query('SELECT COUNT(*) AS total FROM proyecto_fotos WHERE idactualizacion = ?', [current.id]);
    if (!descripcion && !files.length && !Number(photos.total)) return res.status(400).json({ error: 'Escribí una descripción o sumá al menos una foto' });
    const { date, error } = await resolveUpdateDate(normalizeText(req.body.mes), current.fecha);
    if (error) return res.status(400).json({ error });
    await pool.query('UPDATE proyecto_actualizaciones SET descripcion = ?, fecha = ? WHERE id = ?', [descripcion, date, current.id]);
    await savePhotos(current.idproyecto, files, current.id);
    res.json({ data: await loadProject(current.idproyecto), message: 'Actualización guardada correctamente' });
  } catch (error) { next(error); }
};

const removeUpdate = async (req, res, next) => {
  try {
    await ensureSchema();
    const [[current]] = await pool.query('SELECT id, idproyecto FROM proyecto_actualizaciones WHERE id = ? AND idproyecto = ?', [req.params.updateId, req.params.id]);
    if (!current) return res.status(404).json({ error: 'Actualización no encontrada' });
    await removeUpdateRows(current.id);
    res.json({ data: await loadProject(current.idproyecto), message: 'Actualización eliminada correctamente' });
  } catch (error) { next(error); }
};

const removePhoto = async (req, res, next) => {
  try {
    await ensureSchema();
    const [[photo]] = await pool.query('SELECT imagen FROM proyecto_fotos WHERE id = ? AND idproyecto = ?', [req.params.photoId, req.params.id]);
    if (!photo) return res.status(404).json({ error: 'Foto no encontrada' });
    await pool.query('DELETE FROM proyecto_fotos WHERE id = ? AND idproyecto = ?', [req.params.photoId, req.params.id]);
    await removeImage(photo.imagen);
    res.json({ message: 'Foto eliminada correctamente' });
  } catch (error) { next(error); }
};

const remove = async (req, res, next) => {
  try {
    await ensureSchema();
    const [[project]] = await pool.query('SELECT id FROM proyectos WHERE id = ?', [req.params.id]);
    if (!project) return res.status(404).json({ error: 'Proyecto no encontrado' });
    await pool.query('DELETE FROM proyecto_fotos WHERE idproyecto = ?', [req.params.id]);
    await pool.query('DELETE FROM proyecto_actualizaciones WHERE idproyecto = ?', [req.params.id]);
    await pool.query('DELETE FROM proyectos WHERE id = ?', [req.params.id]);
    await fs.rm(projectDirectory(req.params.id), { recursive: true, force: true });
    res.json({ message: 'Proyecto eliminado correctamente' });
  } catch (error) { next(error); }
};

module.exports = { create, createUpdate, editUpdate, getAdmin, getPublic, loadProjects, remove, removePhoto, removeUpdate, update };
