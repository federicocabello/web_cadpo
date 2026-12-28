// Cómo responde el auto elegido a cada ajuste, con lo que leerSetup.js resumió de su data (setup.auto).
// Son cuentas para comparar: no cuentan la pista, los baches ni el desgaste. Lo bloqueado usa los ejemplos de model.js.
import { realBrake, runKerb, runStraight } from './model';

const G = 9.81;
const RAD = Math.PI / 180;
const WHEELS = { front: ['LF', 'RF'], rear: ['LR', 'RR'] };
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const between = (list, x) => { // lista de [x, ...valores] ordenada
  const next = list.findIndex(([at]) => at >= x);
  if (next <= 0) return (next === 0 ? list[0] : list.at(-1)).slice(1);
  const [a, b] = [list[next - 1], list[next]];
  const part = (x - a[0]) / (b[0] - a[0] || 1);
  return a.slice(1).map((value, index) => value + (b[index + 1] - value) * part);
};

/** El auto con el setup puesto. game: { nombre del ajuste: valor del mod }; lo que falta va como viene el auto. */
export function tuneCar(setup, game = {}) {
  const { auto } = setup;
  const axle = name => {
    const base = auto[name];
    const read = kind => { const list = WHEELS[name].map(wheel => game[`${kind}_${wheel}`]).filter(Number.isFinite); return list.length ? list.reduce((sum, value) => sum + value, 0) / list.length : null; };
    const spring = (read('SPRING_RATE') ?? base.spring / 1000) * 1000;
    const rod = (read('ROD_LENGTH') ?? base.rod * 10000) / 10000;
    const part = name === 'front' ? auto.share : 1 - auto.share;
    const load = (auto.mass * part * G) / 2;
    const body = Math.max(20, load / G - base.hub); // lo que sostiene cada resorte, sin la rueda
    return {
      ...base, part, load, body, spring, rod, arb: game[name === 'front' ? 'ARB_FRONT' : 'ARB_REAR'] ?? base.arb,
      bump: read('DAMP_BUMP') ?? base.bump, fastBump: read('DAMP_FAST_BUMP') ?? base.fastBump, rebound: read('DAMP_REBOUND') ?? base.rebound, fastRebound: read('DAMP_FAST_REBOUND') ?? base.fastRebound,
      camber: read('CAMBER') ?? base.camber, toe: (read('TOE_OUT') ?? base.toeOut) * (setup.toe[name] || 0),
      psi: (read('PRESSURE') ?? base.psi) + (setup.heat[name]?.psi || 0),
      lift: rod - base.rod, // cuánto subió ese lado del auto, en metros
      room: base.stop + rod - (body * G) / spring, // recorrido que queda hasta el tope con el auto quieto
    };
  };
  const [front, rear] = [axle('front'), axle('rear')];
  return {
    ...auto, front, rear, height: Math.max(0.05, auto.height + (front.lift + rear.lift) / 2),
    bias: game.FRONT_BIAS ?? auto.brake.share, pressure: game.BRAKE_POWER_MULT ?? 100,
    diff: { power: (game.DIFF_POWER ?? auto.diff.power * 100) / 100, coast: (game.DIFF_COAST ?? auto.diff.coast * 100) / 100, preload: game.DIFF_PRELOAD ?? auto.diff.preload },
    final: game.FINAL ?? auto.final, gears: auto.gears.map((ratio, index) => game[`GEAR_${index + 1}`] ?? ratio),
    wings: auto.wings.map(wing => ({ ...wing, angle: game[wing.name] ?? wing.angle })),
  };
}

// Lejos de su presión ideal la goma agarra menos.
const pressureGrip = axle => clamp(1 - Math.abs(axle.psi - axle.ideal) * axle.psiLoss, 0.5, 1);
// degrees: inclinación respecto del piso. Negativa es hacia adentro de la curva, y ahí agarra más hasta cierto punto.
const camberGrip = (axle, degrees) => (axle.camberLoss < 0 ? clamp(1 - degrees * RAD * axle.camberGain + (degrees * RAD) ** 2 * axle.camberLoss, 0.6, 1.2) : 1);

