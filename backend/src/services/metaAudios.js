// Audios que llegan por mensaje directo a Instagram @cadpotorneos y a la página de Facebook (Messenger).
// Meta no deja leer los audios de Instagram desde el historial de conversaciones (vuelven "is_unsupported"),
// solo los manda por webhook en el momento. Acá se guardan para que la PC de CADPO los baje y los transcriba.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const pool = require('../config/db');

const audiosDir = path.join(
  process.env.PRIVATE_UPLOADS_DIR ? path.resolve(process.env.PRIVATE_UPLOADS_DIR) : path.join(__dirname, '../../storage'),
  'meta_audios',
);
const MAX_BYTES = 25 * 1024 * 1024;
const retentionDays = () => Math.max(1, Number(process.env.META_AUDIOS_RETENTION_DAYS) || 7);

let ensurePromise = null;
const ensureTable = () => {
  if (!ensurePromise) {
    ensurePromise = pool.query(`
      CREATE TABLE IF NOT EXISTS meta_audios (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        plataforma VARCHAR(20) NOT NULL,
        mid VARCHAR(255) NOT NULL,
        remitente_id VARCHAR(64) NOT NULL DEFAULT '',
        destinatario_id VARCHAR(64) NOT NULL DEFAULT '',
        enviado_at DATETIME NULL,
        adjunto TINYINT UNSIGNED NOT NULL DEFAULT 0,
        archivo VARCHAR(255) NOT NULL DEFAULT '',
        mime VARCHAR(80) NOT NULL DEFAULT '',
        tamano INT UNSIGNED NOT NULL DEFAULT 0,
        estado ENUM('pendiente','listo','error','procesado') NOT NULL DEFAULT 'pendiente',
        error VARCHAR(255) NOT NULL DEFAULT '',
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        procesado_at DATETIME NULL,
        UNIQUE KEY uq_meta_audios_mid (mid, adjunto),
        KEY idx_meta_audios_estado (estado, created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `).catch(error => { ensurePromise = null; throw error; });
  }
  return ensurePromise;
};

// Firma X-Hub-Signature-256 = HMAC-SHA256 del cuerpo crudo con el App Secret de la app de Meta.
const firmaValida = (rawBody, header) => {
  const secret = process.env.META_APP_SECRET;
  if (!secret || !header || !Buffer.isBuffer(rawBody)) return false;
  const esperado = 'sha256=' + crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(esperado), b = Buffer.from(String(header));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

const extension = mime => ({ 'audio/mpeg': '.mp3', 'audio/mp4': '.m4a', 'audio/aac': '.aac', 'audio/ogg': '.ogg', 'audio/wav': '.wav', 'audio/x-wav': '.wav', 'video/mp4': '.mp4', 'audio/webm': '.webm' }[String(mime).split(';')[0].trim()] || '.bin');

const descargar = async (id, url) => {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const largo = Number(r.headers.get('content-length') || 0);
    if (largo > MAX_BYTES) throw new Error('Audio demasiado grande');
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > MAX_BYTES) throw new Error('Audio demasiado grande');
    const mime = r.headers.get('content-type') || '';
    const nombre = `${id}-${crypto.randomBytes(8).toString('hex')}${extension(mime)}`;
    fs.mkdirSync(audiosDir, { recursive: true });
    fs.writeFileSync(path.join(audiosDir, nombre), buf);
    await pool.query("UPDATE meta_audios SET archivo = ?, mime = ?, tamano = ?, estado = 'listo', error = '' WHERE id = ?", [nombre, mime.slice(0, 80), buf.length, id]);
  } catch (err) {
    await pool.query("UPDATE meta_audios SET estado = 'error', error = ? WHERE id = ?", [String(err.message).slice(0, 255), id]);
  }
};

// Recibe el cuerpo del webhook (object "instagram" o "page") y guarda cada adjunto de audio.
const registrarWebhook = async body => {
  const plataforma = body?.object === 'instagram' ? 'instagram' : body?.object === 'page' ? 'messenger' : null;
  if (!plataforma) return 0;
  await ensureTable();
  let n = 0;
  for (const entry of body.entry || []) {
    for (const ev of entry.messaging || []) {
      const msg = ev.message;
      if (!msg || msg.is_echo || !Array.isArray(msg.attachments)) continue;
      for (const [i, att] of msg.attachments.entries()) {
        if (att?.type !== 'audio' || !att.payload?.url) continue;
        const enviado = ev.timestamp ? new Date(Number(ev.timestamp)) : null;
        const [res] = await pool.query(
          'INSERT IGNORE INTO meta_audios (plataforma, mid, remitente_id, destinatario_id, enviado_at, adjunto) VALUES (?, ?, ?, ?, ?, ?)',
          [plataforma, String(msg.mid || '').slice(0, 255), String(ev.sender?.id || '').slice(0, 64), String(ev.recipient?.id || '').slice(0, 64), enviado, i],
        );
        if (res.insertId) { n++; await descargar(res.insertId, att.payload.url); }
      }
    }
  }
  return n;
};

const listar = async ({ estado } = {}) => {
  await ensureTable();
  const [rows] = await pool.query(
    `SELECT id, plataforma, mid, remitente_id, destinatario_id, enviado_at, mime, tamano, estado, error, created_at, procesado_at
     FROM meta_audios ${estado ? 'WHERE estado = ?' : ''} ORDER BY id DESC LIMIT 100`, estado ? [estado] : []);
  return rows;
};

const archivo = async id => {
  await ensureTable();
  const [[row]] = await pool.query("SELECT archivo, mime FROM meta_audios WHERE id = ? AND estado IN ('listo','procesado')", [id]);
  if (!row || !row.archivo) return null;
  const ruta = path.join(audiosDir, path.basename(row.archivo));
  return fs.existsSync(ruta) ? { ruta, mime: row.mime || 'application/octet-stream' } : null;
};

const marcarProcesado = async id => {
  await ensureTable();
  const [res] = await pool.query("UPDATE meta_audios SET estado = 'procesado', procesado_at = NOW() WHERE id = ? AND estado = 'listo'", [id]);
  return res.affectedRows > 0;
};

// Borra los archivos más viejos que la retención (la fila queda como registro).
const limpiar = async () => {
  await ensureTable();
  const [rows] = await pool.query("SELECT id, archivo FROM meta_audios WHERE archivo <> '' AND created_at < NOW() - INTERVAL ? DAY", [retentionDays()]);
  for (const r of rows) {
    fs.rmSync(path.join(audiosDir, path.basename(r.archivo)), { force: true });
    await pool.query("UPDATE meta_audios SET archivo = '', estado = IF(estado = 'listo', 'error', estado), error = IF(estado = 'listo', 'Vencido sin procesar', error) WHERE id = ?", [r.id]);
  }
};

module.exports = { firmaValida, registrarWebhook, listar, archivo, marcarProcesado, limpiar };
