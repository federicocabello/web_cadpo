// Dibujo del circuito: asfalto, pianos, líneas, largada, boxes, tribuna, defensas y árboles.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Todo lo pintado en el piso está casi a la misma altura: así de lejos no se pisa una capa con otra.
const layer = number => ({ polygonOffset: true, polygonOffsetFactor: -number, polygonOffsetUnits: -number * 8 });
const standard = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });

// Cinta que sigue la pista entre dos distancias al eje (número o función del punto).
function ribbon(track, inner, outer, y, colorAt, shown = () => true) {
  const [positions, colors, indexes] = [[], [], []];
  const { samples, count } = track;
  const at = (offset, index) => (typeof offset === 'function' ? offset(samples[index]) : offset);
  for (let step = 0; step <= count; step += 1) {
    const index = step % count;
    const { x, z, dx, dz } = samples[index];
    [at(inner, index), at(outer, index)].sort((a, b) => a - b).forEach(offset => positions.push(x - dz * offset, y, z + dx * offset));
    const color = colorAt(index);
    colors.push(...color, ...color);
    const first = step * 2;
    if (step < count && (shown(samples[index]) || shown(samples[(index + 1) % count]))) indexes.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(positions.map((_, index) => (index % 3 === 1 ? 1 : 0)), 3));
  geometry.setIndex(indexes);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, ...layer(Math.round(y * 200)) }));
  mesh.receiveShadow = true;
  return mesh;
}

function grain(base, spread, size = 256) {
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const paint = canvas.getContext('2d');
  const image = paint.createImageData(size, size);
  for (let index = 0; index < size * size; index += 1) {
    const shade = (Math.random() - 0.5) * spread;
    base.forEach((value, channel) => { image.data[index * 4 + channel] = value + shade; });
    image.data[index * 4 + 3] = 255;
  }
  paint.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function picture(width, height, draw) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  draw(canvas.getContext('2d'));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
const label = (text, back, front, width = 256, height = 96) => picture(width, height, paint => {
  paint.fillStyle = back;
  paint.fillRect(0, 0, width, height);
  paint.fillStyle = front;
  paint.font = `bold ${height * 0.62}px sans-serif`;
  paint.textAlign = 'center';
  paint.textBaseline = 'middle';
  paint.fillText(text, width / 2, height * 0.54);
});

// Pared, defensa o alambrado a lo largo de una línea de puntos.
function wall(line, height, material, { base = 0, thick = 0, unit = 1 } = {}) {
  const [positions, uvs, indexes] = [[], [], []];
  let length = 0;
  line.forEach(([x, z], index) => {
    const [before, after] = [line[Math.max(0, index - 1)], line[Math.min(line.length - 1, index + 1)]];
    const [dx, dz] = [after[0] - before[0], after[1] - before[1]];
    const size = Math.hypot(dx, dz) || 1;
    if (index) length += Math.hypot(x - line[index - 1][0], z - line[index - 1][1]);
    const side = thick / 2;
    [[-side, base], [-side, base + height], [side, base + height], [side, base]].forEach(([offset, y], corner) => { positions.push(x - (dz / size) * offset, y, z + (dx / size) * offset); uvs.push(length / unit, corner === 1 || corner === 2 ? 1 : 0); });
    if (index) (thick ? [0, 1, 2] : [0]).forEach(edge => { const [a, b, c, d] = [index * 4 - 4 + edge, index * 4 - 3 + edge, index * 4 + edge, index * 4 + 1 + edge]; indexes.push(a, b, c, b, d, c); });
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indexes);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, material);
}

function trees(list, colors = [0.24, 0.31]) {
  const group = new THREE.Group();
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.24, 1, 5), standard('#4d3a29', { roughness: 1 }), list.length);
  const crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), standard('#ffffff', { roughness: 1, flatShading: true }), list.length);
  const [matrix, still, turn, up, tint] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Vector3(0, 1, 0), new THREE.Color()];
  list.forEach(([x, z, high], index) => {
    const noise = Math.abs(Math.sin(x * 12.9 + z * 78.2) * 43758.5) % 1;
    const wide = high * (0.24 + noise * 0.1);
    trunk.setMatrixAt(index, matrix.compose(new THREE.Vector3(x, high * 0.2, z), still, new THREE.Vector3(high / 7, high * 0.4, high / 7)));
    crown.setMatrixAt(index, matrix.compose(new THREE.Vector3(x, high * 0.64, z), turn.setFromAxisAngle(up, noise * 6), new THREE.Vector3(wide, high * 0.36, wide)));
    crown.setColorAt(index, tint.setHSL(colors[0] + noise * (colors[1] - colors[0]), 0.38, 0.15 + noise * 0.1));
  });
  group.add(trunk, crown);
  return group;
}

