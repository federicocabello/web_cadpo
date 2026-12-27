// Cuentas con las físicas cargadas: potencia, velocidades de caja, aceleración y balance.
// Son aproximaciones para comparar antes y después; el juego simula mucho más.
import { lookup, parseLut, readCar } from '../manejo/acData';
import { iniNumber, iniValue, readIni, readTable, round } from './datos';
import { realRatio } from './setup';

const AIR = 1.22;
const G = 9.81;
export const CV = 7023.5; // Nm × RPM → CV

export const powerCurveFile = files => (iniValue(files['engine.ini'], 'HEADER', 'POWER_CURVE') || 'power.lut').toLowerCase();

const inlineTable = value => (value || '').replace(/[()]/g, '').split('|').map(pair => pair.split('=').map(Number)).filter(pair => pair.length === 2 && pair.every(Number.isFinite));

/** Turbos del motor. Un ctrl_turbo que depende de las RPM cambia el tope de presión en cada régimen. */
export function readTurbos(files) {
  return readIni(files['engine.ini']).filter(({ name }) => /^TURBO_\d+$/.test(name)).map(({ name }) => {
    const get = (key, fallback) => iniNumber(files['engine.ini'], name, key, fallback);
    const control = files[`ctrl_turbo${name.slice(6)}.ini`];
    const parts = readIni(control).filter(section => section.name.startsWith('CONTROLLER_')).map(({ name: id }) => {
      const lut = iniValue(control, id, 'LUT') || '';
      return { input: iniValue(control, id, 'INPUT'), mix: iniValue(control, id, 'COMBINATOR'), table: lut.startsWith('(') ? inlineTable(lut) : parseLut(files[lut.toLowerCase()]) };
    });
    const byRpm = parts.length === 1 && parts[0].input === 'RPMS' && parts[0].table.length ? parts[0].table : null;
    return { name, max: get('MAX_BOOST', 0), wastegate: get('WASTEGATE', 0), reference: get('REFERENCE_RPM', 1), gamma: get('GAMMA', 1), byRpm, controlled: parts.length > 0 };
  });
}

export function engineOf(files) {
  const table = readTable(files[powerCurveFile(files)]).sort((a, b) => a[0] - b[0]);
  const turbos = readTurbos(files);
  const lastRpm = table.at(-1)?.[0] || 0;
  const limiter = iniNumber(files['engine.ini'], 'ENGINE_DATA', 'LIMITER', 0) || lastRpm;
  const boost = rpm => turbos.reduce((sum, turbo) => {
    const free = turbo.max * Math.min(1, (rpm / Math.max(1, turbo.reference)) ** turbo.gamma);
    const top = turbo.byRpm ? lookup(turbo.byRpm, rpm) : turbo.wastegate || Infinity;
    return sum + Math.max(0, Math.min(free, top));
  }, 0);
  const torque = rpm => lookup(table, rpm) * (1 + boost(rpm));
  // El pico se busca en todo el régimen que se usa, no solo en los puntos de la tabla, y nunca pasado el limitador.
  const peak = { cv: 0, cvRpm: 0, nm: 0, nmRpm: 0 };
  for (let rpm = Math.max(500, table[0]?.[0] || 0); rpm <= limiter; rpm += 10) {
    const nm = torque(rpm);
    const cv = (nm * rpm) / CV;
    if (nm > peak.nm) Object.assign(peak, { nm, nmRpm: rpm });
    if (cv > peak.cv) Object.assign(peak, { cv, cvRpm: rpm });
  }
  return { table, turbos, limiter, lastRpm, boost, torque, peak, idle: iniNumber(files['engine.ini'], 'ENGINE_DATA', 'MINIMUM', 1000) };
}

/** Velocidad en km/h a esas RPM. */
export const speedAt = (rpm, ratio, final, radius) => (ratio > 0 && final > 0 ? (rpm / (ratio * final)) * 2 * Math.PI * radius * 0.06 : 0);

