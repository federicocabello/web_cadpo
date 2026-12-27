// Lee del data del mod lo que el piloto puede tocar en el juego y lo resume. Viaja adentro del modelo, cifrado como todo el taller.
// Solo se guarda lo que hace falta para decir qué valor poner: rangos, pasos, cómo viene el auto y las medidas con las que auto.js calcula cómo responde. Los archivos del data no se suben.
import { iniNumber, iniSection, iniValue, readIni, readTable, round } from '../fisicas/datos';
import { ratioList, realRatio, setupControls, usesGearSets } from '../fisicas/setup';
import { engineOf, gearboxOf } from '../fisicas/calculos';
import { lookup, readCar } from '../manejo/acData';

const AXLES = [['front', 'FRONT'], ['rear', 'REAR']];
const USED = /^(CAMBER|TOE_OUT|PRESSURE|ROD_LENGTH|SPRING_RATE|DAMP_BUMP|DAMP_FAST_BUMP|DAMP_REBOUND|DAMP_FAST_REBOUND)_(LF|RF|LR|RR)$|^(ARB_FRONT|ARB_REAR|FRONT_BIAS|BRAKE_POWER_MULT|DIFF_POWER|DIFF_COAST|DIFF_PRELOAD|WING_\d+)$/;

const both = action => Object.fromEntries(AXLES.map(([id, name]) => [id, action(name)]));
const vector = text => { const parts = String(text || '').split(',').map(part => Number.parseFloat(part)); return parts.length === 3 && parts.every(Number.isFinite) ? parts : null; };
const minus = (a, b) => a.map((value, index) => value - b[index]);
const dot = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const size = Math.hypot(...a); return a.map(value => value / size); };

/**
 * Cuántos grados se cierra la rueda por cada unidad de TOE_OUT del setup (0,01 mm).
 * El juego corre hacia afuera, esa distancia, la punta de la barra de dirección que va al auto. La rueda gira sobre su eje de dirección,
 * así que si la barra está adelante del eje las ruedas se abren y si está atrás se cierran: el signo cambia de un auto a otro.
 */
export function toePerUnit(suspensions, axle) {
  const point = key => vector(iniValue(suspensions, axle, key));
  const [bottom, top, wheel, car] = [point('WBTYRE_BOTTOM'), point('WBTYRE_TOP') || point('STRUT_CAR'), point('WBTYRE_STEER'), point('WBCAR_STEER')];
  if (!bottom || !top || !wheel || !car) return null;
  const rod = unit(minus(wheel, car));
  const pivot = unit(minus(top, bottom));
  const lever = dot(rod, cross(pivot, minus(wheel, bottom)));
  if (!(Math.abs(lever) > 0.03)) return null; // una barra casi sin brazo no sirve para calcular
  return round(((-rod[0] * pivot[1]) / lever) * (180 / Math.PI) * 1e-5, 7);
}

// El juego suma 0,16 psi por cada grado que la goma pasa de 26 °C, salvo que el mod diga otra cosa.
const GAIN = 0.16;
/** Cuánto sube la presión desde boxes hasta que la goma está en la temperatura en la que más agarra. */
function tyreHeat(files, axle) {
  const tyres = files['tyres.ini'];
  const index = iniNumber(tyres, 'COMPOUND_DEFAULT', 'INDEX', 0);
  const name = index && iniSection(tyres, `${axle}_${index}`) ? `${axle}_${index}` : axle;
  if (!iniSection(tyres, name)) return null;
  const curve = readTable(files[iniValue(tyres, `THERMAL_${name}`, 'PERFORMANCE_CURVE')?.toLowerCase()]);
  const best = Math.max(...curve.map(([, grip]) => grip));
  const good = curve.filter(([, grip]) => grip >= best - 0.002).map(([degrees]) => degrees);
  const middle = good.length ? (good[0] + good.at(-1)) / 2 : 85;
  const degrees = Math.round(Math.min(110, Math.max(60, middle)));
  return { degrees, psi: round((degrees - 26) * iniNumber(tyres, name, 'PRESSURE_TEMPERATURE_GAIN', GAIN), 2) };
}

// Avance de la rueda de adelante, en grados: cuánto se inclina hacia atrás el eje sobre el que gira.
function casterOf(suspensions) {
  const [bottom, top] = [vector(iniValue(suspensions, 'FRONT', 'WBTYRE_BOTTOM')), vector(iniValue(suspensions, 'FRONT', 'WBTYRE_TOP')) || vector(iniValue(suspensions, 'FRONT', 'STRUT_CAR'))];
  return bottom && top && top[1] > bottom[1] ? round((Math.atan2(bottom[2] - top[2], top[1] - bottom[1]) * 180) / Math.PI, 1) : null;
}

