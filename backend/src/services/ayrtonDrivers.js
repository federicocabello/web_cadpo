// Lo que Ayrton sabe de los pilotos: el mismo cálculo de la página de Estadísticas, hecho en el momento.
const pool = require('../config/db');
const { loadDriverStatistics, loadOverview } = require('../controllers/statisticsController');

const NAMES_TTL_MS = 5 * 60 * 1000;
const MAX_DRIVERS = 3;
let namesCache = { loadedAt: 0, drivers: [] };

const fold = value => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

const loadNames = async () => {
  if (Date.now() - namesCache.loadedAt < NAMES_TTL_MS) return namesCache.drivers;
  const [rows] = await pool.query(`
    SELECT p.id, p.nombre, p.ig, (SELECT COUNT(*) FROM resultados r WHERE r.idpiloto = p.id) AS carreras
    FROM pilotos p
  `);
  const drivers = rows.map(row => ({ ...row, carreras: Number(row.carreras), words: fold(row.nombre).split(' ').filter(word => word.length >= 2 && !['de', 'del', 'la', 'di'].includes(word)) }));
  namesCache = { loadedAt: Date.now(), drivers };
  return drivers;
};

// Palabras de las preguntas que también son apellidos o se parecen a uno.
const commonWords = new Set(['campo', 'cruz', 'paz', 'leon', 'costa', 'rosario', 'parana', 'toledo', 'mercedes', 'ford', 'gano', 'ganar', 'carrera', 'fecha', 'corto', 'blanco', 'rojo',
  'galvez', 'mouras', 'cabalen', 'rafaela', 'viedma', 'clase', 'torino', 'fiat', 'final', 'ultima', 'primera', 'segunda', 'tercera', 'piloto', 'tiene', 'quien', 'cuantas', 'cuantos', 'cuando', 'victoria', 'victorias',
  'puntos', 'poles', 'podios', 'puesto', 'puesta', 'mejor', 'todas', 'todos', 'torneo', 'server', 'servidor', 'auto', 'autos', 'barra', 'goma', 'gomas', 'comba', 'curva', 'curvas', 'freno', 'frenos', 'altura', 'precio', 'sprint']);

// Una letra de más, de menos o cambiada: "Salamen" / "Zalamen", "Cabelo".
const nearlyEqual = (a, b) => {
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let start = 0;
  while (start < a.length && a[start] === b[start]) start += 1;
  let end = 0;
  while (end < Math.min(a.length, b.length) - start && a.at(-1 - end) === b.at(-1 - end)) end += 1;
  return Math.max(a.length, b.length) - start - end <= 1;
};

// "Autódromo Rosendo Hernández" o "Santiago del Estero" son lugares, no pilotos.
const withoutPlaces = text => text
  .replace(/\b(?:autodromo|circuito)(?: (?:de|del|la|el))* \w+ \w+/g, ' ')
  .replace(/\b(?:santiago del estero|san juan|santa rosa|san luis|rio cuarto|san nicolas|san martin)\b/g, ' ');