// Conviene pasar el cambio cuando la marcha que sigue ya empuja más a esa velocidad.
// Se busca desde el limitador para abajo: así un pozo en la curva del motor no adelanta el cambio.
function shiftPoint(engine, ratio, next) {
  if (!(next > 0 && ratio > 0)) return engine.limiter;
  const lowest = Math.max(engine.limiter * 0.4, engine.idle);
  let shift = engine.limiter;
  for (let rpm = engine.limiter - 10; rpm > lowest && engine.torque(rpm) * ratio < engine.torque((rpm * next) / ratio) * next; rpm -= 10) shift = rpm;
  return shift;
}

export function gearboxOf(files, engine = engineOf(files)) {
  const drive = files['drivetrain.ini'];
  const count = iniNumber(drive, 'GEARS', 'COUNT', 0);
  const final = realRatio(files, 'FINAL');
  const type = (iniValue(drive, 'TRACTION', 'TYPE') || 'RWD').toUpperCase();
  const radius = iniNumber(files['tyres.ini'], type.startsWith('FWD') ? 'FRONT' : 'REAR', 'RADIUS', 0.3);
  return buildGearbox(engine, { count, final, radius, ratios: Array.from({ length: count }, (_, index) => realRatio(files, `GEAR_${index + 1}`)) });
}

function buildGearbox(engine, { count, final, radius, ratios }) {
  const force = (speed, ratio) => { // speed en m/s; fuerza en las ruedas
    const rpm = (speed / radius) * ratio * final * (60 / (2 * Math.PI));
    return rpm > engine.limiter ? 0 : (engine.torque(Math.max(rpm, engine.idle)) * ratio * final) / radius;
  };
  const gears = ratios.map((ratio, index) => {
    const next = ratios[index + 1];
    const shift = shiftPoint(engine, ratio, next);
    return { number: index + 1, ratio, max: speedAt(engine.limiter, ratio, final, radius), shift, shiftSpeed: speedAt(shift, ratio, final, radius), drop: next > 0 && ratio > 0 ? (shift * next) / ratio : null };
  });
  return { count, final, radius, ratios, gears, force };
}

/** La misma caja con otra relación en una marcha (1 = primera, 0 = el final), sin tocar los archivos. */
export const withChange = (engine, gearbox, number, ratio) => buildGearbox(engine, number === 0 ? { ...gearbox, final: ratio } : { ...gearbox, ratios: gearbox.ratios.map((item, index) => (index === number - 1 ? ratio : item)) });

/** Final para que la última marcha llegue a esa velocidad en el limitador. */
export const finalForTop = (engine, gearbox, speed) => round(Math.min(20, speedAt(engine.limiter, gearbox.ratios.at(-1), 1, gearbox.radius) / Math.max(1, speed)));

/** Parte de la potencia máxima que hay a esas RPM (0 a 1). */
export const powerShare = (engine, rpm) => (engine.peak.cv ? Math.max(0, (engine.torque(rpm) * rpm) / CV / engine.peak.cv) : 0);

/** RPM desde y hasta las que el motor da al menos el 90 % de su potencia. Si tiene dos picos, abarca los dos. */
export function powerBand(engine) {
  let [low, high] = [engine.peak.cvRpm, engine.peak.cvRpm];
  for (let rpm = 500; rpm <= engine.limiter; rpm += 20) if (powerShare(engine, rpm) >= 0.9) { low = Math.min(low, rpm); high = Math.max(high, rpm); }
  return { low, high };
}

/** Mejor punto en la parte alta del régimen, que es donde trabaja la última marcha: { cv, rpm }. */
export function highPeak(engine) {
  const best = { cv: 0, rpm: engine.limiter };
  for (let rpm = Math.round(engine.limiter * 0.065) * 10; rpm <= engine.limiter; rpm += 10) { const cv = (engine.torque(rpm) * rpm) / CV; if (cv > best.cv) Object.assign(best, { cv, rpm }); }
  return best;
}

