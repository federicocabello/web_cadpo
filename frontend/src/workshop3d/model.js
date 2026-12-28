// Cuentas simples del taller 3D. Los valores fijos son un ejemplo para entender el concepto; auto.js usa las mismas cuentas con los datos de cada auto.

export const CORNER_ROLL = 3; // grados que se inclina el auto en la curva
const GRIP = 1.2 * 9.81; // frenada máxima, en m/s²
const LOCKED_GRIP = 0.75; // agarre que queda con una rueda patinando
const LOCK_PRESSURE = 80; // presión con la que el pedal a fondo llega justo al límite
const FRONT_LOAD = 0.66; // parte del peso que va adelante al frenar fuerte
const START_SPEED = 200 / 3.6;

// Pisando a fondo desde 200 km/h con esa presión, o con ese reparto y la presión bien puesta.
export function brakeModel({ pressure, bias }) {
  let lockFront = false;
  let lockRear = false;
  let effort;
  let front = FRONT_LOAD;
  if (pressure !== undefined) {
    lockFront = pressure > LOCK_PRESSURE;
    lockRear = lockFront;
    effort = lockFront ? LOCKED_GRIP : pressure / LOCK_PRESSURE;
  } else {
    front = bias / 100;
    // El eje que recibe más freno del que aguanta llega primero al límite.
    const reach = Math.min(FRONT_LOAD / front, (1 - FRONT_LOAD) / (1 - front));
    lockFront = reach < 0.93 && front > FRONT_LOAD;
    lockRear = reach < 0.93 && front < FRONT_LOAD;
    effort = lockFront || lockRear ? reach * 0.9 : reach;
  }
  const decel = GRIP * effort;
  const force = pressure !== undefined ? pressure / LOCK_PRESSURE : 1;
  return {
    lockFront,
    lockRear,
    decel,
    distance: START_SPEED ** 2 / (2 * decel),
    heatFront: front * force * 3.4,
    heatRear: (1 - front) * force * 3.4,
  };
}

// La misma frenada, con el torque, el peso y las gomas del auto. car: fuerza de frenos y agarre de cada eje (auto.js). abs: si el mod lo trae prendido.
// No cuenta la pista, la temperatura ni la carga del aire.
export function realBrake(car, { pressure, bias, abs }) {
  const { front, rear } = car;
  const limit = (axle, load) => axle.grip * load ** (1 + axle.load);
  const loadsAt = decel => { const ahead = clamp(car.weight + decel * car.shift, 0.02, 0.98); return [ahead, 1 - ahead]; };
  const wanted = [front.hold * (pressure / 100) * (bias / 100), rear.hold * (pressure / 100) * (1 - bias / 100)];
  // Lo máximo que podría frenar, con los dos ejes justo en el límite.
  let best = 0;
  for (let step = 0; step < 60; step += 1) { const [a, b] = loadsAt(best); best = (best + limit(front, a) + limit(rear, b)) / 2; }
  // Se aprieta el pedal de a poco: el peso pasa adelante y se ve qué eje llega primero al límite.
  const passed = [false, false];
  let first = null;
  let forces = [0, 0];
  for (let step = 1; step <= 400; step += 1) {
    const loads = loadsAt(forces[0] + forces[1]);
    forces = [front, rear].map((axle, index) => {
      const asked = wanted[index] * Math.min(1, step / 300);
      const top = limit(axle, loads[index]);
      if (asked > top && !passed[index]) { passed[index] = true; first ||= index ? 'atras' : 'adelante'; }
      return passed[index] ? Math.min(asked, top * (abs ? 0.98 : axle.slide)) : asked;
    });
  }
  const decel = Math.max(1, (forces[0] + forces[1]) * 9.81); // sin freno igual lo paran el aire y las gomas
  return {
    lockFront: passed[0] && !abs, lockRear: passed[1] && !abs, passFront: passed[0], passRear: passed[1], first, abs: Boolean(abs), used: (forces[0] + forces[1]) / best,
    decel, distance: START_SPEED ** 2 / (2 * decel), heatFront: (forces[0] / best) * 3.4, heatRear: (forces[1] / best) * 3.4,
  };
}

