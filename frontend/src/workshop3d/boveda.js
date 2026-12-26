// Trae los archivos del taller 3D. El servidor los manda cifrados con una clave que se acuerda en cada visita y que el
// navegador no deja leer; acá se abren en memoria. No se crean direcciones (URL) de los modelos ni de las texturas.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const toBase64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const fromBase64 = text => Uint8Array.from(atob(text), letter => letter.charCodeAt(0));

const post = async (path, body) => {
  const token = localStorage.getItem('cadpo_admin_token');
  const response = await fetch(`/api/workshop/${path}`, {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw Object.assign(new Error(`Taller 3D: el servidor respondió ${response.status}`), { status: response.status });
  return response;
};

// Las extensiones que copian modelos 3D se meten entre la página y la placa de video: si hay una, el taller no abre.
const isNative = action => /\{\s*\[native code\]\s*\}\s*$/.test(Function.prototype.toString.call(action));
function checkBrowser() {
  // Con esto three.js le avisa a su extensión de desarrollo de cada escena que se crea.
  try { Object.defineProperty(window, '__THREE_DEVTOOLS__', { value: undefined, writable: false, configurable: false }); } catch { /* se comprueba abajo */ }
  const gl = window.WebGL2RenderingContext?.prototype;
  const used = [window.HTMLCanvasElement.prototype.getContext, window.createImageBitmap, window.crypto?.subtle?.decrypt, window.crypto?.subtle?.deriveKey,
    ...['bufferData', 'bufferSubData', 'texImage2D', 'texSubImage2D', 'texStorage2D', 'drawElements', 'drawArrays'].map(name => gl?.[name])];
  if (window.__THREE_DEVTOOLS__ !== undefined || !used.every(action => typeof action === 'function' && isNative(action))) throw Object.assign(new Error('Taller 3D: el navegador tiene una extensión que interviene el 3D'), { blocked: true });
}

let session = null;
async function openSession() {
  checkBrowser();
  const { subtle } = window.crypto;
  const pair = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  const { clave, pase, vence } = (await (await post('pase', { clave: toBase64(await subtle.exportKey('raw', pair.publicKey)) })).json()).data;
  const server = await subtle.importKey('raw', fromBase64(clave), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = await subtle.importKey('raw', await subtle.deriveBits({ name: 'ECDH', public: server }, pair.privateKey, 256), 'HKDF', false, ['deriveKey']);
  const key = await subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: new TextEncoder().encode('cadpo-taller') }, shared, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  return { key, pase, until: Date.now() + vence - 30000 };
}
const currentSession = () => {
  if (!session || session.until < Date.now()) {
    const opening = openSession();
    session = { until: Infinity, opening };
    opening.then(value => { session = { until: value.until, opening }; }, () => { session = null; });
  }
  return session.opening;
};

export async function openFile(name, retry = true) {
  const { key, pase } = await currentSession();
  try {
    const data = new Uint8Array(await (await post('archivo', { pase, archivo: name })).arrayBuffer());
    return await window.crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.subarray(0, 12) }, key, data.subarray(12));
  } catch (error) {
    // El pase vence o deja de valer si cambia la conexión.
    if (error.status !== 401 || !retry) throw error;
    session = null;
    return openFile(name, false);
  }
}

const bitmap = (bytes, type, imageOrientation = 'none') => createImageBitmap(new Blob([bytes], { type }), { imageOrientation, colorSpaceConversion: 'none', premultiplyAlpha: 'none' });

// Los modelos se guardan comprimidos (ver packModel); los de antes, no.
async function unpack(data) {
  const [first, second] = new Uint8Array(data, 0, 2);
  if (first !== 0x1f || second !== 0x8b) return data;
  if (window.DecompressionStream) return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const { gunzipSync } = await import('three/examples/jsm/libs/fflate.module.js');
  return gunzipSync(new Uint8Array(data)).slice().buffer;
}

export async function loadModel(name) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  // GLTFLoader arma una dirección blob: por textura, que aparece en las herramientas del navegador: acá se leen directo.
  loader.register(parser => {
    parser.loadImageSource = async index => {
      const { bufferView, mimeType } = parser.json.images[index];
      const texture = new THREE.Texture(await bitmap(await parser.getDependency('bufferView', bufferView), mimeType));
      texture.needsUpdate = true;
      return texture;
    };
    return { name: 'CADPO_textures' };
  });
  return (await loader.parseAsync(await unpack(await openFile(name)), '')).scene;
}

// flipped: la imagen queda derecha, como con TextureLoader. Las de luz y las de los autos se usan sin dar vuelta.
export async function loadImage(name, flipped = false) {
  const texture = new THREE.Texture(await bitmap(await openFile(name), 'image/webp', flipped ? 'flipY' : 'none'));
  texture.flipY = false;
  texture.needsUpdate = true;
  return texture;
}

export async function loadReflections(type = THREE.HalfFloatType) {
  const { data, width, height } = new HDRLoader().setDataType(type).parse(await openFile('reflejos'));
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, type);
  texture.colorSpace = THREE.LinearSRGBColorSpace;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.flipY = true;
  texture.needsUpdate = true;
  return texture;
}

// Dibuja una textura en un canvas (Administración).
export async function paintImage(name, canvas) {
  const image = await bitmap(await openFile(name), 'image/webp');
  canvas.width = Math.min(640, image.width);
  canvas.height = Math.round((canvas.width * image.height) / image.width);
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
}

// El 3D va en un marco cerrado: desde la página no se llega a su canvas.
export function privateFrame(container, canvas) {
  const frame = document.createElement('div');
  frame.style.cssText = 'position:absolute;inset:0';
  frame.attachShadow({ mode: 'closed' }).append(canvas);
  frame.addEventListener('contextmenu', event => event.preventDefault());
  container.prepend(frame);
  return frame;
}
