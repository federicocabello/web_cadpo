// Dinámica del auto con los datos de un mod de Assetto Corsa. Es una versión reducida: no es el motor de Assetto.
// Ejes del auto: x adelante, y arriba, z derecha. Giros positivos hacia la izquierda. Unidades del SI.
import { lookup } from './acData';

const G = 9.81;
const AIR = 1.2;
export const STEP = 1 / 1000;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const RPM = 60 / (2 * Math.PI);

export function createVehicle(car) {
  const { front, rear, wheelbase, mass } = car;
  const [ahead, behind] = [wheelbase * (1 - car.frontWeight), wheelbase * car.frontWeight];
  const height = car.frontWeight * (front.radius - front.baseY) + (1 - car.frontWeight) * (rear.radius - rear.baseY);
  const [w, h, l] = car.inertia;
  const sprung = Math.max(mass * 0.6, mass - front.hubMass - rear.hubMass);
  const inertia = { yaw: (mass * (w * w + l * l)) / 12, roll: (sprung * (w * w + h * h)) / 12, pitch: (sprung * (h * h + l * l)) / 12 };
  const radians = Math.PI / 180;
  // Orden: delantera derecha, delantera izquierda, trasera derecha, trasera izquierda.
  const wheels = [[front, 1, true], [front, -1, true], [rear, 1, false], [rear, -1, false]].map(([axle, side, isFront]) => ({
    axle, side, front: isFront,
    x: isFront ? ahead : -behind, z: (side * axle.track) / 2,
    rest: (mass * G * (isFront ? car.frontWeight : 1 - car.frontWeight)) / 2,
    rate: (axle.spring * axle.tyre.rate) / (axle.spring + axle.tyre.rate), // resorte y goma en serie
    drive: car.traction === 'AWD' || (car.traction === 'FWD') === isFront,
    load: 0, spin: 0, slipX: 0, slipY: 0, sliding: 0, fx: 0, fy: 0, travel: 0, camber: 0, angle: 0, grip: 1, bump: 0, soft: 0, along: 0, lateral: 0,
  }));
  const state = { x: 0, z: 0, heading: 0, vx: 0, vz: 0, yaw: 0, heave: 0, heaveV: 0, roll: 0, rollV: 0, pitch: 0, pitchV: 0, rpm: car.engine.idle, gear: 1, steer: 0, ax: 0, ay: 0, shift: 0, next: 1, distance: 0, limiter: false, align: 0 };
  wheels.forEach(wheel => { wheel.load = wheel.rest; });

  const damper = (axle, speed) => {
    const [slow, fast, at] = speed > 0 ? [axle.bump, axle.fastBump, axle.bumpAt] : [axle.rebound, axle.fastRebound, axle.reboundAt];
    const size = Math.abs(speed);
    return Math.sign(speed) * (Math.min(size, at) * slow + Math.max(0, size - at) * fast);
  };

  // Fuerza de la goma. Llega al máximo en el ángulo límite del mod y después cae según FALLOFF.
  const tyreForce = (wheel, speed, braking) => {
    const { tyre } = wheel.axle;
    const load = wheel.load;
    if (load < 1) { wheel.fx = 0; wheel.fy = 0; return; }
    const ratio = load / tyre.fz0;
    const limitY = Math.tan(tyre.limit * radians) * (1 + tyre.flexGain * (ratio - 1));
    const limitX = limitY / tyre.cx;
    const lean = wheel.camber * wheel.side; // comba respecto del piso, positiva si se inclina hacia la derecha
    const x = wheel.slipX / limitX;
    const y = (wheel.slipY - Math.sin(lean) * tyre.camberGain) / limitY;
    const slip = Math.hypot(x, y);
    const shape = slip < 1 ? 1 - (1 - slip) ** 3 : tyre.falloff + (1 - tyre.falloff) * Math.exp(-tyre.falloffSpeed * (slip - 1) * 0.5);
    // Inclinada hacia adentro de la curva agarra mejor, hasta cierto punto.
    const inward = -Math.sign(wheel.slipY) * lean;
    const camberGrip = clamp(1 + inward * tyre.camber0 + inward * inward * tyre.camber1, 0.6, 1.15);
    const slide = 1 / (1 + tyre.speed * slip * limitY * speed);
    const muX = tyre.dx * ratio ** (tyre.expX - 1) * (braking ? 1 + tyre.brakeGain : 1);
    const muY = tyre.dy * ratio ** (tyre.expY - 1) * camberGrip;
    const scale = slip > 1e-6 ? (shape * load * slide * wheel.grip) / slip : 0;
    wheel.fx = muX * x * scale;
    wheel.fy = -muY * y * scale;
    wheel.sliding = slip;
  };

  const ratioOf = gear => (gear === 0 ? 0 : (gear < 0 ? car.reverse : car.gears[gear - 1]) * car.final);
  const driven = wheels.filter(wheel => wheel.drive);

  // controls: steer de -1 (derecha) a 1 (izquierda), throttle y brake de 0 a 1.
  const step = (controls, dt = STEP) => {
    const s = state;
    s.steer = controls.steer * car.steerLock * radians;
    if (s.shift > 0) { s.shift -= dt; if (s.shift <= 0) s.gear = s.next; }
    const speed = Math.hypot(s.vx, s.vz);

    // Ruedas: deslizamiento con demora (longitud de relajación) y fuerza.
    let [forceX, forceZ, moment] = [0, 0, 0];
    wheels.forEach(wheel => {
      const { axle } = wheel;
      const steer = wheel.front ? s.steer : 0;
      const [cos, sin] = [Math.cos(steer), Math.sin(steer)];
      const [px, pz] = [s.vx + s.yaw * wheel.z, s.vz - s.yaw * wheel.x];
      const along = px * cos - pz * sin;
      const side = px * sin + pz * cos;
      const reference = Math.max(Math.abs(along), 2.5);
      const follow = 1 - Math.exp((-dt * Math.max(Math.abs(along), 2)) / Math.max(axle.tyre.relax, 0.02));
      wheel.slipX += (clamp((wheel.spin * axle.radius - along) / reference, -3, 3) - wheel.slipX) * follow;
      wheel.slipY += (clamp(side / reference, -3, 3) - wheel.slipY) * follow;
      wheel.camber = axle.solid ? axle.camber * radians : axle.camber * radians - wheel.travel * axle.camberGain;
      if (!axle.solid) wheel.camber += wheel.side * s.roll;
      tyreForce(wheel, speed, wheel.slipX * along < 0);
      wheel.along = along;
      const [fx, fz] = [wheel.fx * cos + wheel.fy * sin, -wheel.fx * sin + wheel.fy * cos];
      wheel.lateral = fz;
      forceX += fx;
      forceZ += fz;
      moment += wheel.z * fx - wheel.x * fz;
    });

    // Aire.
    let [drag, airPitch, airDown] = [0, 0, 0];
    const push = 0.5 * AIR * s.vx * s.vx;
    car.wings.forEach(wing => {
      drag += wing.drag * push;
      airDown += wing.lift * push;
      airPitch += -wing.lift * push * wing.x + wing.drag * push * wing.y;
    });
    forceX -= drag * Math.sign(s.vx);

    // Carrocería sobre los resortes.
    let [lift, rollMoment, pitchMoment] = [-airDown, 0, airPitch];
    wheels.forEach(wheel => {
      wheel.travel = -(s.heave - wheel.z * s.roll + wheel.x * s.pitch) + wheel.bump;
      wheel.travelV = -(s.heaveV - wheel.z * s.rollV + wheel.x * s.pitchV);
    });
    [[wheels[0], wheels[1]], [wheels[2], wheels[3]]].forEach(([right, left]) => {
      const { axle } = right;
      const sideForce = right.lateral + left.lateral;
      const geometric = (-sideForce * axle.rollCentre) / axle.track;
      [right, left].forEach((wheel, index) => {
        const other = index ? right : left;
        const { travel } = wheel;
        const spring = wheel.rate * travel + axle.progressive * travel * Math.max(0, travel) + axle.bumpStop * Math.max(0, travel - axle.bumpUp);
        const force = Math.max(-wheel.rest, spring + axle.arb * (travel - other.travel) + damper(axle, wheel.travelV));
        lift += force;
        rollMoment += -wheel.z * force - (height - axle.rollCentre) * wheel.lateral;
        pitchMoment += wheel.x * force;
        wheel.load = Math.max(0, wheel.rest + force + geometric * wheel.side);
      });
    });
    pitchMoment += height * (forceX + drag * Math.sign(s.vx));
    s.heaveV += (lift / sprung) * dt;
    s.rollV += (rollMoment / inertia.roll) * dt;
    s.pitchV += (pitchMoment / inertia.pitch) * dt;
    s.heave += s.heaveV * dt;
    s.roll += s.rollV * dt;
    s.pitch += s.pitchV * dt;

    // Motor, embrague automático, caja y diferencial.
    const ratio = s.shift > 0 ? 0 : ratioOf(s.gear);
    const mean = driven.reduce((sum, wheel) => sum + wheel.spin, 0) / driven.length;
    const wanted = mean * ratio * RPM;
    const launch = car.engine.idle + controls.throttle * Math.max(0, car.engine.limiter * 0.5 - car.engine.idle);
    const slipping = ratio !== 0 && wanted < launch;
    if (ratio === 0) s.rpm += (clamp(controls.throttle > 0.1 ? s.rpm : wanted || s.rpm, car.engine.idle, car.engine.limiter) - s.rpm) * dt * 8;
    else if (slipping) s.rpm += (launch - s.rpm) * Math.min(1, dt * 12);
    else s.rpm = wanted;
    s.limiter = s.rpm >= car.engine.limiter;
    const slipLimit = car.tc && controls.tc !== false && speed > 5 ? Math.max(...driven.map(wheel => wheel.slipX)) > car.tc : false;
    const throttle = s.limiter || slipLimit ? 0 : controls.throttle;
    const coast = -car.engine.coastTorque * (s.rpm / car.engine.coastRpm);
    const engineTorque = slipping && throttle < 0.05 ? 0 : lookup(car.engine.torque, s.rpm) * throttle + coast * (1 - throttle);
    const axleTorque = engineTorque * ratio;
    const reflected = slipping || ratio === 0 ? 0 : car.engine.inertia * ratio * ratio;

    const brakeOf = wheel => {
      const torque = car.brakes.torque * (wheel.front ? car.brakes.front : 1 - car.brakes.front) * controls.brake;
      const locking = car.abs && controls.abs !== false && speed > 3 && wheel.slipX < -car.abs;
      return (locking ? torque * 0.25 : torque) + (controls.handbrake && !wheel.front ? car.brakes.torque : 0);
    };
    const torques = wheels.map(wheel => {
      const rolling = wheel.load * wheel.axle.radius * (wheel.axle.tyre.roll0 / 1000 + (wheel.axle.tyre.roll1 / 1000) * wheel.along * wheel.along + wheel.soft);
      return { free: -wheel.fx * wheel.axle.radius - Math.sign(wheel.spin) * rolling, brake: brakeOf(wheel) };
    });
    const pairs = [[0, 1], [2, 3]].filter(([index]) => wheels[index].drive);
    pairs.forEach(([right, left]) => {
      const share = axleTorque / pairs.length;
      const capacity = car.diff.preload + Math.abs(share) * (share >= 0 ? car.diff.power : car.diff.coast);
      const lock = clamp((wheels[right].spin - wheels[left].spin) * 220, -capacity, capacity);
      torques[right].free += share / 2 - lock / 2;
      torques[left].free += share / 2 + lock / 2;
    });
    // La inercia del motor une a las ruedas motrices.
    const extra = reflected / (driven.length * driven.length);
    const total = wheels.reduce((sum, wheel, index) => (wheel.drive ? sum + torques[index].free / wheel.axle.tyre.inertia : sum), 0);
    const spread = wheels.reduce((sum, wheel) => (wheel.drive ? sum + 1 / wheel.axle.tyre.inertia : sum), 0);
    const shared = (extra * total) / (1 + extra * spread);
    wheels.forEach((wheel, index) => {
      const own = wheel.axle.tyre.inertia + (wheel.drive ? extra : 0);
      wheel.spin += ((torques[index].free - (wheel.drive ? shared : 0)) / wheel.axle.tyre.inertia) * dt;
      const stop = (torques[index].brake / own) * dt; // el freno puede parar la rueda, no hacerla girar al revés
      wheel.spin = Math.abs(wheel.spin) <= stop ? 0 : wheel.spin - Math.sign(wheel.spin) * stop;
      wheel.angle += wheel.spin * dt;
    });

    // Movimiento.
    s.ax = forceX / mass;
    s.ay = -forceZ / mass; // positivo hacia la izquierda
    s.vx += (s.ax - s.yaw * s.vz) * dt;
    s.vz += (forceZ / mass + s.yaw * s.vx) * dt;
    s.yaw += (moment / inertia.yaw) * dt;
    if (speed < 0.6 && controls.throttle < 0.02) { const calm = Math.exp(-dt * 6); s.vx *= calm; s.vz *= calm; s.yaw *= calm; }
    s.heading += s.yaw * dt;
    const [cos, sin] = [Math.cos(s.heading), Math.sin(s.heading)];
    s.x += (s.vx * cos + s.vz * sin) * dt;
    s.z += (-s.vx * sin + s.vz * cos) * dt;
    s.distance += speed * dt;
  };

  const shiftTo = gear => {
    const next = clamp(gear, -1, car.gears.length);
    if (state.shift > 0 || next === state.gear) return;
    if (next > 0 && next < state.gear && state.vx > 0) { // no deja pasar de vueltas el motor
      const rpm = (state.vx / driven[0].axle.radius) * ratioOf(next) * RPM;
      if (rpm > car.engine.limiter * 1.03) return;
    }
    state.next = next;
    state.shift = next > state.gear ? car.shiftUp : car.shiftDown;
    state.gear = state.gear === 0 ? 0 : state.gear;
  };
  // Vueltas a las que conviene pasar cada cambio: cuando la marcha siguiente empuja igual o más.
  const upAt = car.gears.map((gear, index) => {
    const next = car.gears[index + 1];
    if (!next) return Infinity;
    for (let rpm = car.engine.limiter * 0.6; rpm < car.engine.limiter * 0.97; rpm += 50) if (lookup(car.engine.torque, rpm) * gear < lookup(car.engine.torque, (rpm * next) / gear) * next) return rpm;
    return car.engine.limiter * 0.97;
  });
  const autoShift = () => {
    const { gear, vx, shift } = state;
    if (shift > 0 || gear < 1) return;
    const rpm = (vx / driven[0].axle.radius) * ratioOf(gear) * RPM;
    if (rpm > upAt[gear - 1]) shiftTo(gear + 1);
    else if (gear > 1 && (vx / driven[0].axle.radius) * ratioOf(gear - 1) * RPM < upAt[gear - 2] * 0.86) shiftTo(gear - 1);
  };

  return {
    car, state, wheels, height, ahead, behind, step, shiftTo, autoShift,
    place(x, z, heading) {
      Object.assign(state, { x, z, heading, vx: 0, vz: 0, yaw: 0, heave: 0, heaveV: 0, roll: 0, rollV: 0, pitch: 0, pitchV: 0, rpm: car.engine.idle, gear: 1, next: 1, shift: 0 });
      wheels.forEach(wheel => Object.assign(wheel, { spin: 0, slipX: 0, slipY: 0, fx: 0, fy: 0, travel: 0, load: wheel.rest }));
    },
    launchAt(speed, gear) { state.vx = speed; state.gear = gear; state.next = gear; wheels.forEach(wheel => { wheel.spin = speed / wheel.axle.radius; }); },
  };
}
