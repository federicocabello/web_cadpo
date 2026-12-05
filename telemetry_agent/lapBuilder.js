'use strict';

const { MSG, CLIENT_EVENT } = require('./protocol');

const SESSION_TYPES = { 1: 'Práctica', 2: 'Clasificación', 3: 'Carrera' };
const SAMPLE_RETENTION_MS = 20 * 60 * 1000;
const LAP_EXTRACTION_DELAY_MS = 1500;
const MAX_SAMPLE_GAP_MS = 1500;
const MIN_LAP_SAMPLES = 40;

const isWrap = (previous, current) => previous.s > 0.75 && current.s < 0.25;

// Separa del buffer la vuelta que cerró en `completedAt` usando el cruce de la
// línea (spline 1 -> 0) y elige el tramo cuya duración coincide con el tiempo oficial.
const extractLap = (samples, completedAt, lapTimeMs) => {
  const windowStart = completedAt - lapTimeMs - 4000;
  const windowEnd = completedAt + LAP_EXTRACTION_DELAY_MS;
  const window = samples.filter(sample => sample.t >= windowStart && sample.t <= windowEnd);
  if (window.length < MIN_LAP_SAMPLES) return { error: 'muestras insuficientes' };

  const wraps = [];
  for (let i = 1; i < window.length; i += 1) {
    if (isWrap(window[i - 1], window[i])) wraps.push(i);
  }
  if (wraps.length < 2) return { error: 'no se detectaron dos cruces de meta' };

  const tolerance = Math.max(1500, lapTimeMs * 0.04);
  let best = null;
  for (let w = 1; w < wraps.length; w += 1) {
    const startIndex = wraps[w - 1];
    const endIndex = wraps[w];
    const duration = window[endIndex].t - window[startIndex].t;
    const error = Math.abs(duration - lapTimeMs);
    if (error <= tolerance && (!best || error < best.error)) best = { startIndex, endIndex, error };
  }
  if (!best) return { error: 'la duración no coincide con el tiempo oficial' };

  // Incluye una muestra antes de la línea y una después para interpolar 0 y 1.
  const segment = window.slice(best.startIndex - 1, best.endIndex + 1).map((sample, index, list) => {
    let s = sample.s;
    if (index === 0 && s > 0.5) s -= 1;
    if (index === list.length - 1 && s < 0.5) s += 1;
    return { ...sample, s };
  });

  for (let i = 1; i < segment.length; i += 1) {
    if (segment[i].t - segment[i - 1].t > MAX_SAMPLE_GAP_MS) return { error: 'hueco de datos durante la vuelta' };
  }

  const first = segment[0];
  const second = segment[1];
  const ratio = second.s === first.s ? 0 : (0 - first.s) / (second.s - first.s);
  const startTime = first.t + (second.t - first.t) * ratio;

  return { segment, startTime };
};

const round = (value, factor) => Math.round(value * factor);

const encodeSamples = (segment, startTime) => {
  const columns = { t: [], s: [], x: [], y: [], z: [], vx: [], vy: [], vz: [], g: [], r: [] };
  segment.forEach(sample => {
    columns.t.push(Math.round(sample.t - startTime));
    columns.s.push(round(sample.s, 100000));
    columns.x.push(round(sample.x, 10));
    columns.y.push(round(sample.y, 10));
    columns.z.push(round(sample.z, 10));
    columns.vx.push(round(sample.vx, 100));
    columns.vy.push(round(sample.vy, 100));
    columns.vz.push(round(sample.vz, 100));
    columns.g.push(sample.g);
    columns.r.push(sample.r);
  });
  return columns;
};

class TelemetryServer {
  constructor(config, { onLap, log = () => {}, now = () => Date.now(), schedule = setTimeout } = {}) {
    this.config = config;
    this.onLap = onLap;
    this.log = log;
    this.now = now;
    this.schedule = schedule;
    this.session = null;
    this.cars = new Map();
  }

  car(carId) {
    if (!this.cars.has(carId)) {
      this.cars.set(carId, { carId, guid: '', name: '', model: '', skin: '', team: '', samples: [], events: [], lapNumber: 0 });
    }
    return this.cars.get(carId);
  }

