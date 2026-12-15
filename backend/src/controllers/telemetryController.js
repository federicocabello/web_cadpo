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
const PRACTICE_SESSION = 1;
// Las clasificaciones y carreras de una misma fecha empiezan dentro de estas horas.
const RACE_DAY_HOURS = 12;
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

// Cuántas vueltas de práctica se conservan para siempre por piloto, auto y circuito.
const PRACTICE_KEEP_BEST = 10;

// Historial: las vueltas de clasificación y carrera no se borran nunca. De las prácticas
// se conservan las mejores vueltas válidas de cada piloto, auto y circuito; el resto se
// borra pasados TELEMETRY_RETENTION_DAYS días.
const pruneOldLaps = async () => {
  if (Date.now() - lastPruneAt < PRUNE_EVERY_MS) return;
  lastPruneAt = Date.now();
  const retentionDays = Math.max(1, toInt(process.env.TELEMETRY_RETENTION_DAYS, 30));

  await pool.query(`
    DELETE v FROM telemetria_vueltas v
    LEFT JOIN (
      SELECT id FROM (
        SELECT id, ROW_NUMBER() OVER (
          PARTITION BY driver_guid, track, track_config, car_model ORDER BY lap_time_ms, id
        ) AS position
        FROM telemetria_vueltas
        WHERE valid = 1 AND session_type = ?
      ) ranked
      WHERE position <= ?
    ) keep ON keep.id = v.id
    WHERE v.session_type = ? AND v.created_at < DATE_SUB(NOW(), INTERVAL ? DAY) AND keep.id IS NULL
  `, [PRACTICE_SESSION, PRACTICE_KEEP_BEST, PRACTICE_SESSION, retentionDays]);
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
  sessionStartedAt: row.session_started_at,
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

const LAP_FIELDS = `id, session_key, session_name, session_type, session_started_at, driver_guid, driver_name, car_model, car_skin,
  lap_number, lap_time_ms, cuts, grip, valid, sample_interval_ms, sample_count, top_speed_kmh, collisions,
  track, track_config, created_at`;

// Margen antes de la primera fecha del campeonato para tomar las prácticas previas.
const CHAMPIONSHIP_LEAD_DAYS = 45;

// Lista las vueltas válidas de todas las prácticas (juntas) y de cada clasificación y carrera
// de la última fecha, en el circuito y variante actuales,
// solo con los autos (mod) del campeonato y desde que empezó, para no mezclar
// otras categorías, temporadas ni circuitos que usen el mismo servidor.
const getLaps = async (req, res, next) => {
  try {
    const championshipId = toInt(req.query.championshipId);
    if (!championshipId) return res.status(400).json({ error: 'championshipId es requerido' });

    const [[championship]] = await pool.query('SELECT id, puerto, n_server FROM campeonatos WHERE id = ?', [championshipId]);
    if (!championship) return res.status(404).json({ error: 'Campeonato no encontrado' });

    await ensureTelemetryTables();
    const port = toInt(championship.puerto);
    const serverNumber = toInt(championship.n_server);
    const empty = { track: '', trackConfig: '', carModels: [], sessions: [], practiceLaps: 0, laps: [] };

    const DAY_MS = 24 * 60 * 60 * 1000;
    const RACE_DAY_MS = RACE_DAY_HOURS * 60 * 60 * 1000;
    const [[calendar]] = await pool.query('SELECT MIN(fecha) AS first_date FROM calendario WHERE idcampeonato = ?', [championshipId]);
    const firstDate = calendar?.first_date ? new Date(calendar.first_date) : null;
    let since = firstDate && !Number.isNaN(firstDate.getTime())
      ? new Date(firstDate.getTime() - CHAMPIONSHIP_LEAD_DAYS * DAY_MS)
      : new Date(Date.now() - SESSION_LOOKBACK_DAYS * DAY_MS);
    let until = new Date(Date.now() + DAY_MS);

    // Historial de una fecha: desde que terminó la fecha anterior hasta el día de esta.
    // En el historial, las clasificaciones y carreras quedan tal cual se corrieron, cortes incluidos.
    const round = toInt(req.query.round);
    if (round) {
      const [[roundRow]] = await pool.query('SELECT fecha FROM calendario WHERE idcampeonato = ? AND ronda = ?', [championshipId, round]);
      if (!roundRow?.fecha) return res.status(404).json({ error: 'Fecha no encontrada' });
      const roundDate = new Date(roundRow.fecha);
      const [[previous]] = await pool.query('SELECT MAX(fecha) AS fecha FROM calendario WHERE idcampeonato = ? AND fecha < ?', [championshipId, roundRow.fecha]);
      if (previous?.fecha) since = new Date(new Date(previous.fecha).getTime() + RACE_DAY_MS);
      until = new Date(roundDate.getTime() + RACE_DAY_MS);
    }

    const [[latest]] = await pool.query(`
      SELECT track, track_config, car_model FROM telemetria_vueltas
      WHERE puerto = ? AND n_server = ? AND created_at >= ? AND created_at <= ?
      ORDER BY id DESC LIMIT 1
    `, [port, serverNumber, since, until]);
    if (!latest) return res.json(empty);

    // Autos (mod) del campeonato: el del último auto que giró y todos los que alguna vez
    // compartieron sesión con él. Otra categoría en el mismo servidor corre en sesiones aparte.
    const [pairRows] = await pool.query(`
      SELECT DISTINCT session_key, car_model FROM telemetria_vueltas
      WHERE puerto = ? AND n_server = ? AND created_at >= ? AND created_at <= ?
    `, [port, serverNumber, since, until]);
    const modelsBySession = new Map();
    pairRows.forEach(row => {
      if (!modelsBySession.has(row.session_key)) modelsBySession.set(row.session_key, new Set());
      modelsBySession.get(row.session_key).add(row.car_model);
    });
    const models = new Set([latest.car_model]);
    let grew = true;
    while (grew) {
      grew = false;
      modelsBySession.forEach(sessionModels => {
        if (![...sessionModels].some(model => models.has(model))) return;
        sessionModels.forEach(model => {
          if (!models.has(model)) { models.add(model); grew = true; }
        });
      });
    }
    const carModels = [...models];

    const scope = [port, serverNumber, latest.track, latest.track_config, carModels, since, until];
    const scopeSql = 'puerto = ? AND n_server = ? AND track = ? AND track_config = ? AND car_model IN (?) AND created_at >= ? AND created_at <= ?';

    // Clasificaciones y carreras: solo las de la última fecha en este circuito.
    const [sessionRows] = await pool.query(`
      SELECT session_key, MAX(session_type) AS session_type, MAX(session_name) AS session_name,
        MIN(COALESCE(session_started_at, created_at)) AS started_at, COUNT(*) AS laps
      FROM telemetria_vueltas
      WHERE ${scopeSql} AND session_type <> ?${round ? '' : ' AND valid = 1'}
      GROUP BY session_key
      ORDER BY started_at ASC
    `, [...scope, PRACTICE_SESSION]);
    const lastStart = sessionRows.length ? new Date(sessionRows[sessionRows.length - 1].started_at).getTime() : 0;
    const sessions = sessionRows
      .filter(row => lastStart - new Date(row.started_at).getTime() <= RACE_DAY_HOURS * 60 * 60 * 1000)
      .map(row => ({ key: row.session_key, type: Number(row.session_type), name: row.session_name, startedAt: row.started_at, laps: Number(row.laps) }));

    // Resumen para saber qué tandas tienen telemetría, sin bajar las vueltas.
    if (req.query.summary) {
      const [[practice]] = await pool.query(`SELECT COUNT(*) AS laps FROM telemetria_vueltas WHERE ${scopeSql} AND session_type = ?${round ? '' : ' AND valid = 1'}`, [...scope, PRACTICE_SESSION]);
      return res.json({ track: latest.track, trackConfig: latest.track_config, sessions, practiceLaps: Number(practice.laps) });
    }

    const [practiceRows] = await pool.query(`
      SELECT ${LAP_FIELDS} FROM telemetria_vueltas
      WHERE ${scopeSql} AND session_type = ?${round ? '' : ' AND valid = 1'}
      ORDER BY lap_time_ms ASC
      LIMIT 5000
    `, [...scope, PRACTICE_SESSION]);
    const [sessionLapRows] = sessions.length ? await pool.query(`
      SELECT ${LAP_FIELDS} FROM telemetria_vueltas
      WHERE puerto = ? AND n_server = ? AND session_key IN (?)${round ? '' : ' AND valid = 1'}
      ORDER BY lap_time_ms ASC
      LIMIT 5000
    `, [port, serverNumber, sessions.map(item => item.key)]) : [[]];

    res.json({
      track: latest.track,
      trackConfig: latest.track_config,
      carModels,
      sessions,
      laps: [...practiceRows, ...sessionLapRows].map(mapLap),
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
