const pool = require('../config/db');

let schemaPromise;

// Sanciones de los entrenamientos de cada fecha, con los apercibimientos y kilos de lastre que suman al campeonato.
const ensurePracticeSanctions = () => {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS sanciones_entrenamiento (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          idcampeonato INT NOT NULL,
          ronda INT NOT NULL,
          idpiloto INT NOT NULL,
          sancion VARCHAR(500) NOT NULL,
          apercibimientos SMALLINT UNSIGNED NOT NULL DEFAULT 0,
          kilos SMALLINT NOT NULL DEFAULT 0,
          creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          KEY idx_sanciones_entrenamiento_fecha (idcampeonato, ronda)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      const [columns] = await pool.query(
        `SELECT COLUMN_NAME FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sanciones_entrenamiento'`,
      );
      const existing = new Set(columns.map(column => column.COLUMN_NAME));
      if (!existing.has('apercibimientos')) await pool.query('ALTER TABLE sanciones_entrenamiento ADD COLUMN apercibimientos SMALLINT UNSIGNED NOT NULL DEFAULT 0');
      if (!existing.has('kilos')) await pool.query('ALTER TABLE sanciones_entrenamiento ADD COLUMN kilos SMALLINT NOT NULL DEFAULT 0');
    })().catch(error => {
      schemaPromise = null;
      throw error;
    });
  }
  return schemaPromise;
};

module.exports = ensurePracticeSanctions;
