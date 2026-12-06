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
let lastProblem = '';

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

// TikTok sirve las portadas desde dominios distintos según la región del servidor que las pide.
const COVER_HOST = /^https:\/\/[\w.-]+\.(tiktokcdn(-us|-eu)?\.com|ibyteimg\.com|tiktokv\.com|byteoversea\.com|muscdn\.com)\//;

const downloadCover = async url => {
  if (!COVER_HOST.test(String(url || ''))) throw new Error(`portada en un dominio desconocido (${String(url || '').split('/')[2] || 'sin dirección'})`);
  const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Referer: 'https://www.tiktok.com/' }, signal: AbortSignal.timeout(15000) });
  const type = (response.headers.get('content-type') || '').split(';')[0];
  if (!response.ok) throw new Error(`la portada respondió ${response.status}`);
  if (!/^image\//.test(type)) throw new Error(`la portada no es una imagen (${type || 'sin tipo'})`);
  const image = Buffer.from(await response.arrayBuffer());
  if (!image.length || image.length > MAX_COVER_BYTES) throw new Error(`portada de ${image.length} bytes`);
  return { image, type };
};

// Prueba las distintas versiones de la portada; la original es la más liviana y muestra el video entero.
const bestCover = async video => {
  const problems = [];
  for (const url of [...new Set([video.originCoverUrl, video.coverUrl, video.dynamicCoverUrl].filter(Boolean))]) {
    try { return await downloadCover(url); } catch (error) { problems.push(error.message); }
  }
  throw new Error(problems.join('; ') || 'el video no trae portada');
};

// Devuelve lo que haya fallado, o un texto vacío si salió todo bien.
const refresh = async () => {
  await ensureTable();
  const videos = await fetchVideoList();
  const [stored] = videos.length ? await pool.query('SELECT id FROM tiktok_reels WHERE id IN (?) AND portada IS NOT NULL', [videos.map(video => String(video.id))]) : [[]];
  const withCover = new Set(stored.map(row => row.id));
  const problems = videos.length ? [] : ['TikTok no devolvió ningún video'];
  for (const video of videos) {
    const id = String(video.id);
    let cover = null;
    if (!withCover.has(id)) {
      try { cover = await bestCover(video); } catch (error) { problems.push(`${id}: ${error.message}`); }
    }
    await pool.query(
      `INSERT INTO tiktok_reels (id, descripcion, vistas, portada, portada_tipo) VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE descripcion = VALUES(descripcion), vistas = VALUES(vistas),
         portada = COALESCE(VALUES(portada), portada), portada_tipo = COALESCE(VALUES(portada_tipo), portada_tipo)`,
      [id, String(video.desc || '').slice(0, 2000), Math.max(0, Math.min(4294967295, Number(video.playCount) || 0)), cover?.image || null, cover?.type || null],
    );
  }
  if (problems.length) console.warn('Reels de TikTok:', problems.join(' | '));
  return problems.join(' | ').slice(0, 500);
};

// Se actualiza como mucho cada media hora y solo si alguien abre el Inicio. Si TikTok falla, se sigue mostrando lo guardado.
const refreshIfDue = () => {
  if (Date.now() < nextRefresh) return refreshPromise || Promise.resolve();
  if (!refreshPromise) {
    nextRefresh = Date.now() + RETRY_MS;
    refreshPromise = refresh()
      .then(problem => { lastProblem = problem; nextRefresh = Date.now() + REFRESH_MS; })
      .catch(error => { lastProblem = String(error.message).slice(0, 500); console.warn('No se pudieron actualizar los reels de TikTok:', error.message); })
      .finally(() => { refreshPromise = null; });
  }
  return refreshPromise;
};

const listReels = async () => {
  await ensureTable();
  const [[{ total }]] = await pool.query('SELECT COUNT(*) AS total FROM tiktok_reels');
  const pending = refreshIfDue();
  if (!total) await pending; // la primera vez se espera a TikTok para no devolver la galería vacía
  // Un reel sin portada igual se muestra: la web le pone un fondo propio.
  const [rows] = await pool.query('SELECT id, descripcion, vistas, portada IS NOT NULL AS con_portada FROM tiktok_reels ORDER BY CHAR_LENGTH(id) DESC, id DESC LIMIT ?', [LIST_LIMIT]);
  return {
    account: ACCOUNT,
    reels: rows.map(row => ({ id: row.id, description: row.descripcion || '', views: Number(row.vistas) || 0, publishedAt: publishedAt(row.id), cover: Boolean(Number(row.con_portada)) })),
    // Motivo del último intento fallido, para poder verlo sin entrar a los registros del hosting.
    ...(lastProblem ? { problema: lastProblem } : {}),
  };
};

const getCover = async id => {
  if (!/^\d{15,25}$/.test(String(id))) return null;
  await ensureTable();
  const [[row]] = await pool.query('SELECT portada, portada_tipo FROM tiktok_reels WHERE id = ? AND portada IS NOT NULL', [String(id)]);
  return row ? { image: row.portada, type: row.portada_tipo || 'image/jpeg' } : null;
};

module.exports = { listReels, getCover };
