// Busca en el Server Manager los archivos de resultados de una fecha y decide a qué tanda corresponde cada uno.
// En CADPO siempre se corre en este orden: clasificación, Sprint, clasificación y Final.
const SESSION_ORDER = [
  { key: 'qualy_sprint', type: 'QUALIFY' },
  { key: 'sprint', type: 'RACE' },
  { key: 'qualy_final', type: 'QUALIFY' },
  { key: 'final', type: 'RACE' },
];
const EVENT_WINDOW_MS = 6 * 60 * 60 * 1000;
const MAX_PAGES = 10;
const MAX_FILES = 12;
const MIN_PROGRESS = 0.75; // una tanda cortada antes (vueltas en carrera, minutos en clasificación) es un reinicio del servidor
const MIN_ATTENDANCE = 0.4; // una tanda con mucha menos gente que el resto es una prueba

const fail = message => Object.assign(new Error(message), { statusCode: 502 });

const fetchJson = async url => {
  let response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(20000) });
  } catch {
    throw fail('El servidor de carreras no responde. Probá de nuevo en un momento.');
  }
  if (response.status === 429) throw fail('El servidor de carreras pide esperar un momento. Probá de nuevo en un minuto.');
  if (!response.ok) throw fail(`El servidor de carreras respondió con un error (${response.status}).`);
  try {
    return await response.json();
  } catch {
    throw fail('El servidor de carreras no devolvió una lista de resultados válida.');
  }
};

const isAdminName = name => /^admin( cadpo)?$/i.test(String(name || '').trim().replace(/\s+/g, ' '));
const lapsOf = row => Math.max(0, Number(row.NumLaps) || 0);

// Minutos girados por el auto que más tiempo estuvo en pista: en una clasificación completa son casi los configurados.
const drivenMinutes = data => {
  const byCar = new Map();
  (Array.isArray(data.Laps) ? data.Laps : []).forEach(lap => byCar.set(lap.CarId, (byCar.get(lap.CarId) || 0) + (Number(lap.LapTime) || 0)));
  return Math.max(0, ...byCar.values()) / 60000;
};

const summarize = (file, data) => {
  const rows = (Array.isArray(data.Result) ? data.Result : []).filter(row => row?.DriverName && !isAdminName(row.DriverName));
  return {
    fileName: file.fileName,
    type: file.type,
    date: file.date,
    track: String(data.TrackName || ''),
    trackConfig: String(data.TrackConfig || ''),
    drivers: rows.filter(row => lapsOf(row) > 0).length,
    leaderLaps: Math.max(0, ...rows.map(lapsOf)),
    totalLaps: rows.reduce((total, row) => total + lapsOf(row), 0),
    plannedLaps: file.type === 'RACE' ? Number(data.SessionConfig?.laps) || 0 : 0,
    plannedMinutes: file.type === 'QUALIFY' ? Number(data.SessionConfig?.time) || 0 : 0,
    drivenMinutes: drivenMinutes(data),
    data: {
      Type: data.Type,
      Date: data.Date,
      EventName: data.EventName,
      TrackName: data.TrackName,
      TrackConfig: data.TrackConfig,
      Cars: (Array.isArray(data.Cars) ? data.Cars : []).map(car => ({ CarId: car.CarId, Model: car.Model, Driver: { Name: car.Driver?.Name, Guid: car.Driver?.Guid } })),
      // Los toques prueban que un auto estuvo en pista aunque no haya completado ninguna vuelta.
      Events: (file.type === 'RACE' && Array.isArray(data.Events) ? data.Events : []).filter(event => /^COLLISION/.test(event?.Type))
        .map(event => ({ Type: event.Type, CarId: event.CarId, OtherCarId: event.OtherCarId, Driver: { Name: event.Driver?.Name }, OtherDriver: { Name: event.OtherDriver?.Name } })),
      Result: rows,
    },
  };
};

// Recibe las tandas de la noche y devuelve una por cada etapa, o null si no se puede saber con seguridad.
const matchSessions = sessions => {
  const attendance = Math.max(0, ...sessions.map(session => session.drivers));
  const valid = sessions
    .filter(session => session.drivers > 0 && session.drivers >= attendance * MIN_ATTENDANCE)
    .filter(session => session.leaderLaps >= session.plannedLaps * MIN_PROGRESS && session.drivenMinutes >= session.plannedMinutes * MIN_PROGRESS)
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));

  // Tandas seguidas del mismo tipo son un reinicio: vale la más completa y, si empatan, la última.
  const stages = [];
  valid.forEach(session => {
    const current = stages.at(-1);
    if (current?.type !== session.type) stages.push(session);
    else if (session.totalLaps >= current.totalLaps) stages[stages.length - 1] = session;
  });

  // Después de la Final el servidor puede volver a abrir una clasificación.
  if (stages.length === SESSION_ORDER.length + 1 && stages.at(-1).type === 'QUALIFY') stages.pop();

  const complete = stages.length === SESSION_ORDER.length
    && stages.every((session, index) => session.type === SESSION_ORDER[index].type && session.track === stages[0].track && session.trackConfig === stages[0].trackConfig);
  return complete ? Object.fromEntries(stages.map((session, index) => [SESSION_ORDER[index].key, session])) : null;
};

// `start` es el comienzo de la fecha en milisegundos.
const findEventSessions = async ({ host, port, server, start }) => {
  const base = `http://${host}:${port}`;
  const query = `server=${encodeURIComponent(server)}`;
  const files = [];
  for (let page = 0, pages = 1; page < Math.min(pages, MAX_PAGES); page += 1) {
    const list = await fetchJson(`${base}/api/results/list.json?${query}&page=${page}`);
    pages = Number(list.num_pages) || 1;
    const results = Array.isArray(list.results) ? list.results : [];
    results.forEach(item => {
      const date = Date.parse(item.date);
      const fileName = String(item.results_json_url || '').split('/').pop();
      if (!['QUALIFY', 'RACE'].includes(item.session_type) || date < start || date > start + EVENT_WINDOW_MS) return;
      if (!/^[\w-]+\.json$/.test(fileName)) return;
      files.push({ fileName, type: item.session_type, date: item.date });
    });
    // La lista viene de la más nueva a la más vieja
    if (!results.length || Date.parse(results.at(-1).date) < start) break;
  }

  const sessions = [];
  for (const file of files.slice(0, MAX_FILES)) {
    sessions.push(summarize(file, await fetchJson(`${base}/results/download/${file.fileName}?${query}`)));
  }
  return { found: sessions.length, sessions: matchSessions(sessions) };
};

module.exports = { findEventSessions, matchSessions, summarize };
