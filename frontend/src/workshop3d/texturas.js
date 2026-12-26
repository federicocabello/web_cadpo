// Lee texturas de Assetto Corsa (.dds) y comunes (.png, .jpg, .webp) y las pasa a un canvas achicado.
// La primera fila de la imagen queda en v = 0, igual que en los mods y en los archivos .glb.
import * as THREE from 'three';
import { DDSLoader } from 'three/examples/jsm/loaders/DDSLoader.js';

const isDds = buffer => new DataView(buffer).getUint32(0, true) === 0x20534444;

export function createTextureReader() {
  const renderer = new THREE.WebGLRenderer({ antialias: false });
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const material = new THREE.ShaderMaterial({
    uniforms: { map: { value: null } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D map; varying vec2 vUv; void main() { gl_FragColor = texture2D(map, vUv); }',
    depthTest: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  scene.add(quad);

  const readDds = (buffer, limit) => {
    const data = new DDSLoader().parse(buffer, true);
    if (!data.mipmaps?.length || !data.format || data.isCubemap) return null;
    const texture = new THREE.CompressedTexture(data.mipmaps, data.width, data.height, data.format);
    if (data.mipmaps.length === 1) texture.minFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    const scale = Math.min(1, limit / Math.max(data.width, data.height));
    const [width, height] = [data.width, data.height].map(size => Math.max(1, Math.round(size * scale)));
    const target = new THREE.WebGLRenderTarget(width, height, { depthBuffer: false });
    material.uniforms.map.value = texture;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    const pixels = new Uint8ClampedArray(width * height * 4);
    renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
    renderer.setRenderTarget(null);
    target.dispose();
    texture.dispose();
    const canvas = document.createElement('canvas');
    Object.assign(canvas, { width, height });
    canvas.getContext('2d').putImageData(new ImageData(pixels, width, height), 0, 0);
    return canvas;
  };

  return {
    renderer,
    async read(buffer, limit) {
      if (isDds(buffer)) return readDds(buffer, limit);
      const image = await createImageBitmap(new Blob([buffer]), { premultiplyAlpha: 'none' });
      const scale = Math.min(1, limit / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      image.close();
      return canvas;
    },
    dispose() {
      quad.geometry.dispose();
      material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

// Los vidrios siempre quedan transparentes: solo tapa lo que en la textura es opaco (parasol, calcos).
function keepGlassClear(canvas) {
  const context = canvas.getContext('2d');
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = image;
  let clearest = 255;
  for (let i = 3; i < data.length; i += 4) clearest = Math.min(clearest, data[i]);
  for (let i = 0; i < data.length; i += 4) {
    const solid = clearest > 250 ? 0.12 : THREE.MathUtils.clamp((data[i + 3] / 255 - 0.35) / 0.35, 0, 1);
    for (let channel = 0; channel < 3; channel += 1) data[i + channel] = data[i + channel] * solid + 38 * (1 - solid);
    data[i + 3] = 255 * (0.38 + 0.62 * solid);
  }
  context.putImageData(image, 0, 0);
}

// Deja la textura elegida en Administración lista para subir.
export async function prepareTexture(file, type) {
  const reader = createTextureReader();
  try {
    const canvas = await reader.read(await file.arrayBuffer(), type === 'carroceria' ? 3072 : 1024);
    if (!canvas) throw new Error('No se pudo leer esa textura');
    if (type === 'vidrios') keepGlassClear(canvas);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', 0.9));
    return new File([blob], `${type}.webp`, { type: 'image/webp' });
  } finally {
    reader.dispose();
  }
}