// Una marcha siempre queda entre la anterior y la siguiente.
function between({ ratios }, number, ratio) {
  const [longer, shorter] = [ratios[number], ratios[number - 2]];
  const low = longer > 0 ? longer * 1.01 : 0.1;
  const high = shorter > 0 ? shorter * 0.99 : 20;
  return round(low < high ? Math.min(high, Math.max(low, ratio)) : ratio);
}

/** Relación para que la marcha llegue a esa velocidad en el limitador. */
export const ratioForTop = (engine, gearbox, number, speed) => between(gearbox, number, speedAt(engine.limiter, 1, gearbox.final, gearbox.radius) / Math.max(1, speed));

/** Relación para que, al poner la marcha, el motor caiga hasta esas RPM. El mejor punto de cambio se mueve con la relación, por eso se busca. */
export function ratioForDrop(engine, gearbox, number, rpm) {
  const previous = gearbox.ratios[number - 2];
  let [low, high] = [0.2, 0.99];
  for (let step = 0; step < 15; step += 1) {
    const part = (low + high) / 2;
    if (shiftPoint(engine, previous, previous * part) * part < rpm) low = part; else high = part;
  }
  return between(gearbox, number, previous * high);
}

/** La misma caja con otras relaciones en todas las marchas, sin tocar los archivos. */
export const withRatios = (engine, gearbox, ratios) => buildGearbox(engine, { ...gearbox, ratios });

/**
 * Relaciones para correr toda una fila del gráfico lo mismo, así los puntos conservan la distancia entre ellos.
 * 'top': todas las marchas llegan delta km/h más lejos. 'drop': todas entran delta RPM más arriba; la 1ª queda igual
 * y las demás se calculan en cadena, porque cada una depende de la anterior. Ninguna pasa de maxSpeed.
 */
export function ratiosForRow(engine, gearbox, kind, delta, maxSpeed) {
  const { gears, ratios, final, radius } = gearbox;
  const values = gears.map(gear => (kind === 'top' ? gear.max : gear.drop)).filter(value => value > 0);
  if (!values.length) return ratios;
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const [floor, ceiling] = kind === 'top' ? [low * 0.5, maxSpeed] : [Math.min(low, engine.limiter * 0.4), Math.max(high, engine.limiter * 0.97)];
  const move = Math.min(ceiling - high, Math.max(floor - low, delta));
  const place = by => {
    if (Math.abs(by) < (kind === 'top' ? 0.05 : 2)) return ratios;
    if (kind === 'top') return ratios.map((ratio, index) => (ratio > 0 ? round(speedAt(engine.limiter, 1, final, radius) / (gears[index].max + by)) : ratio));
    return ratios.reduce((done, ratio, index) => {
      const drop = gears[index - 1]?.drop;
      return [...done, drop ? ratioForDrop(engine, { ratios: done }, index + 1, drop + by) : ratio];
    }, []);
  };
  // Si una marcha queda pegada a la anterior ya no puede subir más: ahí frena toda la fila, para no perder las distancias.
  const fits = list => list.every((ratio, index) => !(ratio > 0) || (speedAt(engine.limiter, ratio, final, radius) <= maxSpeed && (!index || ratio <= Math.max(list[index - 1] * 0.988, ratios[index]))));
  const wanted = place(move);
  if (kind === 'top' || fits(wanted)) return wanted;
  let [good, bad] = [0, move];
  for (let step = 0; step < 6; step += 1) { const half = (good + bad) / 2; if (fits(place(half))) good = half; else bad = half; }
  return place(good);
}

// Reparto de la carga y límite de agarre de un eje para una aceleración lateral.
function axleLimit(car, axle, { mass, downforce, geometric, elastic }) {
  const grip = load => axle.tyre.dy * Math.max(load / axle.tyre.fz0, 0.05) ** (axle.tyre.expY - 1) * load;
  let [low, high] = [0, 80];
  for (let step = 0; step < 40; step += 1) {
    const ay = (low + high) / 2;
    const wheel = (mass * G + downforce) / 2;
    const transfer = Math.min(wheel, ay * (geometric + elastic));
    if (grip(wheel + transfer) + grip(Math.max(0, wheel - transfer)) > mass * ay) low = ay; else high = ay;
  }
  return low / G;
}