// Edificio [x, z, largo, ancho, giro, alto] con el frente mirando a la pista. Adentro: x a lo largo, z hacia la pista.
function place([x, z, long, wide, turn], track) {
  const near = track.samples[track.nearest(x, z, null)];
  const group = new THREE.Group();
  const faces = (near.x - x) * -Math.sin(turn) + (near.z - z) * Math.cos(turn) > 0;
  group.position.set(x, 0, z);
  group.rotation.y = -turn + (faces ? 0 : Math.PI);
  const box = (w, h, d, px, py, pz, material) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material); mesh.position.set(px, py, pz); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); return mesh; };
  return { group, box, long, wide };
}
function repeat(texture, x, y = 1) { texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(x, y); return texture; }

function pits(building, track) {
  const { group, box, long, wide } = place(building, track);
  const [white, blue, dark] = [standard('#d9dadd'), standard('#1c3158'), standard('#15161a')];
  const boxes = Math.round(long / 6.5);
  box(long, 3.6, wide - 3, 0, 1.8, -1.5, dark);
  for (let index = 0; index <= boxes; index += 1) box(0.5, 3.6, 1.2, (index / boxes - 0.5) * (long - 0.5), 1.8, wide / 2 - 2.4, blue);
  box(long, 0.7, wide, 0, 3.95, 0, blue);
  // Pisos vidriados de arriba.
  const glass = picture(256, 256, paint => {
    paint.fillStyle = '#20242e';
    paint.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 3; row += 1) for (let column = 0; column < 4; column += 1) { const tone = 58 + ((row * 7 + column * 13) % 5) * 9; paint.fillStyle = `rgb(${tone * 0.75},${tone},${tone * 1.3})`; paint.fillRect(column * 64 + 4, row * 85 + 14, 56, 62); }
  });
  box(long, 12.2, wide - 1.4, 0, 10.4, -0.7, new THREE.MeshStandardMaterial({ map: repeat(glass, Math.round(long / 13)), roughness: 0.25, metalness: 0.35 }));
  box(long + 0.8, 0.5, wide + 0.6, 0, 16.75, 0, white);
  box(long * 0.4, 0.3, 5, -long * 0.24, 18.6, 0, blue);
  for (let index = 0; index < 9; index += 1) box(0.15, 1.7, 0.15, -long * 0.24 + (index / 8 - 0.5) * long * 0.39, 17.8, 2, blue);
  box(20, 2.2, 0.2, long * 0.2, 14.4, wide / 2 - 0.6, new THREE.MeshStandardMaterial({ map: label('CADPO TORNEOS', '#7b1fa2', '#ffffff', 1024, 112), roughness: 0.7 }));
  return group;
}

function stand(building, track) {
  const { group, box, long, wide } = place(building, track);
  const [concrete, under, blue] = [standard('#8d8b85'), standard('#26272b'), standard('#3d57b5')];
  const deck = 5.4;
  box(long, 3.4, wide - 4, 0, 1.7, -2, under);
  const posts = Math.round(long / 5);
  for (let index = 0; index <= posts; index += 1) box(0.7, 3.4, 1.5, (index / posts - 0.5) * (long - 1), 1.7, wide / 2 - 2.6, concrete);
  box(long, deck - 3.4 - 0.6, wide, 0, 4.1, 0, concrete);
  const rows = 12;
  for (let row = 0; row < rows; row += 1) box(long - 2, 0.5, ((rows - row) / rows) * (wide - 5), 0, deck - 0.75 + row * 0.5, -wide / 2 + ((rows - row) / rows) * (wide - 5) / 2, row % 2 ? concrete : standard('#a3a19a'));
  [0.5, 1.05].forEach(up => box(long, 0.07, 0.07, 0, deck - 0.4 + up, wide / 2 - 0.3, blue));
  for (let index = 0; index <= 40; index += 1) box(0.07, 1.2, 0.07, (index / 40 - 0.5) * (long - 0.2), deck - 0.05, wide / 2 - 0.3, blue);
  // Escaleras entre sectores.
  for (let index = 1; index < 8; index += 1) box(1.3, 0.3, wide - 6, (index / 8 - 0.5) * long, deck + 2.35, -wide / 2 + (wide - 5) / 2, standard('#c9c7bf')).rotation.x = Math.atan2(5.5, wide - 5);
  return group;
}

