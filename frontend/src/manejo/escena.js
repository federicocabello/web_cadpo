// Escena de la prueba de manejo: circuito, auto, cámaras y el ciclo que hace avanzar las físicas.
import * as THREE from 'three';
import { loadModel } from '../workshop3d/boveda';
import { createControls } from './controles';
import { STEP, createVehicle } from './fisica';
import { buildCircuit } from './circuito';
import { createTrack } from './pista';

const CAR_FILE = 'auto/169/modelo';
const CORNERS = ['RF', 'LF', 'RR', 'LR'];
// Medidas del modelo que se dibuja: distancia entre ejes, trocha, radio y dónde está el eje delantero.
const MODEL = { wheelbase: 2.0761, track: 1.2875, radius: 0.248, front: 1.2352 };
const HOOD_ANGLE = THREE.MathUtils.degToRad(48); // el modelo del taller viene con el capot abierto
const GRIP = { asfalto: 0.98, piano: 0.93, pasto: 0.5 };
export const CAMERAS = ['Desde atrás', 'Trompa', 'Adentro'];

function dressCar(model) {
  const body = new THREE.Group();
  ['EXTERIOR', 'INTERIOR', 'CAPOT'].forEach(name => { const part = model.getObjectByName(name); if (part) body.add(part); });
  model.traverse(item => {
    if (!item.isMesh) return;
    item.castShadow = true;
  });
  const hood = model.getObjectByName('CAPOT') || body.getObjectByName('CAPOT');
  if (hood) hood.rotation.z = -HOOD_ANGLE;
  const lit = new Map();
  const prepare = root => root.traverse(item => {
    if (!item.isMesh) return;
    if (!lit.has(item.material)) {
      const material = item.material.clone();
      material.vertexColors = false; // la luz guardada en los vértices es la del taller; acá ilumina el sol
      if (/vidrio|glass/i.test(material.name)) { material.transparent = true; material.opacity = Math.min(material.opacity, 0.3); material.depthWrite = false; }
      if (material.name === 'taller_acero') material.visible = false; // varilla del capot
      lit.set(item.material, material);
    }
    item.material = lit.get(item.material);
    item.castShadow = !item.material.transparent;
  });
  const wheels = CORNERS.map(corner => {
    const part = model.getObjectByName(`WHEEL_${corner}`);
    const [hub, roll] = [new THREE.Group(), new THREE.Group()];
    part.position.set(0, 0, 0);
    roll.add(part);
    hub.add(roll);
    return { hub, roll };
  });
  prepare(body);
  // El volante gira sobre su columna: se busca el centro y la inclinación de la pieza.
  let rim = null;
  body.traverse(item => { if (item.isMesh && item.material.name === 'volante') rim = item; });
  const steering = new THREE.Group();
  if (rim) {
    body.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rim);
    const [size, centre] = [box.getSize(new THREE.Vector3()), box.getCenter(new THREE.Vector3())];
    steering.position.copy(centre);
    steering.rotation.z = -Math.atan2(size.x, size.y) * 0.85;
    body.add(steering);
    steering.updateMatrixWorld(true);
    steering.attach(rim);
  }
  wheels.forEach(({ hub }) => prepare(hub));
  return { body, wheels, turnWheel: angle => { steering.rotation.x = angle; } };
}

