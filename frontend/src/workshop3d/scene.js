// Escena del taller 3D: el box, el auto, las cámaras de cada punto y la simulación de la frenada.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { applyRenderColors, bakeLight, roomDistance } from './baked';
import { loadImage, loadModel, loadReflections, privateFrame } from './boveda';
import { createCar, fitStands } from './car';
import { createDrive } from './entrada';
import { buildGarage } from './garage';
import { createRoller } from './rodillo';
import { createExhaust } from './vapor';
import { createExtras, paintLoad } from './extras';
import { CORNER_ROLL, STEER, aeroModel, brakeModel, cornerLoads, diffModel, kerbModel, straightModel, tyrePressure, EXAMPLE_FINAL } from './model';

// Texturas del box, como las conoce el servidor (workshopController). Salen del render de Blender: ver README.
const TEXTURES = {
  floorColor: 'piso_color',
  floorRough: 'piso_aspereza',
  floorLight: 'piso_luz',
  wallLight: 'local_luz',
  outside: 'afuera',
};

const VIEWS = {
  taller: { position: [5.4, 1.45, 3.7], target: [0.3, 1.08, 0.1], shell: 1, wheels: 1, hood: 1 },
  // Midiendo la comba: el auto entero, sobre las bases y las llantas de alinear.
  alinear: { position: [2.72, 0.62, 1.62], target: [1.3, 0.38, 0.7], shell: 1, wheels: 1, hood: 1, align: 1 },
  comba: { position: [2.75, 0.52, 0.86], target: [1.235, 0.29, 0.56], shell: 0.03, wheels: 1, hood: 0 },
  // Las mismas dos, mirando la rueda de atrás desde atrás.
  'alinear-atras': { position: [-2.502, 0.62, 1.62], target: [-1.082, 0.38, 0.7], shell: 1, wheels: 1, hood: 1, align: 1 },
  'comba-atras': { position: [-2.532, 0.52, 0.86], target: [-1.017, 0.29, 0.56], shell: 0.03, wheels: 1, hood: 0 },
  presion: { position: [-0.3, 0.62, 2.1], target: [-0.841, 0.27, 0.6], shell: 0.03, wheels: 0.3, hood: 0 },
  distribucion: { position: [2.7, 1.5, 2.75], target: [0.2, 0.3, 0.05], shell: 0.07, wheels: 0.35, hood: 0 },
  'convergencia-adelante': { position: [3.15, 1.75, 0.7], target: [1.3, 0.25, 0.05], shell: 0.06, wheels: 1, hood: 0, align: 1 },
  'convergencia-atras': { position: [-2.75, 1.75, 0.7], target: [-0.95, 0.25, 0.05], shell: 0.06, wheels: 1, hood: 0, align: 1 },
  avance: { position: [1.75, 0.6, 2.6], target: [1.2, 0.33, 0.6], shell: 0.05, wheels: 0.55, hood: 0 },
  gomas: { position: [2.75, 0.4, 1.1], target: [1.235, 0.2, 0.62], shell: 0.04, wheels: 1, hood: 0 },
  altura: { position: [3.1, 0.5, 2.5], target: [0.35, 0.48, 0.35], shell: 1, wheels: 1, hood: 0 },
  resortes: { position: [3.3, 1.05, 1.9], target: [0.75, 0.28, 0.05], shell: 0.12, wheels: 0.8, hood: 0 },
  barras: { position: [3.2, 1.35, 1.9], target: [0.55, 0.2, 0.05], shell: 0.07, wheels: 0.6, hood: 0 },
  amortiguadores: { position: [2.5, 0.6, 2.3], target: [1.2, 0.33, 0.55], shell: 0.1, wheels: 0.75, hood: 0 },
  'diferencial-delantera': { position: [3.4, 1.35, 1.5], target: [1.3, 0.2, 0.05], shell: 0.06, wheels: 0.75, hood: 0 },
  'diferencial-trasera': { position: [-0.3, 2.35, 2.2], target: [-0.8, 0.15, 0.1], shell: 0.06, wheels: 0.75, hood: 0 },
  relaciones: { position: [2.35, 1.05, 0.95], target: [1.17, 0.4, 0], shell: 0.05, wheels: 0.8, hood: 0 },
  // El motor a la vista y la salida del escape. La cámara se ubica según el auto (ver engineView).
  motor: { position: [2.95, 1.2, 3.0], target: [0.95, 0.5, 0.35], shell: 1, wheels: 1, hood: 1 },
  aerodinamica: { position: [2.9, 1.7, 3.1], target: [0.15, 0.85, 0.05], shell: 1, wheels: 1, hood: 0 },
};
// Las cámaras se eligieron con el Palio. En otro auto, las que miran el eje de atrás o una rueda se corren lo mismo que esa pieza.
const REAR_X = -0.841;
const HALF_TRACK = 0.645;
const REAR_VIEWS = ['alinear-atras', 'comba-atras', 'presion', 'convergencia-atras', 'diferencial-trasera'];
const WHEEL_VIEWS = ['alinear-atras', 'comba-atras', 'alinear', 'comba', 'presion', 'avance', 'gomas', 'amortiguadores'];
// Punta del escape cuando el mod no la dice: atrás, a la derecha.
const USUAL_EXHAUST = rear => [{ position: [rear + 0.05, 0.24, 0.4], direction: [-1, 0, 0] }];
// Dónde quedan las piezas de la mecánica. engine: 'adelante' o 'atras'; drive: 'delantera' o 'trasera'; rear: el eje de atrás.
const mechanicalLayout = ({ engine, drive, rear }) => {
  if (engine === 'atras') return { engine: [rear - 0.35, 0.6, 0], gearbox: [rear + 0.1, 0.42, 0], cardan: false };
  if (drive === 'trasera') return { engine: [1.05, 0.6, 0], gearbox: [0.42, 0.42, 0], cardan: true };
  return { engine: [1.05, 0.6, 0], gearbox: [1.12, 0.46, 0], cardan: false };
};
// Cámara del motor: se para del lado del escape, para que se vean juntos el motor y la punta de donde sale el humo.
function engineView([engineX, engineY], { position: [x, y, z], direction }) {
  const side = z < -0.3 ? -1 : 1;
  const engine = new THREE.Vector3(engineX, engineY, 0);
  const outlet = new THREE.Vector3(x, y, z);
  const span = engine.distanceTo(outlet);
  const behind = direction[0] < -0.5 && x < 0;
  // El humo que sale por la cola se ve desde atrás; con el motor adelante hay que mirar de costado y desde más arriba.
  const way = behind ? new THREE.Vector3(engineX < 0 ? -2.3 : -0.5, engineX < 0 ? 0.9 : 1.5, side * 2.4) : new THREE.Vector3(Math.sign(engineX) * 2, 0.7, side * 2.65);
  const target = engine.add(outlet).multiplyScalar(0.5);
  return { target: target.toArray(), position: way.setLength(Math.max(3.4, span * 1.5)).add(target).toArray() };
}
// Dónde se apoya el botón de cada sección sobre el auto.
const HOTSPOTS = {
  alineacion: [1.235, 0.25, 0.75],
  neumaticos: [-0.841, 0.25, 0.75],
  suspension: [1.2, 0.72, 0.66],
  frenos: [0.05, 0.78, 0.7],
  transmision: [1.45, 0.78, -0.25],
  aerodinamica: [-0.95, 1.2, 0.35],
  motor: [1.05, 0.95, -0.1],
};
// Los ángulos chicos se dibujan exagerados para que se noten.
const TOE_ZOOM = 14;
const KERB_SLOW = 0.3;
const STRAIGHT_FAST = 2.6;
const TURN_STEER = 9;
const CAMERA_MS = 1300;
const BRAKE_SPEED_UP = 1.6;