function shed(building, track, color, roof = '#c8cbd0') {
  const { group, box, long, wide } = place(building, track);
  const high = building[5];
  box(long, high - 0.4, wide, 0, (high - 0.4) / 2, 0, standard(color));
  box(long + 0.6, 0.4, wide + 0.6, 0, high - 0.2, 0, standard(roof));
  if (long > 15) for (let index = 0; index < Math.floor(long / 7); index += 1) box(4.4, Math.min(3, high * 0.6), 0.12, (index - (Math.floor(long / 7) - 1) / 2) * 7, Math.min(3, high * 0.6) / 2, wide / 2 + 0.02, standard('#2a2d35'));
  return group;
}

// Torres de alta tensión que se ven detrás del circuito.
function pylons(list) {
  const parts = [];
  const bar = (from, to) => parts.push(from, to);
  const [legs, waist] = [[[1, 1], [1, -1], [-1, -1], [-1, 1]], 24];
  legs.forEach(([a, b], index) => {
    const [c, d] = legs[(index + 1) % 4];
    bar([a * 3.4, 0, b * 3.4], [a * 0.8, waist, b * 0.8]);
    bar([a * 0.8, waist, b * 0.8], [0, 34.8, 0]);
    for (let level = 0; level < 5; level += 1) {
      const [low, high] = [(level * waist) / 5, ((level + 1) * waist) / 5];
      const width = y => 3.4 - (2.6 * y) / waist;
      bar([a * width(low), low, b * width(low)], [c * width(high), high, d * width(high)]);
      bar([c * width(low), low, d * width(low)], [a * width(high), high, b * width(high)]);
    }
  });
  [24, 28, 32].forEach(y => bar([0, y, -6], [0, y, 6]));
  const geometry = new THREE.CylinderGeometry(0.1, 0.1, 1, 4);
  const mesh = new THREE.InstancedMesh(geometry, standard('#8f959b', { metalness: 0.5 }), (parts.length / 2) * list.length);
  const [matrix, turn, up] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(0, 1, 0)];
  let number = 0;
  list.forEach(([x, z]) => {
    for (let index = 0; index < parts.length; index += 2) {
      const [from, to] = [new THREE.Vector3(...parts[index]), new THREE.Vector3(...parts[index + 1])];
      const way = to.clone().sub(from);
      const size = way.length();
      mesh.setMatrixAt(number, matrix.compose(from.add(to).multiplyScalar(0.5).add(new THREE.Vector3(x, 0, z)), turn.setFromUnitVectors(up, way.normalize()), new THREE.Vector3(1.6, size, 1.6)));
      number += 1;
    }
  });
  return mesh;
}

// Une las piezas quietas que comparten color, para dibujarlas de una sola vez.
function join(group) {
  group.updateMatrixWorld(true);
  const kinds = new Map();
  const loose = new THREE.Group();
  const shared = new Map();
  group.traverse(item => {
    if (!item.isMesh || item.isInstancedMesh) return;
    const { material } = item;
    const key = material.map || material.transparent ? material.uuid : [material.color.getHex(), material.roughness, material.metalness, material.side].join();
    if (!shared.has(key)) shared.set(key, material);
    const name = `${key}|${item.castShadow}`;
    if (!kinds.has(name)) kinds.set(name, { material: shared.get(key), cast: item.castShadow, parts: [] });
    kinds.get(name).parts.push(item.geometry.clone().applyMatrix4(item.matrixWorld));
    item.geometry.dispose();
  });
  kinds.forEach(({ material, cast, parts }) => {
    const mesh = new THREE.Mesh(mergeGeometries(parts), material);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    loose.add(mesh);
    parts.forEach(part => part.dispose());
  });
  const instances = [];
  group.traverse(item => { if (item.isInstancedMesh) instances.push(item); });
  loose.add(...instances);
  return loose;
}

