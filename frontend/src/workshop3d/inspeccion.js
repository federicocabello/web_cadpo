// Revisa un modelo recién leído y dice si está listo para el taller o qué le falta.
// También reconoce, por los nombres, las piezas que se abren: capot o trompa adelante, baúl o tapa del motor atrás.
import * as THREE from 'three';
import { missingControls } from './juego';
import { noseVariant, own, pieceName, placeOf } from './piezas';

export const CORNER_NAMES = { LF: 'delantera izquierda', RF: 'delantera derecha', LR: 'trasera izquierda', RR: 'trasera derecha' };
const NOSE = /trompa|(^|[^a-z])(nose|front_?clip)([^a-z]|$)/i;
const HOOD = /capot|(^|[^a-z])cap[oó]([^a-z]|$)|hood|bonnet|cofre/i;
const LID = /ba[uú]l|trunk|decklid|maletero|cajuela|tailgate|port[oó]n|(^|[^a-z])(boot|tapa)([^a-z]|$)/i;
const ENGINE = /motor|engine/i;
// Una chapa que se abre no se llama como estas piezas, aunque diga "tapa".
const NOT_LID = /tanque|nafta|combustible|fuel|tornillo.*rueda|central|valvula|v[aá]lvula|bater/i;


// Un mod puede traer varios juegos de llantas para elegir: LLANTAS_TN_LF, LLANTAS_APOLO_DESP_llanta_LF… Devuelve cuál es: TN, APOLO DESP.
const RIM_PART = /(^|_)(llanta|aro|rayos|disco|pico|tapa|tuerca|tornillo|metal|esparrago|centro|valvula|blur).*$/i;
const rimSet = path => own(path).map(name => name.match(/^LLANTAS?_(.+)$/i)?.[1]
  .replace(/(\.\d+|_SUB\d+)+$/i, '').replace(/_?(LF|RF|LR|RR)$/i, '').replace(RIM_PART, '').replaceAll('_', ' ').toUpperCase()).find(Boolean) || null;

// Anota en cada malla de qué juego de llantas es y devuelve los que hay. Con uno solo no hay nada para elegir.
export function findRims(meshes) {
  const sets = [...new Set(meshes.map(mesh => rimSet(mesh.path)).filter(Boolean))].sort();
  meshes.forEach(mesh => { mesh.rim = sets.length > 1 ? rimSet(mesh.path) : null; });
  return sets.length > 1 ? sets : [];
}

const centreOf = meshes => {
  const box = new THREE.Box3();
  meshes.forEach(({ geometry }) => { if (!geometry.boundingBox) geometry.computeBoundingBox(); box.union(geometry.boundingBox); });
  return box;
};

// Lo que se deduce del modelo, para dejarlo ya elegido. El usuario lo puede cambiar.
export function suggestOptions(model) {
  const loose = model.meshes.filter(mesh => !mesh.corner && !mesh.susp);
  const axles = { front: (model.spots.LF.x + model.spots.RF.x) / 2, rear: (model.spots.LR.x + model.spots.RR.x) / 2 };
  const middle = (axles.front + axles.rear) / 2;
  const pieces = {};
  let nose = false;
  loose.forEach(mesh => {
    const names = own(mesh.path);
    const x = centreOf([mesh]).getCenter(new THREE.Vector3()).x;
    const named = pattern => names.some(name => pattern.test(name));
    let place = '';
    if (named(NOSE) && x > middle) { place = 'adelante'; nose = true; }
    else if (named(HOOD)) place = x > middle ? 'adelante' : 'atras';
    else if (named(LID) && !named(NOT_LID) && !mesh.inside && x < axles.rear + 0.35) place = 'atras';
    pieces[pieceName(mesh.path)] ||= place;
  });
  const variants = [...new Set(loose.map(mesh => noseVariant(mesh.path)).filter(Boolean))].sort();
  const named = loose.filter(mesh => mesh.kind === 'motor');
  const engine = named.length ? named : loose.filter(({ path, material }) => !own(path).some(name => HOOD.test(name)) && (own(path).some(name => ENGINE.test(name)) || ENGINE.test(material.name)));
  const engineX = engine.length ? centreOf(engine).getCenter(new THREE.Vector3()).x : null;
  return {
    pieces,
    front: nose ? 'trompa' : 'capot',
    rear: Object.values(pieces).includes('atras') || (engineX !== null && engineX < middle) ? 'levanta' : 'nada',
    variant: variants[0] || null,
    variants,
    rim: model.rims.includes('TN') ? 'TN' : model.rims[0] || null,
    engine: engineX !== null && engineX < middle ? 'atras' : 'adelante',
    engineFound: Boolean(engine.length),
    drive: model.drive || (engineX !== null && engineX < middle ? 'trasera' : 'delantera'),
  };
}