/** El auto doblando a lo máximo que da, sin contar el aire. */
export function cornering(car) {
  const { front, rear, mass, height } = car;
  const axles = [front, rear];
  const stiffness = axles.map(axle => (axle.spring * axle.track ** 2) / 2 + axle.arb * axle.track ** 2);
  const total = stiffness[0] + stiffness[1];
  const arm = Math.max(0, height - (front.rollCentre * front.part + rear.rollCentre * rear.part));
  const softness = Math.max(total * 0.2, total - mass * G * arm); // el peso del auto inclinado empuja para el mismo lado
  const state = ay => {
    const roll = (mass * ay * arm) / softness;
    return axles.map((axle, index) => {
      const move = clamp((ay * mass * axle.part * axle.rollCentre + roll * stiffness[index]) / axle.track, 0, axle.load);
      const lean = axle.solid ? 0 : (roll / RAD) * (1 - (axle.track / 2) * axle.gain);
      const grip = (load, angle) => load * axle.dy * Math.max(load / axle.fz0, 0.05) ** (axle.expY - 1) * camberGrip(axle, angle) * pressureGrip(axle);
      const angle = axle.camber + lean;
      return { move, lean, angle, roll: roll / RAD, spare: grip(axle.load + move, angle) + grip(axle.load - move, lean - axle.camber) - mass * axle.part * ay };
    });
  };
  const limits = [0, 1].map(index => {
    let [low, high] = [0, 40];
    for (let step = 0; step < 34; step += 1) { const middle = (low + high) / 2; if (state(middle)[index].spare > 0) low = middle; else high = middle; }
    return low;
  });
  const ay = Math.min(...limits);
  const [a, b] = state(ay);
  const ratio = limits[0] / limits[1] - 1;
  return {
    grip: ay / G, roll: a.roll, front: a, rear: b, state,
    balance: ratio > 0.02 ? 'cola' : ratio < -0.02 ? 'trompa' : 'parejo', // qué se va primero
    loads: { frontOut: 1 + a.move / front.load, frontIn: 1 - a.move / front.load, rearOut: 1 + b.move / rear.load, rearIn: 1 - b.move / rear.load },
  };
}

function camberResult(car, side) {
  const axle = car[side];
  if (axle.solid) return { solid: true, roll: cornering(car).roll };
  const corner = cornering(car);
  const { angle } = corner[side];
  const best = axle.camberLoss < 0 ? axle.camberGain / (2 * axle.camberLoss) / RAD : null;
  const now = camberGrip(axle, angle);
  return { roll: corner.roll, angle, extra: best === null ? null : (now - 1) * 100, state: best === null ? null : camberGrip(axle, best) - now < 0.004 ? 'justa' : angle > best ? 'falta' : 'sobra' };
}

function brakeResult(car) {
  const weight = car.mass * G;
  const axles = Object.fromEntries(['front', 'rear'].map(name => {
    const axle = car[name];
    return [name, { hold: (2 * car.brake.torque) / (axle.radius * weight), grip: axle.dx * (weight / 2 / axle.fz0) ** (axle.expX - 1) * pressureGrip(axle), load: axle.expX - 1, slide: axle.slide }];
  }));
  return realBrake({ ...axles, weight: car.share, shift: car.height / car.base }, { pressure: car.pressure, bias: car.bias, abs: car.abs });
}

function springResult(car) {
  const { decel } = brakeResult(car);
  const move = (car.mass * decel * car.height) / car.base / 2; // peso que pasa a cada rueda de adelante
  const hertz = axle => Math.sqrt(axle.spring / axle.body) / (2 * Math.PI);
  const sink = move / car.front.spring;
  const [down, up] = [Math.min(sink, Math.max(0, car.front.room)), move / car.rear.spring];
  return {
    front: hertz(car.front), rear: hertz(car.rear), corner: cornering(car),
    dive: { down: down * 1000, up: up * 1000, stop: sink > car.front.room, angle: (down + up) / car.base, loads: { front: 1 + move / car.front.load, rear: clamp(1 - move / car.rear.load, 0, 1) } },
  };
}

