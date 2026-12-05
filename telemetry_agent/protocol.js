'use strict';

// Protocolo UDP de plugins de Assetto Corsa Server (formato oficial de Kunos).
// Strings: 1 byte de longitud + ASCII. StringW: 1 byte de longitud + UTF-32LE.

const MSG = Object.freeze({
  NEW_SESSION: 50,
  NEW_CONNECTION: 51,
  CONNECTION_CLOSED: 52,
  CAR_UPDATE: 53,
  CAR_INFO: 54,
  END_SESSION: 55,
  VERSION: 56,
  CHAT: 57,
  CLIENT_LOADED: 58,
  SESSION_INFO: 59,
  ERROR: 60,
  LAP_COMPLETED: 73,
  CLIENT_EVENT: 130,
});

const CLIENT_EVENT = Object.freeze({
  COLLISION_WITH_CAR: 10,
  COLLISION_WITH_ENV: 11,
});

const CMD = Object.freeze({
  REALTIMEPOS_INTERVAL: 200,
  GET_CAR_INFO: 201,
  SEND_CHAT: 202,
  BROADCAST_CHAT: 203,
  GET_SESSION_INFO: 204,
});

class Reader {
  constructor(buffer) {
    this.buffer = buffer;
    this.offset = 0;
  }

  ensure(bytes) {
    if (this.offset + bytes > this.buffer.length) {
      throw new RangeError(`Paquete truncado (necesita ${bytes} bytes en ${this.offset}/${this.buffer.length})`);
    }
  }

  u8() { this.ensure(1); return this.buffer.readUInt8(this.offset++); }
  u16() { this.ensure(2); const v = this.buffer.readUInt16LE(this.offset); this.offset += 2; return v; }
  i32() { this.ensure(4); const v = this.buffer.readInt32LE(this.offset); this.offset += 4; return v; }
  u32() { this.ensure(4); const v = this.buffer.readUInt32LE(this.offset); this.offset += 4; return v; }
  f32() { this.ensure(4); const v = this.buffer.readFloatLE(this.offset); this.offset += 4; return v; }
  vec3() { return { x: this.f32(), y: this.f32(), z: this.f32() }; }

  string() {
    const length = this.u8();
    this.ensure(length);
    const value = this.buffer.toString('latin1', this.offset, this.offset + length);
    this.offset += length;
    return value;
  }

  stringW() {
    const length = this.u8();
    this.ensure(length * 4);
    let value = '';
    for (let i = 0; i < length; i += 1) {
      value += String.fromCodePoint(this.buffer.readUInt32LE(this.offset + i * 4));
    }
    this.offset += length * 4;
    return value;
  }
}

const readSession = (r, type) => ({
  type,
  protocolVersion: r.u8(),
  sessionIndex: r.u8(),
  currentSessionIndex: r.u8(),
  sessionCount: r.u8(),
  serverName: r.stringW(),
  track: r.string(),
  trackConfig: r.string(),
  name: r.string(),
  sessionType: r.u8(),
  time: r.u16(),
  laps: r.u16(),
  waitTime: r.u16(),
  ambientTemp: r.u8(),
  roadTemp: r.u8(),
  weatherGraphics: r.string(),
  elapsedMs: r.i32(),
});

const parseMessage = buffer => {
  const r = new Reader(buffer);
  const type = r.u8();

  switch (type) {
    case MSG.NEW_SESSION:
    case MSG.SESSION_INFO:
      return readSession(r, type);

    case MSG.NEW_CONNECTION:
    case MSG.CONNECTION_CLOSED:
      return {
        type,
        driverName: r.stringW(),
        driverGuid: r.stringW(),
        carId: r.u8(),
        carModel: r.string(),
        carSkin: r.string(),
      };

    case MSG.CAR_UPDATE:
      return {
        type,
        carId: r.u8(),
        pos: r.vec3(),
        velocity: r.vec3(),
        gear: r.u8(),
        rpm: r.u16(),
        spline: r.f32(),
      };

    case MSG.CAR_INFO:
      return {
        type,
        carId: r.u8(),
        isConnected: r.u8() !== 0,
        carModel: r.stringW(),
        carSkin: r.stringW(),
        driverName: r.stringW(),
        driverTeam: r.stringW(),
        driverGuid: r.stringW(),
      };

    case MSG.END_SESSION:
      return { type, filename: r.stringW() };

    case MSG.VERSION:
      return { type, protocolVersion: r.u8() };

    case MSG.CHAT:
      return { type, carId: r.u8(), message: r.stringW() };

    case MSG.CLIENT_LOADED:
      return { type, carId: r.u8() };

    case MSG.ERROR:
      return { type, message: r.stringW() };

    case MSG.LAP_COMPLETED: {
      const carId = r.u8();
      const lapTime = r.u32();
      const cuts = r.u8();
      const carsCount = r.u8();
      const leaderboard = [];
      for (let i = 0; i < carsCount; i += 1) {
        leaderboard.push({ carId: r.u8(), time: r.u32(), laps: r.u16(), completed: r.u8() !== 0 });
      }
      return { type, carId, lapTime, cuts, leaderboard, gripLevel: r.f32() };
    }

    case MSG.CLIENT_EVENT: {
      const eventType = r.u8();
      const carId = r.u8();
      const otherCarId = eventType === CLIENT_EVENT.COLLISION_WITH_CAR ? r.u8() : null;
      return {
        type,
        eventType,
        carId,
        otherCarId,
        impactSpeed: r.f32(),
        worldPos: r.vec3(),
        relPos: r.vec3(),
      };
    }

    default:
      return { type, unknown: true };
  }
};

const realtimeIntervalCommand = intervalMs => {
  const buffer = Buffer.alloc(3);
  buffer.writeUInt8(CMD.REALTIMEPOS_INTERVAL, 0);
  buffer.writeUInt16LE(Math.max(1, Math.min(65535, Math.round(intervalMs))), 1);
  return buffer;
};

const carInfoCommand = carId => Buffer.from([CMD.GET_CAR_INFO, carId & 0xff]);

const sessionInfoCommand = (sessionIndex = -1) => {
  const buffer = Buffer.alloc(3);
  buffer.writeUInt8(CMD.GET_SESSION_INFO, 0);
  buffer.writeInt16LE(sessionIndex, 1);
  return buffer;
};

module.exports = {
  MSG,
  CMD,
  CLIENT_EVENT,
  Reader,
  parseMessage,
  realtimeIntervalCommand,
  carInfoCommand,
  sessionInfoCommand,
};
