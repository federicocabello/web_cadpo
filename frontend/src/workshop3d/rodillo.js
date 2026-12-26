// Banco de rodillo de la sección Motor. El rodillo está en el piso, en el centro del auto. Al medir, el auto se empuja hasta apoyar
// las ruedas que traccionan, entra la pantalla rodando, se prende y ahí acelera.
import * as THREE from 'three';
import { createDisplay } from './banco';
import { DYNO, DYNO_BEST, enginePower } from './model';

const RADIUS = 0.35;
const TOP = 0.045; // cuánto asoma del piso
const HOLE = 0.21;
const SCREEN = { width: 1.28, height: 0.8, y: 1.3 };
// Segundos que lleva cada paso.
const PUSH = 2.4;
const BRING = 1.9;
const BOOT = 0.9;
const PULL = 9;
const LEAVE = 1.1; // salir de la sección: el auto vuelve a su lugar mientras viaja la cámara
const TOP_TURN = 20; // giro de las ruedas a fondo, en radianes por segundo: más lento que el real, para que se vea

const { smootherstep, smoothstep } = THREE.MathUtils;

function rollerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  context.fillStyle = '#8d939b';
  context.fillRect(0, 0, 512, 256);
  for (let line = 0; line < 64; line += 1) { context.fillStyle = line % 2 ? '#6b7178' : '#a7adb5'; context.fillRect(line * 8, 0, 4, 256); }
  // En las puntas y en el medio, tacos de color: así se nota que gira.
  [0, 121, 242].forEach(y => { for (let part = 0; part < 8; part += 1) { context.fillStyle = part % 2 ? '#f3f4f6' : '#c81e2a'; context.fillRect(part * 64, y, 64, 14); } });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

