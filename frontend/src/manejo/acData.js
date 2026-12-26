// Lee la carpeta data de un mod de Assetto Corsa y arma la ficha que usa la simulación.
// Recibe los archivos como texto: { 'car.ini': '...', 'power.lut': '...' }.
const lines = text => text.replace(/\r\n?|\n/g, '\n').split('\n').map(line => line.replace(/;.*/, '').trim()).filter(Boolean);

export function parseIni(text = '') {
  const sections = {};
  let current = null;
  lines(text).forEach(line => {
    const header = line.match(/^\[(.+?)\]/);
    if (header) { current = sections[header[1].toUpperCase()] ||= {}; return; }
    const split = line.indexOf('=');
    if (current && split > 0) current[line.slice(0, split).trim().toUpperCase()] ??= line.slice(split + 1).trim();
  });
  return sections;
}

export const parseLut = (text = '') => lines(text).map(line => line.split('|').map(Number)).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y)).sort((a, b) => a[0] - b[0]);

export function lookup(table, x) {
  if (!table?.length) return 0;
  if (x <= table[0][0]) return table[0][1];
  for (let index = 1; index < table.length; index += 1) {
    const [x1, y1] = table[index];
    if (x <= x1) { const [x0, y0] = table[index - 1]; return x1 === x0 ? y1 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0); }
  }
  return table.at(-1)[1];
}

const NEEDED = ['car.ini', 'engine.ini', 'drivetrain.ini', 'suspensions.ini', 'tyres.ini', 'brakes.ini'];

// Corte de dos rectas en el plano de frente [hacia adentro, altura].
function crossing([a, b], [c, d]) {
  const [r, s] = [[b[0] - a[0], b[1] - a[1]], [d[0] - c[0], d[1] - c[1]]];
  const det = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(det) < 1e-6) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / det;
  return [a[0] + t * r[0], a[1] + t * r[1]];
}

