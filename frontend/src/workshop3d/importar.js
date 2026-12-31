// Prepara un auto para el taller a partir del modelo de un mod de Assetto Corsa (.kn5, o .fbx con sus texturas).
// Reconoce las piezas por la nomenclatura del juego: WHEEL_LF, WHEEL_RF, WHEEL_LR y WHEEL_RR son obligatorias;
// SUSP_* o HUB_* (pinza y suspensión) y COCKPIT_HR (interior) se usan si están.
// Todo el trabajo se hace en el navegador: al servidor sube solo el .glb terminado.
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { readAcd } from '../manejo/cargar';
import { VERTEX_SCALE } from './baked';
import { loadReflections } from './boveda';
import { CORNER_NAMES, findRims } from './inspeccion';
import { mechanicOf, placeOf } from './piezas';
import { DATA, pickNeeded } from './archivos';
import { readSetup } from './leerSetup';
import { createTextureReader } from './texturas';

export const ROLES = {
  carroceria: 'Carrocería',
  vidrios: 'Vidrios',
  llantas: 'Llantas',
  gomas: 'Gomas',
  opticas: 'Acrílicos y faros transparentes',
  otros: 'Otra pieza',
  ocultar: 'No mostrar',
};
const CORNERS = ['LF', 'RF', 'LR', 'RR'];
const HOOD_ANGLE = THREE.MathUtils.degToRad(48); // la misma apertura que usa car.js
const FRONT_X = 1.235; // eje delantero de todos los autos del taller
const MAX_TRIANGLES = 320000;
// Piezas que el juego usa en otros momentos: ruedas borrosas, interior de lejos, roturas y colisiones.
const SKIP = /blur|collider|shadow|damage|crash|COCKPIT_LR|STEER_LR|CINTURE_ON|(^|_)LOD_?[B-D]($|_)|^AC_/i;
const INTERIOR = /COCKPIT|INTERIOR|STEER|DASH|BUTACA|SEAT|JAULA|CAGE|CINTUR|BELT|PEDAL/i;
const TYRE = /goma|tyre|tire|neum|caucho|slick/i;
const RIM = /llanta|rim|wheel|rueda|jante/i;
// Para cuando el material no dice nada pero la pieza sí: LLANTA_LF, CARROCERIA, VIDRIOS…
const RIM_PIECE = /llanta|jante|(^|[^a-z])(rims?|rayos)([^a-z]|$)/i;
const BODY_PIECE = /carroc|(^|[^a-z])(body|chapa)([^a-z]|$)/i;
const DISC = /disc|rotor|campana/i;
const BOLT = /tuerca|tornillo|esp[aá]rrago|v[aá]lvula|bolt|nut/i;
const LAMP = /faro|light|luz|luces|lens|optica|farol|lamp|headl|_red|red_|rojo/i;
const GLASS = /glass|vidrio|cristal|window|vidro|parabrisa/i;
const ACRYLIC = /acr[ií]lic|pol[iy]carb|plexi/i;
const BODY = /body|carroc|paint|pintura|chapa|skin|livery|exterior/i;
const NOT_BODY = /plasti|crom|chrom|negro|black|interior/i;

const fail = message => { throw new Error(message); };
const baseName = path => String(path || '').split(/[\\/]/).pop().toLowerCase();

