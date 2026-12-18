// Cálculo de lastres compartido por Resultados y Administración.
// La misma regla está copiada en server_sync/web.js (calcularLastres), que pasa el lastre al servidor.

export const parseBallast = value => {
  const ballast = Number(String(value ?? 0).replace(',', '.'));
  return Number.isFinite(ballast) ? Math.trunc(ballast) : 0;
};

const parseDetails = value => {
  if (!value) return {};
  if (typeof value === 'object' && !Array.isArray(value)) return value;
  try { return JSON.parse(value) || {}; } catch { return {}; }
};

// Kilos de las sanciones de una clasificación: van dentro del detalle de cada sanción, no en una columna.
export const qualyBallast = (result, sessionKey) => (parseDetails(result?.sanciones_detalle)?.[sessionKey] || [])
  .filter(item => item && !item.noSanction)
  .reduce((total, item) => total + parseBallast(item.ballast), 0);

// Lastre de una fecha. El piloto corre la fecha con los kilos que trae de la anterior (`before`):
// - Lo que suma por resultado (Sprint y Final) se suma entero.
// - Lo que descarga por resultado nunca puede dejarlo por debajo de cero: en Sprint y en Final
//   descarga como mucho los kilos que tiene en ese momento (lo que sumó en el Sprint ya cuenta para la Final).
// - Las sanciones de la fecha (entrenamientos, clasificaciones y carreras) se suman aparte,
//   después de la descarga, así que siempre pasan a la fecha siguiente.
export const computeRoundBallast = ({ before, result, practiceKilos = 0 }) => {
  let available = Math.max(0, before);
  const discharge = nominal => {
    if (nominal >= 0) { available += nominal; return nominal; }
    const applied = Math.min(-nominal, available);
    available -= applied;
    return -applied;
  };
  const sprintNominal = parseBallast(result?.kg_sprint);
  const finalNominal = parseBallast(result?.kg_final);
  const sprint = discharge(sprintNominal);
  const final = discharge(finalNominal);
  const practice = parseBallast(practiceKilos);
  const qualySprintSanction = qualyBallast(result, 'qualy_sprint');
  const sprintSanction = parseBallast(result?.kg_sancion_sprint);
  const qualyFinalSanction = qualyBallast(result, 'qualy_final');
  const finalSanction = parseBallast(result?.kg_sancion_final);
  const delta = sprint + final + practice + qualySprintSanction + sprintSanction + qualyFinalSanction + finalSanction;
  return {
    before,
    practice,
    qualySprintSanction,
    sprint,
    sprintNominal,
    sprintSanction,
    qualyFinalSanction,
    final,
    finalNominal,
    finalSanction,
    delta,
    after: before + delta,
  };
};

// Recorre las fechas en orden. `rounds` = [{ round, result, practiceKilos }], sin la última fecha del campeonato.
export const computeDriverBallast = ({ debut = 0, rounds = [] }) => {
  let total = parseBallast(debut);
  const byRound = {};
  [...rounds].sort((a, b) => Number(a.round) - Number(b.round)).forEach(item => {
    const detail = computeRoundBallast({ before: total, result: item.result, practiceKilos: item.practiceKilos });
    byRound[String(item.round)] = detail;
    total = detail.after;
  });
  return { total, byRound };
};

// Columnas de cada fecha en las tablas de lastres, en el orden en que se corren las sesiones.
export const ballastColumns = [
  { key: 'practice', label: 'Sanc. E', title: 'Sanción de lastre en entrenamientos', sanction: true },
  { key: 'qualySprintSanction', label: 'Sanc. CS', title: 'Sanción de lastre en la Clasificación Sprint', sanction: true },
  { key: 'sprint', label: 'S', title: 'Lastre por Sprint (la descarga nunca deja al piloto con kilos negativos)', nominal: 'sprintNominal' },
  { key: 'sprintSanction', label: 'Sanc. S', title: 'Sanción de lastre en Sprint', sanction: true },
  { key: 'qualyFinalSanction', label: 'Sanc. CF', title: 'Sanción de lastre en la Clasificación Final', sanction: true },
  { key: 'final', label: 'F', title: 'Lastre por Final (la descarga nunca deja al piloto con kilos negativos)', nominal: 'finalNominal' },
  { key: 'finalSanction', label: 'Sanc. F', title: 'Sanción de lastre en Final', sanction: true },
];
