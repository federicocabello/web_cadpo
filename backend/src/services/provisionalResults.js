// Cuando termina una fecha, publica sus resultados como provisorios, tal como los dejó el servidor de carreras:
// con los puntos, el presentismo y los kilos de lastre por posición de la escala del campeonato, sin sanciones.
// La descarga nunca deja a nadie en negativo: eso lo resuelve el cálculo de la tabla de lastres (frontend/src/utils/ballast.js). Si algo no se puede saber con seguridad no guarda nada y queda la carga manual.
const pool = require('../config/db');
const ensureEventMultipliers = require('../utils/ensureEventMultipliers');
const ensureResultAchievements = require('../utils/ensureResultAchievements');
const ensureChampionshipScoring = require('../utils/ensureChampionshipScoring');
const { findEventSessions } = require('./serverResults');

const HOST = process.env.LIVE_TIMING_HOST || 'rh.servegame.com';
const CHECK_INTERVAL_MS = 5 * 60 * 1000; // se cargan a las 23:30 del día de la fecha; si faltan tandas, se vuelve a intentar durante un día
const SETTLE_MS = 5 * 60 * 1000; // por si la Final se vuelve a largar
const SESSIONS = ['qualy_sprint', 'sprint', 'qualy_final', 'final'];

const normalizeName = value => String(value || '')
  .normalize('NFD')
  .replace(/[̀-ͯ]/g, '')
  .replace(/\s+/g, ' ')
  .trim()
  .toLocaleLowerCase('es-AR');
const validTime = value => (Number(value) > 0 && Number(value) < 999999999 ? Number(value) : null);

// Largó quien tuvo un toque durante la carrera, aunque no haya completado ninguna vuelta.
const findStarters = events => {
  const names = new Set();
  const cars = new Set();
  const add = (name, carId) => {
    if (normalizeName(name)) names.add(normalizeName(name));
    else if (Number(carId) >= 0) cars.add(String(carId));
  };
  (events || []).filter(event => /^COLLISION/.test(event?.Type)).forEach(event => {
    add(event.Driver?.Name, event.CarId);
    if (event.Type === 'COLLISION_WITH_CAR') add(event.OtherDriver?.Name, event.OtherCarId);
  });
  return row => names.has(normalizeName(row.DriverName)) || cars.has(String(row.CarId));
};

// Mismo criterio que `orderAssettoResults` del panel (frontend/src/utils/assettoResults.js), sin sanciones.
const orderSession = (rows, key, events) => {
  const hasStarted = findStarters(events);
  const qualifying = key.startsWith('qualy');
  const entries = rows.map((row, index) => {
    const best = validTime(row.BestLap);
    const base = qualifying ? best : validTime(row.TotalTime) ?? best;
    const laps = Math.max(0, Math.trunc(Number(row.NumLaps) || 0));
    return {
      name: row.DriverName,
      index,
      laps,
      disqualified: Boolean(row.Disqualified),
      started: !qualifying && hasStarted(row),
      ranked: qualifying ? best !== null : laps > 0,
      time: base === null ? Infinity : base + Math.round(Math.max(0, Number(row.PenaltyTime) || 0) / 1e6),
    };
  });
  const active = entries.filter(entry => !entry.disqualified && entry.ranked)
    .sort((a, b) => (qualifying ? 0 : b.laps - a.laps) || (a.time === b.time ? 0 : a.time - b.time) || a.index - b.index);
  const leaderLaps = Math.max(0, ...entries.map(entry => entry.laps));
  return [
    ...active.map((entry, index) => ({
      name: entry.name,
      position: !qualifying && entry.laps < leaderLaps / 2 ? `(${entry.laps} V)` : String(index + 1),
    })),
    ...entries.filter(entry => entry.disqualified).map(entry => ({ name: entry.name, position: 'DQ' })),
    ...entries.filter(entry => !entry.disqualified && !entry.ranked).map(entry => ({ name: entry.name, position: qualifying ? 'S/TIEMPO' : entry.started ? '(0 V)' : 'NO LARGÓ' })),
  ];
};

// Devuelve una fila por piloto, o la lista de nombres que no coinciden con ningún inscripto.
const buildRows = ({ event, sessions, drivers, scoring, attendance = 0 }) => {
  const idByName = new Map(drivers.map(driver => [normalizeName(driver.nombre), driver.idpiloto]));
  const scale = new Map(scoring.map(row => [String(row.posicion), row]));
  const positions = Object.fromEntries(SESSIONS.map(key => [key, new Map(orderSession(sessions[key].data.Result, key, sessions[key].data.Events).map(entry => [normalizeName(entry.name), entry.position]))]));
  const names = [...new Set(SESSIONS.flatMap(key => [...positions[key].keys()]))];
  const unmatched = names.filter(name => !idByName.has(name));
  if (unmatched.length) return { rows: [], unmatched };

  // Kilos por posición: igual que la carga manual, solo con puesto numérico y sin multiplicador.
  const ballast = (position, field) => (/^\d+$/.test(position) ? Math.trunc(Number(scale.get(position)?.[field]) || 0) : 0);
  const points = (position, field, multiplier = 1) => Math.round((Number(scale.get(position)?.[field]) || 0) * Number(multiplier ?? 1) * 1000) / 1000;
  return {
    unmatched,
    rows: names.map(name => {
      const at = key => positions[key].get(name) || (key.startsWith('qualy') ? 'S/TIEMPO' : 'NO LARGÓ');
      return {
        idcampeonato: event.idcampeonato,
        fecha: String(event.fecha).slice(0, 10),
        ronda: event.ronda,
        idcircuito: event.idcircuito,
        idpiloto: idByName.get(name),
        presentismo: attendance,
        pos_qualy_sprint: at('qualy_sprint'),
        pts_qualy_sprint: points(at('qualy_sprint'), 'pts_qualy_sprint'),
        pos_sprint: at('sprint'),
        pts_sprint: points(at('sprint'), 'pts_sprint', event.multiplicador_sprint),
        kg_sprint: ballast(at('sprint'), 'kg_sprint'),
        pos_qualy_final: at('qualy_final'),
        pts_qualy_final: points(at('qualy_final'), 'pts_qualy_final'),
        pos_final: at('final'),
        pts_final: points(at('final'), 'pts_final', event.multiplicador_final),
        kg_final: ballast(at('final'), 'kg_final'),
        rec_tiempo_sprint: 0, rec_pos_sprint: 0, aps_sprint: 0, kg_sancion_sprint: 0, desc_sancion_sprint: '',
        rec_tiempo_final: 0, rec_pos_final: 0, aps_final: 0, kg_sancion_final: 0, desc_sancion_final: '',
        sanciones_detalle: JSON.stringify({ qualy_sprint: [], qualy_final: [], sprint: [], final: [] }),
      };
    }),
  };
};

