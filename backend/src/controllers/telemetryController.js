const crypto = require('crypto');
const zlib = require('zlib');
const { promisify } = require('util');
const pool = require('../config/db');
const ensureTelemetryTables = require('../utils/ensureTelemetryTables');

const gzip = promisify(zlib.gzip);
const gunzip = promisify(zlib.gunzip);

const SAMPLE_COLUMNS = ['t', 's', 'x', 'y', 'z', 'vx', 'vy', 'vz', 'g', 'r'];
const MAX_SAMPLES = 30000;
const SESSION_LOOKBACK_DAYS = 14;
const PRUNE_EVERY_MS = 6 * 60 * 60 * 1000;
let lastPruneAt = 0;

const text = (value, max) => String(value ?? '').trim().slice(0, max);
const toInt = (value, fallback = 0) => (Number.isFinite(Number(value)) ? Math.trunc(Number(value)) : fallback);

const tokenMatches = received => {
  const expected = process.env.TELEMETRY_INGEST_TOKEN || '';
  if (!expected || !received) return false;
  const a = Buffer.from(String(received));
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

const validateSamples = samples => {
  if (!samples || typeof samples !== 'object') return 'Faltan las muestras';
  const length = Array.isArray(samples.t) ? samples.t.length : 0;
  if (length < 20 || length > MAX_SAMPLES) return 'Cantidad de muestras inválida';
  for (const column of SAMPLE_COLUMNS) {
    const values = samples[column];
    if (!Array.isArray(values) || values.length !== length) return `La columna ${column} es inválida`;
    if (!values.every(value => Number.isFinite(value))) return `La columna ${column} contiene valores no numéricos`;
  }
  return '';
};

const pruneOldLaps = async () => {
  if (Date.now() - lastPruneAt < PRUNE_EVERY_MS) return;
  lastPruneAt = Date.now();
  const retentionDays = Math.max(1, toInt(process.env.TELEMETRY_RETENTION_DAYS, 30));

  // Conserva para siempre la mejor vuelta válida de cada piloto, auto y circuito.
  await pool.query(`
    DELETE v FROM telemetria_vueltas v
    LEFT JOIN (
      SELECT MIN(b.id) AS id
      FROM telemetria_vueltas b
      JOIN (
        SELECT driver_guid, track, track_config, car_model, MIN(lap_time_ms) AS best
        FROM telemetria_vueltas
        WHERE valid = 1
        GROUP BY driver_guid, track, track_config, car_model
      ) m ON m.driver_guid = b.driver_guid AND m.track = b.track AND m.track_config = b.track_config
        AND m.car_model = b.car_model AND m.best = b.lap_time_ms AND b.valid = 1
      GROUP BY b.driver_guid, b.track, b.track_config, b.car_model
    ) keep ON keep.id = v.id
    WHERE v.created_at < DATE_SUB(NOW(), INTERVAL ? DAY) AND keep.id IS NULL
  `, [retentionDays]);
};

const ingestLap = async (req, res, next) => {
  try {
    if (!process.env.TELEMETRY_INGEST_TOKEN) {
      return res.status(503).json({ error: 'La telemetría no está configurada en el servidor' });
    }
    if (!tokenMatches(req.get('x-telemetry-token'))) {
      return res.status(401).json({ error: 'Token de telemetría inválido' });
    }

    const { managerPort, serverNumber, session, driver, lap, samples, events, intervalMs } = req.body || {};
    const port = toInt(managerPort, -1);
    const number = toInt(serverNumber, -1);
    if (port < 1 || port > 65535 || number < 0) return res.status(400).json({ error: 'Servidor inválido' });
    if (!session?.key || !driver?.guid) return res.status(400).json({ error: 'Faltan datos de sesión o piloto' });
    const lapTimeMs = toInt(lap?.timeMs);
    if (lapTimeMs < 5000 || lapTimeMs > 30 * 60 * 1000) return res.status(400).json({ error: 'Tiempo de vuelta inválido' });
    const samplesError = validateSamples(samples);
    if (samplesError) return res.status(400).json({ error: samplesError });

    const cleanEvents = (Array.isArray(events) ? events : []).slice(0, 200).map(event => ({
      t: toInt(event.t),
      type: event.type === 'car' ? 'car' : 'env',
      speed: Number(event.speed) || 0,
      other: text(event.other, 120),
    }));

    let topSpeed = 0;
    for (let i = 0; i < samples.t.length; i += 1) {
      const speed = Math.hypot(samples.vx[i], samples.vy[i], samples.vz[i]) / 100 * 3.6;
      if (speed > topSpeed) topSpeed = speed;
    }

    const payload = {};
    SAMPLE_COLUMNS.forEach(column => { payload[column] = samples[column].map(value => Math.round(value)); });
    const data = await gzip(JSON.stringify({ samples: payload, events: cleanEvents }));
    const startedAt = session.startedAt ? new Date(session.startedAt) : null;

    await ensureTelemetryTables();
    const cuts = Math.max(0, Math.min(255, toInt(lap.cuts)));
    const [result] = await pool.query(`
      INSERT INTO telemetria_vueltas (
        puerto, n_server, session_key, session_started_at, session_type, session_name, server_name,
        track, track_config, driver_guid, driver_name, car_model, car_skin, lap_number, lap_time_ms,
        cuts, grip, valid, sample_interval_ms, sample_count, top_speed_kmh, collisions, data
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)
    `, [
      port,
      number,
      text(session.key, 190),
      startedAt && !Number.isNaN(startedAt.getTime()) ? startedAt : null,
      Math.max(0, Math.min(255, toInt(session.type))),
      text(session.name, 80),
      text(session.serverName, 190),
      text(session.track, 120),
      text(session.trackConfig, 120),
      text(driver.guid, 40),
      text(driver.name, 120),
      text(driver.model, 120),
      text(driver.skin, 120),
      Math.max(0, toInt(lap.number)),
      lapTimeMs,
      cuts,
      Number.isFinite(Number(lap.grip)) ? Number(lap.grip) : null,
      cuts === 0 ? 1 : 0,
      Math.max(0, Math.min(65535, toInt(intervalMs))),
      samples.t.length,
      Math.round(topSpeed * 10) / 10,
      cleanEvents.length,
      data,
    ]);

    res.status(201).json({ ok: true, id: result.insertId });
    pruneOldLaps().catch(error => console.error('Error depurando telemetría:', error.message));
  } catch (err) {
    next(err);
  }
};

const mapLap = row => ({
  id: row.id,
  sessionKey: row.session_key,
  sessionName: row.session_name,
  sessionType: row.session_type,
  driverGuid: row.driver_guid,
  driverName: row.driver_name,
  carModel: row.car_model,
  carSkin: row.car_skin,
  lapNumber: row.lap_number,
  lapTimeMs: row.lap_time_ms,
  cuts: row.cuts,
  grip: row.grip === null ? null : Number(row.grip),
  valid: Boolean(row.valid),
  intervalMs: row.sample_interval_ms,
  sampleCount: row.sample_count,
  topSpeed: Number(row.top_speed_kmh),
  collisions: row.collisions,
  track: row.track,
  trackConfig: row.track_config,
  createdAt: row.created_at,
});

const LAP_FIELDS = `id, session_key, session_name, session_type, driver_guid, driver_name, car_model, car_skin,
  lap_number, lap_time_ms, cuts, grip, valid, sample_interval_ms, sample_count, top_speed_kmh, collisions,
  track, track_config, created_at`;

const getLaps = async (req, res, next) => {
  try {
    const championshipId = toInt(req.query.championshipId);
    if (!championshipId) return res.status(400).json({ error: 'championshipId es requerido' });

    const [[championship]] = await pool.query('SELECT id, puerto, n_server FROM campeonatos WHERE id = ?', [championshipId]);
    if (!championship) return res.status(404).json({ error: 'Campeonato no encontrado' });

    await ensureTelemetryTables();
    const port = toInt(championship.puerto);
    const serverNumber = toInt(championship.n_server);

    const [[latest]] = await pool.query(`
      SELECT track, track_config FROM telemetria_vueltas
      WHERE puerto = ? AND n_server = ? AND created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
      ORDER BY id DESC LIMIT 1
    `, [port, serverNumber, SESSION_LOOKBACK_DAYS]);

    if (!latest) return res.json({ sessions: [], selectedSession: '', laps: [] });

    const [sessionRows] = await pool.query(`
      SELECT session_key, MAX(session_name) AS session_name, MAX(session_type) AS session_type,
        MIN(session_started_at) AS started_at, MAX(created_at) AS last_lap_at, COUNT(*) AS laps
      FROM telemetria_vueltas
      WHERE puerto = ? AND n_server = ? AND track = ? AND track_config = ?
        AND created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
      GROUP BY session_key
      ORDER BY last_lap_at DESC
      LIMIT 30
    `, [port, serverNumber, latest.track, latest.track_config, SESSION_LOOKBACK_DAYS]);

    const sessions = sessionRows.map(row => ({
      key: row.session_key,
      name: row.session_name,
      type: row.session_type,
      startedAt: row.started_at,
      lastLapAt: row.last_lap_at,
      laps: Number(row.laps),
    }));

    const requested = String(req.query.session || '');
    const selectedSession = requested === 'all' || sessions.some(item => item.key === requested)
      ? requested
      : sessions[0]?.key || '';
    const sessionKeys = selectedSession === 'all' ? sessions.map(item => item.key) : [selectedSession];

    const [rows] = sessionKeys.length ? await pool.query(`
      SELECT ${LAP_FIELDS} FROM telemetria_vueltas
      WHERE puerto = ? AND n_server = ? AND session_key IN (?)
      ORDER BY lap_time_ms ASC
      LIMIT 3000
    `, [port, serverNumber, sessionKeys]) : [[]];

    res.json({
      track: latest.track,
      trackConfig: latest.track_config,
      sessions,
      selectedSession,
      laps: rows.map(mapLap),
    });
  } catch (err) {
    next(err);
  }
};

const getLap = async (req, res, next) => {
  try {
    const id = toInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Vuelta inválida' });
    await ensureTelemetryTables();
    const [[row]] = await pool.query(`SELECT ${LAP_FIELDS}, data FROM telemetria_vueltas WHERE id = ?`, [id]);
    if (!row) return res.status(404).json({ error: 'Vuelta no encontrada' });

    const { samples, events } = JSON.parse((await gunzip(row.data)).toString('utf8'));
    res.set('Cache-Control', 'public, max-age=86400, immutable');
    res.json({ ...mapLap(row), samples, events });
  } catch (err) {
    next(err);
  }
};

module.exports = { ingestLap, getLaps, getLap };