function heightResult(car, setup, game) {
  const { ...rest } = game;
  Object.keys(rest).filter(name => name.startsWith('ROD_LENGTH')).forEach(name => delete rest[name]);
  const before = cornering(tuneCar(setup, rest));
  const now = cornering(car);
  return { now: now.grip, change: (now.grip / before.grip - 1) * 100, move: ((car.front.lift + car.rear.lift) / 2) * 1000, rake: (car.rear.lift - car.front.lift) * 1000, room: { front: car.front.room * 1000, rear: car.rear.room * 1000 } };
}

const damping = (slow, fast, at) => speed => (speed <= at ? slow * speed : slow * at + fast * (speed - at));
function kerbResult(axle) {
  const [down, up] = [damping(axle.bump, axle.fastBump, axle.bumpAt), damping(axle.rebound, axle.fastRebound, axle.reboundAt)];
  const model = runKerb({ body: axle.body, wheel: axle.hub, spring: axle.spring, tyre: axle.rate, damper: speed => (speed > 0 ? down(speed) : -up(-speed)), room: Math.max(0, axle.room), stop: axle.stopRate, speed: 2.5 }); // despacio: son autos duros
  const critical = 2 * Math.sqrt(axle.spring * axle.body);
  return { ...model, bump: axle.bump / critical, rebound: axle.rebound / critical };
}

// Cuánto empujan las dos ruedas de un eje a la salida de una curva, en segunda, con la de adentro descargada.
function diffResult(car, throttle) {
  const name = car.drive === 'delantera' ? 'front' : 'rear';
  const axle = car[name];
  const { state, grip } = cornering(car);
  const side = state(grip * G * 0.7)[name === 'front' ? 0 : 1];
  const top = load => load * axle.dx * Math.max(load / axle.fz0, 0.05) ** (axle.expX - 1);
  const [inner, outer] = [top(axle.load - side.move), top(axle.load + side.move)];
  const ratio = (car.gears[1] || car.gears[0] || 1) * car.final;
  const engine = throttle ? (Math.max(0, ...car.engine.curve.map(([, nm]) => nm)) * ratio) / axle.radius : (car.engine.coast * ratio) / axle.radius;
  const { power, coast, preload } = car.diff;
  const share = throttle ? power : coast;
  // El bloqueo deja que la rueda de afuera reciba más que la de adentro, hasta este tanto.
  const fixed = preload / axle.radius;
  if (!throttle) return { tied: clamp((fixed + share * engine) / (2 * inner), 0, 1), engine };
  const helped = share >= 0.995 ? outer : Math.min(outer, (inner * (1 + share) + fixed) / (1 - share));
  const most = inner + Math.max(inner, helped);
  return { engine, most, whole: inner + outer, free: 2 * inner, slips: engine > most, both: engine > most && helped >= outer * 0.99, tied: clamp((Math.max(inner, helped) - inner) / Math.max(1, outer - inner), 0, 1) };
}

export function airLoads(car, kmh) {
  const push = 0.5 * 1.22 * (kmh / 3.6) ** 2;
  let [front, rear, drag] = [0, 0, 0];
  car.wings.forEach(({ x, table, angle }) => {
    const [lift, resist] = between(table, angle);
    const onFront = (lift * (x + car.base * car.share)) / car.base; // x: metros por delante del centro de peso; el eje de atrás está a base × share
    front += onFront; rear += lift - onFront; drag += resist;
  });
  return { front: (push * front) / G, rear: (push * rear) / G, drag: push * drag };
}
const roadDrag = (car, speed) => (car.mass * G * (car.roll0 + car.roll1 * speed * speed)) / 1000;
const torqueAt = (car, rpm) => between(car.engine.curve, rpm)[0];