function airOf({ front, rear, mass, wheelbase, frontWeight: share, wings: parts }) {
  // Aire: arrastre y carga total a una velocidad (m/s).
  const wings = parts.reduce((sum, wing) => ({ drag: sum.drag + wing.drag, lift: sum.lift + wing.lift, moment: sum.moment + wing.lift * wing.x }), { drag: 0, lift: 0, moment: 0 });
  const downforce = speed => {
    const q = 0.5 * AIR * speed * speed;
    const frontArm = wheelbase * (1 - share);
    const onFront = (wings.moment + wings.lift * (wheelbase - frontArm)) / wheelbase;
    return { front: q * onFront, rear: q * (wings.lift - onFront), total: q * wings.lift, drag: q * wings.drag };
  };
  const rolling = speed => mass * G * ((front.tyre.roll0 + rear.tyre.roll0) / 2 + ((front.tyre.roll1 + rear.tyre.roll1) / 2) * speed * speed) / 1000;
  return { downforce, rolling };
}

/** Velocidad (km/h) a la que el aire y las gomas se comen toda la potencia: con ninguna caja se pasa de ahí. null si falta algún archivo. */
export function airLimit(files, engine) {
  let car;
  try { car = readCar(files); } catch { return null; }
  const { downforce, rolling } = airOf(car);
  const watts = (highPeak(engine).cv * CV * 2 * Math.PI) / 60;
  if (!(watts > 0)) return null;
  for (let speed = 5; speed < 140; speed += 0.1) if ((downforce(speed).drag + rolling(speed)) * speed >= watts) return speed * 3.6;
  return null;
}

