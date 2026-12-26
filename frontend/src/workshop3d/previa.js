// Vista previa de un modelo recién preparado (Administración). Usa la misma luz y los mismos colores que el taller.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { applyRenderColors, bakeLight } from './baked';
import { loadReflections } from './boveda';
import { dress } from './car';

export async function createPreview(container, file, cancelled) {
  const [{ scene: model }, reflections] = await Promise.all([
    file.arrayBuffer().then(buffer => new GLTFLoader().parseAsync(buffer, '')),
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