// Centro de rolido y cuánta comba gana por metro de recorrido, según los brazos de la suspensión.
function geometry(axle, radius, track) {
  const point = name => (axle[name] || '').split(',').map(Number);
  const middle = (one, two) => { const [a, b] = [point(one), point(two)]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
  const flat = name => point(name).slice(0, 2);
  const type = (axle.TYPE || '').toUpperCase();
  if (type.startsWith('AXLE')) return { rollCentre: radius, camberGain: 0, solid: true };
  let centre = null;
  const lower = [flat('WBTYRE_BOTTOM'), middle('WBCAR_BOTTOM_FRONT', 'WBCAR_BOTTOM_REAR')];
  if (type.startsWith('STRUT')) {
    const [top, foot] = [flat('STRUT_CAR'), flat('STRUT_TYRE')];
    centre = crossing(lower, [top, [top[0] + (top[1] - foot[1]), top[1] - (top[0] - foot[0])]]); // perpendicular al amortiguador
  } else centre = crossing(lower, [flat('WBTYRE_TOP'), middle('WBCAR_TOP_FRONT', 'WBCAR_TOP_REAR')]);
  if (!centre || !centre.every(Number.isFinite) || Math.abs(centre[0]) < 0.2) return { rollCentre: 0.05, camberGain: 0 };
  const rollCentre = ((centre[1] + radius) / centre[0]) * (track / 2);
  return { rollCentre: Math.min(0.35, Math.max(-0.1, rollCentre)), camberGain: Math.min(3, Math.max(-3, 1 / centre[0])) };
}

export function readCar(files, fallbackName = 'Auto') {
  const all = Object.fromEntries(Object.entries(files).map(([name, text]) => [name.toLowerCase(), text]));
  const missing = NEEDED.filter(name => !all[name]);
  if (missing.length) throw new Error(`Faltan archivos en la carpeta: ${missing.join(', ')}`);
  const [car, engine, drive, suspension, tyres, brakes, aero, electronics] = ['car', 'engine', 'drivetrain', 'suspensions', 'tyres', 'brakes', 'aero', 'electronics'].map(name => parseIni(all[`${name}.ini`]));
  // Algunos mods usan la coma como separador decimal.
  const number = (section, key, fallback = 0) => { const value = parseFloat(String(section?.[key] ?? '').replace(',', '.')); return Number.isFinite(value) ? value : fallback; };
  const lut = name => parseLut(all[(name || '').toLowerCase()]);

  const axle = (key, tyreKey) => {
    const [part, tyre] = [suspension[key], tyres[tyreKey]];
    const [radius, track] = [number(tyre, 'RADIUS', 0.3), number(part, 'TRACK', 1.4)];
    const fz0 = number(tyre, 'FZ0', 3000);
    return {
      track, radius, baseY: number(part, 'BASEY', -0.2),
      hubMass: number(part, 'HUB_MASS', 60),
      camber: number(part, 'STATIC_CAMBER'),
      spring: number(part, 'SPRING_RATE', 60000), progressive: number(part, 'PROGRESSIVE_SPRING_RATE'),
      bumpStop: number(part, 'BUMP_STOP_RATE'), bumpUp: number(part, 'BUMPSTOP_UP', 0.08),
      bump: number(part, 'DAMP_BUMP', 4000), fastBump: number(part, 'DAMP_FAST_BUMP', number(part, 'DAMP_BUMP', 4000)), bumpAt: number(part, 'DAMP_FAST_BUMPTHRESHOLD', 10),
      rebound: number(part, 'DAMP_REBOUND', 5000), fastRebound: number(part, 'DAMP_FAST_REBOUND', number(part, 'DAMP_REBOUND', 5000)), reboundAt: number(part, 'DAMP_FAST_REBOUNDTHRESHOLD', 10),
      arb: number(suspension.ARB, key),
      ...geometry(part, radius, track),
      tyre: {
        rate: number(tyre, 'RATE', 200000), inertia: number(tyre, 'ANGULAR_INERTIA', 1.2), fz0,
        // Las gomas viejas no traen DY_REF: se usa el agarre base.
        dy: number(tyre, 'DY_REF', number(tyre, 'DY0', 1.2)), dx: number(tyre, 'DX_REF', number(tyre, 'DX0', 1.2)),
        expY: number(tyre, 'LS_EXPY', 0.85), expX: number(tyre, 'LS_EXPX', 0.88),
        limit: number(tyre, 'FRICTION_LIMIT_ANGLE', 8), flexGain: number(tyre, 'FLEX_GAIN'), cx: number(tyre, 'CX_MULT', 1),
        falloff: number(tyre, 'FALLOFF_LEVEL', 0.85), falloffSpeed: number(tyre, 'FALLOFF_SPEED', 2),
        speed: number(tyre, 'SPEED_SENSITIVITY', 0.003), relax: number(tyre, 'RELAXATION_LENGTH', 0.08),
        roll0: number(tyre, 'ROLLING_RESISTANCE_0', 10), roll1: number(tyre, 'ROLLING_RESISTANCE_1', 0.0005),
        camberGain: number(tyre, 'CAMBER_GAIN', 0.1), camber0: number(tyre, 'DCAMBER_0', 1), camber1: number(tyre, 'DCAMBER_1', -10), brakeGain: number(tyre, 'BRAKE_DX_MOD'),
      },
    };
  };

  const wings = Object.keys(aero).filter(key => /^WING_\d+$/.test(key)).map(key => {
    const wing = aero[key];
    const area = number(wing, 'CHORD', 1) * number(wing, 'SPAN', 1);
    const angle = number(wing, 'ANGLE');
    const [, y = 0, x = 0] = (wing.POSITION || '').split(',').map(Number);
    return { x: x || 0, y: y || 0, lift: area * lookup(lut(wing.LUT_AOA_CL), angle) * number(wing, 'CL_GAIN', 1), drag: area * lookup(lut(wing.LUT_AOA_CD), angle) * number(wing, 'CD_GAIN', 1) };
  });

  const turbo = Object.keys(engine).filter(key => /^TURBO_\d+$/.test(key)).reduce((sum, key) => sum + Math.min(number(engine[key], 'MAX_BOOST'), number(engine[key], 'WASTEGATE', 99) || 99), 0);
  const type = (drive.TRACTION?.TYPE || 'RWD').toUpperCase();
  const [width = 1.6, height = 1.2, length = 4] = (car.BASIC?.INERTIA || '').split(',').map(Number);
  return {
    name: car.INFO?.SCREEN_NAME || fallbackName,
    mass: number(car.BASIC, 'TOTALMASS', 1000) + number(car.FUEL, 'FUEL') * 0.74,
    inertia: [width, height, length],
    steerLock: number(car.CONTROLS, 'STEER_LOCK', 450) / Math.abs(number(car.CONTROLS, 'STEER_RATIO', 15) || 15),
    wheelTurn: number(car.CONTROLS, 'STEER_LOCK', 450),
    wheelbase: number(suspension.BASIC, 'WHEELBASE', 2.4), frontWeight: number(suspension.BASIC, 'CG_LOCATION', 0.5),
    front: axle('FRONT', 'FRONT'), rear: axle('REAR', 'REAR'),
    engine: {
      torque: lut(engine.HEADER?.POWER_CURVE || 'power.lut').map(([rpm, torque]) => [rpm, torque * (1 + turbo)]),
      inertia: number(engine.ENGINE_DATA, 'INERTIA', 0.15), limiter: number(engine.ENGINE_DATA, 'LIMITER', 7000) || 7000, idle: number(engine.ENGINE_DATA, 'MINIMUM', 1000),
      coastRpm: number(engine.COAST_REF, 'RPM', 7000) || 7000, coastTorque: number(engine.COAST_REF, 'TORQUE', 50),
    },
    traction: type.startsWith('FWD') ? 'FWD' : type.startsWith('RWD') ? 'RWD' : 'AWD',
    gears: Array.from({ length: number(drive.GEARS, 'COUNT', 5) }, (_, index) => number(drive.GEARS, `GEAR_${index + 1}`, 1)),
    reverse: number(drive.GEARS, 'GEAR_R', -3), final: number(drive.GEARS, 'FINAL', 4),
    diff: { power: number(drive.DIFFERENTIAL, 'POWER', 0.2), coast: number(drive.DIFFERENTIAL, 'COAST', 0.2), preload: number(drive.DIFFERENTIAL, 'PRELOAD') },
    shiftUp: number(drive.GEARBOX, 'CHANGE_UP_TIME', 120) / 1000, shiftDown: number(drive.GEARBOX, 'CHANGE_DN_TIME', 180) / 1000,
    brakes: { torque: number(brakes.DATA, 'MAX_TORQUE', 1500), front: number(brakes.DATA, 'FRONT_SHARE', 0.65) },
    abs: number(electronics.ABS, 'PRESENT') && number(electronics.ABS, 'ACTIVE') ? number(electronics.ABS, 'SLIP_RATIO_LIMIT', 0.12) : 0,
    tc: number(electronics.TRACTION_CONTROL, 'PRESENT') && number(electronics.TRACTION_CONTROL, 'ACTIVE') ? number(electronics.TRACTION_CONTROL, 'SLIP_RATIO_LIMIT', 0.12) : 0,
    wings,
  };
}