const easeInOut = t => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

// Marcas de la comba: la vertical, la inclinación de la rueda y cuánto apoya cada tercio de la goma.
// ahead: 1 si van adelante de la rueda, −1 si van atrás.
function buildCamberGuides(scene, car, wheel, ahead) {
  // Con las llantas de alinear, las líneas van por afuera del auto, adelante de la rueda.
  const [plumb, lean] = [['#ffffff', 0.005], ['#e879f9', 0.007]].map(([color, size]) => new THREE.Mesh(new THREE.BoxGeometry(size, 0.56, size), new THREE.MeshBasicMaterial({ color })));
  const { size } = wheel;
  const outside = wheel.side * 0.2 * size;
  plumb.position.set(wheel.x + ahead * 0.31 * size, 0.27 * size, wheel.side * wheel.track + outside);
  lean.position.set(ahead * 0.31 * size, 0.02 * size, outside);
  plumb.scale.y = lean.scale.y = size;
  car.root.add(plumb);
  wheel.hub.add(lean);

  const centre = wheel.side * wheel.track + wheel.tyre.centre;
  const front = wheel.x + ahead * (wheel.radius + 0.03);
  const vertical = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.66, 0.006), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  vertical.position.set(front, 0.33 * size, centre);
  vertical.scale.y = size;
  const tilted = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.7, 0.009), new THREE.MeshBasicMaterial({ color: '#e879f9' }));
  tilted.position.set(ahead * (wheel.radius + 0.022), 0.08 * size, wheel.tyre.centre);
  tilted.scale.y = size;
  wheel.hub.add(tilted);
  const width = (wheel.tyre.half * 2) / 3;
  const zones = [-1, 0, 1].map(offset => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.006, width * 0.92), new THREE.MeshBasicMaterial({ color: '#34d399' }));
    mesh.position.set(wheel.x + ahead * 0.2, 0.006, centre + offset * width);
    scene.add(mesh);
    return mesh;
  });
  scene.add(vertical);
  return { lines: [vertical, tilted], rim: [plumb, lean], zones };
}

