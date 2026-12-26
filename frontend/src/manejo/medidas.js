// Ficha de un mod: lo prueba solo, sin pista, para poder comparar uno con otro.
import { STEP, createVehicle } from './fisica';

const start = (car, speed) => {
  const vehicle = createVehicle(car);
  // La marcha más corta que no pasa de vueltas a esa velocidad.
  const gear = car.gears.findIndex(ratio => (speed / car.rear.radius) * ratio * car.final * 9.549 < car.engine.limiter * 0.9) + 1;
  vehicle.launchAt(speed, gear || car.gears.length);
  return vehicle;
};
const slideAngle = ({ state }) => Math.abs(Math.atan2(state.vz, Math.max(state.vx, 1))) * 57.3;

function sprint(car) {
  const vehicle = createVehicle(car);
  const controls = { steer: 0, throttle: 1, brake: 0 };
  let hundred = 0;
  for (let time = 0; time < 45; time += STEP) {
    vehicle.step(controls);
    vehicle.autoShift();
    if (!hundred && vehicle.state.vx >= 100 / 3.6) hundred = time;
  }
  return { hundred, top: vehicle.state.vx * 3.6 };
}

// Prueba varias fuerzas de freno y se queda con la que para antes.
function stopping(car) {
  let best = Infinity;
  for (let brake = 0.3; brake < 1.05; brake += 0.1) {
    const vehicle = start(car, 100 / 3.6);
    for (let time = 0; vehicle.state.vx > 0.5 && time < 9 && vehicle.state.distance < best; time += STEP) vehicle.step({ steer: 0, throttle: 0, brake: Math.min(1, brake) });
    if (vehicle.state.vx <= 0.5) best = Math.min(best, vehicle.state.distance);
  }
  return best;
}

const CORNER = 80 / 3.6;
const hold = vehicle => Math.max(0, Math.min(1, (CORNER - vehicle.state.vx) * 2 + 0.1));

function cornering(car) {
  let vehicle = start(car, CORNER);
  const curve = [];
  let [grip, balance] = [0, 0];
  for (let time = 0; time < 8; time += STEP) {
    const steer = Math.min(1, time / 9);
    vehicle.step({ steer, throttle: hold(vehicle), brake: 0 });
    const g = Math.abs(vehicle.state.ay) / 9.81;
    curve.push([steer, g]);
    if (time > 0.8 && g > grip) { grip = g; balance = vehicle.wheels[0].sliding - vehicle.wheels[2].sliding; } // positivo: se va de trompa
  }
  // En plena curva, cerca del límite, se suelta o se pisa a fondo el acelerador y se mide cuánto se cruza el auto.
  const steer = (curve.find(([, g]) => g > grip * 0.88) || [0.2])[0];
  const react = throttle => {
    vehicle = start(car, CORNER);
    for (let time = 0; time < 2.5; time += STEP) vehicle.step({ steer: Math.min(steer, time * steer * 1.5), throttle: hold(vehicle), brake: 0 });
    let most = 0;
    for (let time = 0; time < 2; time += STEP) { vehicle.step({ steer, throttle, brake: 0 }); most = Math.max(most, slideAngle(vehicle)); }
    return most;
  };
  return { grip, balance, lift: react(0), power: react(1) };
}

export const measure = car => ({ ...sprint(car), stop: stopping(car), ...cornering(car) });
