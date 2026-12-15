const pool = require('../config/db');
const ensureResultAchievements = require('../utils/ensureResultAchievements');
const ensureChampionshipExclusions = require('../utils/ensureChampionshipExclusions');

const pointsExpression = alias => `
  COALESCE(${alias}.presentismo, 0)
  + COALESCE(${alias}.pts_qualy_sprint, 0)
  + COALESCE(${alias}.pts_sprint, 0)
  + COALESCE(${alias}.pts_qualy_final, 0)
  + COALESCE(${alias}.pts_final, 0)
`;

const winsExpression = alias => `
  (CASE WHEN ${alias}.ganador_final = 1 OR TRIM(${alias}.pos_final) = '1' THEN 1 ELSE 0 END)
`;

const seriesWinsExpression = alias => `
  (CASE WHEN ${alias}.ganador_sprint = 1 OR TRIM(${alias}.pos_sprint) = '1' THEN 1 ELSE 0 END)
`;

const polesExpression = alias => `
  (CASE WHEN ${alias}.pole_sprint = 1 OR TRIM(${alias}.pos_qualy_sprint) = '1' THEN 1 ELSE 0 END)
  + (CASE WHEN ${alias}.pole_final = 1 OR TRIM(${alias}.pos_qualy_final) = '1' THEN 1 ELSE 0 END)
`;

const podiumsExpression = alias => `
  (CASE WHEN TRIM(${alias}.pos_final) IN ('1', '2', '3') THEN 1 ELSE 0 END)
`;

const getTopChampions = champions => {
  const drivers = new Map();
  champions.forEach(champion => {
    const key = String(champion.idpiloto);
    const current = drivers.get(key) || {
      id: champion.idpiloto,
      nombre: champion.nombre,
      ig: champion.ig,
      titulos: 0,
      categoria: champion.categoria,
      categoria_logo: champion.categoria_logo,
      anio: champion.anio,
      ultima_fecha: champion.ultima_fecha,
    };
    current.titulos += 1;
    if (new Date(champion.ultima_fecha) > new Date(current.ultima_fecha)) {
      current.categoria = champion.categoria;
      current.categoria_logo = champion.categoria_logo;
      current.anio = champion.anio;
      current.ultima_fecha = champion.ultima_fecha;
    }
    drivers.set(key, current);
  });
  return [...drivers.values()]
    .sort((a, b) => b.titulos - a.titulos || new Date(b.ultima_fecha) - new Date(a.ultima_fecha) || a.nombre.localeCompare(b.nombre));
};

const getCalculatedChampions = async () => {
  const [scores] = await pool.query(`
    SELECT r.idcampeonato, r.idpiloto, p.nombre, p.ig,
           c.temporada, c.anio, cat.categoria, cat.logo AS categoria_logo,
           ROUND(SUM(${pointsExpression('r')}), 2) AS puntos,
           SUM(${winsExpression('r')}) AS victorias,
           MAX(COALESCE(r.campeon, 0)) AS campeon_marcado,
           dates.ultima_fecha
    FROM resultados r
    JOIN pilotos p ON p.id = r.idpiloto
    JOIN campeonatos c ON c.id = r.idcampeonato
    JOIN categorias cat ON cat.id = c.idcategoria
    JOIN (
      SELECT idcampeonato, MAX(fecha) AS ultima_fecha
      FROM calendario
      GROUP BY idcampeonato
    ) dates ON dates.idcampeonato = r.idcampeonato
    WHERE dates.ultima_fecha < NOW()
    GROUP BY r.idcampeonato, r.idpiloto, p.id, c.id, cat.id, dates.ultima_fecha
    ORDER BY dates.ultima_fecha DESC, puntos DESC, victorias DESC, r.idpiloto ASC
  `);

  const championships = new Map();
  scores.forEach(score => {
    const key = String(score.idcampeonato);
    if (!championships.has(key)) championships.set(key, []);
    championships.get(key).push(score);
  });
  return [...championships.values()].map(entries => entries.find(entry => Number(entry.campeon_marcado) === 1) || entries[0]);
};

// Títulos cargados a mano en Administración: campeones de épocas cuyos resultados se perdieron.
// Suman en la tabla de títulos y en la ficha del piloto, sin resultados detrás.
let manualTitlesSchema;
const ensureManualTitles = () => {
  if (!manualTitlesSchema) {
    manualTitlesSchema = pool.query(`
      CREATE TABLE IF NOT EXISTS titulos_manuales (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT,
        idpiloto INT NOT NULL,
        idcategoria INT NULL,
        categoria_texto VARCHAR(120) NULL,
        anio SMALLINT UNSIGNED NOT NULL,
        detalle VARCHAR(160) NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_titulos_manuales_piloto (idpiloto)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `).catch(error => { manualTitlesSchema = null; throw error; });
  }
  return manualTitlesSchema;
};

