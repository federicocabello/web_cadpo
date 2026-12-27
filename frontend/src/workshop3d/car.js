// Auto del taller 3D. Se carga de un archivo .glb con las piezas separadas y los nombres estándar de Assetto Corsa:
// EXTERIOR, INTERIOR, CAPOT (capot o trompa) y BAUL (opcionales, guardados abiertos), WHEEL_LF/RF/LR/RR (gira) y SUSP_LF/RF/LR/RR (pinza, no gira).
// Ejes: x hacia adelante, y hacia arriba, z hacia la derecha del auto. Medidas en metros.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { bakeLight } from './baked';

const UP = new THREE.Vector3(0, 1, 0);
const AHEAD = new THREE.Vector3(1, 0, 0);
const CORNERS = ['RF', 'LF', 'RR', 'LR'];
const HOOD_ANGLE = THREE.MathUtils.degToRad(48);
const GLASS = /^(vidrios|acrilico)/;
const RUBBER = /goma|tyre|tire/i;
// La mecánica se dibujó para una rueda de 33 cm de radio: se achica o agranda según el auto.
const DRAWN_RADIUS = 0.33;
// Llantas de alinear: van sobre bases, son planas y su disco queda 10 cm hacia afuera del centro de la rueda.
const STAND_HEIGHT = 0.115;
const RIM = { radius: 0.25, face: 0.1 };
// Se hicieron para la rueda del Palio (24,9 cm de radio en su data): en otro auto cambian en la misma proporción.
const RIM_FOR = 0.249;
// Las bases van debajo del disco y los hilos pasan a la altura del centro. Medidas con el Palio: el disco sale 10 cm del centro de la rueda.
export function fitStands(stands, wheels) {
  const [front, , rear] = wheels;
  stands.bases.forEach((base, index) => {
    const { x, side, track, size } = wheels[index];
    base.position.set(x, 0, side * (track + RIM.face * (size - 1)));
  });
  const length = (2.5 - (rear.x - 1.059)) / 4.4;
  stands.lines.scale.set(length, (STAND_HEIGHT + RIM.radius * front.size) / (STAND_HEIGHT + RIM.radius), (Math.max(front.track, rear.track) + RIM.face * (front.size - 1) + 0.453) / 1.098);
  stands.lines.position.x = 2.5 * (1 - length);
}
const RACE_WHEEL = /goma|tyre|tire|llanta|rim/i;

// Pantalla del medidor de comba: muestra los grados que tiene la rueda.
function createGauge() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 110;
  const context = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  let shown = '';
  const show = camber => {
    const value = Math.abs(camber) < 0.05 ? 0 : camber;
    const text = `${value < 0 ? '−' : ''}${Math.abs(value).toFixed(1).replace('.', ',')}°`;
    if (text === shown) return;
    shown = text;
    context.fillStyle = '#b9f5c4';
    context.fillRect(0, 0, 256, 110);
    context.fillStyle = '#0b2414';
    context.font = 'bold 96px Rajdhani, Arial, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(text, 134, 60);
    texture.needsUpdate = true;
  };
  show(0);
  return { show, material: new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }), geometry: new THREE.PlaneGeometry(0.076, 0.034) };
}

function helixGeometry() {
  const turns = 6;
  class Helix extends THREE.Curve {
    getPoint(t, target = new THREE.Vector3()) {
      return target.set(Math.cos(t * turns * Math.PI * 2) * 0.052, t - 0.5, Math.sin(t * turns * Math.PI * 2) * 0.052);
    }
  }
  return new THREE.TubeGeometry(new Helix(), 120, 0.009, 6);
}

// Estira una pieza (de 1 m de alto) entre dos puntos.
const direction = new THREE.Vector3();
export function stretch(mesh, from, to, thickness = 1) {
  direction.subVectors(to, from);
  const length = direction.length();
  mesh.position.addVectors(from, to).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UP, direction.divideScalar(length));
  mesh.scale.set(thickness, length, thickness);
}

const eachMesh = (object, action) => object?.traverse(item => { if (item.isMesh) action(item); });

