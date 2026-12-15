// Archivos privados de cada campeonato (fotos, videos, documentos, lo que sea).
// Solo se ven desde Administración: se guardan fuera de la carpeta pública y se descargan con un enlace temporal.
const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const pool = require('../config/db');
const { chunkedUpload } = require('./replaysController');

const uploadsRoot = process.env.PRIVATE_UPLOADS_DIR
  ? path.resolve(process.env.PRIVATE_UPLOADS_DIR)
  : path.resolve(__dirname, '../../storage');
const filesRoot = path.join(uploadsRoot, 'campeonatos');
const championshipDir = championshipId => path.join(filesRoot, String(Number(championshipId)));

// Bloques de hasta 8 MB, para no chocar con el límite por pedido del hosting. El archivo completo no tiene tope.
const maxChunkSize = 8 * 1024 * 1024;
const downloadLinkMinutes = 30;
const downloadLinks = new Map();

let tableReady = null;
const ensureTable = () => {
  if (!tableReady) {
    tableReady = pool.query(`
      CREATE TABLE IF NOT EXISTS campeonato_archivos (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT,
        idcampeonato INT NOT NULL,
        archivo VARCHAR(255) NOT NULL,
        nombre_original VARCHAR(255) NOT NULL,
        tamano BIGINT UNSIGNED NOT NULL DEFAULT 0,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        INDEX idx_campeonato_archivos_campeonato (idcampeonato)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `).catch(error => { tableReady = null; throw error; });
  }
  return tableReady;
};

const httpError = (statusCode, message) => Object.assign(new Error(message), { statusCode });

const findChampionship = async id => {
  const championshipId = Number(id);
  if (!Number.isInteger(championshipId) || championshipId < 1) throw httpError(400, 'Campeonato inválido');
  const [[row]] = await pool.query('SELECT id FROM campeonatos WHERE id = ?', [championshipId]);
  if (!row) throw httpError(404, 'Campeonato no encontrado');
  return championshipId;
};

const cleanName = value => path.basename(String(value || '').replace(/\\/g, '/')).replace(/[\u0000-\u001f]/g, '').trim().slice(-255);

const list = async (req, res, next) => {
  try {
    await ensureTable();
    const championshipId = await findChampionship(req.params.id);
    const [rows] = await pool.query(
      'SELECT id, nombre_original, tamano, created_at FROM campeonato_archivos WHERE idcampeonato = ? ORDER BY created_at DESC, id DESC',
      [championshipId]
    );
    res.json({ data: rows, total: rows.length });
  } catch (error) { next(error); }
};

// Cantidad de archivos por campeonato, para mostrarla en la tabla del admin.
const counts = async (req, res, next) => {
  try {
    await ensureTable();
    const [rows] = await pool.query('SELECT idcampeonato, COUNT(*) AS total, COALESCE(SUM(tamano), 0) AS tamano FROM campeonato_archivos GROUP BY idcampeonato');
    res.json({ data: rows });
  } catch (error) { next(error); }
};