/** Lo que auto.js necesita para calcular cómo responde el auto: medidas, gomas, frenos, motor, caja y aire. null si faltan archivos. */
function readAuto(files) {
  let car;
  try { car = readCar({ ...files, 'engine.ini': files['engine.ini'] || ' ' }); } catch { return null; }
  const { 'suspensions.ini': suspensions, 'tyres.ini': tyres, 'aero.ini': aero } = files;
  const index = iniNumber(tyres, 'COMPOUND_DEFAULT', 'INDEX', 0);
  const axle = name => {
    const { hubMass, tyre, ...part } = car[name === 'FRONT' ? 'front' : 'rear'];
    const compound = index && iniSection(tyres, `${name}_${index}`) ? `${name}_${index}` : name;
    const rubber = (key, other) => iniNumber(tyres, compound, key, other);
    const { track, radius, spring, arb, bump, fastBump, rebound, fastRebound, camber, rollCentre, camberGain, solid } = part;
    return {
      track, radius: rubber('RADIUS', radius), hub: solid ? hubMass / 2 : hubMass, /* el eje rígido es una sola pieza para las dos ruedas */ spring, arb, bump, fastBump, rebound, fastRebound, camber, rollCentre: round(rollCentre, 4), gain: round(camberGain, 4), solid: Boolean(solid),
      bumpAt: iniNumber(suspensions, name, 'DAMP_FAST_BUMPTHRESHOLD', 10), reboundAt: iniNumber(suspensions, name, 'DAMP_FAST_REBOUNDTHRESHOLD', 10),
      rod: iniNumber(suspensions, name, 'ROD_LENGTH', 0), toeOut: round(iniNumber(suspensions, name, 'TOE_OUT', 0) * 100000, 3), stop: iniNumber(suspensions, name, 'BUMPSTOP_UP', 0.08), stopRate: iniNumber(suspensions, name, 'BUMP_STOP_RATE', 100000),
      rate: rubber('RATE', tyre.rate), fz0: rubber('FZ0', 3000), dy: rubber('DY_REF', rubber('DY0', tyre.dy)), dx: rubber('DX_REF', rubber('DX0', tyre.dx)), expY: rubber('LS_EXPY', tyre.expY), expX: rubber('LS_EXPX', tyre.expX),
      slide: rubber('FALLOFF_LEVEL', 0.85), limit: rubber('FRICTION_LIMIT_ANGLE', tyre.limit), camberGain: rubber('DCAMBER_0', 0), camberLoss: rubber('DCAMBER_1', 0),
      psi: rubber('PRESSURE_STATIC', 26), ideal: rubber('PRESSURE_IDEAL', 26), psiLoss: rubber('PRESSURE_D_GAIN', 0),
    };
  };
  const [front, rear] = [axle('FRONT'), axle('REAR')];
  // Cada alerón: carga y freno según el ángulo, en los puntos que deja poner el setup.
  const wings = readIni(aero).filter(({ name }) => /^WING_\d+$/.test(name)).map(({ name }) => {
    const get = (key, other) => iniNumber(aero, name, key, other);
    const area = get('CHORD', 1) * get('SPAN', 1);
    const [cl, cd] = ['LUT_AOA_CL', 'LUT_AOA_CD'].map(key => readTable(files[iniValue(aero, name, key)?.toLowerCase()]).sort((a, b) => a[0] - b[0]));
    const angle = get('ANGLE', 0);
    const [from, to] = [iniNumber(files['setup.ini'], name, 'MIN', angle), iniNumber(files['setup.ini'], name, 'MAX', angle)].sort((a, b) => a - b);
    const points = from < to ? Array.from({ length: 13 }, (_, step) => from + ((to - from) * step) / 12) : [angle];
    return { name, angle, x: vector(iniValue(aero, name, 'POSITION'))?.[2] ?? 0, table: points.map(at => [round(at, 3), round(area * lookup(cl, at) * get('CL_GAIN', 1), 5), round(area * lookup(cd, at) * get('CD_GAIN', 1), 5)]) };
  }).filter(({ table }) => table.some(([, lift, drag]) => lift || drag));
  // Del motor va la curva cada 250 vueltas.
  const engine = engineOf(files);
  const count = engine.table.length ? Math.max(2, Math.ceil((engine.limiter - 1000) / 250) + 1) : 0;
  const gearbox = gearboxOf(files, engine);
  const abs = ['PRESENT', 'ACTIVE'].every(key => iniNumber(files['electronics.ini'], 'ABS', key, 0) === 1); // como lo trae el mod
  const result = {
    mass: round(car.mass, 1), share: car.frontWeight, base: car.wheelbase, height: round((front.radius - car.front.baseY + rear.radius - car.rear.baseY) / 2, 4), drive: { FWD: 'delantera', RWD: 'trasera', AWD: 'total' }[car.traction], front, rear, abs, caster: casterOf(suspensions),
    brake: { torque: car.brakes.torque, share: round(car.brakes.front * 100, 2) }, diff: car.diff, wings, roll0: round((car.front.tyre.roll0 + car.rear.tyre.roll0) / 2), roll1: round((car.front.tyre.roll1 + car.rear.tyre.roll1) / 2, 7),
    engine: { curve: Array.from({ length: count }, (_, step) => Math.min(engine.limiter, 1000 + step * 250)).map(rpm => [rpm, round(engine.torque(rpm), 1)]), limiter: engine.limiter, best: engine.peak.cvRpm, coast: car.engine.coastTorque },
    gears: gearbox.ratios, final: gearbox.final, shift: car.shiftUp,
  };
  const numbers = [result.mass, result.share, result.base, result.height, ...[front, rear].flatMap(item => Object.values(item).filter(value => typeof value !== 'boolean'))];
  return numbers.every(Number.isFinite) && front.spring > 0 && rear.spring > 0 && front.track > 0 && rear.track > 0 && result.brake.torque > 0 ? result : null;
}