const matchNames = (question, drivers) => {
  const words = withoutPlaces(fold(question)).split(' ').filter(word => word.length >= 2);
  if (!words.length) return null;
  const scored = drivers.map(driver => {
    let exact = 0;
    let similar = 0;
    let surname = false;
    let distinctive = false;
    driver.words.forEach((word, index) => {
      const hit = words.includes(word);
      const near = !hit && words.some(item => !commonWords.has(item) && nearlyEqual(item, word));
      if (!hit && !near) return;
      if (hit) exact += 1; else similar += 1;
      if (index > 0) surname = true;
      if (!commonWords.has(word) && word.length >= 3) distinctive = true;
    });
    return { ...driver, found: exact + similar, exact, surname, distinctive };
  }).filter(driver => driver.found && driver.distinctive);

  // Nombre y apellido: son esos. Solo el apellido: también, si no hay muchos iguales. Solo el nombre: hay que preguntar cuál.
  const order = (a, b) => b.found - a.found || b.exact - a.exact || b.carreras - a.carreras;
  const full = scored.filter(driver => driver.found >= 2).sort(order);
  if (full.length) {
    const best = full.filter(driver => driver.found === full[0].found || driver.found === driver.words.length);
    const exact = best.filter(driver => driver.exact === driver.found);
    const chosen = exact.length ? exact : best;
    return chosen.length > MAX_DRIVERS ? { drivers: [], candidates: chosen } : { drivers: chosen, candidates: [] };
  }
  const bySurname = scored.filter(driver => driver.surname);
  const exactSurname = bySurname.filter(driver => driver.exact);
  // Un apellido parecido solo sirve si se pregunta por un piloto: "curva" no es Currá.
  const surnames = (exactSurname.length ? exactSurname : driverSubject.test(fold(question)) ? bySurname : []).sort(order);
  if (surnames.length && surnames.length <= MAX_DRIVERS) return { drivers: surnames, candidates: [] };
  if (surnames.length) return { drivers: [], candidates: surnames };
  const firstNames = scored.filter(driver => driver.exact).sort(order);
  return firstNames.length ? { drivers: firstNames.length === 1 ? firstNames : [], candidates: firstNames.length > 1 ? firstNames : [], onlyFirstName: true } : null;
};

const driverSubject = /\b(gano|ganado|ganadas?|victorias?|triunfos?|poles?|podios?|series?|titulos?|campeon|campeonatos?|carreras?|corrio|corrido|debut|debuto|puntos|puesto|posicion|circuitos?|sanciones|sancion|estadisticas?|numeros|quien es|mejor|ultim[ao])\b/;
const followUp = /^(y|pero|entonces|o|cuant[oa]s?|cual|cuando|donde|en que|que)\b|\b(ese|el mismo|su|sus)\b/;
const rankingSubject = /\b(mas|mayor|ranking|record|records|historic[ao]s?|top|maxim[ao]|quienes)\b.*\b(gano|ganaron|ganador|ganadores|victorias?|triunfos?|poles?|podios?|titulos?|campeon|campeones|campeonatos|carreras)\b|\b(victorias?|poles?|podios?|titulos?|carreras|ganador)\b.*\b(mas|ranking|record|historic[ao]s?)\b/;

// Pilotos de los que habla la pregunta; "¿y cuántas poles tiene?" sigue con el último nombrado.
const findDrivers = async (question, history) => {
  const drivers = await loadNames();
  const text = fold(question);
  const direct = matchNames(question, drivers);
  // Un nombre de pila suelto ("Santiago", "Franco") solo cuenta si además se pregunta algo de un piloto.
  if (direct && (!direct.onlyFirstName || driverSubject.test(text))) return direct;
  if (rankingSubject.test(text) || text.length > 120 || !followUp.test(text) || !driverSubject.test(text)) return null;
  if (/\b(quien|quienes|proxim[ao]|tabla)\b/.test(text)) return null;
  const previous = (Array.isArray(history) ? history : []).filter(message => message?.role === 'user').slice(-3).reverse();
  for (const message of previous) {
    const match = matchNames(message.content, drivers);
    if (match && !match.onlyFirstName) return match;
  }
  return null;
};

const formatDate = value => {
  const [year, month, day] = String(value || '').slice(0, 10).split('-');
  return day ? `${day}/${month}/${year}` : 'sin fecha';
};

const describeRace = race => `${formatDate(race.fecha)}, ${race.categoria} T${race.temporada}, fecha ${race.ronda}, ${race.circuito || 'circuito sin cargar'}${race.variante ? ` (${race.variante})` : ''}`;

