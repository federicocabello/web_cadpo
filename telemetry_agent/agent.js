'use strict';

const dgram = require('dgram');
const fs = require('fs');
const path = require('path');
const {
  MSG,
  parseMessage,
  realtimeIntervalCommand,
  carInfoCommand,
  sessionInfoCommand,
} = require('./protocol');
const { TelemetryServer } = require('./lapBuilder');
const { CaptureWriter } = require('./capture');

const configPath = path.resolve(process.argv[2] || path.join(__dirname, 'config.json'));
if (!fs.existsSync(configPath)) {
  console.error(`No se encontró ${configPath}. Copiá config.example.json como config.json y completalo.`);
  process.exit(1);
}

const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const apiUrl = String(config.apiUrl || '').replace(/\/+$/, '');
const token = String(config.token || '');
// 0 = no enviar la frecuencia (respetar la que fije otro plugin, por ejemplo Real Penalty).
const parseInterval = (value, fallback) => (value === 0 || value === false ? 0 : Number(value) || fallback);
const defaultInterval = parseInterval(config.realtimeIntervalMs, 100);
const maxCars = Number(config.maxCars) || 64;
const intervalRefreshMs = Number(config.intervalRefreshMs) || 60000;
const maxQueue = Number(config.maxQueue) || 500;
// Captura cruda de todos los paquetes, para analizar en local. Activada por defecto.
const captureConfig = { enabled: true, dir: 'capturas', keepDays: 14, ...(config.capture || {}) };
const captureDir = path.resolve(path.dirname(configPath), captureConfig.dir);

if (!apiUrl || !token || !Array.isArray(config.servers) || !config.servers.length) {
  console.error('config.json requiere apiUrl, token y al menos un servidor en "servers".');
  process.exit(1);
}

const RETRY_HINTS = {
  401: 'el token no coincide con TELEMETRY_INGEST_TOKEN de la web',
  403: 'acceso denegado por la web',
  404: 'la web todavía no tiene /api/telemetry (falta subir el backend nuevo)',
  408: 'la web tardó demasiado',
  429: 'demasiados envíos seguidos',
  503: 'la web no tiene configurado TELEMETRY_INGEST_TOKEN',
};
const log = message => console.log(`${new Date().toISOString()} ${message}`);

// Cola de envío con reintentos: si la web no responde, las vueltas no se pierden.
const queue = [];
let sending = false;

const enqueue = lap => {
  queue.push(lap);
  if (queue.length > maxQueue) queue.splice(0, queue.length - maxQueue);
  flush();
};

const flush = async () => {
  if (sending || !queue.length) return;
  sending = true;
  try {
    while (queue.length) {
      const lap = queue[0];
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);
      let response;
      try {
        response = await fetch(`${apiUrl}/telemetry/ingest`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Telemetry-Token': token },
          body: JSON.stringify(lap),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeout);
      }

      if (response.ok) {
        queue.shift();
        log(`Vuelta enviada: ${lap.driver.name} · vuelta ${lap.lap.number} · ${(lap.lap.timeMs / 1000).toFixed(3)} s · ${lap.samples.t.length} muestras`);
      } else if (RETRY_HINTS[response.status]) {
        // Problema de configuración o de deploy: se conserva la vuelta y se reintenta más tarde.
        const error = new Error(`HTTP ${response.status}: ${RETRY_HINTS[response.status]}`);
        error.retryMs = 60000;
        throw error;
      } else if (response.status >= 400 && response.status < 500) {
        queue.shift();
        log(`La web rechazó la vuelta de ${lap.driver.name} (${response.status}): ${await response.text()}`);
      } else {
        throw new Error(`HTTP ${response.status}`);
      }
    }
  } catch (error) {
    const retryMs = error.retryMs || 15000;
    log(`No se pudo enviar (${error.message}). ${queue.length} vuelta(s) en cola, reintento en ${retryMs / 1000} s.`);
    setTimeout(flush, retryMs);
  } finally {
    sending = false;
  }
};

const captures = [];

