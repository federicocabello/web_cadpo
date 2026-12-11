const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const pool = require('../config/db');
const {
  ensureRegistrationOptionsTables,
  listRegistrationOptionGroups,
  parseCarIds,
} = require('../utils/registrationOptions');
const { getRegistrationGallery, removePublicFile } = require('./registrationFormsController');

const httpError = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const cleanText = (value, max) => String(value || '').trim().replace(/\s+/g, ' ').slice(0, max);

const respondWithGroups = async (res, championshipId, message, status = 200) => {
  res.status(status).json({ data: await listRegistrationOptionGroups(championshipId), message });
};

const loadGroup = async (championshipId, groupId) => {
  const [[group]] = await pool.query(
    'SELECT id FROM inscripciones_opciones_grupos WHERE id = ? AND idcampeonato = ?',
    [groupId, championshipId],
  );
  if (!group) throw httpError('Grupo de opciones no encontrado', 404);
  return group;
};

// Los modelos de un grupo tienen que estar entre los autos de la categoría del campeonato.
const parseGroupInput = async (championshipId, body) => {
  const title = cleanText(body.titulo, 120);
  if (!title) throw httpError('Ingresá el título del grupo, por ejemplo "Trompa" o "Llantas"');
  const description = cleanText(body.descripcion, 600);
  const carIds = parseCarIds(body.autos);
  if (carIds.length) {
    const [valid] = await pool.query(
      `SELECT a.id FROM autos a JOIN campeonatos c ON c.idcategoria = a.idcategoria
       WHERE c.id = ? AND a.id IN (?)`,
      [championshipId, carIds],
    );
    if (valid.length !== carIds.length) throw httpError('Hay modelos que no pertenecen a la categoría del campeonato');
  }
  const enabled = ![false, 0, '0', 'false'].includes(body.habilitado);
  return { title, description, carIds, enabled };
};

const savePhoto = async (championshipId, file) => {
  const gallery = await getRegistrationGallery(championshipId);
  if (!gallery) throw httpError('Campeonato no encontrado', 404);
  const directory = path.join(gallery.directory, 'opciones');
  await fs.mkdir(directory, { recursive: true });
  const filename = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${path.extname(file.originalname).toLowerCase()}`;
  await fs.writeFile(path.join(directory, filename), file.buffer);
  return `${gallery.publicPath}/opciones/${filename}`;
};

const getOptions = async (req, res, next) => {
  try {
    res.json({ data: await listRegistrationOptionGroups(Number(req.params.id)) });
  } catch (error) { next(error); }
};

const createGroup = async (req, res, next) => {
  try {
    await ensureRegistrationOptionsTables();
    const championshipId = Number(req.params.id);
    const [[config]] = await pool.query('SELECT idcampeonato FROM inscripciones_config WHERE idcampeonato = ?', [championshipId]);
    if (!config) throw httpError('Primero guardá el formulario de inscripción', 404);
    const input = await parseGroupInput(championshipId, req.body);
    const [[{ nextOrder }]] = await pool.query(
      'SELECT COALESCE(MAX(orden), 0) + 1 AS nextOrder FROM inscripciones_opciones_grupos WHERE idcampeonato = ?',
      [championshipId],
    );
    await pool.query(
      `INSERT INTO inscripciones_opciones_grupos (idcampeonato, titulo, descripcion, autos, habilitado, orden)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [championshipId, input.title, input.description || null, JSON.stringify(input.carIds), input.enabled ? 1 : 0, nextOrder],
    );
    await respondWithGroups(res, championshipId, `Grupo "${input.title}" creado. Ahora cargale las opciones con foto.`, 201);
  } catch (error) { next(error); }
};