const describeDriver = ({ data, races }, detailed) => {
  const { driver, totals, championships } = data;
  // Las fechas con resultados todavía ocultos no se cuentan una por una.
  const shown = races.filter(race => Number(race.resultados_visibles ?? 1) !== 0);
  const wins = shown.filter(race => Number(race.victoria) === 1);
  const pole = shown.find(race => Number(race.poles) > 0);
  const series = shown.find(race => Number(race.serie_ganada) === 1);
  const podium = shown.find(race => ['1', '2', '3'].includes(String(race.pos_final ?? '').trim()));
  const titles = championships.filter(item => item.campeon);
  const place = [driver.localidad, driver.provincia].filter(Boolean).join(', ');
  if (!totals.carreras_disputadas) return `## ${driver.nombre}\n${place ? `De ${place}. ` : ''}Todavía no tiene carreras corridas en CADPO.`;
  return [
    `## ${driver.nombre}`,
    place ? `De ${place}.` : '',
    `Totales: ${totals.carreras_disputadas} carreras, ${totals.victorias} victorias (finales ganadas), ${totals.podios} podios, ${totals.poles} poles, ${totals.series_ganadas} sprints ganados, ${totals.puntos} puntos, ${totals.campeonatos_disputados} campeonatos corridos, ${totals.campeonatos_ganados} títulos.`,
    `Debut: ${formatDate(totals.debut)}. Última carrera: ${shown[0] ? `${describeRace(shown[0])}${shown[0].pos_final ? `, terminó ${shown[0].pos_final}` : ''}` : 'sin datos'}.`,
    totals.mejor_llegada ? `Mejor llegada: ${totals.mejor_llegada}. Promedio de llegada: ${totals.promedio_llegada}.` : '',
    `ÚLTIMA VICTORIA (última fecha que ganó): ${wins[0] ? describeRace(wins[0]) : 'nunca ganó una final'}.`,
    `Último podio: ${podium ? `${describeRace(podium)}, terminó ${podium.pos_final}` : 'ninguno'}.`,
    `Última pole: ${pole ? describeRace(pole) : 'ninguna'}.`,
    `Último sprint ganado: ${series ? describeRace(series) : 'ninguno'}.`,
    `Títulos: ${titles.length ? titles.map(item => `${item.categoria} T${item.temporada} (${item.anio})`).join('; ') : 'ninguno'}.`,
    wins.length > 1 ? `Victorias, de la más nueva a la más vieja:\n${wins.slice(0, detailed ? 50 : 5).map(race => `- ${describeRace(race)}`).join('\n')}` : '',
    `Campeonatos, del más nuevo al más viejo:\n${championships.slice(0, detailed ? 15 : 5).map(item => `- ${item.categoria} T${item.temporada} (${item.anio})${item.en_curso ? ', en curso' : ''}: ${item.campeon ? 'campeón' : item.posicion ? `puesto ${item.posicion} de ${item.participantes}` : 'sin puesto'}, ${item.puntos} puntos, ${item.victorias} victorias, ${item.podios} podios, ${item.poles} poles`).join('\n')}`,
  ].filter(Boolean).join('\n');
};

const describeRankings = async () => {
  const overview = await loadOverview();
  const list = (title, rows, field = 'valor') => `${title}: ${rows.slice(0, 10).map((row, index) => `${index + 1}) ${row.nombre} ${row[field]}`).join(', ')}.`;
  return [
    '## Rankings históricos de CADPO',
    list('Más victorias', overview.topWinners),
    list('Más podios', overview.topPodiums),
    list('Más poles', overview.topPoles),
    list('Más carreras corridas', overview.topRaces),
    list('Más títulos', overview.topChampions, 'titulos'),
  ].join('\n');
};

// Texto con las estadísticas que hacen falta para la pregunta ('' si no habla de pilotos).
const describeDrivers = async (question, match) => {
  const parts = [];
  if (match?.drivers.length) {
    const cards = await Promise.all(match.drivers.map(driver => loadDriverStatistics(Number(driver.id))));
    parts.push(...cards.filter(Boolean).map(card => describeDriver(card, cards.length === 1)));
  }
  if (match?.candidates.length) {
    parts.push(`Hay ${match.candidates.length} pilotos que coinciden con ese nombre: ${match.candidates.slice(0, 12).map(driver => driver.nombre).join(', ')}${match.candidates.length > 12 ? ' y más' : ''}. Preguntá de cuál quiere saber, con dos o tres de ejemplo.`);
  }
  if (rankingSubject.test(fold(question)) && !match?.drivers.length) parts.push(await describeRankings());
  return parts.join('\n\n');
};

module.exports = { findDrivers, describeDrivers };
