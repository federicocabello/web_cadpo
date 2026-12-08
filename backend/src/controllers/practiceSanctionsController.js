// Sanciones aplicadas en los entrenamientos de una fecha. Se cargan aparte de las tandas porque el piloto
// sancionado puede no tener resultado en la fecha; Resultados las muestra solo cuando hay alguna.
const pool = require('../config/db');

let schemaPromise;
const ensureTable = () => {
  if (!schemaPromise) {
    schemaPromise = pool.query(`
      CREATE TABLE IF NOT EXISTS sanciones_entrenamiento (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT,
        idcampeonato INT NOT NULL,
        ronda INT NOT NULL,
        idpiloto INT NOT NULL,
        sancion VARCHAR(500) NOT NULL,
        creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_sanciones_entrenamiento_fecha (idcampeonato, ronda)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `).catch(error => { schemaPromise = null; throw error; });
  }
  return schemaPromise;
};

const badRequest = (res, error) => res.status(400).json({ error });

const readBody = body => ({
  idcampeonato: Number(body.idcampeonato),
  ronda: Number(body.ronda),
  idpiloto: Number(body.idpiloto),
  sancion: String(body.sancion || '').trim(),
});

const validate = data => {
  if (!Number.isInteger(data.idcampeonato) || data.idcampeonato < 1 || !Number.isInteger(data.ronda) || data.ronda < 1) return 'Elegí el campeonato y la fecha';
  if (!Number.isInteger(data.idpiloto) || data.idpiloto < 1) return 'Elegí el piloto sancionado';
  if (!data.sancion) return 'Escribí la sanción';
  if (data.sancion.length > 500) return 'La sanción puede tener hasta 500 caracteres';
  return '';
};

const getAll = async (req, res, next) => {
  try {
    await ensureTable();
    const conditions = [];
    const values = [];
    if (req.query.idcampeonato) { conditions.push('s.idcampeonato = ?'); values.push(Number(req.query.idcampeonato)); }
    if (req.query.ronda) { conditions.push('s.ronda = ?'); values.push(Number(req.query.ronda)); }
    const [rows] = await pool.query(
      `SELECT s.id, s.idcampeonato, s.ronda, s.idpiloto, s.sancion, p.nombre AS piloto
       FROM sanciones_entrenamiento s
       LEFT JOIN pilotos p ON p.id = s.idpiloto
       ${conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''}
       ORDER BY s.ronda ASC, p.nombre ASC, s.id ASC`,
      values,
    );
    res.json({ data: rows });
  } catch (error) { next(error); }
};

const create = async (req, res, next) => {
  try {
    await ensureTable();
    const data = readBody(req.body);
    const error = validate(data);
    if (error) return badRequest(res, error);
    const [result] = await pool.query(
      'INSERT INTO sanciones_entrenamiento (idcampeonato, ronda, idpiloto, sancion) VALUES (?, ?, ?, ?)',
      [data.idcampeonato, data.ronda, data.idpiloto, data.sancion],
    );
    res.status(201).json({ data: { id: result.insertId, ...data }, message: 'Sanción de entrenamiento guardada' });
  } catch (error) { next(error); }
};

const update = async (req, res, next) => {
  try {
    await ensureTable();
    const data = readBody(req.body);
    const error = validate(data);
    if (error) return badRequest(res, error);
    const [result] = await pool.query(
      'UPDATE sanciones_entrenamiento SET idcampeonato = ?, ronda = ?, idpiloto = ?, sancion = ? WHERE id = ?',
      [data.idcampeonato, data.ronda, data.idpiloto, data.sancion, Number(req.params.id)],
    );
    if (!result.affectedRows) return res.status(404).json({ error: 'Sanción no encontrada' });
    res.json({ data: { id: Number(req.params.id), ...data }, message: 'Sanción de entrenamiento actualizada' });
  } catch (error) { next(error); }
};

const remove = async (req, res, next) => {
  try {
    await ensureTable();
    const [result] = await pool.query('DELETE FROM sanciones_entrenamiento WHERE id = ?', [Number(req.params.id)]);
    if (!result.affectedRows) return res.status(404).json({ error: 'Sanción no encontrada' });
    res.json({ message: 'Sanción de entrenamiento eliminada' });
  } catch (error) { next(error); }
};

module.exports = { getAll, create, update, remove };
