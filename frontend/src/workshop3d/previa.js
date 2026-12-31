// Vista previa de un modelo (Administración): el recién preparado, o el que ya está subido. Usa la misma luz y los mismos colores que el taller.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { applyRenderColors, bakeLight } from './baked';
import { loadModel, loadReflections } from './boveda';
import { dress } from './car';

// source: el archivo, o el nombre con el que se le pide al servidor. rims: las llantas que se ven; sin eso, las que se eligieron al prepararlo.
export async function createPreview(container, source, cancelled, rims) {
  const [model, reflections] = await Promise.all([
    typeof source === 'string' ? loadModel(source) : source.arrayBuffer().then(buffer => new GLTFLoader().parseAsync(buffer, '')).then(({ scene: loaded }) => loaded),
    loadReflections(),
  ]);
  if (cancelled()) return null;
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  applyRenderColors(renderer);
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%';
  container.append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#5b616b');
  const pmrem = new THREE.PMREMGenerator(renderer);
  reflections.mapping = THREE.EquirectangularReflectionMapping;
  const environment = pmrem.fromEquirectangular(reflections);
  reflections.dispose();
  pmrem.dispose();
  scene.environment = environment.texture;
  dress(model, {});
  // El archivo trae la sombra con la trompa puesta y con la trompa afuera: acá se ve afuera.
  if (model.getObjectByName('SOMBRA_ABIERTA')) model.getObjectByName('SOMBRA').visible = false;
  const setRims = name => model.traverse(item => { if (item.isMesh && item.userData.llanta) item.visible = item.userData.llanta === name; });
  setRims(rims || model.getObjectByName('AUTO')?.userData.llanta);
  const seen = new Set();
  model.traverse(item => {
    if (!item.isMesh || seen.has(item.material)) return;
    seen.add(item.material);
    if (item.geometry.attributes.color) bakeLight(item.material, { light: 'vertex', shells: true });
  });
  scene.add(model);
  const camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.1, 50);
  camera.position.set(4.6, 1.7, 3.9);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0.1, 0.6, 0);
  controls.minDistance = 1.5;
  controls.maxDistance = 9;
  controls.maxPolarAngle = Math.PI / 2;
  controls.enableDamping = true;
  const resize = () => {
    const { clientWidth: width, clientHeight: height } = container;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();
  renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); });
  return {
    setRims,
    dispose() {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      controls.dispose();
      model.traverse(item => { if (item.isMesh) { item.geometry.dispose(); item.material.map?.dispose(); item.material.dispose(); } });
      environment.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