// Golpe contra gomas, alambrado o paredes: el auto queda del lado de la pista y pierde velocidad.
function collide(state, before, walls) {
  for (const [x1, z1, x2, z2] of walls) {
    const [ex, ez] = [x2 - x1, z2 - z1];
    const size = Math.hypot(ex, ez);
    if (size < 0.01) continue;
    const along = ((state.x - x1) * ex + (state.z - z1) * ez) / size;
    if (along < -0.8 || along > size + 0.8) continue;
    const [nx, nz] = [-ez / size, ex / size];
    const now = (state.x - x1) * nx + (state.z - z1) * nz;
    const then = (before.x - x1) * nx + (before.z - z1) * nz;
    if (Math.abs(now) > 1.3 && (now * then > 0 || Math.abs(then) > 6)) continue;
    const side = Math.sign(then) || 1;
    const push = side * 1.3 - now;
    state.x += nx * push;
    state.z += nz * push;
    const [cos, sin] = [Math.cos(state.heading), Math.sin(state.heading)];
    let [vx, vz] = [state.vx * cos + state.vz * sin, -state.vx * sin + state.vz * cos];
    const into = (vx * nx + vz * nz) * side;
    if (into < 0) {
      const slide = [vx - into * side * nx, vz - into * side * nz].map(value => value * (into < -3 ? 0.8 : 0.985));
      [vx, vz] = [slide[0] - into * side * nx * 0.15, slide[1] - into * side * nz * 0.15];
      state.vx = vx * cos - vz * sin;
      state.vz = vx * sin + vz * cos;
      state.yaw *= 0.5;
    }
  }
}

function clear(group) {
  group.traverse(item => {
    item.geometry?.dispose();
    [item.material].flat().filter(Boolean).forEach(material => { Object.values(material).forEach(value => { if (value?.isTexture) value.dispose(); }); material.dispose(); });
    if (item.isInstancedMesh) item.dispose();
  });
}

