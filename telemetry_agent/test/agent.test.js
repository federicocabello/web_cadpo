'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { MSG, parseMessage, realtimeIntervalCommand } = require('../protocol');
const { TelemetryServer } = require('../lapBuilder');
const sim = require('./simulator');

test('decodifica CAR_UPDATE y SESSION_INFO', () => {
  const update = parseMessage(sim.carUpdate(3, { x: 10.5, y: 2, z: -40 }, { x: 30, y: 0, z: 4 }, 4, 6500, 0.42));
  assert.equal(update.type, MSG.CAR_UPDATE);
  assert.equal(update.carId, 3);
  assert.equal(update.gear, 4);
  assert.equal(update.rpm, 6500);
  assert.ok(Math.abs(update.spline - 0.42) < 1e-6);
  assert.ok(Math.abs(update.pos.x - 10.5) < 1e-6);

  const session = parseMessage(sim.session(MSG.NEW_SESSION, { track: 'ks_vallelunga', trackConfig: 'club', name: 'Qualify', sessionType: 2, elapsedMs: 0, serverName: 'CADPO Ñandú' }));
  assert.equal(session.track, 'ks_vallelunga');
  assert.equal(session.serverName, 'CADPO Ñandú');
  assert.equal(session.sessionType, 2);
});

test('arma la vuelta completa entre dos cruces de meta', () => {
  let clock = 1_000_000;
  const laps = [];
  const scheduled = [];
  const server = new TelemetryServer(
    { name: 'test', managerPort: 8772, serverNumber: 0, realtimeIntervalMs: 100 },
    { onLap: lap => laps.push(lap), now: () => clock, schedule: fn => scheduled.push(fn) }
  );

  const feed = buffer => server.handle(parseMessage(buffer));
  feed(sim.session(MSG.NEW_SESSION, { track: 'oval', trackConfig: '', name: 'Practice', sessionType: 1, elapsedMs: 0 }));
  feed(sim.newConnection(0, 'Piloto Uno', '7656119800000001', 'cadpo_tc'));

  const lapMs = 60000;
  const total = lapMs * 2 + 5000;
  for (let t = 0; t <= total; t += 100) {
    clock = 1_000_000 + t;
    const s = ((t + 30000) % lapMs) / lapMs; // arranca a mitad de vuelta
    feed(sim.carUpdate(0, sim.ovalPosition(s), { x: 40, y: 0, z: 0 }, 4, 7000, s));
    if (t === 30000 || t === 90000) feed(sim.lapCompleted(0, lapMs, 0));
    if (t === 60000) feed(sim.collision(0));
  }
  scheduled.forEach(fn => fn());

  assert.equal(laps.length, 1, 'la primera vuelta (salida) se descarta por no tener dos cruces');
  const lap = laps[0];
  assert.equal(lap.lap.number, 2);
  assert.equal(lap.lap.timeMs, lapMs);
  assert.equal(lap.driver.guid, '7656119800000001');
  assert.equal(lap.session.track, 'oval');
  const { t, s } = lap.samples;
  assert.ok(t.length > 590 && t.length < 610, `muestras: ${t.length}`);
  assert.ok(s[0] < 0 && s[s.length - 1] >= 100000, 'incluye una muestra a cada lado de la línea');
  assert.ok(Math.abs(t[t.length - 1] - lapMs) < 200);
  assert.equal(lap.events.length, 1);
  assert.equal(lap.events[0].type, 'env');
});

test('el comando de frecuencia respeta el formato', () => {
  const buffer = realtimeIntervalCommand(50);
  assert.equal(buffer[0], 200);
  assert.equal(buffer.readUInt16LE(1), 50);
});

test('la captura cruda separa los reinicios y tolera un final cortado', async () => {
  const fs = require('fs');
  const os = require('os');
  const path = require('path');
  const zlib = require('zlib');
  const { CaptureWriter, readCapture, encodeRecord } = require('../capture');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cadpocap-'));
  const time = new Date(2026, 11, 1, 21, 0, 0).getTime();
  const packets = [
    sim.carUpdate(1, { x: 1, y: 2, z: 3 }, { x: 10, y: 0, z: 0 }, 3, 5000, 0.1),
    sim.lapCompleted(1, 61234, 0),
  ];
  const finish = writer => writer.stop();
  const first = new CaptureWriter({ dir, serverName: 'SERVER_05 - Miércoles', keepDays: 0, now: () => time });
  first.write(packets[0], time);
  await finish(first);
  const second = new CaptureWriter({ dir, serverName: 'SERVER_05 - Miércoles', keepDays: 0, now: () => time });
  second.write(packets[1], time + 100);
  await finish(second);

  const folder = path.join(dir, 'SERVER_05_-_Miercoles');
  const files = fs.readdirSync(folder).sort();
  assert.deepEqual(files, ['2026-12-01_210000-2.cadpocap.gz', '2026-12-01_210000.cadpocap.gz'].sort());
  const records = files.flatMap(name => readCapture(path.join(folder, name))).sort((x, y) => x.time - y.time);
  assert.equal(records.length, 2);
  assert.equal(records[1].time, time + 100);
  assert.equal(parseMessage(records[1].buffer).lapTime, 61234);

  // Archivo cortado a mitad de camino: se recupera lo que se pueda.
  const cut = path.join(dir, 'cortado.cadpocap.gz');
  const gz = zlib.gzipSync(Buffer.concat([encodeRecord(packets[0], time), encodeRecord(packets[1], time + 1)]), { flush: zlib.constants.Z_SYNC_FLUSH });
  fs.writeFileSync(cut, gz.subarray(0, gz.length - 8));
  assert.ok(readCapture(cut).length >= 1);
  fs.rmSync(dir, { recursive: true, force: true });
});