// --- KN5 ---
function readKn5(buffer) {
  const view = new DataView(buffer);
  const decoder = new TextDecoder();
  let offset = 6;
  const int = () => { const value = view.getInt32(offset, true); offset += 4; return value; };
  const byte = () => { const value = view.getUint8(offset); offset += 1; return value; };
  const floats = count => { const value = Array.from({ length: count }, (_, index) => view.getFloat32(offset + index * 4, true)); offset += count * 4; return value; };
  const text = () => { const size = int(); if (size < 0 || size > 65536) fail('El KN5 está dañado o protegido'); const value = decoder.decode(new Uint8Array(buffer, offset, size)); offset += size; return value; };

  if (decoder.decode(new Uint8Array(buffer, 0, 6)) !== 'sc6969') fail('El archivo no es un KN5 válido');
  const version = int();
  if (version > 5) int();
  const textures = new Map();
  for (let left = int(); left > 0; left -= 1) {
    if (int() === 0) continue;
    const name = text();
    const size = int();
    textures.set(baseName(name), { start: offset, size });
    offset += size;
  }
  const materials = [];
  for (let left = int(); left > 0; left -= 1) {
    const material = { name: text() };
    text(); // shader
    material.blend = byte();
    material.cutout = byte();
    if (version > 4) int();
    for (let props = int(); props > 0; props -= 1) { text(); offset += 40; }
    for (let maps = int(); maps > 0; maps -= 1) {
      const slot = text();
      int();
      const file = text();
      if (slot === 'txDiffuse') material.texture = baseName(file);
    }
    material.key = String(materials.length);
    materials.push(material);
  }

  const meshes = [];
  const nodes = new Map();
  const walk = (parent, path) => {
    const type = int();
    const name = text();
    const children = int();
    const active = byte();
    const names = [...path, name];
    let matrix = parent;
    if (type === 1) {
      matrix = parent.clone().multiply(new THREE.Matrix4().fromArray(floats(16)));
      if (!nodes.has(name.toUpperCase())) nodes.set(name.toUpperCase(), new THREE.Vector3().setFromMatrixPosition(matrix));
    } else if (type === 2 || type === 3) {
      byte();
      const visible = byte();
      byte();
      if (type === 3) for (let bones = int(); bones > 0; bones -= 1) { text(); offset += 64; }
      const count = int();
      const stride = type === 3 ? 76 : 44;
      const start = offset;
      offset += count * stride;
      const total = int();
      const index = new Uint32Array(total);
      for (let i = 0; i < total; i += 1) index[i] = view.getUint16(offset + i * 2, true);
      offset += total * 2;
      const material = int();
      let renderable = 1;
      if (type === 3) offset += 12;
      else { offset += 28; renderable = byte(); }
      if (type === 2 && active && visible && renderable && count && total) {
        const [position, normal, uv] = [new Float32Array(count * 3), new Float32Array(count * 3), new Float32Array(count * 2)];
        for (let i = 0; i < count; i += 1) {
          const at = start + i * stride;
          for (let k = 0; k < 3; k += 1) {
            position[i * 3 + k] = view.getFloat32(at + k * 4, true);
            normal[i * 3 + k] = view.getFloat32(at + 12 + k * 4, true);
          }
          uv[i * 2] = view.getFloat32(at + 24, true);
          uv[i * 2 + 1] = view.getFloat32(at + 28, true);
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
        geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
        geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        geometry.setIndex(new THREE.BufferAttribute(index, 1));
        meshes.push({ path: names, geometry: geometry.applyMatrix4(matrix), material: materials[material] });
      }
    } else fail('El KN5 tiene piezas de un tipo desconocido');
    for (let child = 0; child < children; child += 1) walk(matrix, active ? names : [...names, 'AC_inactivo']);
  };
  walk(new THREE.Matrix4(), []);
  return { meshes, nodes, texture: async name => { const found = textures.get(name); return found ? buffer.slice(found.start, found.start + found.size) : null; } };
}

// --- FBX ---
async function readFbx(buffer, extras) {
  const manager = new THREE.LoadingManager();
  // Las texturas las lee la web después; acá solo se anota qué archivo pide cada material.
  const recorder = { path: '', setPath() { return this; }, load(url) { const texture = new THREE.Texture(); texture.userData.file = url; return texture; } };
  manager.getHandler = () => recorder;
  const root = new FBXLoader(manager).parse(buffer, '');
  root.updateMatrixWorld(true);
  const files = new Map(extras.map(file => [baseName(file.name), file]));
  const meshes = [];
  const nodes = new Map();
  const materials = new Map();
  const describe = source => {
    if (!materials.has(source.uuid)) {
      const file = source.map?.userData.file || '';
      materials.set(source.uuid, {
        key: source.uuid, name: source.name || 'material', color: source.color?.clone(), cutout: 0, blend: 0,
        texture: file ? (file.startsWith('blob:') ? file : baseName(file)) : undefined,
      });
    }
    return materials.get(source.uuid);
  };
  root.traverse(item => {
    if (item.name && !nodes.has(item.name.toUpperCase())) nodes.set(item.name.toUpperCase(), item.getWorldPosition(new THREE.Vector3()));
    if (!item.isMesh) return;
    const path = [];
    for (let node = item; node; node = node.parent) path.unshift(node.name);
    const source = item.geometry.index ? item.geometry.toNonIndexed() : item.geometry;
    const list = [item.material].flat();
    const groups = source.groups.length ? source.groups : [{ start: 0, count: source.attributes.position.count, materialIndex: 0 }];
    // Un mismo material puede venir repartido en muchos tramos: se juntan.
    const ranges = new Map();
    groups.forEach(group => { const id = group.materialIndex || 0; ranges.set(id, [...(ranges.get(id) || []), group]); });
    ranges.forEach((parts, id) => {
      const count = parts.reduce((sum, part) => sum + part.count, 0);
      if (!count || !list[id]) return;
      const geometry = new THREE.BufferGeometry();
      ['position', 'normal', 'uv'].forEach(name => {
        const attribute = source.attributes[name];
        const size = name === 'uv' ? 2 : 3;
        const values = new Float32Array(count * size);
        let at = 0;
        if (attribute) parts.forEach(({ start, count: length }) => { values.set(attribute.array.subarray(start * size, (start + length) * size), at); at += length * size; });
        if (name === 'uv') for (let i = 1; i < values.length; i += 2) values[i] = 1 - values[i];
        geometry.setAttribute(name, new THREE.BufferAttribute(values, size));
      });
      if (!source.attributes.normal) geometry.computeVertexNormals();
      geometry.setIndex(new THREE.BufferAttribute(Uint32Array.from({ length: count }, (_, index) => index), 1));
      meshes.push({ path, geometry: mergeVertices(geometry, 1e-5).applyMatrix4(item.matrixWorld), material: describe(list[id]) });
    });
  });
  return {
    meshes,
    nodes,
    texture: async name => (name.startsWith('blob:') ? (await fetch(name)).arrayBuffer() : files.get(name)?.arrayBuffer() ?? null),
    missing: () => [...new Set([...materials.values()].map(item => item.texture).filter(name => name && !name.startsWith('blob:') && !files.has(name)))],
  };
}

const cornerOf = (path, kinds) => {
  for (let index = path.length - 1; index >= 0; index -= 1) {
    const match = path[index].toUpperCase().match(/^(WHEEL|SUSP|HUB)_(LF|RF|LR|RR)(_|$)/);
    if (match) return kinds.includes(match[1]) ? match[2] : null;
  }
  return null;
};

// Lleva el auto a las medidas del taller: x adelante, y arriba, z a la derecha, en metros y apoyado en el piso.
function placeCar(model) {
  const boxes = Object.fromEntries(CORNERS.map(corner => [corner, new THREE.Box3()]));
  model.meshes.forEach(mesh => {
    const corner = cornerOf(mesh.path, ['WHEEL']);
    if (!corner) return;
    mesh.geometry.computeBoundingBox();
    boxes[corner].union(mesh.geometry.boundingBox);
  });
  const missing = CORNERS.filter(corner => boxes[corner].isEmpty()).map(corner => `WHEEL_${corner}`);
  if (missing.length) {
    const similar = [...model.nodes.keys()].filter(name => /wheel|rueda|goma|tyre|tire|llanta/i.test(name) && !/^WHEEL_(LF|RF|LR|RR)$/.test(name)).slice(0, 6);
    const checks = CORNERS.map(corner => (missing.includes(`WHEEL_${corner}`)
      ? { state: 'falta', title: `WHEEL_${corner}`, text: model.nodes.has(`WHEEL_${corner}`) ? `Está el nombre, pero sin la rueda ${CORNER_NAMES[corner]} adentro.` : `Falta la rueda ${CORNER_NAMES[corner]}.` }
      : { state: 'ok', title: `WHEEL_${corner}`, text: `Está la rueda ${CORNER_NAMES[corner]}.` }));
    if (similar.length === 0 || missing.length === 4) checks.push({ state: 'aviso', title: 'Nombres', text: similar.length ? `Encontré piezas con nombres parecidos: ${similar.join(', ')}. Cada rueda tiene que ir adentro de una pieza llamada WHEEL_LF, WHEEL_RF, WHEEL_LR o WHEEL_RR.` : 'No encontré ninguna pieza que parezca una rueda.' });
    throw Object.assign(new Error('Faltan ruedas'), { checks });
  }

  const middle = Object.fromEntries(CORNERS.map(corner => [corner, boxes[corner].getCenter(new THREE.Vector3())]));
  const snap = vector => { // el eje del archivo más parecido
    const axis = ['x', 'y', 'z'].reduce((best, name) => (Math.abs(vector[name]) > Math.abs(vector[best]) ? name : best));
    return new THREE.Vector3().setComponent('xyz'.indexOf(axis), Math.sign(vector[axis]) || 1);
  };
  const ahead = middle.LF.clone().add(middle.RF).sub(middle.LR).sub(middle.RR).multiplyScalar(0.5);
  const right = snap(middle.RF.clone().add(middle.RR).sub(middle.LF).sub(middle.LR));
  const forward = snap(ahead);
  const up = new THREE.Vector3().crossVectors(right, forward);
  const wheelbase = Math.abs(ahead.dot(forward));
  if (up.lengthSq() < 0.5 || !wheelbase) fail('Las cuatro ruedas no están en su lugar: revisá los nombres WHEEL_LF, WHEEL_RF, WHEEL_LR y WHEEL_RR');
  const scale = [1, 0.1, 0.01, 0.001, 0.0254, 10, 100].find(value => wheelbase * value > 1.5 && wheelbase * value < 4.5);
  if (!scale) fail('No se pudo reconocer la escala del modelo');

  const turn = new THREE.Matrix4().makeBasis(forward, up, right).transpose().scale(new THREE.Vector3(scale, scale, scale));
  const spots = {};
  const pivots = {}; // a cuánto queda el eje WHEEL_* del medio de la rueda
  const whole = new THREE.Box3();
  CORNERS.forEach(corner => {
    const box = boxes[corner].clone().applyMatrix4(turn);
    const centre = box.getCenter(new THREE.Vector3());
    const node = model.nodes.get(`WHEEL_${corner}`)?.clone().applyMatrix4(turn);
    pivots[corner] = node ? Math.hypot(node.x - centre.x, node.y - centre.y) : 0;
    // El centro lo da el nombre WHEEL_*; si quedó lejos de la rueda, se usa el medio de la rueda.
    if (node && Math.hypot(node.x - centre.x, node.y - centre.y) < 0.03) { centre.x = node.x; centre.y = node.y; if (box.min.z - 0.1 < node.z && node.z < box.max.z + 0.1) centre.z = node.z; }
    spots[corner] = centre;
    whole.union(box);
  });
  const move = new THREE.Matrix4().makeTranslation(FRONT_X - (spots.LF.x + spots.RF.x) / 2, -whole.min.y, -(spots.LF.z + spots.RF.z) / 2);
  Object.values(spots).forEach(spot => spot.applyMatrix4(move));
  const matrix = move.multiply(turn);
  let above = 0;
  model.meshes.forEach(({ geometry }) => {
    geometry.applyMatrix4(matrix);
    removeBackCopies(geometry);
    // Algunos archivos traen las caras dadas vuelta respecto de sus normales.
    const { index, attributes: { position, normal } } = geometry;
    const [a, b, c, n] = [0, 1, 2, 3].map(() => new THREE.Vector3());
    let agree = 0;
    const step = Math.max(3, Math.floor(index.count / 600) * 3);
    for (let i = 0; i < index.count; i += step) {
      a.fromBufferAttribute(position, index.getX(i)); b.fromBufferAttribute(position, index.getX(i + 1)); c.fromBufferAttribute(position, index.getX(i + 2));
      n.fromBufferAttribute(normal, index.getX(i));
      agree += Math.sign(b.sub(a).cross(c.sub(a)).dot(n));
      above += a.y > 0.45 ? 1 : 0;
    }
    if (agree < 0) for (let i = 0; i < index.count; i += 3) { const first = index.array[i]; index.array[i] = index.array[i + 2]; index.array[i + 2] = first; }
  });
  if (!above) fail('El auto quedó dado vuelta: revisá que las ruedas L sean las izquierdas y las R las derechas');
  return { spots, pivots, wheelbase: wheelbase * scale, matrix, forward };
}

// --- Datos del juego ---
// En el KN5 la carrocería está a una altura cualquiera: en el juego la acomodan los datos del mod.
const readIni = text => {
  const sections = {};
  let current = {};
  text.split(/\r?\n/).forEach(row => {
    const line = row.replace(/(;|\/\/).*/, '').trim();
    const section = line.match(/^\[(.+)\]$/);
    if (section) { current = sections[section[1].toUpperCase()] ||= {}; return; }
    const [key, value] = line.split('=');
    if (value !== undefined) current[key.trim().toUpperCase()] = value.trim();
  });
  return sections;
};

// Los .ini del data del mod: sueltos o, con la carpeta del mod elegida, adentro de data.acd.
// Devuelve cada .ini separado en secciones y, en texts, el texto de todos los archivos que hacen falta para el setup.
async function gameData(files, tables, folder) {
  const find = name => files.find(file => file.name.toLowerCase() === name);
  let texts = await Promise.all(DATA.map(name => find(name)?.text()));
  let extra = Object.fromEntries(await Promise.all(tables.map(async file => [file.name.toLowerCase(), await file.text()])));
  // data.acd se lee con el nombre de la carpeta.
  const packed = find('data.acd');
  if (packed && folder && !texts.every(Boolean)) {
    try { const data = readAcd(await packed.arrayBuffer(), folder); texts = texts.map((text, index) => text || data[DATA[index]]); extra = { ...data, ...extra }; } catch (error) { console.warn('data.acd sin leer:', error); }
  }
  return { data: texts.map(text => (text ? readIni(text) : null)), texts: { ...extra, ...Object.fromEntries(DATA.map((name, index) => [name, texts[index] || ''])) } };
}

// Radio de la goma de cada eje, en metros: la que usa el auto por defecto.
function gameWheels(tyres) {
  if (!tyres) return null;
  const chosen = Number.parseInt(tyres.COMPOUND_DEFAULT?.INDEX, 10) || 0;
  const [front, rear] = ['FRONT', 'REAR'].map(name => Number.parseFloat((tyres[chosen ? `${name}_${chosen}` : name] || tyres[name])?.RADIUS));
  return [front, rear].every(value => value > 0.15 && value < 0.6) ? { front, rear } : null;
}

// Puntas del escape, en las medidas del taller: de ahí salen las llamas en el juego. Un mod puede repetir la misma punta.
function gameExhaust(flames, matrix, rear) {
  const outlets = [];
  Object.entries(flames || {}).filter(([name]) => /^FLAME_\d+$/.test(name)).forEach(([, { POSITION, DIRECTION }]) => {
    const [position, direction] = [POSITION, DIRECTION].map(text => new THREE.Vector3(...String(text || '').split(',').map(Number)));
    if (![position, direction].every(({ x, y, z }) => Number.isFinite(x + y + z)) || !direction.lengthSq()) return;
    position.applyMatrix4(matrix);
    direction.transformDirection(matrix);
    if (Math.abs(position.x) > 4 || Math.abs(position.y) > 2 || Math.abs(position.z) > 1.5 || outlets.some(item => position.distanceTo(new THREE.Vector3(...item.position)) < 0.04)) return;
    // Muchos mods dejan la dirección de fábrica, de costado: un caño que sale por el medio de la cola tira para atrás.
    if (position.x < rear - 0.3 && Math.abs(position.z) < 0.45 && Math.abs(direction.z) > 0.8) direction.set(-1, 0, 0);
    const round = vector => vector.toArray().map(value => Math.round(value * 1000) / 1000);
    outlets.push({ position: round(position), direction: round(direction) });
  });
  return outlets.length ? outlets.slice(0, 4) : null;
}

// Cuánto baja (o sube) la carrocería sobre cada eje, con el auto quieto. En metros.
function gameHeight([suspension, car], nodes) {
  if (!suspension || !car) return null;
  const basic = car.BASIC || {};
  const number = value => Number.parseFloat(value) || 0;
  const [mass, wheelbase, share] = [number(basic.TOTALMASS), number(suspension.BASIC?.WHEELBASE), number(suspension.BASIC?.CG_LOCATION)];
  const offset = number(String(basic.GRAPHICS_OFFSET || '').split(',')[1]);
  const pitch = Math.sin(THREE.MathUtils.degToRad(number(basic.GRAPHICS_PITCH_ROTATION)));
  const axle = (name, weight, arm, corner) => {
    const data = suspension[name] || {};
    const rate = number(data.SPRING_RATE);
    const wheel = nodes.get(`WHEEL_${corner}`);
    if (!rate || !wheel) return null;
    const travel = (((mass * weight - number(data.HUB_MASS)) / 2) * 9.81) / rate - number(data.ROD_LENGTH);
    return -(number(data.BASEY) + travel - offset - wheel.y) + pitch * arm;
  };
  if (!mass || !wheelbase || !share) return null;
  const front = axle('FRONT', share, -wheelbase * (1 - share), 'LF');
  const rear = axle('REAR', 1 - share, wheelbase * share, 'LR');
  return [front, rear].every(value => value !== null && Math.abs(value) < 0.15) ? { front, rear } : null;
}

// Lee los archivos elegidos y propone qué es cada material.
// entries (ver archivos.js): el .kn5 (o un .fbx con sus texturas), con los .ini del data si se quiere la altura del juego, o la carpeta del mod.
// De todo eso se lee solo lo necesario; queda en model.files.
export async function readModel(entries) {
  const { needed: list, tables, folder } = pickNeeded(entries);
  const [main] = list;
  if (!main) fail('Elegí el archivo .kn5 del mod, o un .fbx junto con sus texturas');
  const buffer = await main.arrayBuffer();
  const model = /\.kn5$/i.test(main.name) ? readKn5(buffer) : await readFbx(buffer, list.filter(file => file !== main));

  model.files = list;

  const { data, texts } = await gameData(list, tables, folder);
  model.setup = readSetup(texts);
  model.height = /\.kn5$/i.test(main.name) ? gameHeight(data, model.nodes) : null;
  model.wheels = gameWheels(data[2]);

  model.meshes = model.meshes.filter(({ path }) => !path.some(name => SKIP.test(name)));
  model.rims = findRims(model.meshes);
  if (!model.meshes.length) fail('El modelo no tiene piezas para mostrar');
  Object.assign(model, placeCar(model));
  // Algunos mods traen una esfera o un plano enorme alrededor del auto, para sus efectos: no es parte de la carrocería.
  model.meshes = model.meshes.filter(({ geometry }) => {
    geometry.computeBoundingBox();
    const { x, y, z } = geometry.boundingBox.getSize(new THREE.Vector3());
    return Math.max(x, y, z) < 7.5;
  });
  model.exhaust = gameExhaust(data[3], model.matrix, model.spots.LR.x);
  model.drive = { FWD: 'delantera', RWD: 'trasera' }[data[4]?.TRACTION?.TYPE?.toUpperCase()] || null;
  // En un KN5 el auto siempre mira hacia z.
  model.backwards = /\.kn5$/i.test(main.name) && model.forward.z < 0;

  // Qué es cada material, según su nombre y dónde está.
  const materials = new Map();
  const [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3());
  model.meshes.forEach(mesh => {
    mesh.corner = cornerOf(mesh.path, ['WHEEL']);
    mesh.susp = mesh.corner ? null : cornerOf(mesh.path, ['SUSP', 'HUB']);
    mesh.kind = mechanicOf(mesh.path);
    if (mesh.kind === 'disco' || mesh.kind === 'caliper') {
      // Los discos giran con la rueda y los calipers no, estén en el grupo que estén. Si el nombre no dice de qué rueda son, es la que tienen al lado.
      const centre = mesh.geometry.boundingBox.getCenter(new THREE.Vector3());
      const near = CORNERS.find(corner => { const spot = model.spots[corner]; return Math.hypot(centre.x - spot.x, centre.y - spot.y) < 0.35 && Math.abs(centre.z - spot.z) < 0.4; });
      const corner = mesh.corner || mesh.susp || near || null;
      mesh.corner = mesh.kind === 'disco' ? corner : null;
      mesh.susp = mesh.kind === 'caliper' ? corner : null;
      if (!corner) mesh.kind = null;
    }
    mesh.inside = !mesh.corner && !mesh.susp && mesh.path.some(name => INTERIOR.test(name));
    const { index, attributes: { position } } = mesh.geometry;
    let area = 0;
    let reach = 0;
    for (let i = 0; i < index.count; i += 3) {
      a.fromBufferAttribute(position, index.getX(i)); b.fromBufferAttribute(position, index.getX(i + 1)); c.fromBufferAttribute(position, index.getX(i + 2));
      if (mesh.corner) reach = Math.max(reach, Math.hypot(a.x - model.spots[mesh.corner].x, a.y - model.spots[mesh.corner].y));
      area += b.sub(a).cross(c.sub(a)).length() / 2;
    }
    const { key } = mesh.material;
    if (!materials.has(key)) materials.set(key, { ...mesh.material, triangles: 0, wheel: 0, inside: 0, outside: 0, reach: 0, names: new Set(), rims: new Set() });
    const item = materials.get(key);
    item.triangles += index.count / 3;
    item.rims.add(mesh.rim);
    item[mesh.corner ? 'wheel' : mesh.inside || mesh.susp ? 'inside' : 'outside'] += area;
    item.reach = Math.max(item.reach, reach);
    mesh.path.slice(-2).forEach(name => item.names.add(name));
  });
  const all = [...materials.values()];
  all.forEach(item => {
    const own = `${item.name} ${item.texture || ''}`;
    const text = `${own} ${[...item.names].join(' ')}`;
    if (item.wheel > item.inside + item.outside) item.role = DISC.test(own) ? 'otros' : TYRE.test(own) ? 'gomas' : RIM.test(own) ? 'llantas' : DISC.test(text) ? 'otros' : TYRE.test(text) ? 'gomas' : RIM_PIECE.test(text) && !BOLT.test(text) ? 'llantas' : 'pendiente';
    else if ((GLASS.test(own) || (item.blend && [...item.names].every(name => GLASS.test(name)))) && !LAMP.test(own)) item.role = 'vidrios';
    else if (GLASS.test(own) || ACRYLIC.test(own) || (item.blend && ACRYLIC.test(text)) || (LAMP.test(own) && item.blend)) item.role = 'opticas';
    else if (item.outside > item.inside && BODY.test(own) && !NOT_BODY.test(item.name)) item.role = 'carroceria';
    else item.role = 'otros';
  });
  const pending = all.filter(item => item.role === 'pendiente').sort((x, y) => y.reach - x.reach || y.wheel - x.wheel);
  if (!all.some(item => item.role === 'gomas') && pending.length) pending.shift().role = 'gomas';
  const hasRims = all.some(item => item.role === 'llantas');
  pending.sort((x, y) => y.wheel - x.wheel).forEach((item, index) => { item.role = hasRims || index ? 'otros' : 'llantas'; });
  if (!all.some(item => item.role === 'carroceria')) {
    const named = item => [...item.names].some(name => BODY_PIECE.test(name));
    const largest = all.filter(item => item.role === 'otros').sort((x, y) => named(y) - named(x) || y.outside - x.outside)[0];
    if (largest?.outside) largest.role = 'carroceria';
  }
  model.materials = all.sort((x, y) => y.triangles - x.triangles);
  model.triangles = all.reduce((sum, item) => sum + item.triangles, 0);
  model.missingTextures = model.missing?.() || [];
  return model;
}

// --- Luz ---
// Direcciones repartidas alrededor del auto, cada una con la luz que llega desde ahí en el taller.
async function roomLight() {
  const hdr = await loadReflections(THREE.FloatType);
  const { data, width, height } = hdr.image;
  const channels = data.length / (width * height);
  const total = 144;
  const directions = Array.from({ length: total }, (_, index) => {
    const y = 1 - (2 * (index + 0.5)) / total;
    const angle = index * Math.PI * (3 - Math.sqrt(5));
    const ring = Math.sqrt(1 - y * y);
    return { way: new THREE.Vector3(Math.cos(angle) * ring, y, Math.sin(angle) * ring), light: [0, 0, 0], size: 0 };
  });
  const step = Math.max(1, Math.floor(width / 512));
  const way = new THREE.Vector3();
  for (let row = 0; row < height; row += step) {
    const tilt = (0.5 - (row + 0.5) / height) * Math.PI;
    const size = Math.cos(tilt) * (Math.PI / height) * ((2 * Math.PI) / width) * step * step;
    for (let column = 0; column < width; column += step) {
      const turn = ((column + 0.5) / width - 0.5) * 2 * Math.PI;
      way.set(Math.cos(turn) * Math.cos(tilt), Math.sin(tilt), Math.sin(turn) * Math.cos(tilt));
      let nearest = directions[0];
      let best = -2;
      for (const direction of directions) { const near = direction.way.dot(way); if (near > best) { best = near; nearest = direction; } }
      const at = (row * width + column) * channels;
      for (let k = 0; k < 3; k += 1) nearest.light[k] += data[at + k] * size;
      nearest.size += size;
    }
  }
  hdr.dispose();
  return directions;
}

// Calcula cuánta luz del taller le llega a cada vértice y la sombra que deja el auto en el piso.
async function bakeCar(renderer, directions, solids, targets, onProgress) {
  const scene = new THREE.Scene();
  const material = new THREE.ShaderMaterial({
    vertexShader: 'varying float vDepth; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vDepth = -p.z; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying float vDepth; void main() { gl_FragColor = vec4(vDepth, 0.0, 0.0, 1.0); }',
    side: THREE.DoubleSide,
  });
  const box = new THREE.Box3();
  solids.forEach(geometry => { geometry.computeBoundingBox(); box.union(geometry.boundingBox); scene.add(new THREE.Mesh(geometry, material)); });
  const centre = box.getCenter(new THREE.Vector3());
  const radius = box.getSize(new THREE.Vector3()).length() / 2 + 0.05;
  const SIZE = 1024;
  const target = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const pixels = new Float32Array(SIZE * SIZE * 4);
  const camera = new THREE.OrthographicCamera(-radius, radius, radius, -radius, 0, radius * 4);
  renderer.setClearColor(0x000000, 0);

  // Piso: una grilla debajo del auto y un poco alrededor.
  const [columns, rows, margin] = [160, 96, 0.7];
  const area = { x: box.min.x - margin, z: box.min.z - margin, width: box.max.x - box.min.x + margin * 2, depth: box.max.z - box.min.z + margin * 2 };
  const floor = { lit: new Float32Array(columns * rows), all: 0 };
  const lights = targets.map(geometry => new Float32Array(geometry.attributes.position.count * 3));

  // Primero las direcciones de arriba, así la sombra del piso ya está lista para las de abajo.
  directions.sort((x, y) => y.way.y - x.way.y);
  for (const [step, { way, light }] of directions.entries()) {
    camera.position.copy(centre).addScaledVector(way, radius * 2);
    camera.up.set(0, Math.abs(way.y) > 0.98 ? 0 : 1, Math.abs(way.y) > 0.98 ? 1 : 0);
    camera.lookAt(centre);
    camera.updateMatrixWorld(true);
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, pixels);
    const m = camera.matrixWorldInverse.elements;
    const half = SIZE / 2 / radius;
    // Sin nada adelante, la luz de esa dirección llega.
    const open = (x, y, z) => {
      const px = Math.floor((m[0] * x + m[4] * y + m[8] * z + m[12]) * half + SIZE / 2);
      const py = Math.floor((m[1] * x + m[5] * y + m[9] * z + m[13]) * half + SIZE / 2);
      if (px < 0 || py < 0 || px >= SIZE || py >= SIZE) return true;
      const depth = pixels[(py * SIZE + px) * 4];
      return depth === 0 || depth > -(m[2] * x + m[6] * y + m[10] * z + m[14]) - 0.012;
    };
    if (way.y > 0) {
      const strength = (light[0] + light[1] + light[2]) * way.y;
      floor.all += strength;
      for (let row = 0; row < rows; row += 1) for (let column = 0; column < columns; column += 1) {
        if (open(area.x + ((column + 0.5) / columns) * area.width, 0, area.z + ((row + 0.5) / rows) * area.depth)) floor.lit[row * columns + column] += strength;
      }
    }
    targets.forEach((geometry, index) => {
      const { position: { array: p }, normal: { array: n } } = geometry.attributes;
      const out = lights[index];
      for (let i = 0; i < p.length; i += 3) {
        const facing = n[i] * way.x + n[i + 1] * way.y + n[i + 2] * way.z;
        if (facing <= 0) continue;
        const [x, y, z] = [p[i] + n[i] * 0.012, p[i + 1] + n[i + 1] * 0.012, p[i + 2] + n[i + 2] * 0.012];
        if (!open(x, y, z)) continue;
        let share = facing / Math.PI;
        if (way.y < -0.05) { // desde abajo llega lo que rebota el piso, que debajo del auto está en sombra
          const column = Math.floor(((x - (way.x * y) / way.y - area.x) / area.width) * columns);
          const row = Math.floor(((z - (way.z * y) / way.y - area.z) / area.depth) * rows);
          if (column >= 0 && row >= 0 && column < columns && row < rows) share *= floor.lit[row * columns + column] / floor.all;
        }
        out[i] += light[0] * share; out[i + 1] += light[1] * share; out[i + 2] += light[2] * share;
      }
    });
    if (step % 12 === 0) { onProgress(step / directions.length); await new Promise(resolve => setTimeout(resolve)); }
  }
  renderer.setRenderTarget(null);
  target.dispose();
  material.dispose();

  const AMBIENT = 0.02; // lo que rebota entre las piezas
  lights.forEach((light, index) => {
    const colors = new Uint8Array(light.length);
    light.forEach((value, at) => { colors[at] = Math.min(255, Math.round(Math.sqrt((value + AMBIENT) / VERTEX_SCALE) * 255)); });
    targets[index].setAttribute('color', new THREE.BufferAttribute(colors, 3, true));
  });

  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width: columns, height: rows });
  const image = new ImageData(columns, rows);
  floor.lit.forEach((value, index) => {
    const [column, row] = [index % columns, Math.floor(index / columns)];
    const edge = Math.min(1, Math.min(column, row, columns - 1 - column, rows - 1 - row) / 14); // termina en nada, sin borde
    image.data[index * 4 + 3] = 255 * (1 - (value / floor.all) ** (1 / 2.2)) * edge;
  });
  canvas.getContext('2d').putImageData(image, 0, 0);
  return { canvas, area };
}