const updateGroup = async (req, res, next) => {
  try {
    await ensureRegistrationOptionsTables();
    const championshipId = Number(req.params.id);
    const groupId = Number(req.params.groupId);
    await loadGroup(championshipId, groupId);
    const input = await parseGroupInput(championshipId, req.body);
    await pool.query(
      `UPDATE inscripciones_opciones_grupos SET titulo = ?, descripcion = ?, autos = ?, habilitado = ?
       WHERE id = ? AND idcampeonato = ?`,
      [input.title, input.description || null, JSON.stringify(input.carIds), input.enabled ? 1 : 0, groupId, championshipId],
    );
    await respondWithGroups(res, championshipId, 'Grupo actualizado');
  } catch (error) { next(error); }
};

const moveGroup = async (req, res, next) => {
  try {
    await ensureRegistrationOptionsTables();
    const championshipId = Number(req.params.id);
    const groupId = Number(req.params.groupId);
    const direction = req.body.direccion === 'arriba' ? -1 : 1;
    const [groups] = await pool.query(
      'SELECT id FROM inscripciones_opciones_grupos WHERE idcampeonato = ? ORDER BY orden, id',
      [championshipId],
    );
    const index = groups.findIndex(group => Number(group.id) === groupId);
    if (index < 0) throw httpError('Grupo de opciones no encontrado', 404);
    const target = index + direction;
    if (target >= 0 && target < groups.length) {
      [groups[index], groups[target]] = [groups[target], groups[index]];
      await Promise.all(groups.map((group, order) => pool.query(
        'UPDATE inscripciones_opciones_grupos SET orden = ? WHERE id = ?', [order + 1, group.id],
      )));
    }
    await respondWithGroups(res, championshipId, 'Orden actualizado');
  } catch (error) { next(error); }
};

const removeGroup = async (req, res, next) => {
  try {
    await ensureRegistrationOptionsTables();
    const championshipId = Number(req.params.id);
    const groupId = Number(req.params.groupId);
    await loadGroup(championshipId, groupId);
    const [[chosen]] = await pool.query('SELECT idpiloto FROM inscripciones_opciones_elegidas WHERE idgrupo = ? LIMIT 1', [groupId]);
    if (chosen) throw httpError('No podés eliminar un grupo que ya eligieron pilotos inscriptos. Podés deshabilitarlo para que no aparezca en nuevas inscripciones.', 409);
    const [items] = await pool.query('SELECT foto FROM inscripciones_opciones_items WHERE idgrupo = ?', [groupId]);
    await pool.query('DELETE FROM inscripciones_opciones_items WHERE idgrupo = ?', [groupId]);
    await pool.query('DELETE FROM inscripciones_opciones_grupos WHERE id = ? AND idcampeonato = ?', [groupId, championshipId]);
    await Promise.all(items.map(item => removePublicFile(item.foto).catch(() => {})));
    await respondWithGroups(res, championshipId, 'Grupo eliminado');
  } catch (error) { next(error); }
};

const parseItemInput = body => {
  const title = cleanText(body.titulo, 120);
  if (!title) throw httpError('Ingresá el título de la opción');
  return { title, description: cleanText(body.descripcion, 600) };
};

const createItem = async (req, res, next) => {
  let uploadedPath = '';
  try {
    await ensureRegistrationOptionsTables();
    const championshipId = Number(req.params.id);
    const groupId = Number(req.params.groupId);
    await loadGroup(championshipId, groupId);
    const input = parseItemInput(req.body);
    if (!req.file) throw httpError('Seleccioná una foto para la opción');
    uploadedPath = await savePhoto(championshipId, req.file);
    const [[{ nextOrder }]] = await pool.query(
      'SELECT COALESCE(MAX(orden), 0) + 1 AS nextOrder FROM inscripciones_opciones_items WHERE idgrupo = ?',
      [groupId],
    );
    await pool.query(
      'INSERT INTO inscripciones_opciones_items (idgrupo, titulo, descripcion, foto, orden) VALUES (?, ?, ?, ?, ?)',
      [groupId, input.title, input.description || null, uploadedPath, nextOrder],
    );
    await respondWithGroups(res, championshipId, `Opción "${input.title}" agregada`, 201);
  } catch (error) {
    if (uploadedPath) await removePublicFile(uploadedPath).catch(() => {});
    next(error);
  }
};

