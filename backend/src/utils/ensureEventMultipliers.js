const pool = require('../config/db');

let ensurePromise = null;

const ensureEventMultipliers = async () => {
  if (!ensurePromise) {
    ensurePromise = (async () => {
      const [columns] = await pool.query('SHOW COLUMNS FROM calendario');
      const existing = new Set(columns.map(column => column.Field));
      const changes = [];
      let visibilityColumnAdded = false;
      if (!existing.has('multiplicador_sprint')) {
        changes.push('ADD COLUMN multiplicador_sprint DECIMAL(6,3) UNSIGNED NOT NULL DEFAULT 1 AFTER transmision');
      }
      if (!existing.has('multiplicador_final')) {
        changes.push('ADD COLUMN multiplicador_final DECIMAL(6,3) UNSIGNED NOT NULL DEFAULT 1 AFTER multiplicador_sprint');
      }
      if (!existing.has('resultados_visibles')) {
        // Existing dates stay published. New dates start hidden until the
        // stewards finish and an administrator explicitly publishes them.
        changes.push('ADD COLUMN resultados_visibles TINYINT(1) NOT NULL DEFAULT 1');
        visibilityColumnAdded = true;
      }
      if (!existing.has('limite_apelaciones')) {
        changes.push('ADD COLUMN limite_apelaciones DATETIME NULL');
      }
      if (!existing.has('resultados_confirmados')) {
        changes.push('ADD COLUMN resultados_confirmados TINYINT(1) NOT NULL DEFAULT 0');
      }
      // Momento en que se confirmaron los resultados (para el aviso verde de 24 horas en Resultados).
      if (!existing.has('confirmados_en')) {
        changes.push('ADD COLUMN confirmados_en DATETIME NULL');
      }
      // Momento en que se cargaron los resultados provisorios del servidor de carreras.
      const provisionalColumnAdded = !existing.has('provisorios_cargados');
      if (provisionalColumnAdded) {
        changes.push('ADD COLUMN provisorios_cargados DATETIME NULL');
      }
      // Nota de cada tanda: se muestra debajo de su encabezado en Resultados; NULL = sin nota.
      for (const column of ['nota_qualy_sprint', 'nota_sprint', 'nota_qualy_final', 'nota_final']) {
        if (!existing.has(column)) changes.push(`ADD COLUMN ${column} TEXT NULL`);
      }
      // Vueltas de cada carrera: NULL las calcula la web según el mejor tiempo; 0 indica que no se corre.
      // vueltas_obligatorias: las que hay que girar en prácticas para habilitarse; NULL = automáticas (unos 40 minutos).
      for (const column of ['vueltas_sprint', 'vueltas_final', 'vueltas_obligatorias']) {
        if (!existing.has(column)) changes.push(`ADD COLUMN ${column} SMALLINT UNSIGNED NULL`);
      }
      if (changes.length) await pool.query(`ALTER TABLE calendario ${changes.join(', ')}`);
      if (provisionalColumnAdded) {
        // Las fechas recientes ya cargadas y sin confirmar también son provisorias.
        await pool.query(`UPDATE calendario cal SET cal.provisorios_cargados = NOW()
          WHERE cal.resultados_confirmados = 0 AND cal.fecha BETWEEN NOW() - INTERVAL 30 DAY AND NOW()
            AND EXISTS (SELECT 1 FROM resultados r WHERE r.idcampeonato = cal.idcampeonato AND r.ronda = cal.ronda)`);
      }
      if (visibilityColumnAdded) {
        await pool.query('ALTER TABLE calendario MODIFY COLUMN resultados_visibles TINYINT(1) NOT NULL DEFAULT 0');
      }
    })().catch(error => {
      ensurePromise = null;
      throw error;
    });
  }
  return ensurePromise;
};

module.exports = ensureEventMultipliers;