// Valores que toma cada pieza según el ajuste que se está mirando.
function goalsFor(settings) {
  const { view, result } = settings; // result: lo que calculó auto.js para este ajuste, o null si va el ejemplo
  const { shell, wheels, hood, align = 0 } = VIEWS[view];
  const goals = {
    shell, wheels, hood, align, camber: settings.camber, camberRear: settings.camberRear, gaugeRear: view.endsWith('-atras') ? 1 : 0, roll: 0, dive: 0, bias: settings.bias, squash: 0,
    // Lo que se fue tocando queda puesto en el auto, también al mirar otro ajuste.
    toeFront: settings.toeFront, toeRear: settings.toeRear, caster: settings.caster, steer: 0, heightFront: settings.heightFront / 1000, heightRear: settings.heightRear / 1000,
    stiffFront: settings.springFront, stiffRear: settings.springRear, barFront: settings.barFront, barRear: settings.barRear,
    loadFrontOut: 1, loadFrontIn: 1, loadRearOut: 1, loadRearIn: 1, rearDrive: 0, innerSpeed: 0, outerSpeed: 0, innerForce: 0, outerForce: 0,
    wingFront: settings.wingFront, wingRear: settings.wingRear, loadFront: 0, loadRear: 0,
  };
  const corner = (front, rear) => {
    const loads = cornerLoads(front, rear);
    Object.assign(goals, { loadFrontOut: loads.frontOut, loadFrontIn: loads.frontIn, loadRearOut: loads.rearOut, loadRearIn: loads.rearIn });
  };
  // Para ver bien la convergencia y cómo apoya la goma, ahí la rueda va derecha.
  if (view.startsWith('convergencia') || view === 'gomas') goals.camber = goals.camberRear = 0;
  if (['comba', 'comba-atras'].includes(view) && settings.curve) goals.roll = result?.roll ?? CORNER_ROLL;
  if (view === 'convergencia-adelante') goals.toeFront = settings.toeFront * TOE_ZOOM;
  if (view === 'convergencia-atras') goals.toeRear = settings.toeRear * TOE_ZOOM;
  if (view === 'avance') { goals.caster = settings.caster; goals.steer = settings.steering ? STEER : 0; goals.camber = goals.camberRear = 0; }
  if (view === 'gomas') goals.squash = tyrePressure(settings.tyre, result?.front.ideal).squash;
  const realCorner = ({ roll, loads }) => Object.assign(goals, { roll, loadFrontOut: loads.frontOut, loadFrontIn: loads.frontIn, loadRearOut: loads.rearOut, loadRearIn: loads.rearIn });
  if (view === 'resortes' && result) {
    const { dive, corner: turn } = result;
    if (settings.load === 'frenando') Object.assign(goals, { dive: dive.angle, loadFrontOut: dive.loads.front, loadFrontIn: dive.loads.front, loadRearOut: dive.loads.rear, loadRearIn: dive.loads.rear });
    if (settings.load === 'doblando') realCorner(turn);
  } else if (view === 'resortes') {
    const { springFront, springRear, load } = settings;
    const soft = 10 / (springFront + springRear);
    if (load === 'frenando') { goals.dive = 0.02 * soft + 0.004; goals.loadFrontOut = goals.loadFrontIn = 1.45; goals.loadRearOut = goals.loadRearIn = 0.5; }
    if (load === 'doblando') { goals.roll = 0.5 + 2.4 * soft; corner(springFront, springRear); }
  }
  if (view === 'barras') {
    if (settings.turning && result) realCorner(result.corner);
    else if (settings.turning) { goals.roll = 0.6 + 24 / (settings.barFront + settings.barRear + 4); corner(settings.barFront + 3, settings.barRear + 3); }
  }
  if (view.startsWith('diferencial')) {
    const { inner, outer } = diffModel(result ? { throttle: settings.throttle, power: result.tied * 100, coast: result.tied * 100 } : settings);
    Object.assign(goals, { rearDrive: view === 'diferencial-trasera' ? 1 : 0, innerSpeed: inner.speed, outerSpeed: outer.speed, innerForce: inner.force, outerForce: outer.force, steer: TURN_STEER, roll: 1.5 });
  }
  if (view === 'aerodinamica') {
    const { frontLoad, rearLoad } = aeroModel({ front: settings.wingFront, rear: settings.wingRear, speed: settings.speed });
    // Las flechas entran hasta unos 130 kg: con más carga se achican las dos por igual.
    const fit = result ? Math.min(1, 130 / Math.max(1, result.front, result.rear)) : 1;
    const [front, rear] = result ? [result.front, result.rear].map(load => Math.max(0, load * fit)) : [frontLoad, rearLoad];
    const sink = result ? result.sink : { front: frontLoad / 5000, rear: rearLoad / 5000 };
    Object.assign(goals, { loadFront: front, loadRear: rear, heightFront: goals.heightFront - sink.front, heightRear: goals.heightRear - sink.rear });
  }
  return goals;
}