function surroundings(track) {
  const group = new THREE.Group();
  const { edificios: buildings } = track;
  buildings.boxes.forEach(item => group.add(pits(item, track)));
  buildings.tribuna.forEach(item => group.add(stand(item, track)));
  [['galpon', '#31457f'], ['confiteria', '#c9c4b8'], ['museo', '#dcdde0'], ['tecnica', '#4c579f'], ['gomeria', '#4c579f'], ['torre', '#e3e3e3'], ['podio', '#d8d8d8'], ['garita', '#2f3f63']].forEach(([name, color]) => buildings[name].forEach(item => group.add(shed(item, track, color))));

  // Pila de gomas con la cinta transportadora adelante, como en la pista real.
  const rubber = picture(256, 128, paint => {
    paint.fillStyle = '#17181a';
    paint.fillRect(0, 0, 256, 128);
    for (let column = 0; column < 4; column += 1) for (let row = 0; row < 4; row += 1) { paint.fillStyle = row === 1 ? '#c9c9c9' : '#2b2c2f'; paint.fillRect(column * 64 + 4, row * 32 + 4, 56, 24); paint.fillStyle = 'rgba(0,0,0,.35)'; paint.fillRect(column * 64 + 4, row * 32 + 20, 56, 8); }
  });
  repeat(rubber, 1);
  const tyres = new THREE.MeshStandardMaterial({ map: rubber, roughness: 0.95, side: THREE.DoubleSide });
  track.gomas.forEach(line => { const mesh = wall(line, 1.15, tyres, { thick: 1.1, unit: 2.6 }); mesh.receiveShadow = true; group.add(mesh); });

  const net = picture(128, 128, paint => {
    paint.strokeStyle = 'rgba(210,212,208,.95)';
    paint.lineWidth = 3;
    for (let at = -128; at <= 256; at += 32) { paint.beginPath(); paint.moveTo(at, 0); paint.lineTo(at + 128, 128); paint.moveTo(at + 128, 0); paint.lineTo(at, 128); paint.stroke(); }
    paint.fillStyle = '#9a9c98';
    paint.fillRect(0, 0, 9, 128);
  });
  repeat(net, 1);
  const fence = new THREE.MeshStandardMaterial({ map: net, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.8 });
  const footing = standard('#9498a2', { side: THREE.DoubleSide });
  track.alambre.forEach(line => group.add(wall(line, 1, footing, { thick: 0.2 }), wall(line, 2.6, fence, { base: 1, unit: 2.6 })));
  const plain = standard('#c9c8bf', { side: THREE.DoubleSide });
  track.paredes.forEach(line => group.add(wall(line, 1.1, plain, { thick: 0.25 })));

  group.add(pylons(track.torres), trees(track.arboles));

  // Carteles propios en los lugares donde la pista tiene publicidad.
  const advert = new THREE.MeshStandardMaterial({ map: label('CADPO', '#120816', '#e9b6f5', 256, 96), roughness: 0.8 });
  track.carteles.forEach(([, x, z]) => {
    const sample = track.samples[track.nearest(x, z, null)];
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.7, 5), advert);
    sign.position.set(x, 1.05, z);
    sign.rotation.y = sample.heading;
    sign.castShadow = true;
    group.add(sign);
  });
  const pole = standard('#7d8186');
  track.luces.forEach(([x, z]) => { const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 6, 6), pole); mesh.position.set(x, 3, z); mesh.castShadow = true; group.add(mesh); });
  return join(group);
}

function inventedTrees({ samples }) {
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const list = [];
  while (list.length < 420) {
    const [x, z] = [-440 + random() * 940, -130 + random() * 480];
    if (!samples.some(sample => (sample.x - x) ** 2 + (sample.z - z) ** 2 < 26 ** 2)) list.push([x, z, 5 + random() * 6]);
  }
  return trees(list);
}

