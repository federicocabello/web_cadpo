// Reels de TikTok de CADPO para el Inicio. La lista sale de la página pública de inserción del perfil,
// que solo trae los últimos videos: cada uno se guarda en la base, así la galería crece con el tiempo.
const pool = require('../config/db');

const ACCOUNT = process.env.TIKTOK_ACCOUNT || 'cadpotorneos';
const REFRESH_MS = 30 * 60 * 1000;
const RETRY_MS = 5 * 60 * 1000;
const MAX_COVER_BYTES = 1024 * 1024;
const LIST_LIMIT = 30;
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

let schemaPromise = null;
let refreshPromise = null;
let nextRefresh = 0;

const ensureTable = () => {
  if (!schemaPromise) {
    schemaPromise = pool.query(`
      CREATE TABLE IF NOT EXISTS tiktok_reels (
        id VARCHAR(25) NOT NULL PRIMARY KEY,
        descripcion TEXT NULL,
        vistas INT UNSIGNED NOT NULL DEFAULT 0,
        portada MEDIUMBLOB NULL,
        portada_tipo VARCHAR(40) NULL,
        actualizado TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `).catch(error => { schemaPromise = null; throw error; });
  }
  return schemaPromise;
};

// El id de un video de TikTok lleva adentro el momento en que se publicó.
const publishedAt = id => new Date(Number(BigInt(id) >> 32n) * 1000).toISOString();

const fetchVideoList = async () => {
  const response = await fetch(`https://www.tiktok.com/embed/@${ACCOUNT}`, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`TikTok respondió ${response.status}`);
  const match = (await response.text()).match(/<script id="__FRONTITY_CONNECT_STATE__"[^>]*>([\s\S]*?)<\/script>/);
  if (!match) throw new Error('TikTok cambió la página de inserción');
  const data = Object.values(JSON.parse(match[1])?.source?.data || {}).find(page => Array.isArray(page?.videoList));
  if (!data) throw new Error('TikTok no devolvió la lista de videos');
  return data.videoList.filter(video => /^\d{15,25}$/.test(String(video?.id || '')) && !video.privateItem && (!video.authorUniqueId || video.authorUniqueId === ACCOUNT));
};

const downloadCover = async url => {
  if (!/^https:\/\/[\w.-]+\.tiktokcdn(-us)?\.com\//.test(String(url || ''))) return null;
  const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(15000) });
  const type = response.headers.get('content-type') || '';
  if (!response.ok || !/^image\/(jpeg|png|webp|avif)/.test(type)) return null;
  const image = Buffer.from(await response.arrayBuffer());
  return image.length && image.length <= MAX_COVER_BYTES ? { image, type: type.split(';')[0] } : null;
};

const refresh = async () => {
  await ensureTable();
  const videos = await fetchVideoList();
  const [stored] = videos.length ? await pool.query('SELECT id FROM tiktok_reels WHERE id IN (?) AND portada IS NOT NULL', [videos.map(video => String(video.id))]) : [[]];
  const withCover = new Set(stored.map(row => row.id));
  for (const video of videos) {
    const id = String(video.id);
    const cover = withCover.has(id) ? null : await downloadCover(video.originCoverUrl || video.coverUrl).catch(() => null);
    await pool.query(
      `INSERT INTO tiktok_reels (id, descripcion, vistas, portada, portada_tipo) VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE descripcion = VALUES(descripcion), vistas = VALUES(vistas),
         portada = COALESCE(VALUES(portada), portada), portada_tipo = COALESCE(VALUES(portada_tipo), portada_tipo)`,
      [id, String(video.desc || '').slice(0, 2000), Math.max(0, Math.min(4294967295, Number(video.playCount) || 0)), cover?.image || null, cover?.type || null],
    );
  }
};

// Se actualiza como mucho cada media hora y solo si alguien abre el Inicio. Si TikTok falla, se sigue mostrando lo guardado.
const refreshIfDue = () => {
  if (Date.now() < nextRefresh) return refreshPromise || Promise.resolve();
  if (!refreshPromise) {
    nextRefresh = Date.now() + RETRY_MS;
    refreshPromise = refresh()
      .then(() => { nextRefresh = Date.now() + REFRESH_MS; })
      .catch(error => console.warn('No se pudieron actualizar los reels de TikTok:', error.message))
      .finally(() => { refreshPromise = null; });
  }
  return refreshPromise;
};

const listReels = async () => {
  await ensureTable();
  const [[{ total }]] = await pool.query('SELECT COUNT(*) AS total FROM tiktok_reels WHERE portada IS NOT NULL');
  const pending = refreshIfDue();
  if (!total) await pending; // la primera vez se espera a TikTok para no devolver la galería vacía
  const [rows] = await pool.query('SELECT id, descripcion, vistas FROM tiktok_reels WHERE portada IS NOT NULL ORDER BY CHAR_LENGTH(id) DESC, id DESC LIMIT ?', [LIST_LIMIT]);
  return { account: ACCOUNT, reels: rows.map(row => ({ id: row.id, description: row.descripcion || '', views: Number(row.vistas) || 0, publishedAt: publishedAt(row.id) })) };
};

const getCover = async id => {
  if (!/^\d{15,25}$/.test(String(id))) return null;
  await ensureTable();
  const [[row]] = await pool.query('SELECT portada, portada_tipo FROM tiktok_reels WHERE id = ? AND portada IS NOT NULL', [String(id)]);
  return row ? { image: row.portada, type: row.portada_tipo || 'image/jpeg' } : null;
};

module.exports = { listReels, getCover };
