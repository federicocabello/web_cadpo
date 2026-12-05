const pool = require('../config/db');

// Fila reservada que indica que los recorridos iniciales ya se cargaron una vez.
const SEED_MARK_ID = 0;
const SEED_BATCH = 10;

let schemaPromise;

// Carga una sola vez los recorridos iniciales. No pisa los que ya existan ni vuelve a
// crear los que se quiten después desde Administración.
const seedLayouts = async () => {
  const [[mark]] = await pool.query('SELECT idcircuito FROM circuito_recorridos WHERE idcircuito = ?', [SEED_MARK_ID]);
  if (mark) return;
  const layouts = require('../data/recorridosIniciales.json');
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [result] = await connection.query('INSERT IGNORE INTO circuito_recorridos (idcircuito, datos) VALUES (?, ?)', [SEED_MARK_ID, '{}']);
    if (result.affectedRows) {
      const [circuits] = await connection.query('SELECT id FROM circuitos');
      const existing = new Set(circuits.map(circuit => Number(circuit.id)));
      const rows = layouts.filter(layout => existing.has(layout.id)).map(({ id, ...layout }) => [id, JSON.stringify(layout)]);
      for (let i = 0; i < rows.length; i += SEED_BATCH) {
        await connection.query('INSERT IGNORE INTO circuito_recorridos (idcircuito, datos) VALUES ?', [rows.slice(i, i + SEED_BATCH)]);
      }
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

// Recorrido interactivo de cada circuito (línea, sectores y curvas), editable desde Administración.
const ensureCircuitLayouts = () => {
  if (!schemaPromise) {
    schemaPromise = pool.query(`
      CREATE TABLE IF NOT EXISTS circuito_recorridos (
        idcircuito INT NOT NULL,
        datos MEDIUMTEXT NOT NULL,
        actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (idcircuito)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `).then(seedLayouts).catch(error => {
      schemaPromise = null;
      throw error;
    });
  }
  return schemaPromise;
};

module.exports = ensureCircuitLayouts;
