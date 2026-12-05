'use strict';

// Genera paquetes con el mismo formato binario que envía Assetto Corsa Server.
// Se usa en los tests y con `node test/simulator.js` para probar el agente sin el juego.

const dgram = require('dgram');
const { MSG, CLIENT_EVENT } = require('../protocol');

class Writer {
  constructor() { this.parts = []; }
  u8(v) { const b = Buffer.alloc(1); b.writeUInt8(v); this.parts.push(b); return this; }
  u16(v) { const b = Buffer.alloc(2); b.writeUInt16LE(v); this.parts.push(b); return this; }
  i32(v) { const b = Buffer.alloc(4); b.writeInt32LE(v); this.parts.push(b); return this; }
  u32(v) { const b = Buffer.alloc(4); b.writeUInt32LE(v); this.parts.push(b); return this; }
  f32(v) { const b = Buffer.alloc(4); b.writeFloatLE(v); this.parts.push(b); return this; }
  vec3(v) { return this.f32(v.x).f32(v.y).f32(v.z); }
  string(v) { const b = Buffer.from(v, 'latin1'); this.u8(b.length); this.parts.push(b); return this; }
  stringW(v) {
    const chars = [...v];
    this.u8(chars.length);
    chars.forEach(c => this.u32(c.codePointAt(0)));
    return this;
  }
  build() { return Buffer.concat(this.parts); }
}

const session = (type, o) => new Writer()
  .u8(type).u8(4).u8(o.index || 0).u8(o.index || 0).u8(3)
  .stringW(o.serverName || 'CADPO').string(o.track).string(o.trackConfig || '').string(o.name || '')
  .u8(o.sessionType).u16(30).u16(0).u16(60).u8(22).u8(30).string('3_clear').i32(o.elapsedMs || 0)
  .build();

const newConnection = (carId, name, guid, model) => new Writer()
  .u8(MSG.NEW_CONNECTION).stringW(name).stringW(guid).u8(carId).string(model).string('skin')
  .build();

const carUpdate = (carId, pos, velocity, gear, rpm, spline) => new Writer()
  .u8(MSG.CAR_UPDATE).u8(carId).vec3(pos).vec3(velocity).u8(gear).u16(rpm).f32(spline)
  .build();

const lapCompleted = (carId, lapTime, cuts) => new Writer()
  .u8(MSG.LAP_COMPLETED).u8(carId).u32(lapTime).u8(cuts).u8(1)
  .u8(carId).u32(lapTime).u16(1).u8(0)
  .f32(0.98)
  .build();

const collision = carId => new Writer()
  .u8(MSG.CLIENT_EVENT).u8(CLIENT_EVENT.COLLISION_WITH_ENV).u8(carId).f32(12.5)
  .vec3({ x: 0, y: 0, z: 0 }).vec3({ x: 0, y: 0, z: 1 })
  .build();

// Óvalo de ~1.400 m con rectas y curvas.
const ovalPosition = s => {
  const angle = s * Math.PI * 2;
  return { x: Math.cos(angle) * 300, y: 0, z: Math.sin(angle) * 150 };
};

module.exports = { Writer, session, newConnection, carUpdate, lapCompleted, collision, ovalPosition };

// Simulación en vivo: dos pilotos girando, enviados al puerto del agente.
if (require.main === module) {
  const port = Number(process.argv[2]) || 13000;
  const socket = dgram.createSocket('udp4');
  const send = buffer => socket.send(buffer, port, '127.0.0.1');
  const drivers = [
    { carId: 0, name: 'Piloto Rápido', guid: '76561198000000001', lapMs: 62000, s: 0.5, lap: 0 },
    { carId: 1, name: 'Piloto Séptimo', guid: '76561198000000002', lapMs: 63500, s: 0.45, lap: 0 },
  ];
  send(session(MSG.NEW_SESSION, { track: 'simulado', trackConfig: 'ovalo', name: 'Practice', sessionType: 1 }));
  drivers.forEach(d => send(newConnection(d.carId, d.name, d.guid, 'cadpo_tc')));

  let previous = Date.now();
  setInterval(() => {
    const now = Date.now();
    const dt = now - previous;
    previous = now;
    drivers.forEach(d => {
      // Velocidad variable: más lento en las curvas (s ≈ 0.25 y 0.75).
      const curve = Math.abs(Math.sin(d.s * Math.PI * 4));
      const factor = 0.75 + 0.5 * (1 - curve);
      const before = d.s;
      // 0.9317 = factor medio en la vuelta, para que la duración real coincida con lapMs.
      d.s = (d.s + (dt / d.lapMs) * factor / 0.9317) % 1;
      const speed = 22 * factor * (63000 / d.lapMs) * 2;
      const angle = d.s * Math.PI * 2;
      const velocity = { x: -Math.sin(angle) * speed, y: 0, z: Math.cos(angle) * speed };
      const gear = 2 + Math.round(factor * 3);
      send(carUpdate(d.carId, ovalPosition(d.s), velocity, gear, 4000 + Math.round(factor * 3500), d.s));
      if (before > d.s) {
        d.lap += 1;
        const lapTime = Math.round(d.lapMs + (Math.random() - 0.5) * 800);
        send(lapCompleted(d.carId, lapTime, 0));
        console.log(`${d.name} completó vuelta ${d.lap}`);
      }
    });
  }, 100);
  console.log(`Simulando pilotos hacia 127.0.0.1:${port}`);
}
