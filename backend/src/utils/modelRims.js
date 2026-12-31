// Juegos de llantas adentro del modelo 3D de un auto. Administración sube el .glb con todos los juegos que trae el mod
// (importar.js los marca con extras.llanta) y acá se arma el que ve el público, solo con el elegido: así no baja de más
// y se puede cambiar sin volver a subir nada.
const { promisify } = require('util');
const zlib = require('zlib');

const gunzip = promisify(zlib.gunzip);
const gzip = promisify(zlib.gzip);
const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;

const open = async file => {
  const data = file[0] === 0x1f && file[1] === 0x8b ? await gunzip(file, { maxOutputLength: 400 * 1024 * 1024 }) : file;
  if (data.toString('latin1', 0, 4) !== 'glTF' || data.readUInt32LE(16) !== JSON_CHUNK) throw new Error('El archivo no es un modelo válido');
  const end = 20 + data.readUInt32LE(12);
  const json = JSON.parse(data.toString('utf8', 20, end));
  const bin = data.length > end + 8 && data.readUInt32LE(end + 4) === BIN_CHUNK ? data.subarray(end + 8, end + 8 + data.readUInt32LE(end)) : Buffer.alloc(0);
  return { json, bin };
};

const chunk = (type, content, filler) => {
  const body = Buffer.concat([content, Buffer.alloc((4 - (content.length % 4)) % 4, filler)]);
  const head = Buffer.alloc(8);
  head.writeUInt32LE(body.length, 0);
  head.writeUInt32LE(type, 4);
  return Buffer.concat([head, body]);
};

const rimsIn = json => {
  const extras = json.nodes?.find(node => Array.isArray(node.extras?.llantas))?.extras;
  const names = (extras?.llantas || []).filter(name => typeof name === 'string' && name && name.length <= 100).slice(0, 40);
  return { names, chosen: names.includes(extras?.llanta) ? extras.llanta : names[0] || null };
};

/** Los juegos que trae el modelo y el que se eligió al prepararlo. Sin juegos para elegir: { names: [], chosen: null }. */
const readRims = async file => rimsIn((await open(file)).json);

/** El mismo modelo, comprimido, solo con un juego de llantas. */
const keepRims = async (file, chosen) => {
  const { json, bin } = await open(file);
  if (!rimsIn(json).names.includes(chosen)) throw Object.assign(new Error('El modelo no trae esas llantas'), { statusCode: 400 });
  const out = new Set(json.nodes.flatMap((node, index) => (node.extras?.llanta && !node.extras.llantas && node.extras.llanta !== chosen ? [index] : [])));
  json.nodes.forEach(node => { if (node.children) { node.children = node.children.filter(child => !out.has(child)); if (!node.children.length) delete node.children; } });

  // Qué partes del archivo siguen en uso. Lo demás queda vacío, sin cambiar los números con los que se llama cada cosa.
  const views = new Set();
  const materials = new Set();
  json.nodes.forEach((node, index) => {
    if (out.has(index) || node.mesh === undefined) return;
    json.meshes[node.mesh].primitives.forEach(primitive => {
      [primitive.indices, ...Object.values(primitive.attributes)].forEach(accessor => { if (accessor !== undefined) views.add(json.accessors[accessor].bufferView); });
      if (primitive.material !== undefined) materials.add(primitive.material);
    });
  });
  const useTextures = value => {
    if (!value || typeof value !== 'object') return;
    if (Number.isInteger(value.index)) {
      const image = json.images?.[json.textures?.[value.index]?.source ?? json.textures?.[value.index]?.extensions?.EXT_texture_webp?.source];
      if (image?.bufferView !== undefined) views.add(image.bufferView);
    }
    Object.values(value).forEach(useTextures);
  };
  materials.forEach(index => useTextures(json.materials[index]));

  const pieces = [];
  let length = 0;
  json.bufferViews.forEach((view, index) => {
    if (!views.has(index)) { Object.assign(view, { byteOffset: 0, byteLength: 4 }); return; }
    const piece = bin.subarray(view.byteOffset || 0, (view.byteOffset || 0) + view.byteLength);
    view.byteOffset = length;
    const rest = (4 - (piece.length % 4)) % 4;
    pieces.push(piece, Buffer.alloc(rest));
    length += piece.length + rest;
  });
  json.buffers[0].byteLength = length;

  const chunks = [chunk(JSON_CHUNK, Buffer.from(JSON.stringify(json)), 0x20), chunk(BIN_CHUNK, Buffer.concat(pieces), 0)];
  const head = Buffer.alloc(12);
  head.write('glTF', 0, 'latin1');
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + chunks[0].length + chunks[1].length, 8);
  return gzip(Buffer.concat([head, ...chunks]));
};

module.exports = { readRims, keepRims };