/** Todos los números para comparar. null si falta algún archivo. */
export function analyse(files) {
  let car;
  try { car = readCar(files); } catch { return null; }
  const engine = engineOf(files);
  const gearbox = gearboxOf(files, engine);
  const { front, rear, mass, wheelbase } = car;
  const share = car.frontWeight;
  const cgHeight = Math.max(0.05, ((front.radius - front.baseY) + (rear.radius - rear.baseY)) / 2);

  const { downforce, rolling } = airOf(car);

  // Recta desde parado, a fondo, con el cambio en el mejor punto.
  const marks = { to100: null, to200: null, metres400: null };
  let [speed, distance, time, gear, shifting, acceleration] = [0.1, 0, 0, 0, 0, 0];
  let topSpeed = 0;
  const step = 0.01;
  const drivenAxle = { FWD: ['front'], RWD: ['rear'], AWD: ['front', 'rear'] }[car.traction];
  while (time < 90 && gearbox.count) {
    const air = downforce(speed);
    const shifted = (mass * acceleration * cgHeight) / wheelbase;
    const loads = { front: mass * G * share - shifted + air.front, rear: mass * G * (1 - share) + shifted + air.rear };
    const traction = drivenAxle.reduce((sum, key) => { const { tyre } = car[key]; const load = Math.max(0, loads[key] / 2); return sum + 2 * load * tyre.dx * Math.max(load / tyre.fz0, 0.05) ** (tyre.expX - 1); }, 0);
    const pull = shifting > 0 ? 0 : Math.min(traction, gearbox.force(speed, gearbox.ratios[gear]));
    acceleration = (pull - air.drag - rolling(speed)) / (mass * 1.04);
    speed = Math.max(0.1, speed + acceleration * step);
    distance += speed * step; time += step; shifting -= step;
    topSpeed = Math.max(topSpeed, speed * 3.6);
    if (marks.to100 === null && speed * 3.6 >= 100) marks.to100 = time;
    if (marks.to200 === null && speed * 3.6 >= 200) marks.to200 = time;
    if (marks.metres400 === null && distance >= 400) marks.metres400 = time;
    if (shifting <= 0 && gear < gearbox.count - 1 && speed * 3.6 >= gearbox.gears[gear].shiftSpeed * 0.999) { gear += 1; shifting = car.shiftUp; }
  }

  // Balance en curva: cuánto carga cada eje y cuál se queda sin agarre primero.
  const rollOf = axle => (axle.spring * axle.track ** 2) / 2 + axle.arb * axle.track ** 2;
  const rollFront = rollOf(front) / ((rollOf(front) + rollOf(rear)) || 1);
  const rollArm = Math.max(0, cgHeight - (front.rollCentre * share + rear.rollCentre * (1 - share)));
  const corner = kmh => {
    const air = downforce(kmh / 3.6);
    const make = (axle, part, force, roll) => axleLimit(car, axle, { mass: mass * part, downforce: force, geometric: (mass * part * axle.rollCentre) / axle.track, elastic: (mass * rollArm * roll) / axle.track });
    const limits = [make(front, share, air.front, rollFront), make(rear, 1 - share, air.rear, 1 - rollFront)];
    return { grip: Math.min(...limits), balance: (limits[0] / limits[1] - 1) * 100 };
  };

  // Freno a 100 km/h: qué eje bloquea primero y cuánto conviene mandar adelante.
  const mu = (front.tyre.dx + rear.tyre.dx) / 2;
  const idealFront = Math.min(0.95, share + (mu * cgHeight) / wheelbase);
  const hold = { front: (2 * car.brakes.torque * car.brakes.front) / front.radius, rear: (2 * car.brakes.torque * (1 - car.brakes.front)) / rear.radius };
  const ride = (axle, part) => {
    const sprung = Math.max(20, (mass * part) / 2 - axle.hubMass);
    const critical = 2 * Math.sqrt(axle.spring * sprung) || 1;
    return { frequency: Math.sqrt(axle.spring / sprung) / (2 * Math.PI), bump: axle.bump / critical, rebound: axle.rebound / critical };
  };
  const at200 = downforce(200 / 3.6);
  return {
    engine, gearbox, ...marks, topSpeed,
    mass, frontWeight: share * 100, powerToWeight: mass / Math.max(1, engine.peak.cv),
    slow: corner(80), fast: corner(180), rollFront: rollFront * 100,
    frontRide: ride(front, share), rearRide: ride(rear, 1 - share),
    downforce: at200.total / G, downforceFront: at200.front / G, downforceRear: at200.rear / G, drag: at200.drag / G,
    brakeFront: car.brakes.front * 100, idealBrake: idealFront * 100, brakesLock: hold.front + hold.rear > mu * mass * G,
  };
}

// ---------- Curva del motor ----------
export const scaleCurve = (table, factor) => table.map(([rpm, nm]) => [rpm, round(nm * factor, 2)]);
/** Sube o baja solo una zona del régimen, con los bordes suaves. */
export const scaleZone = (table, from, to, percent) => {
  const soft = Math.max(1, (to - from) * 0.35);
  return table.map(([rpm, nm]) => {
    const away = rpm < from ? from - rpm : rpm > to ? rpm - to : 0;
    const weight = away >= soft ? 0 : (1 + Math.cos((Math.PI * away) / soft)) / 2;
    return [rpm, round(nm * (1 + (percent / 100) * weight), 2)];
  });
};
export const stretchCurve = (table, factor) => table.map(([rpm, nm]) => [Math.round(rpm * factor), nm]);

/** Relaciones intermedias con saltos parejos que se achican hacia arriba, dejando fijas la primera y la última. */
export function spreadRatios(first, last, count) {
  if (count < 3) return count === 2 ? [first, last] : [first];
  const progress = 0.9; // cada salto es un 10 % más corto que el anterior
  const weights = Array.from({ length: count - 1 }, (_, index) => progress ** index);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let done = 0;
  return [first, ...weights.map(weight => { done += weight; return round(first * (last / first) ** (done / total)); })];
}
