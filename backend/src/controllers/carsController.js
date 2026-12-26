const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const pool = require('../config/db');
const publicDir = require('../utils/publicDir');
const ensureCarPhotos = require('../utils/ensureCarPhotos');

const PHOTOS_PATH = '/media/autos/fotos';
const photosDirectory = path.join(publicDir, 'media', 'autos', 'fotos');

const removePhotoFile = async photo => {
  if (!photo) return;
  await fs.unlink(path.join(photosDirectory, path.basename(photo))).catch(error => {
    if (error.code !== 'ENOENT') console.error('No se pudo borrar la imagen del auto:', error.message);
  });
};

const trimValue = value => String(value || '').trim();

const getAll = async (req, res, next) => {
  try {
    await ensureCarPhotos();
    const [rows] = await pool.query(
      `SELECT a.id, a.idcategoria, a.marca AS idmarca, am.marca, am.logo,
              a.modelo, a.foto, cat.categoria, cat.logo AS categoria_logo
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
    await ensureCarPhotos();
    const [[row]] = await pool.query(
      `SELECT a.id, a.idcategoria, a.marca AS idmarca, am.marca, am.logo,
              a.modelo, a.foto, cat.categoria, cat.logo AS categoria_logo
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
    await ensureCarPhotos();
    const [[car]] = await pool.query('SELECT foto FROM autos WHERE id = ?', [req.params.id]);
    const [result] = await pool.query('DELETE FROM autos WHERE id = ?', [req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ error: 'Auto no encontrado' });
    await removePhotoFile(car?.foto);

    res.json({ message: 'Auto eliminado' });
  } catch (err) {
    next(err);
  }
};

const updatePhoto = async (req, res, next) => {
  let uploaded = '';
  try {
    if (!req.file) return res.status(400).json({ error: 'Seleccioná una imagen para el auto' });
    await ensureCarPhotos();
    const [[car]] = await pool.query('SELECT foto FROM autos WHERE id = ?', [req.params.id]);
    if (!car) return res.status(404).json({ error: 'Auto no encontrado' });
    await fs.mkdir(photosDirectory, { recursive: true });
    const filename = `${crypto.randomBytes(16).toString('hex')}${path.extname(req.file.originalname).toLowerCase()}`;
    uploaded = `${PHOTOS_PATH}/${filename}`;
    await fs.writeFile(path.join(photosDirectory, filename), req.file.buffer);
    await pool.query('UPDATE autos SET foto = ? WHERE id = ?', [uploaded, req.params.id]);
    await removePhotoFile(car.foto);
    res.json({ data: { id: Number(req.params.id), foto: uploaded }, message: 'Imagen del auto guardada' });
  } catch (err) {
    await removePhotoFile(uploaded);
    next(err);
  }
};

const removePhoto = async (req, res, next) => {
  try {
    await ensureCarPhotos();
    const [[car]] = await pool.query('SELECT foto FROM autos WHERE id = ?', [req.params.id]);
    if (!car) return res.status(404).json({ error: 'Auto no encontrado' });
    await pool.query('UPDATE autos SET foto = NULL WHERE id = ?', [req.params.id]);
    await removePhotoFile(car.foto);
    res.json({ data: { id: Number(req.params.id), foto: null }, message: 'Imagen del auto quitada' });
  } catch (err) {
    next(err);
  }
};

module.exports = { getAll, getById, create, update, remove, updatePhoto, removePhoto };