const initUpload = async (req, res, next) => {
  try {
    await ensureTable();
    const championshipId = await findChampionship(req.params.id);
    const originalName = cleanName(req.body.nombre_original);
    const expectedSize = Number(req.body.tamano);
    const totalChunks = Number(req.body.total_chunks);
    const chunkSize = Number(req.body.chunk_size);
    if (!originalName) return res.status(400).json({ error: 'El archivo no tiene nombre' });
    if (!Number.isSafeInteger(expectedSize) || expectedSize < 1
      || !Number.isInteger(chunkSize) || chunkSize < 1024 || chunkSize > maxChunkSize
      || Math.ceil(expectedSize / chunkSize) !== totalChunks) {
      return res.status(400).json({ error: 'Los datos del archivo no son válidos' });
    }
    await chunkedUpload.cleanupStaleChunkUploads();
    const uploadId = crypto.randomBytes(20).toString('hex');
    const extension = path.extname(originalName).toLowerCase().replace(/[^.a-z0-9]/g, '').slice(0, 16);
    const storedFilename = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${extension}`;
    await fs.writeFile(chunkedUpload.chunkPartPath(uploadId), Buffer.alloc(0), { flag: 'wx' });
    await fs.writeFile(chunkedUpload.chunkMetadataPath(uploadId), JSON.stringify({
      uploadId, championshipFilesId: championshipId, originalName, expectedSize,
      totalChunks, chunkSize, nextChunk: 0, receivedBytes: 0, storedFilename,
    }), { flag: 'wx' });
    res.status(201).json({ data: { uploadId } });
  } catch (error) { next(error); }
};

const completeUpload = async (req, res, next) => {
  try {
    await ensureTable();
    const metadata = await chunkedUpload.readChunkMetadata(req.params.uploadId);
    if (metadata.championshipFilesId !== Number(req.params.id)) {
      return res.status(400).json({ error: 'La subida no corresponde a este campeonato' });
    }
    const championshipId = await findChampionship(req.params.id);
    const partPath = chunkedUpload.chunkPartPath(metadata.uploadId);
    const stat = await fs.stat(partPath);
    if (metadata.nextChunk !== metadata.totalChunks || stat.size !== metadata.expectedSize) {
      return res.status(409).json({ error: 'El archivo todavía no terminó de subirse' });
    }
    const directory = championshipDir(championshipId);
    await fs.mkdir(directory, { recursive: true });
    await chunkedUpload.moveUploadedFile(partPath, path.join(directory, metadata.storedFilename));
    await fs.unlink(chunkedUpload.chunkMetadataPath(metadata.uploadId)).catch(() => {});
    const [result] = await pool.query(
      'INSERT INTO campeonato_archivos (idcampeonato, archivo, nombre_original, tamano) VALUES (?, ?, ?, ?)',
      [championshipId, metadata.storedFilename, metadata.originalName, metadata.expectedSize]
    );
    res.status(201).json({ data: { id: result.insertId }, message: 'Archivo cargado' });
  } catch (error) { next(error); }
};

const findFile = async (championshipId, fileId) => {
  const [[row]] = await pool.query(
    'SELECT id, idcampeonato, archivo, nombre_original, tamano FROM campeonato_archivos WHERE id = ? AND idcampeonato = ?',
    [Number(fileId), Number(championshipId)]
  );
  if (!row) throw httpError(404, 'Archivo no encontrado');
  return row;
};

const remove = async (req, res, next) => {
  try {
    await ensureTable();
    const file = await findFile(req.params.id, req.params.fileId);
    await fs.unlink(path.join(championshipDir(file.idcampeonato), path.basename(file.archivo))).catch(error => {
      if (error.code !== 'ENOENT') throw error;
    });
    await pool.query('DELETE FROM campeonato_archivos WHERE id = ?', [file.id]);
    res.json({ message: 'Archivo eliminado' });
  } catch (error) { next(error); }
};

// El navegador no puede mandar la sesión de admin en un enlace común, así que se entrega un enlace temporal.
const createLink = async (req, res, next) => {
  try {
    await ensureTable();
    const file = await findFile(req.params.id, req.params.fileId);
    const now = Date.now();
    downloadLinks.forEach((link, key) => { if (link.expires < now) downloadLinks.delete(key); });
    const token = crypto.randomBytes(24).toString('hex');
    downloadLinks.set(token, { fileId: file.id, championshipId: file.idcampeonato, expires: now + downloadLinkMinutes * 60 * 1000 });
    res.json({ data: { url: `/api/championship-files/download/${token}` } });
  } catch (error) { next(error); }
};

const download = async (req, res, next) => {
  try {
    const link = downloadLinks.get(String(req.params.token || ''));
    if (!link || link.expires < Date.now()) return res.status(404).send('El enlace venció. Volvé a pedirlo desde Administración.');
    const file = await findFile(link.championshipId, link.fileId);
    const filePath = path.join(championshipDir(file.idcampeonato), path.basename(file.archivo));
    res.set('X-Robots-Tag', 'noindex, nofollow');
    res.set('Cache-Control', 'private, no-store');
    if (req.query.ver === '1') {
      res.attachment(file.nombre_original);
      res.set('Content-Disposition', res.get('Content-Disposition').replace(/^attachment/, 'inline'));
      return res.sendFile(filePath, { dotfiles: 'deny' }, error => { if (error && !res.headersSent) next(error); });
    }
    return res.download(filePath, file.nombre_original, { dotfiles: 'deny' }, error => { if (error && !res.headersSent) next(error); });
  } catch (error) { next(error); }
};

module.exports = { list, counts, initUpload, completeUpload, remove, createLink, download };