export function buildCircuit(track) {
  const group = new THREE.Group();
  const { samples, count } = track;
  const middle = samples.reduce((sum, { x, z }) => [sum[0] + x / count, sum[1] + z / count], [0, 0]);
  const grass = grain([82, 104, 54], 34);
  grass.repeat.set(620, 620);
  grass.anisotropy = 8;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(6200, 6200), new THREE.MeshStandardMaterial({ map: grass, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(middle[0], 0, middle[1]);
  ground.receiveShadow = true;
  group.add(ground);

  // Asfalto que no es de la vuelta: boxes, chicanas y circuito corto.
  if (track.extra.length) {
    const shapes = track.extra.map(({ rings }) => {
      const shape = new THREE.Shape(rings[0].map(([x, z]) => new THREE.Vector2(x, -z)));
      shape.holes = rings.slice(1).map(ring => new THREE.Path(ring.map(([x, z]) => new THREE.Vector2(x, -z))));
      return shape;
    });
    const old = new THREE.Mesh(new THREE.ShapeGeometry(shapes), standard('#47474a', { roughness: 0.95, ...layer(1) }));
    old.rotation.x = -Math.PI / 2;
    old.position.y = 0.012;
    old.receiveShadow = true;
    group.add(old);
  }

  const asphalt = index => { const shade = 0.07 + 0.01 * Math.sin(index * 0.7) * Math.sin(index * 0.13); return [shade, shade, shade * 1.05]; };
  const lighter = index => asphalt(index).map(value => value * 1.5);
  const white = () => [0.72, 0.72, 0.72];
  const stripes = index => (index % 2 ? [0.55, 0.03, 0.03] : [0.75, 0.75, 0.75]);
  group.add(ribbon(track, ({ left }) => -left - 0.15, ({ right }) => right + 0.15, 0.02, asphalt));
  // Huella de goma: va por afuera antes de la curva y por adentro en el medio.
  const reach = 14;
  const line = samples.map((_, index) => { let sum = 0; for (let step = -reach; step <= reach; step += 1) sum += samples[(index + step + count) % count].bend; return Math.max(-2.6, Math.min(2.6, -(sum / (reach * 2 + 1)) * 230)); });
  samples.forEach((sample, index) => { sample.groove = line[index]; });
  group.add(ribbon(track, ({ groove }) => groove - 1.5, ({ groove }) => groove + 1.5, 0.026, index => asphalt(index).map(value => value * 0.78)));
  [['left', 'kerbLeft', 'runoffLeft', -1], ['right', 'kerbRight', 'runoffRight', 1]].forEach(([edge, kerb, runoff, side]) => {
    if (track.real) group.add(ribbon(track, sample => side * sample[edge], sample => side * (sample[edge] + sample[runoff]), 0.016, lighter, sample => sample[runoff] > 0));
    group.add(ribbon(track, sample => side * (sample[edge] - 0.14), sample => side * sample[edge], 0.034, white));
    group.add(ribbon(track, sample => side * sample[edge], sample => side * (sample[edge] + sample[kerb]), 0.042, stripes, sample => sample[kerb] > 0.2));
  });

  // Largada, orientada como la pista en ese punto.
  const first = samples[track.start];
  const grid = new THREE.Group();
  const wide = first.left + first.right;
  grid.position.set(first.x, 0, first.z);
  grid.rotation.y = first.heading;
  const checker = picture(32, 256, paint => { for (let row = 0; row < 16; row += 1) for (let column = 0; column < 2; column += 1) { paint.fillStyle = (row + column) % 2 ? '#fff' : '#111'; paint.fillRect(column * 16, row * 16, 16, 16); } });
  const finish = new THREE.Mesh(new THREE.PlaneGeometry(1.2, wide), new THREE.MeshStandardMaterial({ map: checker, roughness: 0.9, ...layer(10) }));
  finish.rotation.x = -Math.PI / 2;
  finish.position.y = 0.045;
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.3, wide + 6), standard('#7b1fa2'));
  beam.position.y = 6;
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.1), new THREE.MeshStandardMaterial({ map: label('CADPO TORNEOS', '#7b1fa2', '#ffffff', 1024, 124), roughness: 0.7 }));
  banner.position.set(-0.31, 6, 0);
  banner.rotation.y = -Math.PI / 2;
  grid.add(finish, beam, banner);
  [-1, 1].forEach(side => { const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6.4, 0.4), standard('#17131c')); post.position.set(0, 3.2, side * (wide / 2 + 2.7)); post.castShadow = true; grid.add(post); });
  beam.castShadow = true;
  group.add(grid);

  // Carteles de distancia antes de las curvas donde más se frena.
  const tight = track.real ? 1 / 135 : 1 / 90;
  const near = (index, step) => samples[(index + step + count * 2) % count];
  const calm = (index, steps) => Array.from({ length: steps }, (_, step) => near(index, -step - 1)).every(sample => Math.abs(sample.bend) <= tight);
  const boards = new Map([150, 100, 50].map(distance => [distance, new THREE.MeshStandardMaterial({ map: label(String(distance), '#ffffff', '#111111', 128, 96), roughness: 0.8 })]));
  samples.forEach((sample, entry) => {
    if (Math.abs(sample.bend) <= tight || !calm(entry, 24)) return;
    boards.forEach((material, distance) => {
      const steps = Math.round(distance / 2);
      if (!calm(entry, steps)) return;
      const spot = near(entry, -steps);
      const outside = sample.bend > 0 ? spot.right + 3.4 : -spot.left - 3.4;
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.1, 1.5), material);
      sign.position.set(spot.x - spot.dz * outside, 1.2, spot.z + spot.dx * outside);
      sign.rotation.y = spot.heading;
      sign.castShadow = true;
      group.add(sign);
    });
  });
  group.add(track.real ? surroundings(track) : inventedTrees(track));
  return group;
}
