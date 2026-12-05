#!/usr/bin/env node
'use strict';

// Lee las capturas crudas del agente (*.cadpocap.gz) para analizarlas en local.
//
//   node tools/capture.js resumen <archivo|carpeta>        qué hay adentro
//   node tools/capture.js ndjson  <archivo> > salida.ndjson todos los mensajes, uno por línea
//   node tools/capture.js csv     <archivo> > autos.csv     posiciones de los autos (CAR_UPDATE)
//   node tools/capture.js vueltas <archivo> > vueltas.json  vueltas armadas igual que el agente

const fs = require('fs');
const path = require('path');
const { readCapture, FILE_SUFFIX } = require('../capture');
const { parseMessage, MSG } = require('../protocol');
const { TelemetryServer } = require('../lapBuilder');

// Si la salida se corta (por ejemplo con | head), terminar sin error.
process.stdout.on('error', error => { if (error.code === 'EPIPE') process.exit(0); throw error; });

const TYPE_NAMES = Object.fromEntries(Object.entries(MSG).map(([name, value]) => [value, name]));

const listFiles = target => {
  if (!fs.existsSync(target)) throw new Error(`No existe ${target}`);
  if (fs.statSync(target).isFile()) return [target];
  return fs.readdirSync(target, { recursive: true })
    .map(name => path.join(target, String(name)))
    .filter(file => file.endsWith(FILE_SUFFIX))
    .sort();
};

const decode = file => readCapture(file).map(record => {
  try {
    return { time: record.time, message: parseMessage(record.buffer) };
  } catch (error) {
    return { time: record.time, message: { type: record.buffer[0], invalid: error.message } };
  }
});

const iso = time => new Date(time).toISOString();

const resumen = target => {
  for (const file of listFiles(target)) {
    const items = decode(file);
    const counts = {};
    const drivers = new Map();
    const sessions = new Set();
    let laps = 0;
    for (const { message } of items) {
      const name = TYPE_NAMES[message.type] || `TIPO_${message.type}`;
      counts[name] = (counts[name] || 0) + 1;
      if (message.driverGuid) drivers.set(message.driverGuid, message.driverName);
      if (message.type === MSG.NEW_SESSION || message.type === MSG.SESSION_INFO) {
        sessions.add(`${message.name} · ${message.track} ${message.trackConfig}`.trim());
      }
      if (message.type === MSG.LAP_COMPLETED) laps += 1;
    }
    const size = fs.statSync(file).size;
    console.log(`\n${file}`);
    if (!items.length) { console.log('  (vacío)'); continue; }
    console.log(`  ${iso(items[0].time)} → ${iso(items.at(-1).time)} · ${items.length} paquetes · ${(size / 1048576).toFixed(1)} MB comprimido`);
    console.log(`  sesiones: ${[...sessions].join(' | ') || '-'}`);
    console.log(`  pilotos (${drivers.size}): ${[...drivers.values()].join(', ') || '-'}`);
    console.log(`  vueltas completadas: ${laps}`);
    console.log(`  mensajes: ${Object.entries(counts).map(([name, count]) => `${name} ${count}`).join(' · ')}`);
  }
};

const ndjson = file => {
  for (const { time, message } of decode(file)) {
    process.stdout.write(`${JSON.stringify({ t: iso(time), tipo: TYPE_NAMES[message.type] || message.type, ...message })}\n`);
  }
};

const csv = file => {
  const drivers = new Map();
  process.stdout.write('hora,car_id,piloto,guid,x,y,z,vx,vy,vz,velocidad_kmh,marcha,rpm,spline\n');
  const quote = value => `"${String(value ?? '').replace(/"/g, '""')}"`;
  for (const { time, message } of decode(file)) {
    if (message.type === MSG.NEW_CONNECTION || message.type === MSG.CAR_INFO) {
      drivers.set(message.carId, { name: message.driverName, guid: message.driverGuid });
    }
    if (message.type !== MSG.CAR_UPDATE) continue;
    const driver = drivers.get(message.carId) || {};
    const { pos, velocity } = message;
    const speed = Math.hypot(velocity.x, velocity.y, velocity.z) * 3.6;
    process.stdout.write([
      iso(time), message.carId, quote(driver.name), quote(driver.guid),
      pos.x.toFixed(2), pos.y.toFixed(2), pos.z.toFixed(2),
      velocity.x.toFixed(3), velocity.y.toFixed(3), velocity.z.toFixed(3),
      speed.toFixed(1), message.gear, message.rpm, message.spline.toFixed(5),
    ].join(',') + '\n');
  }
};

const vueltas = file => {
  let clock = 0;
  const pending = [];
  const laps = [];
  const server = new TelemetryServer(
    { name: path.basename(file), managerPort: 0, serverNumber: 0 },
    {
      onLap: lap => laps.push(lap),
      log: message => process.stderr.write(`${message}\n`),
      now: () => clock,
      schedule: (fn, delay) => pending.push({ due: clock + delay, fn }),
    },
  );
  const runDue = () => {
    pending.sort((a, b) => a.due - b.due);
    while (pending.length && pending[0].due <= clock) pending.shift().fn();
  };
  for (const { time, message } of decode(file)) {
    clock = time;
    runDue();
    if (!message.invalid) server.handle(message);
  }
  clock = Infinity;
  runDue();
  process.stderr.write(`${laps.length} vuelta(s) armadas\n`);
  process.stdout.write(JSON.stringify(laps));
};

const [command, target] = process.argv.slice(2);
const commands = { resumen, ndjson, csv, vueltas };
if (!commands[command] || !target) {
  console.error('Uso: node tools/capture.js <resumen|ndjson|csv|vueltas> <archivo .cadpocap.gz o carpeta>');
  process.exit(1);
}
try {
  commands[command](target);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
