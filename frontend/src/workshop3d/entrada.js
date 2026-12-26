// Cambio de auto: el que está sale marcha atrás por el portón y el nuevo entra de frente por el mismo camino.
import * as THREE from 'three';

// El portón está girado 24 grados respecto del auto. out: hacia la pista; side: a lo largo de la pared. En metros desde el auto.
const DOOR_TURN = THREE.MathUtils.degToRad(24);
const at = (out, side) => new THREE.Vector3(
  -Math.cos(DOOR_TURN) * out + Math.sin(DOOR_TURN) * side, 0,
  -Math.sin(DOOR_TURN) * out - Math.cos(DOOR_TURN) * side,
);
const DOOR = [5.5, -0.85]; // ya pasó el portón y empieza a doblar
const RADIUS = 3.3;
const ROUND = RADIUS * 0.5523;
const [OUT, SIDE] = DOOR;
const path = new THREE.CurvePath();
path.add(new THREE.CubicBezierCurve3(at(0, 0), new THREE.Vector3(-1.9, 0, 0), at(OUT - 2, SIDE), at(OUT, SIDE)));
path.add(new THREE.CubicBezierCurve3(at(OUT, SIDE), at(OUT + ROUND, SIDE), at(OUT + RADIUS, SIDE - RADIUS + ROUND), at(OUT + RADIUS, SIDE - RADIUS)));
path.add(new THREE.LineCurve3(at(OUT + RADIUS, SIDE - RADIUS), at(OUT + RADIUS, SIDE - RADIUS - 1.6)));
const LENGTH = path.getLength();

const TOP_SPEED = 6.5;
const ACCELERATION = 4.5;
const BRAKING = 3.2;

const tangent = new THREE.Vector3();
const headingAt = distance => {
  path.getTangentAt(THREE.MathUtils.clamp(distance / LENGTH, 0, 1), tangent);
  return Math.atan2(tangent.z, -tangent.x); // el auto mira al revés de como sale
};

// Mueve un auto por el camino. distance: metros desde su lugar.
export function createDrive() {
  let distance = 0;
  let speed = 0; // positiva hacia afuera
  return {
    get distance() { return distance; },
    // goal: 'afuera' o 'adentro'. Devuelve cuánto avanzó (negativo marcha atrás), el giro de las ruedas en grados y si llegó.
    step(goal, delta, wheelbase) {
      const wanted = goal === 'afuera' ? TOP_SPEED : -Math.min(TOP_SPEED, Math.sqrt(2 * BRAKING * distance) + 0.04);
      const change = ACCELERATION * delta;
      speed += THREE.MathUtils.clamp(wanted - speed, -change, change);
      const before = distance;
      distance = THREE.MathUtils.clamp(distance + speed * delta, 0, LENGTH);
      if (distance === 0 || distance === LENGTH) speed = 0;
      const curve = (headingAt(distance - 0.15) - headingAt(distance + 0.15)) / 0.3;
      const steer = distance < 0.15 ? 0 : THREE.MathUtils.radToDeg(Math.atan(wheelbase * curve));
      return { moved: before - distance, steer: THREE.MathUtils.clamp(steer, -32, 32), done: goal === 'afuera' ? distance === LENGTH : distance === 0 };
    },
    place(object) {
      path.getPointAt(distance / LENGTH, object.position);
      object.rotation.y = distance ? headingAt(distance) : 0;
    },
  };
}