// Algunos mods traen piezas con cada cara repetida y dada vuelta. Queda solo la que coincide con sus normales:
// la otra no recibe luz y taparía a la buena.
function removeBackCopies(geometry) {
  const { index: { array }, attributes: { position, normal } } = geometry;
  const [a, b, c, n] = [0, 1, 2, 3].map(() => new THREE.Vector3());
  const corner = at => `${Math.round(position.getX(at) * 1e4)},${Math.round(position.getY(at) * 1e4)},${Math.round(position.getZ(at) * 1e4)}`;
  const faces = new Map();
  for (let i = 0; i < array.length; i += 3) {
    const key = [corner(array[i]), corner(array[i + 1]), corner(array[i + 2])].sort().join('|');
    if (!faces.has(key)) faces.set(key, []);
    faces.get(key).push(i);
  }
  if (faces.size * 3 === array.length) return;
  const agrees = i => {
    a.fromBufferAttribute(position, array[i]); b.fromBufferAttribute(position, array[i + 1]); c.fromBufferAttribute(position, array[i + 2]);
    n.fromBufferAttribute(normal, array[i]);
    return b.sub(a).cross(c.sub(a)).dot(n) > 0;
  };
  const kept = [];
  faces.forEach(copies => {
    const good = copies.length > 1 ? copies.filter(agrees) : copies;
    (good.length ? good : copies.slice(0, 1)).forEach(i => kept.push(array[i], array[i + 1], array[i + 2]));
  });
  geometry.setIndex(kept);
}

