const pool = require('../config/db');

// Opciones elegibles del mod en cada formulario de inscripción (trompas, llantas, etc.).
// Un grupo puede aplicar a todos los modelos habilitados (autos vacío) o solo a algunos.
// Cada piloto debe elegir obligatoriamente una opción de cada grupo que aplique a su auto.

let schemaPromise = null;

const ensureRegistrationOptionsTables = () => {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS inscripciones_opciones_grupos (
          id INT NOT NULL AUTO_INCREMENT,
          idcampeonato INT NOT NULL,
          titulo VARCHAR(120) NOT NULL,
          descripcion VARCHAR(600) NULL,
          autos TEXT NULL,
          habilitado TINYINT(1) NOT NULL DEFAULT 1,
          orden INT NOT NULL DEFAULT 0,
          creado TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          KEY idx_opciones_grupos_campeonato (idcampeonato)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS inscripciones_opciones_items (
          id INT NOT NULL AUTO_INCREMENT,
          idgrupo INT NOT NULL,
          titulo VARCHAR(120) NOT NULL,
          descripcion VARCHAR(600) NULL,
          foto VARCHAR(500) NOT NULL,
          orden INT NOT NULL DEFAULT 0,
          creado TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          KEY idx_opciones_items_grupo (idgrupo)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      // Guarda una copia del título y la foto elegidos para que el detalle del
      // inscripto no cambie si después se modifica el catálogo.
      await pool.query(`
        CREATE TABLE IF NOT EXISTS inscripciones_opciones_elegidas (
          idcampeonato INT NOT NULL,
          idpiloto INT NOT NULL,
          idgrupo INT NOT NULL,
          iditem INT NOT NULL,
          grupo_titulo VARCHAR(120) NOT NULL,
          item_titulo VARCHAR(120) NOT NULL,
          item_descripcion VARCHAR(600) NULL,
          item_foto VARCHAR(500) NULL,
          creado TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (idcampeonato, idpiloto, idgrupo),
          KEY idx_opciones_elegidas_item (iditem)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
    })().catch(error => {
      schemaPromise = null;
      throw error;
    });
  }
  return schemaPromise;
};

const parseCarIds = value => {
  let values = value;
  if (typeof values === 'string') {
    try { values = JSON.parse(values); } catch { values = values.split(','); }
  }
  return [...new Set((Array.isArray(values) ? values : []).map(Number).filter(id => Number.isInteger(id) && id > 0))];
};

// Devuelve los grupos con sus opciones. publicOnly deja solo los habilitados con al menos una opción.
const listRegistrationOptionGroups = async (championshipId, { publicOnly = false } = {}) => {
  await ensureRegistrationOptionsTables();
  const [groups] = await pool.query(
    `SELECT id, idcampeonato, titulo, descripcion, autos, habilitado, orden
     FROM inscripciones_opciones_grupos
     WHERE idcampeonato = ?
     ORDER BY orden, id`,
    [championshipId],
  );
  if (!groups.length) return [];
  const [items] = await pool.query(
    `SELECT item.id, item.idgrupo, item.titulo, item.descripcion, item.foto, item.orden,
            (SELECT COUNT(*) FROM inscripciones_opciones_elegidas chosen WHERE chosen.iditem = item.id) AS elegidas
     FROM inscripciones_opciones_items item
     WHERE item.idgrupo IN (?)
     ORDER BY item.orden, item.id`,
    [groups.map(group => group.id)],
  );
  const result = groups.map(group => ({
    id: Number(group.id),
    titulo: group.titulo,
    descripcion: group.descripcion || '',
    autos: parseCarIds(group.autos),
    habilitado: Number(group.habilitado) !== 0,
    orden: Number(group.orden),
    opciones: items
      .filter(item => Number(item.idgrupo) === Number(group.id))
      .map(item => ({
        id: Number(item.id),
        titulo: item.titulo,
        descripcion: item.descripcion || '',
        foto: item.foto,
        ...(publicOnly ? {} : { elegidas: Number(item.elegidas) }),
      })),
  }));
  return publicOnly ? result.filter(group => group.habilitado && group.opciones.length) : result;
};

const groupAppliesToCar = (group, carId) => !group.autos.length || group.autos.includes(Number(carId));

// Valida que se haya elegido una opción válida de cada grupo que aplica al auto.
const resolveRegistrationOptionChoices = (groups, carId, submitted) => {
  const choices = submitted && typeof submitted === 'object' && !Array.isArray(submitted) ? submitted : {};
  return groups.filter(group => groupAppliesToCar(group, carId)).map(group => {
    const itemId = Number(choices[group.id]);
    const item = group.opciones.find(option => option.id === itemId);
    if (!item) {
      throw Object.assign(new Error(`Elegí una opción de "${group.titulo}"`), { statusCode: 400 });
    }
    return { group, item };
  });
};

const saveRegistrationOptionChoices = async (connection, championshipId, driverId, resolved) => {
  await connection.query(
    'DELETE FROM inscripciones_opciones_elegidas WHERE idcampeonato = ? AND idpiloto = ?',
    [championshipId, driverId],
  );
  if (!resolved.length) return;
  await connection.query(
    `INSERT INTO inscripciones_opciones_elegidas
     (idcampeonato, idpiloto, idgrupo, iditem, grupo_titulo, item_titulo, item_descripcion, item_foto)
     VALUES ?`,
    [resolved.map(({ group, item }) => [
      championshipId, driverId, group.id, item.id, group.titulo, item.titulo, item.descripcion || null, item.foto || null,
    ])],
  );
};

// Cambios que hace Administración sobre lo que eligió un piloto. submitted: { idgrupo: iditem, o vacío para quitarla }.
// Los grupos que no vienen quedan como estaban, con el título y la foto que tenían al elegirse.
const updateRegistrationOptionChoices = async (connection, championshipId, driverId, { groups, carId, carChanged, submitted }) => {
  const remove = groupIds => connection.query(
    'DELETE FROM inscripciones_opciones_elegidas WHERE idcampeonato = ? AND idpiloto = ? AND idgrupo IN (?)',
    [championshipId, driverId, groupIds],
  );
  // Si cambió de auto, lo elegido para el modelo anterior ya no corresponde.
  const others = carChanged ? groups.filter(group => !groupAppliesToCar(group, carId)).map(group => group.id) : [];
  if (others.length) await remove(others);
  const choices = submitted && typeof submitted === 'object' && !Array.isArray(submitted) ? submitted : {};
  for (const [groupId, itemId] of Object.entries(choices)) {
    const group = groups.find(entry => entry.id === Number(groupId));
    if (!group) throw Object.assign(new Error('Una de las opciones ya no existe en este campeonato. Recargá la página.'), { statusCode: 409 });
    if (!groupAppliesToCar(group, carId)) continue;
    if (!itemId) { await remove([group.id]); continue; }
    const item = group.opciones.find(option => option.id === Number(itemId));
    if (!item) throw Object.assign(new Error(`La opción elegida de "${group.titulo}" ya no existe. Recargá la página.`), { statusCode: 409 });
    await connection.query(
      `REPLACE INTO inscripciones_opciones_elegidas
       (idcampeonato, idpiloto, idgrupo, iditem, grupo_titulo, item_titulo, item_descripcion, item_foto)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [championshipId, driverId, group.id, item.id, group.titulo, item.titulo, item.descripcion || null, item.foto || null],
    );
  }
};

const deleteRegistrationOptionChoices = async (connection, championshipId, driverId) => {
  await ensureRegistrationOptionsTables();
  await connection.query(
    'DELETE FROM inscripciones_opciones_elegidas WHERE idcampeonato = ? AND idpiloto = ?',
    [championshipId, driverId],
  );
};

module.exports = {
  deleteRegistrationOptionChoices,
  ensureRegistrationOptionsTables,
  groupAppliesToCar,
  listRegistrationOptionGroups,
  parseCarIds,
  resolveRegistrationOptionChoices,
  saveRegistrationOptionChoices,
  updateRegistrationOptionChoices,
};