const readManualTitles = async () => {
  await ensureManualTitles();
  const [rows] = await pool.query(`
    SELECT t.id, t.idpiloto, t.idcategoria, t.categoria_texto, t.anio, t.detalle,
           p.nombre, p.ig, cat.categoria, cat.logo AS categoria_logo
    FROM titulos_manuales t
    JOIN pilotos p ON p.id = t.idpiloto
    LEFT JOIN categorias cat ON cat.id = t.idcategoria
    ORDER BY t.anio DESC, p.nombre ASC
  `);
  return rows;
};

// Mismo formato que los campeones calculados, para mezclarlos en las tablas.
const getManualChampions = async () => (await readManualTitles()).map(row => ({
  idcampeonato: `manual-${row.id}`,
  idpiloto: row.idpiloto,
  nombre: row.nombre,
  ig: row.ig,
  temporada: null,
  anio: row.anio,
  categoria: row.categoria || row.categoria_texto || 'Campeonato',
  categoria_logo: row.categoria_logo || null,
  puntos: null,
  victorias: null,
  ultima_fecha: new Date(`${row.anio}-12-31T12:00:00`),
  detalle: row.detalle || '',
  manual: true,
}));

const getAllChampions = async () => {
  const [calculated, manual] = await Promise.all([getCalculatedChampions(), getManualChampions()]);
  return [...calculated, ...manual].sort((a, b) => new Date(b.ultima_fecha) - new Date(a.ultima_fecha));
};

const listManualTitles = async (req, res, next) => {
  try {
    res.json({ data: await readManualTitles() });
  } catch (error) {
    next(error);
  }
};

const createManualTitle = async (req, res, next) => {
  try {
    const idpiloto = Number(req.body?.idpiloto);
    const idcategoria = req.body?.idcategoria ? Number(req.body.idcategoria) : null;
    const categoriaTexto = String(req.body?.categoria_texto || '').trim().slice(0, 120);
    const anio = Number(req.body?.anio);
    const detalle = String(req.body?.detalle || '').trim().slice(0, 160);
    if (!Number.isInteger(idpiloto) || idpiloto < 1) return res.status(400).json({ error: 'Elegí un piloto' });
    if (!Number.isInteger(anio) || anio < 1990 || anio > new Date().getFullYear() + 1) return res.status(400).json({ error: 'Año inválido' });
    if (idcategoria === null && !categoriaTexto) return res.status(400).json({ error: 'Elegí una categoría o escribí el nombre del campeonato' });
    if (idcategoria !== null && (!Number.isInteger(idcategoria) || idcategoria < 1)) return res.status(400).json({ error: 'Categoría inválida' });
    await ensureManualTitles();
    const [[driver]] = await pool.query('SELECT id FROM pilotos WHERE id = ?', [idpiloto]);
    if (!driver) return res.status(404).json({ error: 'Piloto no encontrado' });
    await pool.query(
      'INSERT INTO titulos_manuales (idpiloto, idcategoria, categoria_texto, anio, detalle) VALUES (?, ?, ?, ?, ?)',
      [idpiloto, idcategoria, idcategoria ? null : categoriaTexto, anio, detalle || null],
    );
    res.status(201).json({ data: await readManualTitles() });
  } catch (error) {
    next(error);
  }
};

const removeManualTitle = async (req, res, next) => {
  try {
    await ensureManualTitles();
    const [result] = await pool.query('DELETE FROM titulos_manuales WHERE id = ?', [Number(req.params.id)]);
    if (!result.affectedRows) return res.status(404).json({ error: 'Título no encontrado' });
    res.json({ data: await readManualTitles() });
  } catch (error) {
    next(error);
  }
};

const getRanking = (expression, having) => pool.query(`
  SELECT p.id, p.nombre, p.ig, p.nacionalidad,
         SUM(${winsExpression('r')}) AS victorias,
         SUM(${polesExpression('r')}) AS poles,
         SUM(${podiumsExpression('r')}) AS podios,
         SUM(${seriesWinsExpression('r')}) AS series_ganadas,
         COUNT(*) AS carreras,
         ROUND(SUM(${pointsExpression('r')}), 2) AS puntos,
         COUNT(DISTINCT r.idcampeonato) AS campeonatos,
         ${expression} AS valor
  FROM resultados r
  JOIN pilotos p ON p.id = r.idpiloto
  GROUP BY p.id
  HAVING ${having}
  ORDER BY valor DESC, victorias DESC, puntos DESC, p.nombre ASC
  LIMIT 10
`);