async function simplify(geometry, ratio) {
  const { index, attributes: { position } } = geometry;
  if (ratio >= 1 || index.count < 1500) return geometry;
  await MeshoptSimplifier.ready;
  const [kept] = MeshoptSimplifier.simplify(index.array, position.array, 3, Math.floor((index.count * ratio) / 3) * 3, 0.004);
  if (!kept.length) return geometry;
  const slots = new Map();
  const indices = kept.map(value => { if (!slots.has(value)) slots.set(value, slots.size); return slots.get(value); });
  const result = new THREE.BufferGeometry();
  Object.entries(geometry.attributes).forEach(([name, { array, itemSize }]) => {
    const values = new Float32Array(slots.size * itemSize);
    slots.forEach((to, from) => { for (let k = 0; k < itemSize; k += 1) values[to * itemSize + k] = array[from * itemSize + k]; });
    result.setAttribute(name, new THREE.BufferAttribute(values, itemSize));
  });
  result.setIndex(new THREE.BufferAttribute(indices, 1));
  return result;
}

// Bisagra de una pieza que se levanta: el borde que queda contra el habitáculo. facing: 1 si es la de adelante, -1 si es la de atrás.
function hingeOf(geometries, facing) {
  const box = new THREE.Box3();
  geometries.forEach(geometry => { geometry.computeBoundingBox(); box.union(geometry.boundingBox); });
  const x = facing > 0 ? box.min.x : box.max.x;
  let y = -Infinity;
  geometries.forEach(({ attributes: { position } }) => { for (let i = 0; i < position.count; i += 1) if (Math.abs(position.getX(i) - x) < 0.05) y = Math.max(y, position.getY(i)); });
  return new THREE.Vector3(x, y, 0);
}