/** Resumen del setup, o null si el mod no trae setup.ini. files: { 'setup.ini': texto }, con los nombres en minúscula. */
export function readSetup(files) {
  const text = files['setup.ini'];
  if (!text || !readIni(text).length) return null;
  const suspensions = files['suspensions.ini'];
  const controls = {};
  setupControls(files).filter(({ name, step }) => USED.test(name) && step > 0).forEach(({ name, min, max, step, value }) => {
    // value: cómo viene el auto. La presión de freno no sale en las físicas: arranca al máximo.
    controls[name] = { min, max, step, value: Math.min(max, Math.max(min, value ?? (name === 'BRAKE_POWER_MULT' ? 100 : 0))), tab: (iniValue(text, name, 'TAB') || '').trim() };
  });
  // Si el reparto de freno no está en el setup, puede ser que se cambie manejando.
  const brakes = files['brakes.ini'];
  const [share, step] = [iniNumber(brakes, 'DATA', 'FRONT_SHARE') * 100, iniNumber(brakes, 'DATA', 'ADJUST_STEP', 1)];
  if (!controls.FRONT_BIAS && iniNumber(brakes, 'DATA', 'COCKPIT_ADJUSTABLE', 0) === 1 && share > 0 && step > 0) {
    // El mod no le pone límites: se muestran 25 puntos para cada lado, o menos si no entran.
    const reach = Math.floor(Math.min(25, share, 100 - share) / step) * step;
    controls.FRONT_BIAS = { min: round(share - reach, 2), max: round(share + reach, 2), step, value: round(share, 2), unlimited: true };
  }
  // Algunos mods usan los alerones para elegir accesorios (volante, instrumentos): esos no hacen carga.
  const makesLoad = name => !/custom/i.test(controls[name].tab) && ['CL_GAIN', 'CD_GAIN'].some(key => iniNumber(files['aero.ini'], name, key, 0) !== 0);
  // Un alerón está adelante o atrás según su posición respecto del centro del auto.
  Object.keys(controls).filter(name => name.startsWith('WING_')).forEach(name => {
    if (!makesLoad(name)) delete controls[name];
    else controls[name].front = (vector(iniValue(files['aero.ini'], name, 'POSITION'))?.[2] ?? -1) > 0;
  });
  const finals = ratioList(files, 'FINAL')?.rows;
  // Marchas que se eligen de una lista, con más de una opción.
  const gears = Array.from({ length: iniNumber(files['drivetrain.ini'], 'GEARS', 'COUNT', 0) }, (_, index) => `GEAR_${index + 1}`)
    .map(name => ({ name, list: usesGearSets(files) ? [] : [...new Set((ratioList(files, name)?.rows || []).map(([, ratio]) => ratio))], ratio: realRatio(files, name) })).filter(({ list }) => list.length > 1);
  return {
    controls,
    auto: readAuto(files),
    rigid: both(axle => /^AXLE/i.test(iniValue(suspensions, axle, 'TYPE') || '')),
    toe: both(axle => toePerUnit(suspensions, axle)),
    heat: both(axle => tyreHeat(files, axle)),
    ...(gears.length ? { gears } : {}),
    ...(finals?.length ? { finals, final: iniNumber(files['drivetrain.ini'], 'GEARS', 'FINAL') } : {}),
  };
}