function straightResult(car) {
  const axle = car[car.drive === 'delantera' ? 'front' : 'rear'];
  const grip = car.drive === 'total' ? 2 : 1;
  return runStraight({
    gears: car.gears, final: car.final, radius: axle.radius, mass: car.mass * 1.04, limiter: car.engine.limiter, best: car.engine.best, shift: car.shift,
    torque: rpm => torqueAt(car, rpm), resist: speed => airLoads(car, speed * 3.6).drag + roadDrag(car, speed),
    traction: 2 * grip * axle.load * axle.dx * (axle.load / axle.fz0) ** (axle.expX - 1),
  });
}

function airResult(car, speed) {
  const { front, rear } = airLoads(car, speed);
  const total = front + rear;
  const radius = car[car.drive === 'delantera' ? 'front' : 'rear'].radius;
  // Velocidad final: hasta donde la mejor marcha todavía le gana al aire.
  let top = 0;
  for (let kmh = 60; kmh <= 420; kmh += 1) {
    const speedNow = kmh / 3.6;
    const force = Math.max(...car.gears.map(ratio => { const rpm = (speedNow / radius) * ratio * car.final * (60 / (2 * Math.PI)); return rpm > car.engine.limiter ? 0 : (torqueAt(car, rpm) * ratio * car.final) / radius; }));
    if (force > airLoads(car, kmh).drag + roadDrag(car, speedNow)) top = kmh;
  }
  const lean = total > 0 ? front / total - car.share : 0;
  return { front, rear, top, share: (total / car.mass) * 100, balance: lean > 0.08 ? 'cola' : lean < -0.08 ? 'trompa' : 'parejo', sink: { front: (front * G) / 2 / car.front.spring, rear: (rear * G) / 2 / car.rear.spring } };
}

// Lo que frena una rueda que va torcida en la recta, en kilos, sumando las dos del eje.
function toeResult(axle) {
  const slip = Math.min(1, Math.tan(Math.abs(axle.toe) * RAD) / Math.tan(axle.limit * RAD));
  const side = (1 - (1 - slip) ** 3) * axle.load * axle.dy * (axle.load / axle.fz0) ** (axle.expY - 1);
  return { drag: (2 * side * Math.sin(Math.abs(axle.toe) * RAD)) / G, slip: slip * 100 };
}

/** El resultado del ajuste que se está mirando. options: { throttle, speed, axle } del panel. null si no hay nada que calcular. */
export function carResult(view, setup, game, { throttle = true, speed = 200, axle = 'front', least } = {}) {
  if (!setup?.auto) return null;
  const car = tuneCar(setup, game);
  if (view === 'avance') return { caster: car.caster };
  if (view === 'comba') return camberResult(car, axle);
  if (view === 'convergencia') return toeResult(car[axle]);
  if (view === 'gomas') return Object.fromEntries(['front', 'rear'].map(name => [name, { psi: car[name].psi, ideal: car[name].ideal, loss: (1 - pressureGrip(car[name])) * 100 }]));
  if (view === 'altura') return heightResult(car, setup, game);
  if (view === 'resortes') return springResult(car);
  if (view === 'barras') return { corner: cornering(car) };
  if (view === 'amortiguadores') return { front: kerbResult(car.front), rear: kerbResult(car.rear) };
  if (view === 'distribucion' || view === 'presion') {
    const weakest = least === undefined ? null : brakeResult({ ...car, pressure: least });
    return { ...brakeResult(car), stuck: Boolean(weakest?.first) };
  }
  if (view === 'diferencial') return diffResult(car, throttle);
  if (view === 'final' || view === 'relaciones') return car.engine.curve.length > 1 && car.gears.length ? straightResult(car) : null;
  if (view === 'aerodinamica') return car.engine.curve.length > 1 && car.gears.length ? airResult(car, speed) : null;
  return null;
}