export async function createDrive(container, { onFrame, onLap, onCamera, cancelled }) {
  const gltf = { scene: await loadModel(CAR_FILE) };
  if (cancelled()) return null;
  let track = createTrack();
  let circuit = null;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.domElement.className = 'block h-full w-full';
  container.append(renderer.domElement);

  const scene = new THREE.Scene();
  const sky = Object.assign(document.createElement('canvas'), { width: 4, height: 256 });
  const paint = sky.getContext('2d');
  const gradient = paint.createLinearGradient(0, 0, 0, 256);
  [[0, '#2f6fb5'], [0.42, '#9cc3e6'], [0.5, '#dfe9ef'], [0.52, '#6f7f5c'], [1, '#55663f']].forEach(([stop, color]) => gradient.addColorStop(stop, color));
  paint.fillStyle = gradient;
  paint.fillRect(0, 0, 4, 256);
  const skyTexture = new THREE.CanvasTexture(sky);
  skyTexture.mapping = THREE.EquirectangularReflectionMapping;
  skyTexture.colorSpace = THREE.SRGBColorSpace;
  scene.background = skyTexture;
  scene.environment = skyTexture;
  scene.environmentIntensity = 0.75;
  scene.fog = new THREE.Fog('#cfdde6', 350, 1900);
  const sun = new THREE.DirectionalLight('#fff1dc', 3.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 140 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  const { body, wheels, turnWheel } = dressCar(gltf.scene);
  const root = new THREE.Group();
  const chassis = new THREE.Group(); // gira alrededor del centro de gravedad
  chassis.add(body);
  root.add(chassis, ...wheels.map(wheel => wheel.hub));
  scene.add(root);

  const camera = new THREE.PerspectiveCamera(58, 1, 0.08, 3200);
  const controls = createControls();
  let vehicle = null;
  let index = track.start;
  let options = { automatic: true, help: true, wheel: null };
  let [cameraMode, chase, sound, paused, visible, disposed] = [0, 0, null, false, true, false];
  let lap = { running: false, time: 0, half: false, out: false };
  let slowest = { fps: 60 };

  const restart = () => {
    const line = track.samples[(track.start - 12 + track.count) % track.count];
    index = (track.start - 12 + track.count) % track.count;
    vehicle.place(line.x, line.z, line.heading);
    chase = line.heading;
    controls.values.steer = 0;
    lap = { running: false, time: 0, half: false, out: false };
  };
  const backToTrack = () => {
    const spot = track.samples[index];
    vehicle.place(spot.x, spot.z, spot.heading);
    chase = spot.heading;
    controls.values.steer = 0;
    lap.out = true;
  };

  const advance = delta => {
    const values = controls.read(vehicle, delta, options);
    for (let count = controls.take('up'); count > 0; count -= 1) vehicle.shiftTo((vehicle.state.gear || vehicle.state.next) + 1);
    for (let count = controls.take('down'); count > 0; count -= 1) vehicle.shiftTo(vehicle.state.gear - 1 || (Math.abs(vehicle.state.vx) < 2 ? -1 : 1));
    if (controls.take('reset')) backToTrack();
    if (controls.take('camera')) { cameraMode = (cameraMode + 1) % CAMERAS.length; onCamera(cameraMode); }
    const { state } = vehicle;
    const input = { steer: values.steer, throttle: values.throttle, brake: values.brake, handbrake: values.handbrake };
    // Con caja automática, frenar parado engancha la marcha atrás y acelerar vuelve a primera.
    if (options.automatic) {
      if (state.gear === 1 && values.brakeHeld && state.vx < 0.6) vehicle.shiftTo(-1);
      if (state.gear === -1) { [input.throttle, input.brake] = [values.brakeHeld ? Math.max(values.brake, 0.4) * 0.5 : 0, values.throttle]; if (values.throttle > 0.1 && state.vx > -0.6) vehicle.shiftTo(1); }
      else vehicle.autoShift();
    }
    const [cos, sin] = [Math.cos(state.heading), Math.sin(state.heading)];
    vehicle.wheels.forEach(wheel => {
      const [x, z] = [state.x + wheel.x * cos + wheel.z * sin, state.z - wheel.x * sin + wheel.z * cos];
      const at = track.nearest(x, z, index);
      wheel.surface = track.surface(x, z, at);
      wheel.grip = GRIP[wheel.surface];
      wheel.soft = wheel.surface === 'pasto' ? 0.09 : 0;
      const roll = state.distance * 1.6 + wheel.x;
      wheel.bump = wheel.surface === 'piano' ? 0.012 + 0.008 * Math.sin(roll * 2) : wheel.surface === 'pasto' ? 0.014 * Math.sin(roll * 0.9 + wheel.z * 2) * Math.min(1, Math.abs(state.vx) / 8) : 0;
    });
    const steps = Math.round(delta / STEP);
    const before = { x: state.x, z: state.z };
    for (let step = 0; step < steps; step += 1) vehicle.step(input);
    collide(state, before, track.walls);

    index = track.nearest(state.x, state.z, index);
    if (vehicle.wheels.every(wheel => wheel.surface === 'pasto')) lap.out = true;
    const progress = (index - track.start + track.count) % track.count;
    if (lap.running) lap.time += steps * STEP;
    if (progress > track.count * 0.45 && progress < track.count * 0.55) lap.half = true;
    if (progress < 12 && (!lap.running || lap.half) && state.vx > 1) {
      if (lap.running) onLap({ time: lap.time, out: lap.out });
      lap = { running: true, time: 0, half: false, out: false };
    }
    return values;
  };

  const [eye, look] = [new THREE.Vector3(), new THREE.Vector3()];
  const draw = delta => {
    const { state, car, height, ahead, behind } = vehicle;
    root.position.set(state.x, 0, state.z);
    root.rotation.y = state.heading;
    chassis.position.set(0, height + state.heave, 0);
    chassis.rotation.set(state.roll, 0, state.pitch);
    wheels.forEach(({ hub, roll }, number) => {
      const wheel = vehicle.wheels[number];
      hub.position.set(wheel.front ? ahead : -behind, wheel.axle.radius + wheel.bump, wheel.z);
      hub.rotation.set(-wheel.side * wheel.camber, wheel.front ? state.steer : 0, 0, 'YXZ');
      roll.rotation.z = -wheel.angle % (Math.PI * 2);
    });
    turnWheel((-controls.values.steer * car.wheelTurn * Math.PI) / 180);
    const speed = Math.abs(state.vx);
    if (cameraMode === 0) {
      const drift = speed > 3 ? Math.atan2(-state.vz, Math.max(state.vx, 0.1)) * 0.5 : 0;
      const goal = state.heading + (state.vx > -1 ? drift : 0);
      chase += Math.atan2(Math.sin(goal - chase), Math.cos(goal - chase)) * (1 - Math.exp(-delta * 7));
      const far = 5.4 + speed * 0.012;
      eye.set(state.x - Math.cos(chase) * far, 1.95, state.z + Math.sin(chase) * far);
      look.set(state.x + Math.cos(chase) * 5, 0.85, state.z - Math.sin(chase) * 5);
      camera.position.copy(eye);
      camera.up.set(0, 1, 0);
      camera.lookAt(look);
    } else {
      const seat = cameraMode === 1 ? [vehicle.ahead + 0.72 * (car.wheelbase / MODEL.wheelbase), 0.72 - height, 0] : [vehicle.ahead - 1.42 * (car.wheelbase / MODEL.wheelbase), 1.1 - height, -0.22];
      chassis.updateWorldMatrix(true, false);
      camera.position.copy(chassis.localToWorld(eye.set(...seat)));
      look.set(...seat).add(new THREE.Vector3(10, cameraMode === 1 ? -0.1 : -0.9, 0));
      chassis.localToWorld(look);
      camera.up.set(0, 1, 0);
      camera.lookAt(look);
    }
    const fov = (cameraMode === 2 ? 66 : 58) + speed * 0.12;
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix(); }
    sun.target.position.set(state.x, 0, state.z);
    sun.position.set(state.x + 38, 62, state.z - 34);
    renderer.render(scene, camera);
  };

  let [last, spare] = [0, 0];
  const frame = now => {
    if (!vehicle || !circuit) return;
    const delta = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    slowest.fps += ((delta ? 1 / delta : 60) - slowest.fps) * 0.05;
    let values = controls.values;
    if (!paused) {
      spare += delta;
      const whole = Math.floor(spare / STEP) * STEP;
      spare -= whole;
      values = advance(whole);
    }
    draw(delta);
    const slide = Math.max(...vehicle.wheels.map(wheel => (wheel.load > 200 ? wheel.sliding : 0)));
    sound?.update({ rpm: vehicle.state.rpm, throttle: paused ? 0 : values.throttle, slide: paused ? 0 : slide, speed: Math.abs(vehicle.state.vx) });
    onFrame({ state: vehicle.state, wheels: vehicle.wheels, car: vehicle.car, values, lap, fps: slowest.fps });
  };
  const run = () => { if (!disposed) { last = performance.now(); renderer.setAnimationLoop(visible ? frame : null); } };
  const resize = () => {
    const { clientWidth, clientHeight } = container;
    if (!clientWidth || !clientHeight) return;
    renderer.setSize(clientWidth, clientHeight, false);
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  const watcher = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) sound?.resume(); else sound?.pause(); run(); });
  watcher.observe(container);
  resize();

  return {
    setCar(car) {
      vehicle = createVehicle(car);
      const [long, wide] = [car.wheelbase / MODEL.wheelbase, (car.front.track + car.rear.track) / 2 / MODEL.track];
      body.scale.set(long, 1, wide);
      body.position.set(vehicle.ahead - MODEL.front * long, car.front.radius - MODEL.radius - vehicle.height, 0);
      wheels.forEach(({ hub }, number) => hub.scale.setScalar((number < 2 ? car.front.radius : car.rear.radius) / MODEL.radius));
      if (circuit) restart();
      run();
    },
    setTrack(data) {
      if (circuit) { scene.remove(circuit); clear(circuit); }
      track = createTrack(data);
      circuit = buildCircuit(track);
      scene.add(circuit);
      if (vehicle) restart();
    },
    setOptions(next) { options = { ...options, ...next }; },
    setPaused(next) { paused = next; },
    setCamera(next) { cameraMode = next; },
    setSound(next) { sound = next; },
    restart: () => vehicle && restart(),
    get debug() { return { vehicle, track, controls, index, lap, renderer }; },
    dispose() {
      disposed = true;
      renderer.setAnimationLoop(null);
      observer.disconnect();
      watcher.disconnect();
      controls.dispose();
      clear(scene);
      skyTexture.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