// Qué parte de la pieza tiene otra chapa justo encima o debajo: señal de que se copió en lugar de separarse.
const CELL = 0.03;
function repeatedShare(piece, body) {
  const box = centreOf(piece);
  const columns = Math.ceil((box.max.x - box.min.x) / CELL) + 1;
  const rows = Math.ceil((box.max.z - box.min.z) / CELL) + 1;
  const [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3());
  const drawn = meshes => {
    const heights = Array.from({ length: columns * rows }, () => null);
    meshes.forEach(({ geometry }) => {
      if (!centreOf([{ geometry }]).intersectsBox(box)) return;
      const { index, attributes: { position } } = geometry;
      for (let i = 0; i < index.count; i += 3) {
        a.fromBufferAttribute(position, index.getX(i)); b.fromBufferAttribute(position, index.getX(i + 1)); c.fromBufferAttribute(position, index.getX(i + 2));
        const area = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
        if (Math.abs(area) < 1e-8) continue;
        const range = (axis, from, limit) => [Math.max(0, Math.ceil((Math.min(a[axis], b[axis], c[axis]) - from) / CELL)), Math.min(limit - 1, Math.floor((Math.max(a[axis], b[axis], c[axis]) - from) / CELL))];
        const [firstColumn, lastColumn] = range('x', box.min.x, columns);
        const [firstRow, lastRow] = range('z', box.min.z, rows);
        for (let column = firstColumn; column <= lastColumn; column += 1) for (let row = firstRow; row <= lastRow; row += 1) {
          const [x, z] = [box.min.x + column * CELL, box.min.z + row * CELL];
          const v = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / area;
          const w = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / area;
          if (v < 0 || w < 0 || v + w > 1) continue;
          const y = a.y + v * (b.y - a.y) + w * (c.y - a.y);
          (heights[row * columns + column] ||= []).push(y);
        }
      }
    });
    return heights;
  };
  const [top, others] = [drawn(piece), drawn(body)];
  let [all, repeated] = [0, 0];
  top.forEach((levels, index) => {
    if (!levels) return;
    all += 1;
    const height = Math.max(...levels);
    if (others[index]?.some(y => Math.abs(y - height) < 0.004)) repeated += 1;
  });
  return all ? repeated / all : 0;
}

const metres = value => `${value.toFixed(2).replace('.', ',')} m`;
const cm = value => `${(value * 100).toFixed(1).replace('.', ',')} cm`;

