const pool = require('../config/db');

const trimValue = value => String(value || '').trim();

const getAll = async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT a.id, a.idcategoria, a.marca AS idmarca, am.marca, am.logo,
              a.modelo, cat.categoria, cat.logo AS categoria_logo
       FROM autos a
       JOIN autos_marcas am ON a.marca = am.id
       JOIN categorias cat ON a.idcategoria = cat.id
       ORDER BY cat.categoria ASC, am.marca ASC, a.modelo ASC`
    );
    res.json({ data: rows, total: rows.length });
  } catch (err) {
    next(err);
  }
};

const getById = async (req, res, next) => {
  try {
    const [[row]] = await pool.query(
      `SELECT a.id, a.idcategoria, a.marca AS idmarca, am.marca, am.logo,
              a.modelo, cat.categoria, cat.logo AS categoria_logo
       FROM autos a
       JOIN autos_marcas am ON a.marca = am.id
       JOIN categorias cat ON a.idcategoria = cat.id
       WHERE a.id = ?`,
      [req.params.id]
    );
    if (!row) return res.status(404).json({ error: 'Auto no encontrado' });

    res.json({ data: row });
  } catch (err) {
    next(err);
  }
};

const create = async (req, res, next) => {
  try {
    const idcategoria = req.body.idcategoria;
    const marca = Number(req.body.marca);
    const modelo = trimValue(req.body.modelo);

    if (!idcategoria || !marca || !modelo) {
      return res.status(400).json({ error: 'idcategoria, marca y modelo son requeridos' });
    }

    const [result] = await pool.query(
      'INSERT INTO autos (idcategoria, marca, modelo) VALUES (?, ?, ?)',
      [idcategoria, marca, modelo]
    );

    res.status(201).json({
      data: { id: result.insertId, idcategoria, idmarca: marca, modelo },
      message: 'Auto agregado',
    });
  } catch (err) {
    next(err);
  }
};

const update = async (req, res, next) => {
  try {
    const idcategoria = req.body.idcategoria;
    const marca = Number(req.body.marca);
    const modelo = trimValue(req.body.modelo);

    if (!idcategoria || !marca || !modelo) {
      return res.status(400).json({ error: 'idcategoria, marca y modelo son requeridos' });
    }

    const [result] = await pool.query(
      'UPDATE autos SET idcategoria=?, marca=?, modelo=? WHERE id=?',
      [idcategoria, marca, modelo, req.params.id]
    );

    if (!result.affectedRows) return res.status(404).json({ error: 'Auto no encontrado' });

    res.json({
      message: 'Auto actualizado',
      data: { id: req.params.id, idcategoria, idmarca: marca, modelo },
    });
  } catch (err) {
    next(err);
  }
};

const remove = async (req, res, next) => {
  try {
    const [result] = await pool.query('DELETE FROM autos WHERE id = ?', [req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ error: 'Auto no encontrado' });

    res.json({ message: 'Auto eliminado' });
  } catch (err) {
    next(err);
  }
};

module.exports = { getAll, getById, create, update, remove };
