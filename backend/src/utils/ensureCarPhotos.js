const pool = require('../config/db');

// Imagen general del auto: se ve en la inscripción cuando el formulario no usa diseños oficiales.
let schemaPromise;

const ensureCarPhotos = () => {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      const [columns] = await pool.query("SHOW COLUMNS FROM autos LIKE 'foto'");
      if (!columns.length) await pool.query('ALTER TABLE autos ADD COLUMN foto VARCHAR(255) NULL');
    })().catch(error => {
      schemaPromise = null;
      throw error;
    });
  }
  return schemaPromise;
};

module.exports = ensureCarPhotos;
