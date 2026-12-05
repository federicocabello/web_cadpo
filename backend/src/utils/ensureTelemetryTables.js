const pool = require('../config/db');

let ensurePromise = null;

const ensureTelemetryTables = async () => {
  if (!ensurePromise) {
    ensurePromise = pool.query(`
      CREATE TABLE IF NOT EXISTS telemetria_vueltas (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        puerto INT UNSIGNED NOT NULL,
        n_server INT UNSIGNED NOT NULL DEFAULT 0,
        session_key VARCHAR(190) NOT NULL,
        session_started_at DATETIME NULL,
        session_type TINYINT UNSIGNED NOT NULL DEFAULT 0,
        session_name VARCHAR(80) NOT NULL DEFAULT '',
        server_name VARCHAR(190) NOT NULL DEFAULT '',
        track VARCHAR(120) NOT NULL DEFAULT '',
        track_config VARCHAR(120) NOT NULL DEFAULT '',
        driver_guid VARCHAR(40) NOT NULL,
        driver_name VARCHAR(120) NOT NULL DEFAULT '',
        car_model VARCHAR(120) NOT NULL DEFAULT '',
        car_skin VARCHAR(120) NOT NULL DEFAULT '',
        lap_number INT UNSIGNED NOT NULL DEFAULT 0,
        lap_time_ms INT UNSIGNED NOT NULL,
        cuts TINYINT UNSIGNED NOT NULL DEFAULT 0,
        grip DECIMAL(5,3) NULL,
        valid TINYINT(1) NOT NULL DEFAULT 1,
        sample_interval_ms SMALLINT UNSIGNED NOT NULL DEFAULT 0,
        sample_count INT UNSIGNED NOT NULL DEFAULT 0,
        top_speed_kmh DECIMAL(6,1) NOT NULL DEFAULT 0,
        collisions SMALLINT UNSIGNED NOT NULL DEFAULT 0,
        data MEDIUMBLOB NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_telemetria_vuelta (puerto, n_server, session_key, driver_guid, lap_number),
        KEY idx_telemetria_servidor (puerto, n_server, created_at),
        KEY idx_telemetria_circuito (track, track_config, driver_guid, car_model)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `).catch(error => {
      ensurePromise = null;
      throw error;
    });
  }
  return ensurePromise;
};

module.exports = ensureTelemetryTables;
