// Sanciones aplicadas en los entrenamientos de una fecha. Se cargan aparte de las tandas porque el piloto
// sancionado puede no tener resultado en la fecha; Resultados las muestra solo cuando hay alguna.
// Sus apercibimientos y kilos suman al campeonato como los de las tandas de esa fecha.
const pool = require('../config/db');

const ensureTable = require('../utils/ensurePracticeSanctions');

const badRequest = (res, error) => res.status(400).json({ error });

const readBody = body => ({
  idcampeonato: Number(body.idcampeonato),
  ronda: Number(body.ronda),
  idpiloto: Number(body.idpiloto),
  sancion: String(body.sancion || '').trim().toLocaleUpperCase('es-AR'),
  apercibimientos: Number(body.apercibimientos || 0),
  kilos: Number(String(body.kilos ?? 0).replace(',', '.')),
});

const validate = data => {
  if (!Number.isInteger(data.idcampeonato) || data.idcampeonato < 1 || !Number.isInteger(data.ronda) || data.ronda < 1) return 'Elegí el campeonato y la fecha';
  if (!Number.isInteger(data.idpiloto) || data.idpiloto < 1) return 'Elegí el piloto sancionado';
  if (!data.sancion) return 'Escribí la sanción';
  if (data.sancion.length > 500) return 'La sanción puede tener hasta 500 caracteres';
  if (!Number.isInteger(data.apercibimientos) || data.apercibimientos < 0 || data.apercibimientos > 100) return 'Los apercibimientos deben ser un número entero entre 0 y 100';
  if (!Number.isInteger(data.kilos) || data.kilos < 0 || data.kilos > 1000) return 'Los kilos de lastre deben ser un número entero entre 0 y 1000';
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
      `SELECT s.id, s.idcampeonato, s.ronda, s.idpiloto, s.sancion, s.apercibimientos, s.kilos, p.nombre AS piloto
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
      'INSERT INTO sanciones_entrenamiento (idcampeonato, ronda, idpiloto, sancion, apercibimientos, kilos) VALUES (?, ?, ?, ?, ?, ?)',
      [data.idcampeonato, data.ronda, data.idpiloto, data.sancion, data.apercibimientos, data.kilos],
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
      'UPDATE sanciones_entrenamiento SET idcampeonato = ?, ronda = ?, idpiloto = ?, sancion = ?, apercibimientos = ?, kilos = ? WHERE id = ?',
      [data.idcampeonato, data.ronda, data.idpiloto, data.sancion, data.apercibimientos, data.kilos, Number(req.params.id)],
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