const loadItem = async (championshipId, groupId, itemId) => {
  await loadGroup(championshipId, groupId);
  const [[item]] = await pool.query(
    'SELECT id, foto FROM inscripciones_opciones_items WHERE id = ? AND idgrupo = ?',
    [itemId, groupId],
  );
  if (!item) throw httpError('Opción no encontrada', 404);
  return item;
};

const updateItem = async (req, res, next) => {
  let uploadedPath = '';
  try {
    await ensureRegistrationOptionsTables();
    const championshipId = Number(req.params.id);
    const groupId = Number(req.params.groupId);
    const itemId = Number(req.params.itemId);
    const existing = await loadItem(championshipId, groupId, itemId);
    const input = parseItemInput(req.body);
    if (req.file) uploadedPath = await savePhoto(championshipId, req.file);
    await pool.query(
      'UPDATE inscripciones_opciones_items SET titulo = ?, descripcion = ?, foto = ? WHERE id = ? AND idgrupo = ?',
      [input.title, input.description || null, uploadedPath || existing.foto, itemId, groupId],
    );
    // La foto vieja se conserva si algún piloto ya la eligió: su detalle la sigue mostrando.
    if (uploadedPath) {
      const [[chosen]] = await pool.query('SELECT idpiloto FROM inscripciones_opciones_elegidas WHERE item_foto = ? LIMIT 1', [existing.foto]);
      if (!chosen) await removePublicFile(existing.foto).catch(() => {});
    }
    await respondWithGroups(res, championshipId, 'Opción actualizada');
  } catch (error) {
    if (uploadedPath) await removePublicFile(uploadedPath).catch(() => {});
    next(error);
  }
};

const removeItem = async (req, res, next) => {
  try {
    await ensureRegistrationOptionsTables();
    const championshipId = Number(req.params.id);
    const groupId = Number(req.params.groupId);
    const itemId = Number(req.params.itemId);
    const existing = await loadItem(championshipId, groupId, itemId);
    const [[chosen]] = await pool.query('SELECT idpiloto FROM inscripciones_opciones_elegidas WHERE iditem = ? LIMIT 1', [itemId]);
    if (chosen) throw httpError('No podés eliminar una opción que ya eligió un piloto inscripto', 409);
    await pool.query('DELETE FROM inscripciones_opciones_items WHERE id = ? AND idgrupo = ?', [itemId, groupId]);
    await removePublicFile(existing.foto).catch(() => {});
    await respondWithGroups(res, championshipId, 'Opción eliminada');
  } catch (error) { next(error); }
};

// Lo que eligió cada inscripto, para el listado de Inscriptos de Administración.
const getSelections = async (req, res, next) => {
  try {
    await ensureRegistrationOptionsTables();
    const championshipId = Number(req.params.id);
    const [rows] = await pool.query(
      `SELECT chosen.idpiloto, chosen.idgrupo, chosen.iditem, chosen.grupo_titulo, chosen.item_titulo,
              chosen.item_descripcion, chosen.item_foto
       FROM inscripciones_opciones_elegidas chosen
       LEFT JOIN inscripciones_opciones_grupos grp ON grp.id = chosen.idgrupo
       WHERE chosen.idcampeonato = ?
       ORDER BY chosen.idpiloto, COALESCE(grp.orden, 999999), chosen.idgrupo`,
      [championshipId],
    );
    res.json({ data: rows });
  } catch (error) { next(error); }
};

module.exports = {
  createGroup,
  createItem,
  getOptions,
  getSelections,
  moveGroup,
  removeGroup,
  removeItem,
  updateGroup,
  updateItem,
};