// front: si empujan las ruedas de adelante. view: cámara que muestra el motor y el escape, { position, target }. logo: ver banco.js.
export function createRoller(parent, car, { front, rearEngine, view, logo, instant }) {
  const group = new THREE.Group();
  const floor = new THREE.Group();
  group.add(floor);
  parent.add(group);
  const add = (geometry, material, x, y, z, to = floor) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    to.add(mesh);
    return mesh;
  };
  const steel = new THREE.MeshStandardMaterial({ map: rollerTexture(), roughness: 0.45, metalness: 0.35 });
  const frame = new THREE.MeshStandardMaterial({ color: '#30353d', roughness: 0.55, metalness: 0.4 });
  const edge = new THREE.MeshStandardMaterial({ color: '#c81e2a', roughness: 0.5 });
  const pit = new THREE.MeshBasicMaterial({ color: '#050607' });

  const wheels = car.wheels.filter(wheel => wheel.front === front);
  const [{ x: axle, radius: tyre, track }] = wheels;
  const x = (car.wheels[0].x + car.wheels[2].x) / 2;
  const travel = x - axle; // lo que se empuja el auto: para atrás si tracciona adelante
  const half = track + 0.26;
  const low = TOP - RADIUS;
  add(new THREE.BoxGeometry(HOLE * 2, 0.008, half * 2 + 0.03), pit, x, 0.004, 0);
  [-1, 1].forEach(way => {
    add(new THREE.BoxGeometry(0.05, 0.026, half * 2 + 0.13), edge, x + way * (HOLE + 0.02), 0.013, 0);
    add(new THREE.BoxGeometry(HOLE * 2, 0.026, 0.05), frame, x, 0.013, way * (half + 0.04));
  });
  const roller = add(new THREE.CylinderGeometry(RADIUS, RADIUS, half * 2, 64), steel, x, low, 0);
  roller.rotation.order = 'XZY';
  roller.rotation.x = Math.PI / 2;

  // La pantalla queda pasando la punta del auto donde está el motor, del lado de enfrente. La cámara se aleja y se corre para que entre todo.
  const end = rearEngine ? -1 : 1;
  const [eye, target] = [view.position, view.target].map(point => new THREE.Vector3(...point));
  const offset = eye.clone().sub(target).multiplyScalar(1.22);
  const near = Math.sign(offset.z);
  target.x += end * 0.75 + travel * 0.45;
  target.y += rearEngine ? 0.42 : 0.3;
  eye.copy(target).add(offset);
  const stand = new THREE.Group();
  const home = new THREE.Vector3((rearEngine ? car.body.rear : car.body.front) + end * (rearEngine ? 0.35 : 0.45) + travel * 0.45, 0, -near * (rearEngine ? 1.75 : 1.15));
  const outside = new THREE.Vector3(home.x + end * 1.9, 0, near * 1.5); // de dónde la traen: fuera de cuadro, del lado de la cámara
  const facing = Math.atan2(eye.x - home.x, eye.z - home.z);
  group.add(stand);
  const display = createDisplay(logo, 'RODILLO');
  const plane = new THREE.PlaneGeometry(SCREEN.width, SCREEN.height);
  const { uv } = plane.attributes;
  for (let i = 0; i < uv.count; i += 1) uv.setY(i, 1 - uv.getY(i)); // la imagen de la pantalla va sin dar vuelta
  add(plane, display.material, 0, SCREEN.y, 0.032, stand);
  add(new THREE.BoxGeometry(SCREEN.width + 0.06, SCREEN.height + 0.06, 0.06), frame, 0, SCREEN.y, 0, stand);
  add(new THREE.BoxGeometry(0.07, SCREEN.y - 0.08, 0.05), frame, 0, SCREEN.y / 2 + 0.04, -0.05, stand);
  add(new THREE.BoxGeometry(0.9, 0.04, 0.5), frame, 0, 0.1, -0.03, stand);
  const caster = new THREE.CylinderGeometry(0.04, 0.04, 0.035, 20).rotateZ(Math.PI / 2);
  const casters = [-0.4, 0.4].flatMap(dx => [-0.23, 0.17].map(dz => add(caster, pit, dx, 0.04, dz, stand)));

  // De 0 a 1: rodillo afuera del piso, auto empujado, pantalla en su lugar y pantalla prendida.
  let [up, pushed, brought, lit] = [0, 0, 0, 0];
  let engaged = false;
  let waiting = false; // falta acomodar todo para empezar a medir
  let elapsed = null; // segundos de medición, o null si no se está midiendo
  let turning = 0;
  let shift = 0;
  const clear = () => display.draw({ reached: 0, rpm: 0, finished: false });
  display.off();
  group.visible = false;

  const step = (value, on, delta, seconds) => (instant ? Number(on) : THREE.MathUtils.clamp(value + (on ? delta : -delta) / seconds, 0, 1));
  return {
    view: { position: eye.toArray(), target: target.toArray() }, // la cámara de la sección
    get shift() { return shift; }, // cuánto está corrido el auto, en metros
    // Lo que sube el eje que pasa por arriba del rodillo.
    get lift() {
      const reach = (RADIUS + tyre) ** 2 - (axle + shift - x) ** 2;
      const height = reach > 0 ? Math.max(0, low + Math.sqrt(reach) - tyre) : 0;
      return height * up;
    },
    front,
    start() { engaged = waiting = true; elapsed = null; if (lit === 1) clear(); },
    // Corta la medición a medio hacer. El auto queda sobre el rodillo.
    cancel() {
      if (elapsed === null && !waiting) return;
      elapsed = null;
      waiting = false;
      if (lit === 1) clear();
    },
    // Un cuadro. visible: si se está mirando el motor. Devuelve cómo va la medición, o null.
    update(delta, visible) {
      if (!visible) { engaged = waiting = false; elapsed = null; turning = 0; }
      const before = { pushed, brought, lit };
      up = step(up, visible || pushed > 0, delta, 0.6);
      pushed = step(pushed, engaged, delta, engaged ? PUSH : LEAVE);
      brought = step(brought, engaged && pushed > 0.8, delta, engaged ? BRING : LEAVE * 0.8);
      lit = engaged ? step(lit, brought === 1, delta, BOOT) : 0;
      group.visible = up > 0;
      if (!group.visible) { shift = 0; return null; }
      floor.position.y = -0.06 * (1 - smoothstep(up, 0, 1)); // el rodillo sale del piso

      const last = shift;
      shift = travel * smootherstep(pushed, 0, 1);
      car.wheels.forEach(wheel => { wheel.spinner.rotation.z -= (shift - last) / wheel.radius; });

      // La pantalla viene rodando, frena y se balancea un poco.
      stand.visible = brought > 0;
      if (brought !== before.brought) {
        const part = 1 - (1 - brought) ** 3;
        stand.position.lerpVectors(outside, home, part);
        stand.rotation.set(0.05 * Math.sin(brought * Math.PI * 5) * (1 - brought), facing - end * near * 0.9 * (1 - part), 0);
        casters.forEach(item => { item.rotation.x = part * 40; });
      }
      if (lit !== before.lit) { if (lit === 0) display.off(); else if (lit === 1) clear(); else display.boot(lit); }

      let news = null;
      if (waiting) {
        if (lit === 1 && pushed === 1) { waiting = false; elapsed = 0; } else news = { step: pushed < 1 ? 'auto' : 'pantalla', done: false, revs: 0 };
      }
      if (elapsed !== null) {
        elapsed += delta;
        const part = Math.min(1, elapsed / PULL);
        const done = part === 1;
        const rpm = DYNO.from + (DYNO.to - DYNO.from) * part;
        turning += ((TOP_TURN * rpm) / DYNO.to - turning) * (1 - Math.exp(-delta * 3));
        display.draw({ reached: rpm, rpm, finished: done });
        news = { step: 'midiendo', done, rpm: Math.round(rpm / 50) * 50, hp: Math.round(enginePower(rpm)), revs: done ? 0 : part, best: DYNO_BEST };
        if (done) elapsed = null;
      } else turning *= Math.exp(-delta * 0.9);
      wheels.forEach(wheel => { wheel.spinner.rotation.z -= turning * delta; });
      roller.rotation.y -= (turning * delta * tyre) / RADIUS;
      return news;
    },
  };
}