// Lista de revisiones: { state: 'ok' | 'aviso' | 'falta', title, text }. Con algo en 'falta' no se puede preparar.
export function inspectModel(model, roles, options) {
  const checks = [];
  const add = (state, title, text) => checks.push({ state, title, text });
  const has = role => model.materials.some(item => roles[item.key] === role);
  const corners = Object.keys(CORNER_NAMES);

  // Ruedas
  const wheels = corner => model.meshes.filter(mesh => mesh.corner === corner);
  const bare = corners.filter(corner => !wheels(corner).some(mesh => roles[mesh.material.key] === 'gomas'));
  const crooked = corners.filter(corner => model.pivots[corner] > 0.03);
  if (model.backwards) add('falta', 'Ruedas', 'El auto quedó mirando para atrás: las ruedas delanteras (LF y RF) y las traseras (LR y RR) están cambiadas, o el modelo se exportó girado.');
  else if (!has('gomas')) add('falta', 'Ruedas', 'No reconocí cuál es el material de las gomas. Marcalo en «Qué es cada material».');
  else if (bare.length) add('falta', 'Ruedas', `Sin goma: ${bare.map(corner => `WHEEL_${corner} (${CORNER_NAMES[corner]})`).join(', ')}. La goma tiene que estar adentro de su WHEEL.`);
  else if (crooked.length) add('aviso', 'Ruedas', `El centro de ${crooked.map(corner => `WHEEL_${corner}`).join(', ')} no está en el medio de la rueda. En el taller se corrige solo, pero en el juego va a girar descentrada.`);
  else add('ok', 'Ruedas', `Las cuatro están en su lugar y bien nombradas. Distancia entre ejes: ${metres(model.wheelbase)}.`);
  if (has('gomas') && !has('llantas')) add('aviso', 'Llantas', 'No reconocí el material de las llantas. Marcalo para que salgan negras o con su textura.');

  if (model.rims.length) {
    const without = corners.filter(corner => !wheels(corner).some(mesh => mesh.rim === options.rim));
    if (without.length) add('aviso', 'Juegos de llantas', `Las ${options.rim} no están en ${without.map(corner => `WHEEL_${corner}`).join(', ')}: esas ruedas se van a ver sin llanta.`);
    else add('ok', 'Juegos de llantas', `Trae ${model.rims.length}: ${model.rims.join(', ')}. Se ven las ${options.rim}; después las podés cambiar sin volver a subir el auto.`);
  }

  // Carrocería y vidrios
  if (has('carroceria')) add('ok', 'Carrocería', 'Reconocida: recibe el color o la textura del auto.');
  else add('falta', 'Carrocería', 'No reconocí el material de la carrocería. Marcalo en «Qué es cada material».');
  if (!has('vidrios')) add('aviso', 'Vidrios', 'No reconocí los vidrios. Si el auto tiene, marcá su material para que se vean transparentes.');

  // Lo que se abre
  const placed = where => model.meshes.filter(mesh => placeOf(mesh, options) === where);
  const fixed = model.meshes.filter(mesh => !mesh.corner && !mesh.susp && placeOf(mesh, options) === null);
  const middle = (model.spots.LF.x + model.spots.LR.x) / 2;
  const review = (where, title, name, rename) => {
    const pieces = placed(where);
    if (!pieces.length) { add('falta', title, `No encontré ${name} como pieza separada. Separala del resto de la carrocería y ponele un nombre que diga ${rename}, o tocala en el auto cuando te lo pregunta. Si en este auto no se abre, decímelo ahí mismo.`); return; }
    const box = centreOf(pieces);
    const size = box.getSize(new THREE.Vector3());
    const x = box.getCenter(new THREE.Vector3()).x;
    if (where === 'adelante' ? x < middle : x > middle) add('aviso', title, `Las piezas marcadas están ${where === 'adelante' ? 'atrás' : 'adelante'}: revisá «Piezas que se abren».`);
    else if (Math.max(size.x, size.z) < 0.4) add('aviso', title, `La pieza mide solo ${metres(size.x)} por ${metres(size.z)}: fijate que no falte la chapa.`);
    else if (size.x > 2.1) add('aviso', title, `La pieza mide ${metres(size.x)} de largo: fijate que no se haya llevado otra parte del auto.`);
    else if (repeatedShare(pieces, fixed) > 0.5) add('aviso', title, 'Es una pieza separada, pero en la carrocería quedó otra chapa igual en el mismo lugar: al abrir se va a ver tapado. Borrá esa copia.');
    else add('ok', title, 'Es una pieza separada y se puede abrir.');
  };
  if (options.front === 'capot') review('adelante', 'Capot', 'el capot', 'CAPOT');
  if (options.front === 'trompa') review('adelante', 'Trompa', 'la trompa', 'TROMPA');
  if (options.rear === 'levanta') review('atras', options.engine === 'atras' ? 'Tapa del motor' : 'Baúl', options.engine === 'atras' ? 'la tapa del motor' : 'el baúl', 'BAUL o TAPA');
  const count = kind => { const total = new Set(model.meshes.filter(mesh => mesh.kind === kind).map(mesh => pieceName(mesh.path))).size; return total ? ` ${total === 1 ? 'Una pieza' : `${total} piezas`} con esa palabra clave.` : ''; };
  if (options.engineFound) add('ok', 'Motor', `Está en el modelo.${count('motor')} Se muestra ${options.engine === 'atras' ? 'atrás' : 'adelante'}.`);
  else add('aviso', 'Motor', 'No encontré una pieza o un material que diga MOTOR. Si el modelo no lo trae, al abrir se va a ver el hueco vacío.');

  // Frenos, suspensión e interior
  const disc = mesh => mesh.kind === 'disco' || /disc|rotor|campana/i.test(`${mesh.material.name} ${mesh.path.at(-1)}`);
  const noDisc = corners.filter(corner => !model.meshes.some(mesh => mesh.corner === corner && disc(mesh)));
  if (noDisc.length) add('aviso', 'Discos de freno', `No encontré el disco de la rueda ${noDisc.map(corner => CORNER_NAMES[corner]).join(', ')}: al frenar no se va a poner rojo. El nombre tiene que empezar con DISCO.`);
  else add('ok', 'Discos de freno', `Están los cuatro y se ponen rojos al frenar.${count('disco')}`);
  const noCalliper = corners.filter(corner => !model.meshes.some(mesh => mesh.susp === corner));
  if (noCalliper.length) add('aviso', 'Pinzas de freno', `No están en la rueda ${noCalliper.map(corner => CORNER_NAMES[corner]).join(', ')}: se va a ver sin pinza. El nombre tiene que empezar con CALIPER, o ir adentro de SUSP_${noCalliper[0]}.`);
  else add('ok', 'Pinzas de freno', `Están las cuatro.${count('caliper')}`);
  if (!model.meshes.some(mesh => mesh.inside)) add('aviso', 'Interior', 'No encontré el interior (COCKPIT_HR): se va a ver vacío por dentro.');

  // Datos del juego
  if (model.height) add('ok', 'Altura', 'Tomada del data, como en el juego.');
  else add('aviso', 'Altura', 'Queda a la altura que trae el modelo. Para usar la del juego, elegí la carpeta entera del mod, con su data.');
  if (model.wheels) {
    const measured = { front: model.spots.LF.y, rear: model.spots.LR.y };
    const off = ['front', 'rear'].some(axle => Math.abs(measured[axle] - model.wheels[axle]) > 0.03);
    if (off) add('aviso', 'Radio de las ruedas', `En el data son ${cm(model.wheels.front)} adelante y ${cm(model.wheels.rear)} atrás, pero en el modelo miden ${cm(measured.front)} y ${cm(measured.rear)}.`);
    else add('ok', 'Radio de las ruedas', 'Coincide con el data.');
  } else add('aviso', 'Radio de las ruedas', 'Sin tyres.ini: se mide en el modelo.');
  if (model.exhaust) {
    const near = centreOf(model.meshes).expandByScalar(0.15);
    if (model.exhaust.every(({ position }) => near.containsPoint(new THREE.Vector3(...position)))) add('ok', 'Escape', `El humo sale de las coordenadas de flames.ini, y la cámara del motor lo muestra.${count('escape')}`);
    else add('aviso', 'Escape', 'Las coordenadas de flames.ini quedan lejos del auto: revisá la POSITION de la llama.');
  } else add('aviso', 'Escape', 'Sin flames.ini: el humo sale por atrás, a la derecha.');
  if (model.setup) {
    const missing = missingControls(model.setup);
    add('ok', 'Setup del juego', `Tomado del data: lo que el campeonato deje modificar va a mostrar los valores reales del auto.${missing.length ? ` El mod no deja tocar: ${missing.join(', ')}.` : ''}`);
  } else add('aviso', 'Setup del juego', 'No encontré setup.ini: el taller va a mostrar valores de ejemplo. Elegí la carpeta entera del mod, con su data.');
  if (model.missingTextures.length) add('aviso', 'Texturas', `Faltan ${model.missingTextures.length} (${model.missingTextures.slice(0, 4).join(', ')}${model.missingTextures.length > 4 ? '…' : ''}). Elegilas junto con el FBX.`);
  return checks;
}