const startServer = serverConfig => {
  const settings = {
    name: serverConfig.name || `Servidor ${serverConfig.managerPort}/${serverConfig.serverNumber}`,
    managerPort: Number(serverConfig.managerPort),
    serverNumber: Number(serverConfig.serverNumber) || 0,
    listenPort: Number(serverConfig.listenPort),
    commandHost: serverConfig.commandHost || '127.0.0.1',
    commandPort: Number(serverConfig.commandPort),
    realtimeIntervalMs: parseInterval(serverConfig.realtimeIntervalMs, defaultInterval),
  };

  const socket = dgram.createSocket('udp4');
  const send = buffer => {
    if (!settings.commandPort) return;
    socket.send(buffer, settings.commandPort, settings.commandHost, error => {
      if (error) log(`[${settings.name}] Error enviando comando: ${error.message}`);
    });
  };

  const sendInterval = () => {
    if (settings.realtimeIntervalMs > 0) send(realtimeIntervalCommand(settings.realtimeIntervalMs));
  };

  const requestState = () => {
    sendInterval();
    send(sessionInfoCommand());
    for (let carId = 0; carId < maxCars; carId += 1) send(carInfoCommand(carId));
  };

  const server = new TelemetryServer(settings, { onLap: enqueue, log });
  let capture = null;
  if (captureConfig.enabled && serverConfig.capture !== false) {
    try {
      capture = new CaptureWriter({ dir: captureDir, serverName: settings.name, keepDays: Number(captureConfig.keepDays), log });
      captures.push(capture);
    } catch (error) {
      log(`[${settings.name}] Captura desactivada: ${error.message}`);
    }
  }
  let packets = 0;

  socket.on('message', buffer => {
    let message;
    try {
      message = parseMessage(buffer);
    } catch (error) {
      log(`[${settings.name}] Paquete inválido: ${error.message}`);
      return;
    }
    packets += 1;
    if (capture) {
      try {
        capture.write(buffer);
      } catch (error) {
        log(`[${settings.name}] Captura: ${error.message}`);
      }
    }

    if (message.type === MSG.NEW_SESSION) {
      log(`[${settings.name}] Nueva sesión: ${message.name} en ${message.track} ${message.trackConfig}`.trim());
      sendInterval();
    }
    if (message.type === MSG.NEW_CONNECTION) {
      log(`[${settings.name}] Entró ${message.driverName} (${message.carModel})`);
      send(carInfoCommand(message.carId));
    }
    if (message.type === MSG.CONNECTION_CLOSED) log(`[${settings.name}] Salió ${message.driverName}`);
    if (message.type === MSG.ERROR) log(`[${settings.name}] Error del servidor AC: ${message.message}`);

    server.handle(message);
  });

  socket.on('error', error => log(`[${settings.name}] Error de socket: ${error.message}`));

  socket.bind(settings.listenPort, () => {
    log(`[${settings.name}] Escuchando UDP en ${settings.listenPort}; comandos a ${settings.commandHost}:${settings.commandPort} ${settings.realtimeIntervalMs > 0 ? `cada ${settings.realtimeIntervalMs} ms` : 'sin cambiar la frecuencia'}`);
    requestState();
  });

  // Reafirma la frecuencia por si otro plugin (por ejemplo el mapa del Server Manager) la cambió.
  setInterval(sendInterval, intervalRefreshMs);
  setInterval(() => {
    if (!packets) log(`[${settings.name}] Sin datos UDP en el último minuto. Revisá el reenvío del plugin.`);
    else log(`[${settings.name}] Datos OK: ${packets} paquetes en el último minuto`);
    packets = 0;
  }, 60000);
};

log(`Agente de telemetría CADPO · enviando a ${apiUrl}`);
log(captureConfig.enabled ? `Captura cruda en ${captureDir} (se guardan ${captureConfig.keepDays} días)` : 'Captura cruda desactivada');
config.servers.forEach(startServer);

// Al cerrar el agente (Ctrl+C o detener el servicio) se terminan de escribir las capturas.
let stopping = false;
const shutdown = signal => {
  if (stopping) return;
  stopping = true;
  log(`Cerrando (${signal})...`);
  Promise.all(captures.map(capture => capture.stop()))
    .finally(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
};
['SIGINT', 'SIGTERM', 'SIGBREAK'].forEach(signal => process.on(signal, () => shutdown(signal)));