const getOverview = async (req, res, next) => {
  try {
    await ensureResultAchievements();
    const [
      [[summary]],
      [[resultTotals]],
      [topWinners],
      [topPodiums],
      [topPoles],
      [topRaces],
      [racesByYear],
      [topCircuits],
      [categories],
      champions,
    ] = await Promise.all([
      pool.query(`
        SELECT
          (SELECT COUNT(*) FROM calendario WHERE fecha < NOW()) AS carreras_disputadas,
          (SELECT COUNT(DISTINCT idcampeonato) FROM calendario WHERE fecha < NOW()) AS campeonatos_disputados,
          (SELECT COUNT(*) FROM pilotos) AS pilotos_cargados,
          (SELECT COUNT(DISTINCT ci.nombre, ci.localidad) FROM calendario cal JOIN circuitos ci ON ci.id = cal.idcircuito WHERE cal.fecha < NOW()) AS circuitos_visitados,
          (SELECT COUNT(DISTINCT c.idcategoria) FROM campeonatos c
            WHERE EXISTS (SELECT 1 FROM calendario cal WHERE cal.idcampeonato = c.id AND cal.fecha < NOW())) AS categorias,
          (SELECT COUNT(DISTINCT YEAR(fecha)) FROM calendario WHERE fecha < NOW()) AS temporadas,
          (SELECT MIN(fecha) FROM calendario WHERE fecha < NOW()) AS fecha_inicio
      `),
      pool.query(`
        SELECT
          COUNT(*) AS participaciones,
          COUNT(DISTINCT r.idpiloto) AS pilotos_con_carreras,
          COUNT(DISTINCT CASE WHEN ${winsExpression('r')} = 1 THEN r.idpiloto END) AS pilotos_ganadores,
          COUNT(DISTINCT CASE WHEN ${podiumsExpression('r')} = 1 THEN r.idpiloto END) AS pilotos_con_podio,
          SUM(${polesExpression('r')}) AS poles,
          SUM(${seriesWinsExpression('r')}) AS series,
          SUM(${winsExpression('r')}) AS finales_ganadas,
          ROUND(SUM(${pointsExpression('r')})) AS puntos
        FROM resultados r
      `),
      getRanking(`SUM(${winsExpression('r')})`, 'valor > 0'),
      getRanking(`SUM(${podiumsExpression('r')})`, 'valor > 0'),
      getRanking(`SUM(${polesExpression('r')})`, 'valor > 0'),
      getRanking('COUNT(*)', 'valor > 0'),
      pool.query(`
        SELECT YEAR(cal.fecha) AS anio,
               COUNT(*) AS carreras,
               COUNT(DISTINCT cal.idcampeonato) AS campeonatos
        FROM calendario cal
        WHERE cal.fecha < NOW()
        GROUP BY YEAR(cal.fecha)
        ORDER BY anio ASC
      `),
      pool.query(`
        -- Cada variante del mismo autódromo (mismo nombre y localidad) suma en un solo circuito.
        SELECT MIN(ci.id) AS id, MIN(ci.nombre) AS nombre, MIN(ci.pais) AS pais, MIN(NULLIF(ci.imagen, '')) AS imagen, COUNT(*) AS carreras
        FROM calendario cal
        JOIN circuitos ci ON ci.id = cal.idcircuito
        WHERE cal.fecha < NOW()
        GROUP BY ci.nombre, ci.localidad
        ORDER BY carreras DESC, nombre ASC
        LIMIT 8
      `),
      pool.query(`
        SELECT cat.id, cat.categoria, cat.logo,
               COUNT(DISTINCT cal.idcampeonato) AS campeonatos,
               COUNT(*) AS carreras,
               (SELECT COUNT(DISTINCT r.idpiloto) FROM resultados r
                 JOIN campeonatos c2 ON c2.id = r.idcampeonato
                 WHERE c2.idcategoria = cat.id) AS pilotos
        FROM calendario cal
        JOIN campeonatos c ON c.id = cal.idcampeonato
        JOIN categorias cat ON cat.id = c.idcategoria
        WHERE cal.fecha < NOW()
        GROUP BY cat.id
        ORDER BY carreras DESC, cat.categoria ASC
      `),
      getAllChampions(),
    ]);

    res.json({
      data: {
        summary: {
          ...summary,
          ...resultTotals,
          campeones_distintos: new Set(champions.map(champion => String(champion.idpiloto))).size,
          titulos_definidos: champions.length,
        },
        topWinners,
        topPodiums,
        topPoles,
        topRaces,
        racesByYear,
        topCircuits,
        categories,
        topChampions: getTopChampions(champions),
        champions,
      },
    });
  } catch (error) {
    next(error);
  }
};