// Colores de base: carrocería blanca, llantas negras y vidrios transparentes. Las texturas cargadas en Administración los reemplazan.
const LOOK = [
  { part: 'carroceria', test: /^body/i, color: 0.8, roughness: 0.35 },
  { part: 'llantas', test: /^llanta/i, color: 0.012, roughness: 0.38 },
  { part: 'vidrios', test: /^vidrios/i },
];
export function dress(model, textures) {
  const seen = new Set();
  eachMesh(model, ({ material }) => {
    const look = LOOK.find(item => item.test.test(material.name));
    if (!look || seen.has(material)) return;
    seen.add(material);
    const map = textures[look.part];
    if (look.part === 'vidrios') {
      if (map) { material.map = map; material.color.setScalar(1); material.opacity = 1; }
      return;
    }
    const painted = map && !/metal/i.test(material.name); // tuercas y picos quedan lisos
    material.map = painted ? map : null;
    material.color.setScalar(painted ? 1 : look.color);
    material.roughness = look.roughness;
    material.metalness = 0;
  });
}

// Varilla que sostiene una tapa abierta: va del borde de la carrocería a la cara de adentro de la tapa. En las medidas del auto y con la tapa abierta.
// facing: 1 si la bisagra está atrás de la pieza (capot), -1 si está adelante (baúl o tapa del motor).
const ROD = 0.0055;
const DROP = 0.028; // el agujero del soporte queda apenas separado de la tapa, para que la punta no la atraviese
function createProp(lid, body, facing) {
  const hinge = lid.position;
  const open = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), facing * HOOD_ANGLE);
  const shut = open.clone().invert();
  const point = new THREE.Vector3();
  const tip = new THREE.Vector3();
  let half = 0;
  const { matrixWorld } = lid;
  eachMesh(lid, ({ geometry: { attributes: { position } } }) => {
    for (let i = 0; i < position.count; i += 1) {
      point.fromBufferAttribute(position, i).applyMatrix4(matrixWorld).sub(hinge);
      half = Math.max(half, Math.abs(point.z));
      point.setZ(0);
      if (point.lengthSq() > tip.lengthSq()) tip.copy(point);
    }
  });
  const length = tip.length();
  if (length < 0.2 || half < 0.2) return null;
  const along = tip.applyQuaternion(shut).normalize(); // de la bisagra al borde que se levanta, con la tapa cerrada
  const inward = new THREE.Vector3(along.y * facing, -along.x * facing, 0); // hacia adentro del auto
  const ray = new THREE.Raycaster();
  const solid = [];
  eachMesh(body, item => { if (!item.material.transparent) solid.push(item); });
  const lids = [];
  eachMesh(lid, item => { if (!item.material.transparent) lids.push(item); });
  const at = (share, z) => along.clone().multiplyScalar(length * share).setZ(z);
  const side = -1; // del lado contrario al que mira la cámara, para no tapar el motor

  // Enganche: la primera chapa de la tapa que se encuentra viniendo desde adentro.
  let hook = null;
  for (const [share, wide] of [[0.66, 0.84], [0.66, 0.74], [0.58, 0.74], [0.58, 0.6], [0.5, 0.5]]) {
    const from = at(share, side * half * wide).addScaledVector(inward, 0.4).applyQuaternion(open).add(hinge);
    ray.set(from, inward.clone().negate().applyQuaternion(open));
    const [hit] = ray.intersectObjects(lids, false);
    if (hit) { hook = hit.point; hook.addScaledVector(ray.ray.direction, -DROP); break; }
  }
  if (!hook) return null;
  // Apoyo: adentro del hueco que tapa la pieza cerrada, sobre la chapa que quede más cerca. La de afuera está pegada al borde y no sirve.
  const outside = inward.clone().negate().applyQuaternion(open);
  const depthOf = place => { // cuánto queda por debajo de la tapa cerrada; 0 si no la tiene encima
    ray.set(place.clone().sub(hinge).applyQuaternion(open).add(hinge), outside);
    return ray.intersectObjects(lids, false)[0]?.distance || 0;
  };
  const covered = place => [[0, 0], [0.045, 0], [0, 0.045]].every(([ahead, wide]) => depthOf(place.clone().addScaledVector(along, ahead).setZ(place.z + side * wide)) > 0.03);
  const spots = [0.9, 0.82, 0.74, 0.66].flatMap(share => [0.92, 0.84, 0.76, 0.68, 0.6].map(wide => at(share, side * half * wide).add(hinge)));
  let base = null;
  let nearest = 0.3;
  spots.forEach(spot => {
    ray.set(spot.clone().addScaledVector(inward, -0.1), inward);
    const [hit] = ray.intersectObjects(solid, false);
    if (!hit || hit.distance > 0.4) return;
    const depth = depthOf(hit.point);
    if (depth < nearest - 0.02 && covered(hit.point)) { nearest = depth; base = hit.point; }
  });
  base ||= spots.map(spot => spot.addScaledVector(inward, 0.08)).find(covered) || at(0.74, side * half * 0.6).addScaledVector(inward, 0.08).add(hinge);
  const up = hook.clone().sub(base);
  const reach = up.length();
  if (reach < 0.15) return null;
  up.divideScalar(reach);
  const down = new THREE.Vector3(0, 0, -side).addScaledVector(inward, 0.06).normalize(); // guardada: acostada a lo ancho, debajo de la tapa

  const steel = new THREE.MeshStandardMaterial({ name: 'varilla', color: '#b9bdc4', roughness: 0.3, metalness: 0.85 });
  const rubber = new THREE.MeshStandardMaterial({ name: 'varilla_goma', color: '#0d0d0f', roughness: 0.8 });
  const rod = new THREE.Group();
  const put = (geometry, material, y, parent = rod) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.y = y; parent.add(mesh); return mesh; };
  put(new THREE.CylinderGeometry(ROD, ROD, reach - 0.03, 12), steel, (reach - 0.03) / 2);
  put(new THREE.CylinderGeometry(ROD * 1.7, ROD * 1.7, Math.min(0.12, reach * 0.25), 14), rubber, reach * 0.68);
  // Punta doblada que entra en el agujero de la tapa, siempre paralela a la chapa.
  const lying = new THREE.Quaternion().setFromUnitVectors(UP, down);
  const standing = new THREE.Quaternion().setFromUnitVectors(UP, up);
  const bendWay = along.clone().applyQuaternion(open).applyQuaternion(standing.clone().invert());
  const bend = new THREE.CatmullRomCurve3([[-0.031, 0], [-0.02, 0], [-0.007, 0.003], [0, 0.011], [0, 0.022]].map(([y, out]) => bendWay.clone().multiplyScalar(out).add(new THREE.Vector3(0, y, 0))));
  put(new THREE.TubeGeometry(bend, 16, ROD, 10), steel, reach);
  put(new THREE.SphereGeometry(ROD, 10, 8), steel, 0).position.copy(bend.getPoint(1)).add(new THREE.Vector3(0, reach, 0));
  // Soporte de la tapa, con el agujero, y articulación de abajo.
  const eye = new THREE.Mesh(new THREE.TorusGeometry(0.0125, 0.0045, 10, 20), steel);
  eye.position.copy(hook).sub(hinge);
  eye.rotation.y = Math.PI / 2;
  const tab = put(new THREE.CylinderGeometry(0.005, 0.005, DROP - 0.016, 12), steel, 0, eye);
  tab.quaternion.copy(eye.quaternion).invert().multiply(new THREE.Quaternion().setFromUnitVectors(UP, outside));
  tab.position.copy(outside).multiplyScalar((DROP + 0.008) / 2).applyQuaternion(eye.quaternion.clone().invert());
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.022, 16), rubber);
  foot.position.copy(base);
  foot.rotation.z = Math.PI / 2;
  rod.position.copy(base);
  const way = new THREE.Quaternion();
  return {
    rod, eye, foot, materials: [steel, rubber],
    // Con la tapa casi arriba, la varilla se para y la traba.
    pose(amount) {
      [rod, eye, foot].forEach(item => { item.visible = amount > 0.03; });
      rod.quaternion.copy(way.slerpQuaternions(lying, standing, THREE.MathUtils.smoothstep(amount, 0.8, 0.985)));
    },
  };
}