// Presentismo de la fecha anterior del mismo campeonato. En la primera queda en cero y se aplica desde el panel.
const findAttendance = async event => {
  const [[row]] = await pool.query(
    `SELECT r.presentismo
     FROM resultados r
     WHERE r.idcampeonato = ? AND r.ronda < ?
     GROUP BY r.ronda, r.presentismo
     ORDER BY r.ronda DESC, COUNT(*) DESC
     LIMIT 1`,
    [event.idcampeonato, event.ronda],
  );
  return Number(row?.presentismo) || 0;
};

const loadEvent = async event => {
  const { sessions } = await findEventSessions({ host: HOST, port: Number(event.puerto), server: Number(event.n_server), start: Date.parse(`${String(event.fecha).replace(' ', 'T')}-03:00`) });
  if (!sessions || Date.now() - Date.parse(sessions.final.date) < SETTLE_MS) return 0;

  const [drivers] = await pool.query('SELECT i.idpiloto, p.nombre FROM inscriptos i JOIN pilotos p ON p.id = i.idpiloto WHERE i.idcampeonato = ?', [event.idcampeonato]);
  const [scoring] = await pool.query('SELECT * FROM campeonato_puntajes WHERE idcampeonato = ?', [event.idcampeonato]);
  const { rows, unmatched } = buildRows({ event, sessions, drivers, scoring, attendance: await findAttendance(event) });
  if (unmatched.length) {
    console.warn(`Provisorios ${event.idcampeonato}-${event.ronda} sin guardar: ${unmatched.join(', ')} no coincide con los inscriptos.`);
    return 0;
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    // La marca bloquea la fecha: se guarda una sola vez aunque haya varios procesos, y no vuelve si el usuario la borra.
    const [claim] = await connection.query(
      `UPDATE calendario SET provisorios_cargados = NOW(), resultados_visibles = 1
       WHERE idcampeonato = ? AND ronda = ? AND provisorios_cargados IS NULL
         AND NOT EXISTS (SELECT 1 FROM resultados r WHERE r.idcampeonato = ? AND r.ronda = ?)`,
      [event.idcampeonato, event.ronda, event.idcampeonato, event.ronda],
    );
    if (claim.affectedRows) for (const row of rows) await connection.query('INSERT INTO resultados SET ?', [row]);
    await connection.commit();
    if (claim.affectedRows) console.log(`Provisorios ${event.idcampeonato}-${event.ronda}: ${rows.length} pilotos guardados.`);
    return claim.affectedRows ? rows.length : 0;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

let running = false;
const check = async () => {
  if (running) return;
  running = true;
  try {
    await Promise.all([ensureEventMultipliers(), ensureResultAchievements(), ensureChampionshipScoring()]);
    const [events] = await pool.query(
      `SELECT cal.idcampeonato, cal.ronda, cal.fecha, cal.idcircuito, cal.multiplicador_sprint, cal.multiplicador_final, c.puerto, c.n_server
       FROM calendario cal JOIN campeonatos c ON c.id = cal.idcampeonato
       WHERE cal.fecha BETWEEN NOW() - INTERVAL 1 DAY AND NOW() - INTERVAL 90 MINUTE
         AND NOW() >= TIMESTAMP(DATE(cal.fecha), '23:30:00')
         AND cal.provisorios_cargados IS NULL AND cal.resultados_confirmados = 0
         AND c.puerto > 0 AND c.n_server IS NOT NULL AND c.n_server <> ''
         AND NOT EXISTS (SELECT 1 FROM resultados r WHERE r.idcampeonato = cal.idcampeonato AND r.ronda = cal.ronda)`
    );
    for (const event of events) {
      try {
        await loadEvent(event);
      } catch (error) {
        console.error(`Provisorios ${event.idcampeonato}-${event.ronda}:`, error.message);
      }
    }
  } catch (error) {
    console.error('Error buscando resultados provisorios:', error.message);
  } finally {
    running = false;
  }
};

let interval;
const start = () => {
  if (interval) return;
  setTimeout(check, 15000).unref();
  interval = setInterval(check, CHECK_INTERVAL_MS);
  interval.unref();
};

module.exports = { buildRows, findAttendance, check, start };