async function loadFiles() {
  const names = Object.keys(TEXTURES);
  const [garage, alignment, reflections, ...images] = await Promise.all([
    loadModel('taller'),
    loadModel('alineacion'),
    loadReflections(),
    ...names.map(name => loadImage(TEXTURES[name], name === 'outside')),
  ]);
  return { garage, alignment, reflections, textures: Object.fromEntries(names.map((name, index) => [name, images[index]])) };
}

// Archivos de un auto: el modelo y sus texturas.
async function loadCar({ id, texturas = {}, abre_adelante: frontOpens = true }) {
  const [model, ...skins] = await Promise.all([
    loadModel(`auto/${id}/modelo`),
    // Una textura que falta no impide ver el auto: queda con el color de base.
    ...Object.keys(texturas).filter(part => texturas[part]).map(part => loadImage(`auto/${id}/${part}`).then(texture => {
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.anisotropy = 8;
      return [part, texture];
    }, () => null)),
  ]);
  // Datos que deja importar.js adentro del modelo.
  const { altura, ruedas, escape, motor, traccion, trompa, setup } = model.getObjectByName('AUTO')?.userData || {};
  return { model, textures: Object.fromEntries(skins.filter(Boolean)), wheelRadius: ruedas, exhaust: escape, height: altura, engine: motor || 'adelante', drive: traccion || null, aside: trompa, setup: setup || null, frontOpens };
}

// Prendido de los tubos: [segundo, cuánta luz]. Después del último, la luz termina de subir sola.
const LIGHTS = [[-Infinity, 0], [0, 0.4], [0.07, 0.03], [0.32, 0.6], [0.4, 0.08], [0.62, 0.75], [0.68, 0.35], [0.8, 0.7]];
const DARK = 0.07; // luz del box apagado: apenas la que entra de la pista

const eachMaterial = (object, action) => object.traverse(item => { if (item.isMesh) [item.material].flat().forEach(action); });