// textures: carroceria, vidrios y llantas, las que haya. height: cuánto se corre la carrocería en cada eje para quedar como en el juego.
// wheelRadius: radio de la rueda de cada eje según el data; sin ese dato se mide en el modelo.
export function createCar(model, alignment, { textures = {}, height = { front: 0, rear: 0 }, wheelRadius, aside, frontOpens = true } = {}) {
  dress(model, textures);
  const root = new THREE.Group();
  const chassis = new THREE.Group();
  root.add(chassis);
  model.updateMatrixWorld(true);
  const part = name => model.getObjectByName(name);
  const required = ['EXTERIOR', ...CORNERS.map(corner => `WHEEL_${corner}`)].filter(name => !part(name));
  if (required.length) throw new Error(`Al auto le faltan piezas: ${required.join(', ')}`);

  const shell = new Set();
  const cabin = new Set();
  const props = [];
  const tyres = new Set();
  const exterior = part('EXTERIOR');
  const interior = part('INTERIOR');
  const hood = part('CAPOT');
  const lid = part('BAUL');
  const nose = hood && aside ? { shift: new THREE.Vector3(...aside), open: hood.position.clone() } : null; // la trompa se saca entera y queda en el piso
  // Sombras del piso. Con trompa son tres: el auto entero, el auto sin trompa y la trompa sola. share: cuánto se ve cada una.
  const shadows = [
    { mesh: part('SOMBRA'), share: hoodOpen => (nose ? 1 - THREE.MathUtils.smoothstep(hoodOpen, 0, 0.4) : 1) },
    { mesh: part('SOMBRA_ABIERTA'), share: hoodOpen => THREE.MathUtils.smoothstep(hoodOpen, 0, 0.4) },
    { mesh: part('SOMBRA_TROMPA'), share: hoodOpen => THREE.MathUtils.smoothstep(hoodOpen, 0.75, 1), still: true },
  ].filter(({ mesh }) => mesh);
  shadows.forEach(({ mesh: shadow }) => {
    // La pintura del piso se dibuja apenas adelantada (ver garage.js): la sombra tiene que quedar por encima.
    Object.assign(shadow.material, { depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
    shadow.renderOrder = 1;
    root.add(shadow);
  });
  const body = new THREE.Box3().setFromObject(exterior);
  if (nose) body.union(new THREE.Box3().setFromObject(hood).translate(nose.shift.clone().negate()));
  [exterior, interior, hood, lid].filter(Boolean).forEach(group => {
    const copies = new Map(); // un material puede repetirse adentro y afuera, y se transparentan en momentos distintos
    eachMesh(group, item => {
      if (!copies.has(item.material)) copies.set(item.material, item.material.clone());
      const material = item.material = copies.get(item.material);
      const glass = GLASS.test(material.name);
      material.userData.clear = glass || material.transparent; // los acrílicos y lo que el mod trae transparente quedan siempre así
      if (glass) { material.transparent = true; material.depthWrite = false; material.side = THREE.DoubleSide; item.renderOrder = 2; }
      else if (item.geometry.attributes.color) bakeLight(material, { light: 'vertex', shells: true });
      material.userData.solidOpacity = material.opacity;
      (group === interior ? cabin : shell).add(material);
    });
    (group === hood && nose ? root : chassis).add(group);
  });

  [[nose ? null : hood, 1], [lid, -1]].forEach(([cover, facing]) => {
    const prop = cover && createProp(cover, exterior, facing);
    if (!prop) return;
    prop.materials.forEach(material => { material.userData.solidOpacity = 1; shell.add(material); });
    chassis.add(prop.rod, prop.foot);
    cover.add(prop.eye);
    props.push({ ...prop, front: cover === hood });
  });

  const add = (geometry, material, x, y, z, parent) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };

  // Mecánica didáctica: parrillas, amortiguador y líneas de freno. Aparece cuando la carrocería se vuelve transparente.
  const metal = new THREE.MeshStandardMaterial({ color: '#9a9aa4', roughness: 0.35, metalness: 0.75 });
  const accent = new THREE.MeshStandardMaterial({ color: '#e879f9', emissive: '#a21caf', emissiveIntensity: 0.7, roughness: 0.4 });
  const springMaterial = new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.35, metalness: 0.3 });
  const lineMaterial = new THREE.MeshStandardMaterial({ color: '#e879f9', emissive: '#c026d3', emissiveIntensity: 0.9 });
  const rodGeometry = new THREE.CylinderGeometry(0.013, 0.013, 1, 14);
  const damperGeometry = new THREE.CylinderGeometry(0.022, 0.022, 1, 18);
  const uprightGeometry = new RoundedBoxGeometry(0.06, 0.38, 0.04, 2, 0.015);
  const jointGeometry = new THREE.SphereGeometry(0.024, 20, 16);
  const springGeometry = helixGeometry();
  const mechanics = [];

  const gauge = createGauge();
  const box = new THREE.Box3();
  // Las llantas de alinear de atrás son iguales a las de adelante, que traen el soporte del medidor.
  const rims = Object.fromEntries(CORNERS.map(corner => {
    const rim = alignment.getObjectByName(`ALINEAR_${corner[0]}F`).clone();
    eachMesh(rim, item => { item.material = item.material.clone(); });
    return [corner, rim];
  }));
  const wheels = CORNERS.map(corner => {
    const wheelPart = part(`WHEEL_${corner}`);
    const calliperPart = part(`SUSP_${corner}`);
    const position = wheelPart.getWorldPosition(new THREE.Vector3());
    const side = Math.sign(position.z);
    const radius = position.y;
    const k = radius / DRAWN_RADIUS;
    const size = (wheelRadius?.[position.x > 0 ? 'front' : 'rear'] || radius) / RIM_FOR;
    const hub = new THREE.Group();
    const spinner = new THREE.Group();
    root.add(hub);
    hub.add(spinner);
    spinner.add(wheelPart);
    wheelPart.position.set(0, 0, 0);
    if (calliperPart) { hub.add(calliperPart); calliperPart.position.set(0, 0, 0); }

    // Centro y ancho de la goma.
    box.makeEmpty();
    hub.updateMatrixWorld(true); // el hub todavía está en el origen
    eachMesh(wheelPart, item => {
      if (!RUBBER.test(item.material.name)) return;
      item.geometry.computeBoundingBox();
      box.union(item.geometry.boundingBox.clone().applyMatrix4(item.matrixWorld));
    });
    const tyre = box.isEmpty() ? { centre: 0, half: 0.1 } : { centre: (box.min.z + box.max.z) / 2, half: (box.max.z - box.min.z) / 2 };

    // Llanta de alinear, con su medidor. Reemplaza a la de pista cuando se mide la comba.
    const raceParts = [];
    eachMesh(wheelPart, item => { if (RACE_WHEEL.test(item.material.name)) raceParts.push(item); });
    const rim = rims[corner];
    eachMesh(rim, item => bakeLight(item.material, { light: 'vertex' }));
    hub.add(rim);
    rim.position.set(0, 0, 0);
    rim.scale.setScalar(size);
    const screen = add(gauge.geometry, gauge.material, 0, 0.046, side * 0.1715, rim);
    if (side < 0) screen.rotation.y = Math.PI;

    // Cada rueda tiene su propio disco, para que se ponga rojo por separado.
    const discMaterials = [];
    eachMesh(wheelPart, item => {
      if (/^(disco|disc)/i.test(item.material.name)) {
        item.material = item.material.clone();
        item.material.emissive = new THREE.Color('#ff4b12');
        item.material.emissiveIntensity = 0;
        discMaterials.push(item.material);
      } else if (/goma|tyre|tire|llanta|rim/i.test(item.material.name)) tyres.add(item.material);
      item.material.userData.solidOpacity = item.material.opacity;
    });
    eachMesh(calliperPart, item => {
      if (!/^caliper/i.test(item.material.name)) return;
      item.material = item.material.clone();
      item.material.map = null;
      item.material.color.set('#f2b705');
      item.material.metalness = 0.1;
      item.material.roughness = 0.4;
    });

    const show = mesh => { mechanics.push(mesh); return mesh; };
    show(add(uprightGeometry, metal, 0, 0.02 * k, -side * 0.14 * k, hub)).scale.setScalar(k);
    const joints = { lower: new THREE.Vector3(0, -0.15 * k, -side * 0.16 * k), upper: new THREE.Vector3(0, 0.19 * k, -side * 0.16 * k) };
    show(add(jointGeometry, metal, ...joints.lower, hub)).scale.setScalar(k);
    const upperJoint = show(add(jointGeometry, accent, ...joints.upper, hub));
    upperJoint.scale.setScalar(k);
    const rod = (geometry, material) => show(add(geometry, material, 0, 0, 0, root));
    const anchor = (dx, y, inset) => new THREE.Vector3(position.x + dx * k, radius + (y - DRAWN_RADIUS) * k, side * (Math.abs(position.z) - inset * k));
    const links = [
      ...[-0.17, 0.17].map(dx => ({ mesh: rod(rodGeometry, metal), anchor: anchor(dx, 0.2, 0.53), joint: 'lower' })),
      ...[-0.13, 0.13].map(dx => ({ mesh: rod(rodGeometry, accent), anchor: anchor(dx, 0.47, 0.47), joint: 'upper' })),
    ];
    const damper = { rod: rod(damperGeometry, metal), spring: rod(springGeometry, springMaterial), top: anchor(0, 0.72, 0.38), foot: anchor(0, 0.2, 0.53) };
    [anchor(0, 0.2, 0.53), anchor(0, 0.47, 0.47)].forEach(point => show(add(new THREE.BoxGeometry(0.62 * k, 0.04 * k, 0.04 * k), metal, ...point, chassis)));
    const line = add(rodGeometry, lineMaterial, 0, 0, 0, root);
    line.visible = false;
    return { x: position.x, side, k, size, radius, track: Math.abs(position.z), tyre, front: position.x > 0, hub, spinner, discMaterials, joints, upperJoint, links, damper, line, raceParts, rim };
  });

  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const lower = new THREE.Vector3();
  const pedal = new THREE.Vector3(0.4, 0.36, 0);
  const steerAxis = new THREE.Vector3();
  const still = new THREE.Quaternion();
  let openAmount = 1;
  const [leanTurn, steerTurn, toeTurn] = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()];
  const wheelbase = wheels[0].x - wheels[2].x;

  // La trompa sale hacia adelante mientras sube, pasa al costado por el aire y baja hasta el piso.
  const { smoothstep } = THREE.MathUtils;
  const closedNose = new THREE.Vector3();
  const poseNose = amount => {
    closedNose.copy(nose.open).sub(nose.shift).applyMatrix4(chassis.matrix);
    const across = smoothstep(amount, 0.25, 0.85);
    const down = smoothstep(amount, 0.6, 1);
    hood.position.set(
      THREE.MathUtils.lerp(closedNose.x + 0.4 * smoothstep(amount, 0, 0.35), nose.open.x - root.position.x, across),
      THREE.MathUtils.lerp(closedNose.y + 0.6 * smoothstep(amount, 0.05, 0.45), nose.open.y - root.position.y, down),
      THREE.MathUtils.lerp(closedNose.z, nose.open.z, across),
    );
    hood.quaternion.copy(chassis.quaternion).slerp(still, smoothstep(amount, 0, 0.5));
  };

  // Ángulos en grados y medidas en metros. La comba negativa inclina la parte de arriba hacia el centro del auto.
  // La convergencia positiva apunta la parte de adelante de las ruedas hacia el centro.
  const pose = ({ camber, camberRear, gaugeRear, roll, pitch, bias, hood: hoodOpen, align, toeFront, toeRear, caster, steer, squash, heightFront, heightRear, stiffFront, stiffRear, shakeBody, shakeWheel, shift, liftFront, liftRear }) => {
    const onRims = align > 0.5;
    const { degToRad } = THREE.MathUtils;
    root.position.y = STAND_HEIGHT * align;
    root.position.x = shift; // en el rodillo, el auto se corre; la trompa que está en el piso, no
    gauge.show(gaugeRear > 0.5 ? camberRear : camber); // el medidor que se mira es el del eje elegido
    const frontOpen = frontOpens ? hoodOpen : 0; // desde Administración se elige si la trompa o el capot se abren
    openAmount = frontOpen;
    shadows.forEach(({ mesh, still: apart }) => { mesh.position.y = 0.002 - root.position.y; if (apart) mesh.position.x = -shift; });
    const [bodyFront, bodyRear] = [heightFront + height.front + liftFront, heightRear + height.rear + liftRear];
    const rake = (bodyFront - bodyRear) / wheelbase;
    // El sacudón del piano entra por la rueda derecha de adelante (wheels[0]).
    chassis.position.y = bodyRear - rake * wheels[2].x + shakeBody / 2;
    chassis.rotation.x = degToRad(roll) - shakeBody / 2 / wheels[0].track;
    chassis.rotation.z = rake - pitch;
    chassis.updateMatrix();
    if (nose) poseNose(frontOpen);
    else if (hood) hood.rotation.z = -HOOD_ANGLE * (1 - frontOpen);
    if (lid) lid.rotation.z = HOOD_ANGLE * (1 - hoodOpen);
    props.forEach(prop => prop.pose(prop.front ? frontOpen : hoodOpen));
    const lean = degToRad(caster);
    steerAxis.set(-Math.sin(lean), Math.cos(lean), 0);
    wheels.forEach(wheel => {
      leanTurn.setFromAxisAngle(AHEAD, degToRad(wheel.side * (wheel.front ? camber : camberRear) + roll));
      if (wheel.front) steerTurn.setFromAxisAngle(steerAxis, degToRad(steer)); else steerTurn.identity();
      toeTurn.setFromAxisAngle(UP, degToRad(wheel.side * (wheel.front ? toeFront : toeRear)));
      wheel.hub.quaternion.copy(leanTurn).multiply(steerTurn).multiply(toeTurn);
      // Altura del centro para que la rueda, como esté inclinada, apoye justo en el piso.
      const axle = to.set(0, 0, 1).applyQuaternion(wheel.hub.quaternion).y;
      const upright = Math.sqrt(1 - axle * axle);
      const height = onRims
        ? (RIM.radius * upright - wheel.side * RIM.face * axle) * wheel.size
        : wheel.radius * upright + wheel.tyre.half * 0.75 * Math.abs(axle) - squash;
      wheel.spinner.scale.z = 1 + squash * 9; // la goma con poco aire se ensancha
      wheel.rim.visible = onRims;
      wheel.raceParts.forEach(item => { item.visible = !onRims; });
      wheel.hub.position.set(wheel.x, height + (wheel.front ? liftFront : liftRear) + (wheel === wheels[0] ? shakeWheel : 0), wheel.side * wheel.track);
      wheel.joints.upper.x = wheel.front ? -0.34 * wheel.k * Math.tan(lean) : 0;
      wheel.upperJoint.position.x = wheel.joints.upper.x;
      wheel.hub.updateMatrix();
      wheel.links.forEach(({ mesh, anchor, joint }) => stretch(mesh, from.copy(anchor).applyMatrix4(chassis.matrix), to.copy(wheel.joints[joint]).applyMatrix4(wheel.hub.matrix), wheel.k));
      lower.copy(wheel.joints.lower).applyMatrix4(wheel.hub.matrix);
      from.copy(wheel.damper.foot).applyMatrix4(chassis.matrix).lerp(lower, 0.62);
      to.copy(wheel.damper.top).applyMatrix4(chassis.matrix);
      stretch(wheel.damper.rod, from, to, wheel.k);
      from.lerp(to, 0.18);
      stretch(wheel.damper.spring, from, to, wheel.k * (0.72 + (wheel.front ? stiffFront : stiffRear) * 0.056)); // más duro, más grueso
      if (wheel.line.visible) {
        const share = wheel.front ? bias / 100 : 1 - bias / 100;
        stretch(wheel.line, from.copy(pedal), to.set(wheel.x, wheel.radius * 1.1, wheel.side * wheel.track * 0.88), 0.3 + share * 2.1);
      }
    });
  };

  const fade = (materials, opacity) => materials.forEach(material => {
    const solid = opacity > 0.98;
    const { clear } = material.userData;
    material.opacity = opacity * material.userData.solidOpacity;
    const transparent = Boolean(clear) || !solid;
    if (material.transparent !== transparent) { material.transparent = transparent; material.needsUpdate = true; }
    material.depthWrite = solid && !clear;
  });

  return {
    root,
    chassis,
    wheels,
    materials: { metal, accent },
    body: { front: body.max.x, rear: body.min.x },
    slowHood: Boolean(nose) && frontOpens, // sacar la trompa lleva su tiempo
    pose,
    setShell: opacity => {
      fade(shell, opacity);
      fade(cabin, Math.max(0, (opacity - 0.5) * 2));
      [exterior, hood, lid].forEach(group => { if (group) group.visible = opacity > 0.01; });
      if (interior) interior.visible = opacity > 0.51;
      shadows.forEach(({ mesh, share, still: apart }) => { mesh.material.opacity = share(openAmount) * (apart ? opacity : 0.3 + opacity * 0.7); mesh.visible = mesh.material.opacity > 0.005; });
      mechanics.forEach(mesh => { mesh.visible = opacity < 0.9; });
    },
    setWheels: opacity => fade(tyres, opacity),
    showLines: visible => wheels.forEach(wheel => { wheel.line.visible = visible; }),
  };
}
