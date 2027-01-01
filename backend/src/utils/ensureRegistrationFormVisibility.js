const pool = require('../config/db');
const { readSetupText } = require('./setupAdjustments');

let schemaPromise = null;

const ensureRegistrationFormVisibility = () => {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      const [columns] = await pool.query("SHOW COLUMNS FROM inscripciones_config LIKE 'visible'");
      if (!columns.length) {
        await pool.query('ALTER TABLE inscripciones_config ADD COLUMN visible TINYINT(1) NOT NULL DEFAULT 1');
      }
      const [liveBroadcastColumns] = await pool.query("SHOW COLUMNS FROM inscripciones_config LIKE 'transmision_en_vivo'");
      if (!liveBroadcastColumns.length) {
        await pool.query('ALTER TABLE inscripciones_config ADD COLUMN transmision_en_vivo TINYINT(1) NOT NULL DEFAULT 0 AFTER visible');
        await pool.query('UPDATE inscripciones_config SET transmision_en_vivo = CASE WHEN precio > 10000 THEN 1 ELSE 0 END');
      }
      // Ajustes del setup que el campeonato deja tocar: lista JSON de temas del Taller.
      const [adjustmentColumns] = await pool.query("SHOW COLUMNS FROM inscripciones_config LIKE 'ajustes_liberados'");
      if (!adjustmentColumns.length) {
        await pool.query('ALTER TABLE inscripciones_config ADD COLUMN ajustes_liberados VARCHAR(500) NULL AFTER setup_detalle');
        // Por única vez: los que ya tenían el setup escrito a mano quedan con esos ajustes marcados.
        const [written] = await pool.query("SELECT idcampeonato, setup_detalle FROM inscripciones_config WHERE setup_detalle <> ''");
        for (const row of written) {
          const adjustments = readSetupText(row.setup_detalle);
          if (adjustments.length) await pool.query('UPDATE inscripciones_config SET ajustes_liberados = ? WHERE idcampeonato = ?', [JSON.stringify(adjustments), row.idcampeonato]);
        }
      }
      // Número más alto que puede elegir un piloto al inscribirse.
      const [maxNumberColumns] = await pool.query("SHOW COLUMNS FROM inscripciones_config LIKE 'numero_maximo'");
      if (!maxNumberColumns.length) {
        await pool.query('ALTER TABLE inscripciones_config ADD COLUMN numero_maximo SMALLINT UNSIGNED NOT NULL DEFAULT 999 AFTER limite_por_modelo');
      }
      // Aumentos del precio base según los lugares completados (lista JSON).
      const [priceStepColumns] = await pool.query("SHOW COLUMNS FROM inscripciones_config LIKE 'aumentos_precio'");
      if (!priceStepColumns.length) {
        await pool.query('ALTER TABLE inscripciones_config ADD COLUMN aumentos_precio VARCHAR(1000) NULL AFTER precio');
      }
      // Precio base que le tocó a cada piloto al anotarse: no cambia aunque después suba el del campeonato.
      const [basePriceColumns] = await pool.query("SHOW COLUMNS FROM inscriptos LIKE 'precio_base'");
      if (!basePriceColumns.length) {
        await pool.query('ALTER TABLE inscriptos ADD COLUMN precio_base DECIMAL(10,2) NULL');
      }
    })().catch(error => {
      schemaPromise = null;
      throw error;
    });
  }
  return schemaPromise;
};

module.exports = ensureRegistrationFormVisibility;
