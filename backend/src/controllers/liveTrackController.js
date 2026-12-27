const pool = require('../config/db');
const { getLiveCars, getMapImage } = require('../services/liveTrack');
const { getRunningServers } = require('../services/runningServers');

const SERVER_TTL_MS = 60000;
const servers = new Map();

// Puerto y número de servidor del campeonato. Se consulta cada segundo por visitante: queda en memoria.
const getServer = async championshipId => {
  if (!Number.isInteger(championshipId) || championshipId < 1) return null;
  const cached = servers.get(championshipId);
  if (cached && Date.now() - cached.time < SERVER_TTL_MS) return cached.server;
  const [[row]] = await pool.query('SELECT puerto, n_server FROM campeonatos WHERE id = ?', [championshipId]);
  if (!row) return null;
  const port = Number(row.puerto);
  const number = Number(row.n_server);
  const valid = row.n_server !== null && Number.isInteger(port) && port > 0 && port < 65536 && Number.isInteger(number) && number >= 0;
  const server = valid ? { port, number } : null;
  servers.set(championshipId, { server, time: Date.now() });
  return server;
};

const getCars = async (req, res, next) => {
  try {
    const server = await getServer(Number(req.query.championshipId));
    res.set('Cache-Control', 'no-store');
    res.json({ data: server ? getLiveCars(server.port, server.number) : null });
  } catch (err) {
    next(err);
  }
};

const getMap = async (req, res, next) => {
  try {
    const server = await getServer(Number(req.query.championshipId));
    const image = server ? await getMapImage(server.port, server.number) : null;
    res.set('Cache-Control', 'no-store');
    if (!image) return res.status(404).json({ error: 'Mapa no disponible' });
    res.type('png').send(image);
  } catch (err) {
    next(err);
  }
};

// Campeonatos con el servidor prendido y la carrera que tiene cargada cada uno.
const getServers = async (req, res, next) => {
  try {
    res.set('Cache-Control', 'no-store');
    res.json({ data: await getRunningServers() });
  } catch (err) {
    next(err);
  }
};

module.exports = { getCars, getMap, getServers };