const searchDrivers = async (req, res, next) => {
  try {
    await ensureResultAchievements();
    const search = String(req.query.search || '').trim();
    if (search.length < 2) return res.json({ data: [] });
    const [rows] = await pool.query(`
      SELECT id, nombre, localidad, provincia, nacionalidad, ig
      FROM pilotos
      WHERE nombre LIKE ? OR ig LIKE ?
      ORDER BY nombre ASC
      LIMIT 10
    `, [`%${search}%`, `%${search.replace(/^@+/, '')}%`]);
    res.json({ data: rows });
  } catch (error) {
    next(error);
  }
};

const parsePosition = value => {
  const position = Number(String(value ?? '').trim());
  return Number.isInteger(position) && position > 0 ? position : null;
};

const getDriverStatistics = async (req, res, next) => {
  try {
    await ensureResultAchievements();
    await ensureChampionshipExclusions();
    const driverId = Number(req.params.id);
    // El teléfono no se publica: es un dato de contacto privado del piloto.
    const [[driver]] = await pool.query(`
      SELECT id, nombre, localidad, provincia, nacionalidad, steam, ig
      FROM pilotos WHERE id = ?
    `, [driverId]);
    if (!driver) return res.status(404).json({ error: 'Piloto no encontrado' });

    const [[[totals]], [history], [races], champions] = await Promise.all([
      pool.query(`
        SELECT COUNT(DISTINCT idcampeonato, ronda) AS carreras_disputadas,
               COUNT(DISTINCT idcampeonato) AS campeonatos_disputados,
               SUM(${polesExpression('r')}) AS poles,
               SUM(${winsExpression('r')}) AS victorias,
               SUM(${podiumsExpression('r')}) AS podios,
               SUM(${seriesWinsExpression('r')}) AS series_ganadas,
               ROUND(SUM(${pointsExpression('r')}), 2) AS puntos,
               MIN(r.fecha) AS debut, MAX(r.fecha) AS ultima_carrera
        FROM resultados r
        WHERE idpiloto = ?
      `, [driverId]),
      pool.query(`
        SELECT r.idcampeonato, c.temporada, c.anio, cat.categoria,
               cat.logo AS categoria_logo, MAX(r.fecha) AS ultima_fecha,
               COUNT(DISTINCT r.ronda) AS carreras,
               SUM(${polesExpression('r')}) AS poles,
               SUM(${winsExpression('r')}) AS victorias,
               SUM(${podiumsExpression('r')}) AS podios,
               SUM(${seriesWinsExpression('r')}) AS series_ganadas,
               ROUND(SUM(${pointsExpression('r')}), 2) AS puntos,
               (SELECT MAX(cal.fecha) FROM calendario cal WHERE cal.idcampeonato = r.idcampeonato) AS cierre
        FROM resultados r
        JOIN campeonatos c ON c.id = r.idcampeonato
        JOIN categorias cat ON cat.id = c.idcategoria
        WHERE r.idpiloto = ?
        GROUP BY r.idcampeonato, c.id, cat.id
        ORDER BY ultima_fecha DESC, c.anio DESC
      `, [driverId]),
      pool.query(`
        SELECT r.idcampeonato, r.ronda, r.fecha, r.idcircuito, ci.nombre AS circuito, ci.variante, ci.pais,
               cat.categoria, cat.logo AS categoria_logo, c.temporada,
               r.pos_qualy_final, r.pos_sprint, r.pos_final,
               ${winsExpression('r')} AS victoria,
               ROUND(${pointsExpression('r')}, 2) AS puntos
        FROM resultados r
        JOIN campeonatos c ON c.id = r.idcampeonato
        JOIN categorias cat ON cat.id = c.idcategoria
        LEFT JOIN circuitos ci ON ci.id = r.idcircuito
        WHERE r.idpiloto = ?
        ORDER BY r.fecha DESC, r.ronda DESC
      `, [driverId]),
      getAllChampions(),
    ]);

    // Posición final del piloto en la tabla de cada campeonato que corrió.
    const championshipIds = history.map(item => Number(item.idcampeonato));
    const standingPositions = new Map();
    if (championshipIds.length) {
      const [[scores], [excluded]] = await Promise.all([
        pool.query(`
          SELECT r.idcampeonato, r.idpiloto, ROUND(SUM(${pointsExpression('r')}), 2) AS puntos, SUM(${winsExpression('r')}) AS victorias
          FROM resultados r
          WHERE r.idcampeonato IN (?)
          GROUP BY r.idcampeonato, r.idpiloto
        `, [championshipIds]),
        pool.query('SELECT idcampeonato, idpiloto FROM campeonato_pilotos_excluidos WHERE idcampeonato IN (?)', [championshipIds]),
      ]);
      const excludedKeys = new Set(excluded.map(item => `${item.idcampeonato}-${item.idpiloto}`));
      const byChampionship = new Map();
      scores.forEach(score => {
        if (excludedKeys.has(`${score.idcampeonato}-${score.idpiloto}`)) return;
        const key = String(score.idcampeonato);
        if (!byChampionship.has(key)) byChampionship.set(key, []);
        byChampionship.get(key).push(score);
      });
      byChampionship.forEach((entries, key) => {
        entries.sort((a, b) => Number(b.puntos) - Number(a.puntos) || Number(b.victorias) - Number(a.victorias) || Number(a.idpiloto) - Number(b.idpiloto));
        const index = entries.findIndex(entry => Number(entry.idpiloto) === driverId);
        standingPositions.set(key, { posicion: index >= 0 ? index + 1 : null, participantes: entries.length });
      });
      excluded.filter(item => Number(item.idpiloto) === driverId)
        .forEach(item => standingPositions.set(String(item.idcampeonato), { posicion: null, participantes: byChampionship.get(String(item.idcampeonato))?.length || 0, excluido: true }));
    }

    // Distribución de llegadas en las finales y circuitos donde ganó.
    const finishes = races.map(race => parsePosition(race.pos_final)).filter(Boolean);
    const distribution = Array.from({ length: 10 }, (_, index) => ({ posicion: String(index + 1), cantidad: 0 }));
    distribution.push({ posicion: '11+', cantidad: 0 });
    finishes.forEach(position => { distribution[Math.min(position, 11) - 1].cantidad += 1; });
    const circuitWins = new Map();
    races.filter(race => Number(race.victoria) === 1 && race.idcircuito).forEach(race => {
      const key = String(race.idcircuito);
      const current = circuitWins.get(key) || { idcircuito: race.idcircuito, circuito: race.circuito, variante: race.variante, pais: race.pais, victorias: 0 };
      current.victorias += 1;
      circuitWins.set(key, current);
    });

    const wonChampionships = new Set(
      champions.filter(champion => Number(champion.idpiloto) === driverId).map(champion => String(champion.idcampeonato)),
    );
    const now = Date.now();
    res.json({
      data: {
        driver,
        totals: {
          carreras_disputadas: Number(totals.carreras_disputadas || 0),
          campeonatos_disputados: Number(totals.campeonatos_disputados || 0),
          poles: Number(totals.poles || 0),
          victorias: Number(totals.victorias || 0),
          podios: Number(totals.podios || 0),
          series_ganadas: Number(totals.series_ganadas || 0),
          puntos: Number(totals.puntos || 0),
          campeonatos_ganados: wonChampionships.size,
          debut: totals.debut || null,
          ultima_carrera: totals.ultima_carrera || null,
          finales_completadas: finishes.length,
          mejor_llegada: finishes.length ? Math.min(...finishes) : null,
          promedio_llegada: finishes.length ? Math.round((finishes.reduce((sum, value) => sum + value, 0) / finishes.length) * 10) / 10 : null,
        },
        finishDistribution: distribution,
        // Títulos cargados a mano: no tienen resultados en la web.
        manualTitles: champions.filter(champion => champion.manual && Number(champion.idpiloto) === driverId).map(({ idcampeonato, categoria, categoria_logo, anio, detalle }) => ({ id: idcampeonato, categoria, categoria_logo, anio, detalle })),
        circuitWins: [...circuitWins.values()].sort((a, b) => b.victorias - a.victorias || String(a.circuito).localeCompare(String(b.circuito), 'es')).slice(0, 8),
        recentRaces: races.slice(0, 8).map(({ victoria, ...race }) => ({ ...race, victoria: Number(victoria) === 1 })),
        championships: history.map(({ cierre, ...item }) => ({
          ...item,
          campeon: wonChampionships.has(String(item.idcampeonato)),
          en_curso: !cierre || new Date(cierre).getTime() >= now,
          ...(standingPositions.get(String(item.idcampeonato)) || { posicion: null, participantes: 0 }),
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { getOverview, searchDrivers, getDriverStatistics, listManualTitles, createManualTitle, removeManualTitle };