// Arma el .glb del taller. roles: { clave del material: papel }. options: qué se abre, dónde está el motor y la tracción (ver suggestOptions).
// El modelo se guarda abierto, porque así se calcula la luz: el taller lo cierra. onStep(texto) cuenta el avance.
export async function buildModel(model, roles, options, onStep) {
  const used = role => Object.values(roles).includes(role);
  if (!used('carroceria')) fail('Marcá qué material es la carrocería');
  if (!used('gomas')) fail('Marcá qué material son las gomas');
  onStep('Uniendo las piezas…');
  const groups = new Map(); // grupo → material → geometrías
  model.meshes.forEach(mesh => {
    const role = roles[mesh.material.key];
    const place = placeOf(mesh, { ...options, rim: mesh.rim }); // entran todos los juegos de llantas: cuál se ve se cambia desde Administración
    if (role === 'ocultar' || place === 'afuera') return;
    const group = place ? (place === 'adelante' ? 'CAPOT' : 'BAUL') : mesh.corner ? `WHEEL_${mesh.corner}` : mesh.susp ? `SUSP_${mesh.susp}` : mesh.inside ? 'INTERIOR' : 'EXTERIOR';
    if (!groups.has(group)) groups.set(group, new Map());
    const byMaterial = groups.get(group);
    // Una pieza de la mecánica va aparte aunque comparta el material con otras.
    const id = `${mesh.material.key}#${mesh.kind || ''}`;
    const slot = `${id}#${mesh.rim || ''}`;
    if (!byMaterial.has(slot)) byMaterial.set(slot, { id, key: mesh.material.key, kind: mesh.kind, rim: mesh.rim, list: [] });
    byMaterial.get(slot).list.push(mesh.geometry);
  });
  if (!groups.has('EXTERIOR')) fail('No se encontró la carrocería del auto');

  const parts = [];
  const ratio = MAX_TRIANGLES / model.meshes.filter(mesh => placeOf(mesh, options) !== 'afuera').reduce((sum, { geometry }) => sum + geometry.index.count / 3, 0);
  for (const [group, byMaterial] of groups) for (const { id, key, kind, rim, list } of byMaterial.values()) {
    parts.push({ group, id, key, kind, rim, geometry: await simplify(mergeGeometries(list), ratio) });
  }

  // Abre las piezas. origins: el punto desde el que se mueve cada una.
  const origins = { ...Object.fromEntries(CORNERS.flatMap(corner => [`WHEEL_${corner}`, `SUSP_${corner}`].map(name => [name, model.spots[corner]]))) };
  const geometriesOf = group => parts.filter(part => part.group === group).map(part => part.geometry);
  const [front, rear] = [geometriesOf('CAPOT'), geometriesOf('BAUL')];
  const lift = (geometries, name, facing) => {
    if (!geometries.length) return;
    const hinge = origins[name] = hingeOf(geometries, facing);
    const turn = new THREE.Matrix4().makeTranslation(hinge).multiply(new THREE.Matrix4().makeRotationZ(facing * HOOD_ANGLE)).multiply(new THREE.Matrix4().makeTranslation(-hinge.x, -hinge.y, 0));
    geometries.forEach(geometry => geometry.applyMatrix4(turn));
  };
  lift(rear, 'BAUL', -1);
  let aside = null; // cuánto se corre la trompa para quedar en el piso, al costado
  if (options.front === 'trompa' && front.length) {
    const box = new THREE.Box3();
    front.forEach(geometry => { geometry.computeBoundingBox(); box.union(geometry.boundingBox); });
    const side = (model.exhaust?.[0].position[2] ?? 1) < -0.3 ? 1 : -1; // del lado contrario al escape
    aside = new THREE.Vector3(0.25, -box.min.y, side * ((box.max.z - box.min.z) / 2 + 1.25));
    origins.CAPOT = box.getCenter(new THREE.Vector3()).add(aside);
  } else lift(front, 'CAPOT', 1);
  const move = way => front.forEach(geometry => geometry.translate(aside.x * way, aside.y * way, aside.z * way));

  const reader = createTextureReader();
  try {
    onStep('Preparando las texturas…');
    const textures = new Map();
    const materials = new Map();
    for (const { id: part, key, kind } of new Map(parts.map(item => [item.id, item])).values()) {
      const source = model.materials.find(item => item.key === key);
      const role = ['disco', 'caliper'].includes(kind) ? 'otros' : roles[key]; // aunque usen el material de la llanta
      const inWheel = source.wheel > source.inside + source.outside;
      const own = `${source.name} ${source.texture || ''} ${[...source.names].join(' ')}`;
      const { size: id } = materials;
      const material = role === 'carroceria' ? new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.05 }) : new THREE.MeshStandardMaterial();
      material.side = THREE.DoubleSide;
      material.metalness = 0;
      material.roughness = 0.6;
      // Los nombres son los que después busca el taller (ver car.js).
      if (role === 'carroceria') Object.assign(material, { name: 'body', roughness: 0.35 });
      else if (role === 'vidrios' || role === 'opticas') {
        Object.assign(material, { name: role === 'vidrios' ? 'vidrios_ext' : 'acrilico', transparent: true, opacity: 0.18, roughness: 0.05 });
        material.color.setScalar(0.02);
      } else if (role === 'llantas') Object.assign(material, { name: 'llanta', roughness: 0.4 });
      else {
        material.name = role === 'gomas' ? 'goma' : ['disco', 'caliper'].includes(kind) ? kind : kind ? `${kind}_${id}` : inWheel ? (DISC.test(own) ? 'disco' : `rim_pieza_${id}`) : /cal+iper|pinza/i.test(own) ? 'caliper' : `pieza_${id}`;
        if (role === 'gomas') material.roughness = 0.9;
        const { texture } = source;
        if (texture && !textures.has(texture)) {
          let canvas = null;
          try {
            const buffer = await model.texture(texture);
            if (buffer) canvas = await reader.read(buffer, role === 'gomas' ? 1024 : 512);
          } catch (error) { console.warn('Textura sin leer:', texture, error); }
          let map = null;
          if (canvas) {
            map = new THREE.CanvasTexture(canvas);
            map.flipY = false;
            map.colorSpace = THREE.SRGBColorSpace;
            map.wrapS = map.wrapT = THREE.RepeatWrapping;
            map.userData.mimeType = 'image/webp';
          }
          textures.set(texture, map);
        }
        material.map = textures.get(texture) || null;
        if (!material.map) { if (role === 'gomas') material.color.setScalar(0.02); else if (source.color) material.color.copy(source.color); else material.color.setScalar(0.12); }
        if (material.map && source.cutout) material.alphaTest = 0.5;
        else if (material.map && source.blend) material.transparent = true;
      }
      materials.set(part, material);
    }

    const clear = part => !['disco', 'caliper'].includes(part.kind) && ['vidrios', 'opticas'].includes(roles[part.key]);
    const lit = parts.filter(part => !clear(part));
    const solids = lit.filter(part => !part.rim || part.rim === options.rim);
    const otherRims = [...new Set(lit.map(part => part.rim))].filter(rim => rim && rim !== options.rim);
    const main = 1 / (1 + otherRims.length * 0.3); // qué parte del cálculo se lleva el auto; el resto, las otras llantas
    const covers = list => list.filter(part => !materials.get(part.id).transparent); // lo transparente recibe luz pero no hace sombra
    const directions = await roomLight();
    const bake = (list, targets, from, share) => bakeCar(reader.renderer, directions, covers(list).map(part => part.geometry), targets.map(part => part.geometry), progress => onStep(`Calculando la luz… ${Math.round((from + progress * share) * main * 100)}%`));
    const shadows = {};
    if (aside) {
      // Con la trompa puesta, el piso tiene una sola sombra; afuera, la del auto sin trompa y la de la trompa.
      const [nose, rest] = [solids.filter(part => part.group === 'CAPOT'), solids.filter(part => part.group !== 'CAPOT')];
      shadows.SOMBRA = await bake(solids, [], 0, 0.15);
      move(1);
      shadows.SOMBRA_ABIERTA = await bake(rest, rest, 0.15, 0.7);
      shadows.SOMBRA_TROMPA = await bake(nose, nose, 0.85, 0.15);
    } else shadows.SOMBRA = await bake(solids, solids, 0, 1);
    // Cada juego de llantas recibe la luz solo, sin los otros en el mismo lugar.
    const around = solids.filter(part => !part.rim && !(aside && part.group === 'CAPOT'));
    for (const [index, rim] of otherRims.entries()) {
      const set = lit.filter(part => part.rim === rim);
      await bake([...around, ...set], set, 1 + index * 0.3, 0.3);
    }

    onStep('Guardando el modelo…');
    const root = new THREE.Group();
    root.name = 'AUTO';
    if (model.height) root.userData.altura = model.height;
    if (model.wheels) root.userData.ruedas = model.wheels;
    if (model.exhaust) root.userData.escape = model.exhaust;
    if (model.setup) root.userData.setup = model.setup;
    Object.assign(root.userData, { motor: options.engine, traccion: options.drive });
    if (aside) root.userData.trompa = aside.toArray();
    if (model.rims.length) Object.assign(root.userData, { llantas: model.rims, llanta: options.rim });
    parts.forEach(({ group, id, rim, geometry }) => {
      let holder = root.getObjectByName(group);
      if (!holder) {
        holder = new THREE.Group();
        holder.name = group;
        if (origins[group]) holder.position.copy(origins[group]);
        root.add(holder);
      }
      geometry.translate(-holder.position.x, -holder.position.y, -holder.position.z);
      const { normal } = geometry.attributes;
      const small = new Int8Array(normal.array.length);
      for (let i = 0; i < small.length; i += 3) {
        const length = Math.hypot(normal.array[i], normal.array[i + 1], normal.array[i + 2]) || 1;
        for (let k = 0; k < 3; k += 1) small[i + k] = Math.round((normal.array[i + k] / length) * 127);
      }
      geometry.setAttribute('normal', new THREE.BufferAttribute(small, 3, true));
      const mesh = new THREE.Mesh(geometry, materials.get(id));
      if (rim) mesh.userData.llanta = rim;
      holder.add(mesh);
    });
    Object.entries(shadows).forEach(([name, { canvas, area }]) => {
      const texture = new THREE.CanvasTexture(canvas);
      texture.flipY = false;
      texture.colorSpace = THREE.SRGBColorSpace;
      const plane = new THREE.BufferGeometry();
      plane.setAttribute('position', new THREE.Float32BufferAttribute([area.x, 0, area.z, area.x, 0, area.z + area.depth, area.x + area.width, 0, area.z + area.depth, area.x + area.width, 0, area.z], 3));
      plane.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 1, 1, 0], 2));
      plane.setIndex([0, 1, 2, 0, 2, 3]);
      const floor = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ name: 'sombra', map: texture, transparent: true }));
      floor.name = name;
      root.add(floor);
    });
    const glb = await new GLTFExporter().parseAsync(root, { binary: true });
    parts.forEach(({ geometry }) => geometry.dispose());
    return new File([glb], 'modelo.glb', { type: 'model/gltf-binary' });
  } finally {
    reader.dispose();
  }
}