export async function createWorkshop(container, { hotspots, car: firstCar, onRun, reducedMotion, cancelled }) {
  const [files, firstFiles] = await Promise.all([loadFiles(), loadCar(firstCar)]);
  if (cancelled()) return null;

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  // Mismo tratamiento de color que el render de Blender.
  applyRenderColors(renderer);
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'display:block;width:100%;height:100%';
  const privateRoot = privateFrame(container, canvas);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  files.reflections.mapping = THREE.EquirectangularReflectionMapping;
  const environment = pmrem.fromEquirectangular(files.reflections);
  files.reflections.dispose();
  scene.environment = environment.texture;

  const garage = buildGarage(scene, files.garage, files.textures);
  // Todo lo que depende del auto va en un grupo, para poder cambiarlo entero.
  const shared = new Set(); // piezas de alinear: las usan todos los autos
  files.alignment.traverse(item => { if (item.isMesh) shared.add(item.geometry); });
  let holder = null;
  let car = null;
  let stands = null;
  let guides = null;
  let extras = null;
  let shift = { rear: 0, side: 0, size: 1 };
  let layout = null;
  let drive = null;
  let setup = null;
  let steam = null;
  let roller = null;
  const engine = { state: 'apagado', time: 0 };
  let swap = null; // cambio de auto en curso

  const removeCar = () => {
    if (!holder) return;
    scene.remove(holder);
    holder.traverse(item => { if (item.geometry && !shared.has(item.geometry)) item.geometry.dispose(); });
    eachMaterial(holder, material => { Object.values(material).forEach(value => { if (value?.isTexture) value.dispose(); }); material.dispose(); });
    holder = null;
  };
  const mountCar = ({ model, textures, height, wheelRadius, exhaust, engine: place, drive: driven, aside, setup: gameSetup, frontOpens }) => {
    removeCar();
    holder = new THREE.Group();
    scene.add(holder);
    const alignment = files.alignment.clone(true);
    alignment.traverse(item => { if (item.isMesh) item.material = item.material.clone(); });
    car = createCar(model, alignment, { textures, height, wheelRadius, aside, frontOpens });
    holder.add(car.root);
    // Bases, hilos y sus pies: quietos en el piso, aparecen solo al alinear.
    stands = new THREE.Group();
    const lines = alignment.getObjectByName('fijo');
    const bases = ['RF', 'LF', 'RR', 'LR'].map(corner => alignment.getObjectByName(`BASE_${corner}`));
    stands.add(lines, ...bases);
    fitStands({ lines, bases }, car.wheels);
    eachMaterial(stands, material => bakeLight(material, { light: 'vertex', room: true }));
    holder.add(stands);
    guides = [buildCamberGuides(holder, car, car.wheels[0], 1), buildCamberGuides(holder, car, car.wheels[2], -1)];
    drive = driven;
    setup = gameSetup;
    layout = mechanicalLayout({ engine: place, drive, rear: car.wheels[2].x });
    extras = createExtras(holder, car, layout);
    const outlets = exhaust || USUAL_EXHAUST(car.body.rear);
    steam = createExhaust(car.chassis, outlets);
    roller = createRoller(holder, car, { front: (drive || (place === 'atras' ? 'trasera' : 'delantera')) === 'delantera', rearEngine: place === 'atras', view: engineView(layout.engine, outlets[0]), logo: garage.logo, instant: reducedMotion });
    layout.view = roller.view;
    extras.placeKerb();
    shift = { rear: car.wheels[2].x - REAR_X, side: car.wheels[0].track - HALF_TRACK, size: car.wheels[0].size };
  };
  mountCar(firstFiles);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.08, 60);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI / 2 - 0.04;
  controls.minPolarAngle = 0.5;
  canvas.style.touchAction = 'pan-y'; // en el celular, arrastrar hacia arriba sigue moviendo la página

  const settings = {
    view: 'taller', camber: 0, camberRear: 0, curve: false, pressure: 80, bias: 68, toeFront: 0, toeRear: 0, caster: 0, steering: false, tyre: 26,
    heightFront: 0, heightRear: 0, springFront: 5, springRear: 5, load: 'quieto', barFront: 5, barRear: 5, turning: false,
    power: 40, coast: 40, throttle: true, wingFront: 5, wingRear: 5, speed: 200, bump: 5, rebound: 5, final: 4, last: 1,
  };
  // Mientras cambia el auto se mira el box entero, aunque haya un ajuste elegido.
  const shownView = () => (swap ? 'taller' : settings.view);
  const now = { ...goalsFor(settings), pitch: 0, yaw: 0, shakeBody: 0, shakeWheel: 0, shift: 0, liftFront: 0, liftRear: 0 };
  let tween = null;
  let ready = false;
  let brake = null;
  let kerbRun = null;
  let straight = null;
  let disposed = false;

  const placement = view => {
    const { position, target } = view === 'motor' ? layout.view : VIEWS[view];
    const move = new THREE.Vector3(REAR_VIEWS.includes(view) ? shift.rear : 0, 0, WHEEL_VIEWS.includes(view) ? shift.side : 0);
    if (view === 'relaciones') move.x += layout.gearbox[0] - 1.12;
    const goal = new THREE.Vector3(...target).add(move);
    // Con una rueda más grande, las vistas de cerca suben y se alejan en proporción.
    const size = WHEEL_VIEWS.includes(view) || view.startsWith('convergencia') ? shift.size : 1;
    goal.y *= size;
    // En pantallas angostas la cámara se aleja para que entre lo mismo.
    const offset = new THREE.Vector3(...position).sub(new THREE.Vector3(...target));
    const wanted = offset.length() * size * THREE.MathUtils.clamp(1.45 / camera.aspect, 1, 1.75);
    offset.normalize();
    return { target: goal, wanted, position: offset.clone().multiplyScalar(roomDistance(goal, offset, wanted)).add(goal) };
  };
  let wanted = 1;
  const towards = new THREE.Vector3();
  // Al girar, la cámara se acerca sola para no atravesar las paredes.
  const updateControls = () => {
    towards.subVectors(camera.position, controls.target).normalize();
    const distance = roomDistance(controls.target, towards, wanted);
    controls.minDistance = distance;
    controls.maxDistance = distance;
    controls.update();
  };
  const goTo = (view, instant) => {
    const end = placement(view);
    wanted = end.wanted;
    if (instant || reducedMotion) {
      tween = null;
      camera.position.copy(end.position);
      controls.target.copy(end.target);
      controls.enabled = true;
      updateControls();
      return;
    }
    controls.enabled = false;
    tween = { start: performance.now(), from: { position: camera.position.clone(), target: controls.target.clone() }, end };
  };

  const resize = () => {
    const { clientWidth: width, clientHeight: height } = container;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    if (tween) { tween.end = placement(shownView()); wanted = tween.end.wanted; }
    else goTo(shownView(), true);
    if (ready) renderer.render(scene, camera);
  };
  const resizeObserver = new ResizeObserver(resize);
  resize();
  ready = true;
  resizeObserver.observe(container);

  const projected = new THREE.Vector3();
  const placeHotspots = () => {
    const visible = settings.view === 'taller' && !tween && !swap && power === 1;
    const places = { ...HOTSPOTS };
    if (layout.engine[0] < 0) places.motor = [layout.engine[0] - shift.rear, 0.95, -0.1];
    if (layout.gearbox[0] < 1) places.transmision = layout.cardan ? [0.42, 0.55, -0.2] : [layout.gearbox[0] - shift.rear, 0.62, -0.25];
    Object.entries(places).forEach(([id, point]) => {
      const element = hotspots[id];
      if (!element) return;
      element.style.visibility = visible ? 'visible' : 'hidden';
      if (!visible) return;
      projected.set(...point);
      if (point[0] < -0.5) projected.x += shift.rear;
      projected.z += shift.side;
      projected.project(camera);
      element.style.transform = `translate(-1rem, -50%) translate(${((projected.x + 1) / 2) * container.clientWidth}px, ${((1 - projected.y) / 2) * container.clientHeight}px)`;
    });
  };

  const updateBrake = delta => {
    const cooling = Math.exp(-delta * 0.9);
    let turning = 0;
    let decel = 0;
    if (brake) {
      const step = delta * BRAKE_SPEED_UP;
      brake.elapsed += delta;
      turning = brake.speed;
      if (brake.elapsed > 0.7) {
        decel = brake.model.decel;
        brake.distance += Math.max(0, brake.speed * step - (decel * step * step) / 2);
        brake.speed = Math.max(0, brake.speed - decel * step);
      }
      const done = brake.speed === 0;
      onRun({ speed: Math.round(brake.speed * 3.6), distance: Math.round(done ? brake.model.distance : brake.distance), done });
      if (done) brake = null;
    }
    const braking = decel > 0;
    car.wheels.forEach(wheel => {
      const locked = braking && (wheel.front ? brake?.model.lockFront : brake?.model.lockRear);
      if (!locked) wheel.spinner.rotation.z -= turning * delta * 0.42;
      const heat = braking ? (wheel.front ? brake?.model.heatFront : brake?.model.heatRear) || 0 : 0;
      wheel.discMaterials.forEach(material => {
        const current = material.emissiveIntensity;
        material.emissiveIntensity = braking && !locked ? Math.min(heat, current + delta * heat * 0.7) : current * cooling;
      });
    });
    return { pitch: braking ? 0.02 : 0, yaw: braking && brake?.model.lockRear && !brake.model.lockFront ? 0.16 : 0 };
  };

  // Paso por el piano, en cámara lenta.
  const updateKerb = delta => {
    if (!kerbRun) { now.shakeBody = 0; now.shakeWheel = 0; extras.setKerb(null); return; }
    kerbRun.elapsed += delta * KERB_SLOW;
    const { samples, step, speed, air, kick, sway } = kerbRun.model;
    const index = Math.floor(kerbRun.elapsed / step);
    const [body, wheel, travel] = samples[THREE.MathUtils.clamp(index, 0, samples.length - 1)];
    now.shakeBody = body;
    now.shakeWheel = wheel;
    extras.setKerb(index < 0 ? kerbRun.elapsed * speed : travel);
    car.wheels.forEach(item => { item.spinner.rotation.z -= (delta * KERB_SLOW * speed) / item.radius; });
    if (index >= samples.length - 1) { onRun({ done: true, air, kick, sway }); kerbRun = null; }
  };

  // Recta de 900 metros con la caja elegida.
  const updateStraight = delta => {
    const idle = settings.view === 'relaciones' && !straight;
    let [turning, gear] = [idle ? 1.2 : 0, 0];
    if (straight) {
      straight.elapsed += delta * STRAIGHT_FAST;
      const { samples, step, ...result } = straight.model;
      const index = Math.min(samples.length - 1, Math.floor(straight.elapsed / step));
      const [speed, rpm, current, distance] = samples[index];
      const done = index === samples.length - 1;
      gear = current;
      turning = speed / 14;
      onRun({ done, speed: Math.round(speed), rpm: Math.round(rpm / 50) * 50, gear: current + 1, distance: Math.round(distance), result });
      if (done) straight = null;
    }
    if (!turning) return;
    extras.turnGears(turning * delta, gear);
    car.wheels.forEach(wheel => { wheel.spinner.rotation.z -= turning * delta; });
  };

  const updateDiff = delta => {
    if (!settings.view.startsWith('diferencial')) return;
    const rear = settings.view === 'diferencial-trasera';
    const pace = 3.2 * delta;
    car.wheels.forEach(wheel => {
      const outer = wheel.side > 0;
      const speed = wheel.front === !rear ? (outer ? now.outerSpeed : now.innerSpeed) : outer ? 1 : 0.76;
      wheel.spinner.rotation.z -= speed * pace;
    });
    extras.turnDiff(((now.outerSpeed + now.innerSpeed) / 2) * pace);
  };

  // Un paso del cambio de auto: cierra el capot, sale, espera al nuevo y entra. Devuelve el giro de las ruedas.
  const updateSwap = delta => {
    if (!swap.moving) {
      if (tween || now.hood > 0.04 || now.shell < 0.98 || now.align > 0.02 || roller.shift) return 0;
      swap.moving = true;
      now.shell = 1;
    }
    const { drive: path } = swap;
    const { moved, steer, done } = path.step(swap.goal, delta, car.wheels[0].x - car.wheels[2].x);
    path.place(holder);
    car.wheels.forEach(wheel => { wheel.spinner.rotation.z -= moved / wheel.radius; });
    if (!done) return steer;
    if (swap.goal === 'afuera') swap.left?.();
    else {
      const { arrived } = swap;
      swap = null;
      goTo(settings.view, settings.view === 'taller');
      arrived?.();
    }
    return steer;
  };

  // Al entrar está todo apagado; con el portón a medio subir, los tubos parpadean y prenden.
  let power = reducedMotion ? 1 : 0;
  let lightsAt = null;
  const updateLights = () => {
    if (power === 1 && lightsAt === null) return;
    const elapsed = lightsAt === null ? 0 : (performance.now() - lightsAt) / 1000;
    const step = LIGHTS.findLast(([at]) => elapsed >= at);
    const last = step === LIGHTS.at(-1);
    power = last ? Math.min(1, step[1] + (elapsed - step[0]) / 0.5) : step[1];
    if (power === 1) lightsAt = null;
    const exposure = DARK + (1 - DARK) * power;
    renderer.toneMappingExposure = exposure;
    garage.setPower(power, exposure);
  };
  updateLights();

  // La hora de afuera se actualiza sola mientras el taller está abierto.
  let skyAge = Infinity;
  const updateSky = delta => {
    skyAge += delta;
    if (skyAge < 5) return;
    skyAge = 0;
    garage.setTime(Date.now());
  };
  updateSky(0);

  const clock = new THREE.Timer();
  const frame = time => {
    clock.update(time);
    const delta = Math.min(clock.getDelta(), 0.05);
    if (tween) {
      const t = Math.min(1, (performance.now() - tween.start) / CAMERA_MS);
      const eased = easeInOut(t);
      camera.position.lerpVectors(tween.from.position, tween.end.position, eased);
      controls.target.lerpVectors(tween.from.target, tween.end.target, eased);
      camera.lookAt(controls.target);
      if (t === 1) { tween = null; controls.enabled = true; }
    } else updateControls();
    if (swap) controls.enabled = false;
    const swapSteer = swap ? updateSwap(delta) : 0;
    const view = shownView();

    const motion = updateBrake(delta);
    const follow = 1 - Math.exp(-delta * 9);
    const { dive, ...goals } = goalsFor(swap ? { ...settings, view } : settings);
    if (swap) { goals.hood = 0; goals.steer = swapSteer; }
    goals.pitch = motion.pitch + dive;
    goals.yaw = motion.yaw;
    const hood = now.hood;
    Object.keys(goals).forEach(name => { now[name] += (goals[name] - now[name]) * follow; });
    if (car.slowHood && !reducedMotion) now.hood = hood + THREE.MathUtils.clamp(goals.hood - hood, -delta / 1.8, delta / 1.8);
    updateKerb(delta);
    if (!swap) { updateStraight(delta); updateDiff(delta); }
    // El motor sacude el auto: fuerte mientras gira el burro y apenas cuando regula.
    engine.time += delta;
    if (engine.state !== 'apagado' && !reducedMotion) now.shakeBody += engine.state === 'arranque' ? Math.sin(engine.time * 56) * 0.0035 : Math.sin(engine.time * 88) * (0.0011 + 0.004 * Math.exp(-engine.time * 3));
    const dyno = roller.update(delta, view === 'motor' && !swap);
    now.shift = roller.shift;
    now.liftFront = roller.front ? roller.lift : 0;
    now.liftRear = roller.front ? 0 : roller.lift;
    if (dyno) {
      onRun(dyno);
      if (!reducedMotion && dyno.step === 'midiendo') now.shakeBody += Math.sin(engine.time * 95) * (0.0008 + 0.0012 * dyno.revs);
    }
    steam.update(delta, engine.state === 'prendido' || dyno?.step === 'midiendo' ? Math.max(0.42 + 0.3 * (dyno?.revs || 0), engine.state === 'prendido' ? 0.42 + 0.58 * Math.exp(-engine.time * 0.9) : 0) : 0);
    car.root.rotation.y = now.yaw;
    car.setShell(now.shell);
    stands.visible = now.align > 0.5;
    car.setWheels(now.wheels);
    car.showLines(view === 'distribucion');
    car.pose(now);

    // Las líneas de la rueda son de la comba; las franjas del piso también sirven para la presión de las gomas.
    const camberView = view === 'comba' || view === 'comba-atras';
    const tyreView = view === 'gomas';
    guides.forEach((guide, index) => {
      const here = (view.endsWith('-atras') ? 1 : 0) === index;
      guide.lines.forEach(item => { item.visible = here && camberView && !stands.visible; });
      guide.zones.forEach(item => { item.visible = here && (camberView || tyreView) && !stands.visible; });
      guide.rim.forEach(item => { item.visible = here && view.startsWith('alinear') && stands.visible; });
      if (camberView) {
        const effective = (index ? now.camberRear : now.camber) + now.roll;
        guide.zones.forEach((zone, third) => paintLoad(zone.material, 1 + (third - 1) * effective * 0.24));
      }
    });
    if (tyreView) {
      const { centre, edges } = tyrePressure(settings.tyre, settings.result?.front.ideal);
      guides[0].zones.forEach((zone, index) => paintLoad(zone.material, index === 1 ? centre : edges));
    }
    const drawn = view.replace(/^(diferencial)-.*/, '$1');
    extras.show(drawn, stands.visible);
    extras.update(drawn, now);
    updateLights();
    updateSky(delta);
    if (!reducedMotion) garage.updateScreen(delta);
    placeHotspots();
    renderer.render(scene, camera);
  };

  // Solo dibuja mientras se ve en pantalla.
  const visibility = new IntersectionObserver(([entry]) => { if (!disposed) renderer.setAnimationLoop(entry.isIntersecting ? frame : null); });
  visibility.observe(container);

  let loading = 0;
  return {
    // Prende las luces. delay: cuánto espera, en milisegundos.
    turnOn(delay = 0) { if (power < 1) lightsAt = performance.now() + delay; },
    // Tracción del auto que está puesto: 'delantera', 'trasera' o null si el modelo no la dice.
    drive: () => drive,
    // Lo que el mod deja tocar en el juego (ver leerSetup.js), o null si se subió sin sus datos.
    setup: () => setup,
    // state: 'apagado', 'arranque' o 'prendido'.
    setEngine(state) { engine.state = state; engine.time = 0; if (state !== 'prendido') roller.cancel(); },
    // Cambia el auto: el que está sale por el portón y entra el nuevo. Si el archivo falla, vuelve el que estaba.
    async setCar(next) {
      loading += 1;
      const turn = loading;
      const file = loadCar(next).then(loaded => ({ loaded }), error => ({ error }));
      const late = () => disposed || turn !== loading;
      brake = null; kerbRun = null; straight = null;
      roller.cancel();
      if (reducedMotion) {
        const { loaded, error } = await file;
        if (late()) return false;
        if (error) throw error;
        mountCar(loaded);
        goTo(settings.view, true);
        return true;
      }
      if (!swap) {
        swap = { drive: createDrive(), moving: false };
        controls.enabled = false;
        goTo('taller');
      }
      // Si se elige otro a mitad de camino, sigue el mismo cambio con el último elegido.
      swap.goal = 'afuera';
      swap.arrived = null;
      const [{ loaded, error }] = await Promise.all([file, new Promise(resolve => { swap.left = resolve; })]);
      if (late()) return false;
      if (loaded) {
        mountCar(loaded);
        now.steer = 0;
        swap.drive.place(holder);
      }
      swap.left = null;
      swap.goal = 'adentro';
      await new Promise(resolve => { swap.arrived = resolve; });
      if (late()) return false;
      if (error) throw error;
      return true;
    },
    set(values) {
      const view = values.view && values.view !== settings.view ? values.view : null;
      // Si cambia el ajuste a mitad de la prueba, se corta: el resultado ya no sería de ese valor.
      if (['bump', 'rebound', 'final', 'last', 'point', 'result'].some(name => name in values && values[name] !== settings[name])) { kerbRun = null; straight = null; }
      Object.assign(settings, values);
      if (view) { brake = null; kerbRun = null; straight = null; roller.cancel(); if (!swap) goTo(view); }
    },
    run() {
      if (swap) { onRun(null); return; }
      if (settings.view === 'motor') roller.start();
      else if (settings.view === 'amortiguadores') kerbRun = { elapsed: -0.16, model: settings.result?.front || kerbModel(settings) };
      else if (settings.view === 'relaciones') straight = { elapsed: 0, model: settings.result || (settings.point === 'relaciones' ? straightModel(EXAMPLE_FINAL, settings.last) : straightModel(settings.final)) };
      else brake = { elapsed: 0, speed: 200 / 3.6, distance: 0, model: settings.result || brakeModel(settings.view === 'presion' ? { pressure: settings.pressure } : { bias: settings.bias }) };
    },
    dispose() {
      disposed = true;
      renderer.setAnimationLoop(null);
      visibility.disconnect();
      resizeObserver.disconnect();
      controls.dispose();
      scene.traverse(item => {
        item.geometry?.dispose();
        [item.material].flat().forEach(material => { if (material) Object.values(material).forEach(value => { if (value?.isTexture) value.dispose(); });
          material?.dispose(); });
      });
      shared.forEach(geometry => geometry.dispose());
      Object.values(files.textures).forEach(texture => texture.dispose());
      environment.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      privateRoot.remove();
    },
  };
}