// Cómo apoya la goma de afuera según la comba y si el auto está doblando.
export function tyreContact(camber, curve) {
  const effective = camber + (curve ? CORNER_ROLL : 0);
  if (effective < -1.5) return 'adentro';
  if (effective > 1.5) return 'afuera';
  return 'parejo';
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// Presión de las gomas: cuánto trabaja el centro y cuánto los bordes (1 = parejo).
export const TYRE_IDEAL = 26;
export function tyrePressure(psi, ideal = TYRE_IDEAL) {
  const extra = psi - ideal;
  return {
    centre: clamp(1 + extra * 0.12, 0, 2),
    edges: clamp(1 - extra * 0.1, 0, 2),
    squash: clamp(0.007 - extra * 0.0008, 0.001, 0.016), // cuánto se aplasta contra el piso, en metros
    state: extra < -3 ? 'baja' : extra > 3 ? 'alta' : 'justa',
  };
}

// Qué eje queda más duro en la curva: ese pierde agarre primero.
export function stiffnessBalance(front, rear) {
  const share = front / (front + rear);
  return share > 0.57 ? 'trompa' : share < 0.43 ? 'cola' : 'parejo';
}

// Carga de cada rueda doblando (1 = la que tiene quieta). El eje más duro pasa más peso a la rueda de afuera.
export function cornerLoads(front, rear) {
  const share = front / (front + rear);
  const [frontMove, rearMove] = [share, 1 - share].map(part => clamp(part * 1.35, 0.1, 0.97));
  return { frontOut: 1 + frontMove, frontIn: 1 - frontMove, rearOut: 1 + rearMove, rearIn: 1 - rearMove };
}

// Una rueda pasa por un piano: resorte, amortiguador y goma, con un cuarto del auto encima.
export const KERB = { height: 0.05, length: 0.5, ramp: 0.12, speed: 5 };
const kerbHeight = position => clamp(Math.min(position, KERB.length - position) / KERB.ramp, 0, 1) * KERB.height;
export const kerbModel = ({ bump, rebound }) => runKerb({ body: 240, wheel: 32, spring: 42000, tyre: 210000, damper: speed => speed * (speed > 0 ? 250 + bump * 480 : 250 + rebound * 640), top: 14000, bottom: -9000 });
// damper: fuerza según la velocidad. room y stop: recorrido hasta el tope de goma y su dureza.
export function runKerb({ body, wheel, spring, tyre, damper, room = Infinity, stop = 0, top = Infinity, bottom = -Infinity, speed = KERB.speed }) {
  const step = 0.0005;
  const samples = [];
  let [bodyY, bodyV, wheelY, wheelV, air, sweep, lastPeak, hit] = [0, 0, 0, 0, 0, 0, 0, false];
  for (let index = 0; index <= 3000; index += 1) {
    const time = index * step;
    const road = kerbHeight(time * speed);
    const over = Math.max(0, wheelY - bodyY - room);
    if (over > 0.001) hit = true;
    const suspension = clamp((wheelY - bodyY) * spring + damper(wheelV - bodyV) + over * stop, bottom, top);
    const grip = Math.max(-(body + wheel) * 9.81, (road - wheelY) * tyre); // la goma empuja, pero no puede tirar del piso
    if (grip <= -(body + wheel) * 9.81) air += step;
    bodyV += (suspension / body) * step;
    wheelV += ((grip - suspension) / wheel) * step;
    bodyY += bodyV * step;
    wheelY += wheelV * step;
    if (time > 0.45) { sweep = Math.max(sweep, Math.abs(bodyY)); }
    lastPeak = Math.max(lastPeak, bodyY);
    if (index % 10 === 0) samples.push([bodyY, wheelY, time * speed]);
  }
  return { samples, speed, step: step * 10, air: Math.round(air * 1000), kick: Math.round(lastPeak * 1000), sway: Math.round(sweep * 1000), hit };
}

// Diferencial: vuelta y fuerza de cada rueda motriz, con el bloqueo de 0 a 100. La de adentro es la descargada.
export function diffModel({ power, coast, throttle }) {
  const lock = (throttle ? power : coast) / 100;
  return throttle
    ? { inner: { speed: 0.8 + (1 - lock) * 1.7, force: 0.3 + lock * 0.12 }, outer: { speed: 1, force: 0.32 + lock * 0.68 } }
    : { inner: { speed: 0.72 + lock * 0.2, force: -(0.3 + lock * 0.35) }, outer: { speed: 1 - lock * 0.08, force: -(0.3 - lock * 0.1) } };
}

// Caja: cinco marchas y una recta de 900 metros. Se ajustan la relación final y la de la última marcha.
export const GEARS = [3, 2, 1.571, 1.25, 1];
export const LIMITER = 8500;
const STRAIGHT = 900;
const WHEEL_RADIUS = 0.248;
const examplePower = rpm => 132000 * clamp(1 - ((rpm - 7400) / 3700) ** 2, 0.15, 1);
export const EXAMPLE_FINAL = 3.8;
export const straightModel = (final, last = GEARS.at(-1)) => runStraight({
  gears: [...GEARS.slice(0, -1), last], final, radius: WHEEL_RADIUS, mass: 960, limiter: LIMITER, best: 7400, shiftAt: 8200, shift: 0.12, traction: 7600,
  torque: rpm => (examplePower(rpm) * 0.88 * 60) / (2 * Math.PI * rpm), resist: speed => 0.45 * speed * speed + 150,
});
// Pasa el cambio en shiftAt, o apenas la marcha que sigue empuja más. best: régimen de más potencia.
export function runStraight({ gears, final, radius, mass, limiter, best, shift: pause, shiftAt, torque, resist, traction }) {
  const rpmAt = (speed, gear) => (speed / radius) * gears[gear] * final * (60 / (2 * Math.PI));
  const force = (speed, gear) => { const rpm = rpmAt(speed, gear); return rpm >= limiter ? 0 : Math.min(traction, (torque(rpm) * gears[gear] * final) / radius); };
  const step = 0.02;
  const samples = [];
  let [speed, distance, gear, shift, limited, time] = [60 / 3.6, 0, 0, 0, 0, 0];
  while (!shiftAt && gear < gears.length - 1 && force(speed, gear + 1) >= force(speed, gear)) gear += 1; // sale en la marcha que más empuja
  while (distance < STRAIGHT && time < 60) {
    const next = gear < gears.length - 1 && (shiftAt ? rpmAt(speed, gear) > shiftAt : shift <= 0 && (rpmAt(speed, gear) > limiter * 0.985 || (rpmAt(speed, gear) > best && force(speed, gear + 1) > force(speed, gear))));
    if (next) { gear += 1; shift = pause; }
    const rpm = rpmAt(speed, gear);
    const cut = rpm >= limiter;
    if (cut) limited += step;
    const pull = shift > 0 || cut ? 0 : force(speed, gear);
    speed += ((pull - resist(speed)) / mass) * step;
    shift -= step;
    distance += speed * step;
    time += step;
    samples.push([speed * 3.6, Math.min(rpm, limiter), gear, distance]);
  }
  const [top, rpm, last] = samples.at(-1);
  return { samples, step, time, top: Math.round(top), rpm: Math.round(rpm / 50) * 50, gear: last + 1, limited, limiter, state: limited > 0.4 ? 'corta' : rpm < best * 0.986 || (!shiftAt && last < gears.length - 1) ? 'larga' : 'justa' };
}

// Banco de rodillos: un motor de ejemplo. En el juego, ningún ajuste de puesta a punto le cambia la curva.
export const DYNO = { from: 2500, to: LIMITER };
export const engineTorque = rpm => 15.2 - 5.2 * ((rpm - 5600) / 3000) ** 2 * (rpm > 5600 ? 1 : 0.8) + 0.18 * Math.sin(rpm / 210); // kgm
export const enginePower = rpm => (engineTorque(rpm) * rpm) / 716.2; // HP
const dynoPeak = read => { let best = DYNO.from; for (let rpm = DYNO.from; rpm <= DYNO.to; rpm += 50) if (read(rpm) > read(best)) best = rpm; return best; };
export const DYNO_BEST = { hp: Math.round(enginePower(dynoPeak(enginePower))), rpm: Math.round(dynoPeak(enginePower) / 100) * 100, kgm: Math.round(engineTorque(dynoPeak(engineTorque))) };

// Carga aerodinámica en kilos por eje. Crece con el cuadrado de la velocidad.
export function aeroModel({ front, rear, speed }) {
  const factor = (speed / 200) ** 2;
  const frontLoad = Math.round((10 + front * 7) * factor);
  const rearLoad = Math.round((10 + rear * 10) * factor);
  const share = frontLoad / (frontLoad + rearLoad);
  return { frontLoad, rearLoad, balance: share > 0.52 ? 'cola' : share < 0.3 ? 'trompa' : 'parejo', top: Math.round(214 - rear * 1.7 - front * 0.7) };
}

// Comba que gana la rueda de afuera al girar el volante, por el avance.
export const STEER = 20;
export const casterCamber = caster => -Math.asin(Math.sin((STEER * Math.PI) / 180) * Math.sin((caster * Math.PI) / 180)) * (180 / Math.PI);
