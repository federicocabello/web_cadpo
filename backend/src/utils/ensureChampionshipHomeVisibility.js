const pool = require('../config/db');

let schemaPromise = null;

// Interruptor por campeonato: si su próxima fecha se muestra en el Inicio. Arranca encendido.
const ensureChampionshipHomeVisibility = () => {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      const [columns] = await pool.query("SHOW COLUMNS FROM campeonatos LIKE 'inicio_visible'");
      if (columns.length) return;
      try {
        await pool.query('ALTER TABLE campeonatos ADD COLUMN inicio_visible TINYINT(1) NOT NULL DEFAULT 1');
      } catch (error) {
        if (error.errno !== 1060) throw error; // otro proceso la agregó recién
      }
    })().catch(error => {
      schemaPromise = null;
      throw error;
    });
  }
  return schemaPromise;
};

module.exports = ensureChampionshipHomeVisibility;
