// Qué servidores de campeonato están prendidos y qué carrera tienen cargada. Le pregunta al propio servidor
// del juego (http://<ip>:<httpPort>/INFO, los datos salen del enlace de ingreso de cada campeonato).
// Las respuestas quedan en memoria: hay una sola consulta por servidor, sin importar cuánta gente esté mirando.
const pool = require('../config/db');

const LIST_TTL_MS = 30000;
const CHECK_TTL_MS = 15000;
const GRACE_MS = 45000; // un corte breve (cambio de sesión, reinicio) no lo da por apagado
const TIMEOUT_MS = 5000;

const checks = new Map();
let list = { time: 0, rows: [] };

// Enlace de ingreso -> dirección que informa el estado del servidor. Sin ip o puerto válidos no hay a quién preguntarle.
const getInfoUrl = joinUrl => {
  let params;
  try { params = new URL(String(joinUrl || '').trim()).searchParams; } catch { return ''; }
  const ip = params.get('ip') || '';
  const port = Number(params.get('httpPort'));
  if (!/^[a-z\d](?:[a-z\d.-]*[a-z\d])?$/i.test(ip) || !Number.isInteger(port) || port < 1 || port > 65535) return '';
  return `http://${ip}:${port}/INFO`;
};

const getChampionships = async () => {
  if (Date.now() - list.time < LIST_TTL_MS) return list.rows;
  const [rows] = await pool.query(`
    SELECT DISTINCT c.id, c.servidor
    FROM campeonatos c
    JOIN calendario cal ON cal.idcampeonato = c.id
    WHERE TRIM(COALESCE(c.servidor, '')) <> ''
      AND cal.fecha >= DATE_SUB(NOW(), INTERVAL 1 DAY)
  `);
  list = { time: Date.now(), rows };
  return rows;
};

const ask = async url => {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), redirect: 'error' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const info = await response.json();
  if (!info?.track) throw new Error('Sin pista cargada');
  return String(info.name || '').replace(/\s*ℹ\d+\s*$/, '').trim();
};

// Nombre de la carrera cargada, o null si el servidor no responde.
const check = async url => {
  const state = checks.get(url) || { askedAt: 0, heardAt: 0, name: '', pending: null };
  checks.set(url, state);
  if (!state.pending && Date.now() - state.askedAt >= CHECK_TTL_MS) {
    state.pending = ask(url)
      .then(name => { state.name = name; state.heardAt = Date.now(); })
      .catch(() => {})
      .finally(() => { state.askedAt = Date.now(); state.pending = null; });
  }
  if (state.pending) await state.pending;
  return state.heardAt && Date.now() - state.heardAt < GRACE_MS ? state.name : null;
};

const getRunningServers = async () => {
  const championships = (await getChampionships())
    .map(row => ({ id: Number(row.id), url: getInfoUrl(row.servidor) }))
    .filter(row => row.url);
  const found = await Promise.all(championships.map(async ({ id, url }) => {
    const nombre = await check(url);
    return nombre === null ? null : { idcampeonato: id, servidor: new URL(url).host.toLowerCase(), nombre };
  }));
  return found.filter(Boolean);
};

module.exports = { getInfoUrl, getRunningServers };