  handle(message) {
    const now = this.now();

    switch (message.type) {
      case MSG.NEW_SESSION:
      case MSG.SESSION_INFO:
        this.setSession(message, now);
        break;

      case MSG.NEW_CONNECTION: {
        const car = this.car(message.carId);
        Object.assign(car, {
          guid: message.driverGuid,
          name: message.driverName,
          model: message.carModel,
          skin: message.carSkin,
          samples: [],
          events: [],
          lapNumber: 0,
        });
        break;
      }

      case MSG.CONNECTION_CLOSED:
        this.cars.delete(message.carId);
        break;

      case MSG.CAR_INFO: {
        if (!message.isConnected) break;
        const car = this.car(message.carId);
        const changedDriver = car.guid && car.guid !== message.driverGuid;
        Object.assign(car, {
          guid: message.driverGuid,
          name: message.driverName,
          model: message.carModel,
          skin: message.carSkin,
          team: message.driverTeam,
        });
        if (changedDriver) Object.assign(car, { samples: [], events: [], lapNumber: 0 });
        break;
      }

      case MSG.CAR_UPDATE: {
        const car = this.car(message.carId);
        car.samples.push({
          t: now,
          s: message.spline,
          x: message.pos.x,
          y: message.pos.y,
          z: message.pos.z,
          vx: message.velocity.x,
          vy: message.velocity.y,
          vz: message.velocity.z,
          g: message.gear,
          r: message.rpm,
        });
        const cutoff = now - SAMPLE_RETENTION_MS;
        if (car.samples.length > 50 && car.samples[0].t < cutoff) {
          car.samples = car.samples.filter(sample => sample.t >= cutoff);
          car.events = car.events.filter(event => event.t >= cutoff);
        }
        break;
      }

      case MSG.CLIENT_EVENT: {
        const car = this.car(message.carId);
        const other = message.otherCarId === null ? null : this.cars.get(message.otherCarId);
        car.events.push({
          t: now,
          type: message.eventType === CLIENT_EVENT.COLLISION_WITH_CAR ? 'car' : 'env',
          speed: Math.round(message.impactSpeed * 10) / 10,
          other: other?.name || '',
        });
        break;
      }

      case MSG.LAP_COMPLETED:
        this.lapCompleted(message, now);
        break;

      default:
        break;
    }
  }

  setSession(message, now) {
    const startedAt = Math.round((now - Math.max(0, message.elapsedMs)) / 30000) * 30000;
    const key = [message.track, message.trackConfig, message.currentSessionIndex, message.sessionType, startedAt].join('|');
    const isNew = !this.session || this.session.key !== key;

    this.session = {
      key,
      startedAt: new Date(startedAt).toISOString(),
      name: message.name || SESSION_TYPES[message.sessionType] || '',
      type: message.sessionType,
      index: message.currentSessionIndex,
      track: message.track,
      trackConfig: message.trackConfig,
      serverName: message.serverName,
      ambientTemp: message.ambientTemp,
      roadTemp: message.roadTemp,
    };

    if (isNew && message.type === MSG.NEW_SESSION) {
      this.cars.forEach(car => Object.assign(car, { samples: [], events: [], lapNumber: 0 }));
    }
  }

  lapCompleted(message, completedAt) {
    const car = this.car(message.carId);
    car.lapNumber += 1;
    const lapNumber = car.lapNumber;
    const session = this.session;
    const driver = { guid: car.guid, name: car.name, model: car.model, skin: car.skin, team: car.team };

    if (!session || !driver.guid || !message.lapTime) return;

    this.schedule(() => {
      const result = extractLap(car.samples, completedAt, message.lapTime);
      if (result.error) {
        this.log(`[${this.config.name}] Vuelta ${lapNumber} de ${driver.name} descartada: ${result.error}`);
        return;
      }

      const { segment, startTime } = result;
      const endTime = segment[segment.length - 1].t;
      const events = car.events
        .filter(event => event.t >= startTime && event.t <= endTime)
        .map(event => ({ ...event, t: Math.round(event.t - startTime) }));

      this.onLap({
        managerPort: this.config.managerPort,
        serverNumber: this.config.serverNumber,
        session,
        driver,
        lap: {
          number: lapNumber,
          timeMs: message.lapTime,
          cuts: message.cuts,
          grip: Math.round(message.gripLevel * 1000) / 1000,
          completedAt: new Date(completedAt).toISOString(),
        },
        intervalMs: this.config.realtimeIntervalMs,
        events,
        samples: encodeSamples(segment, startTime),
      });
    }, LAP_EXTRACTION_DELAY_MS);
  }
}

module.exports = { TelemetryServer, extractLap, encodeSamples };
