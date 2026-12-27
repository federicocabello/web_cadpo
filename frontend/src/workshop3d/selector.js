// El modelo recién leído, en 3D, para confirmar o elegir una pieza tocándola (Administración). Sin texturas: lo elegido se ve celeste.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const LOOKS = {
  carroceria: { color: '#c3c8d0' },
  vidrios: { color: '#33506b', transparent: true, opacity: 0.45 },
  opticas: { color: '#8fa3b5', transparent: true, opacity: 0.45 },
  llantas: { color: '#8b8f97' },
  gomas: { color: '#1d1e21' },
  otros: { color: '#6d727b' },
};
const DRAG = 5; // px: más que eso es girar el auto, no tocar una pieza

// onPick(mesh): la malla que se tocó.
export function createPicker(container, model, onPick) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  container.append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#2a2f38');
  scene.add(new THREE.HemisphereLight('#ffffff', '#555b66', 2.2));
  const sun = new THREE.DirectionalLight('#ffffff', 1.6);
  sun.position.set(3, 6, 4);
  scene.add(sun);
  const looks = Object.fromEntries(Object.entries(LOOKS).map(([role, look]) => [role, new THREE.MeshLambertMaterial({ ...look, side: THREE.DoubleSide })]));
  const chosen = new THREE.MeshLambertMaterial({ color: '#38bdf8', emissive: '#0c6fa8', side: THREE.DoubleSide });
  const items = model.meshes.map(source => {
    const item = new THREE.Mesh(source.geometry, looks.otros);
    item.userData.source = source;
    scene.add(item);
    return item;
  });

  const camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.05, 60);
  const controls = new OrbitControls(camera, renderer.domElement);
  Object.assign(controls, { minDistance: 0.6, maxDistance: 10, enableDamping: true });

  const ray = new THREE.Raycaster();
  let start = null;
  const down = event => { start = event.isPrimary && event.button === 0 ? [event.clientX, event.clientY] : null; };
  const up = event => {
    if (!start || Math.hypot(event.clientX - start[0], event.clientY - start[1]) > DRAG) return;
    const box = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2), camera);
    const [hit] = ray.intersectObjects(items.filter(item => item.visible), false);
    if (hit) onPick(hit.object.userData.source);
  };
  renderer.domElement.addEventListener('pointerdown', down);
  renderer.domElement.addEventListener('pointerup', up);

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

  const VIEWS = {
    front: [[4.6, 2.1, 2.9], [0.9, 0.6, 0]],
    rear: [[-4.6, 2.1, 2.9], [-0.9, 0.6, 0]],
    wheel: [model.spots.RF.clone().add(new THREE.Vector3(0.7, 0.35, 1.9)).toArray(), model.spots.RF.toArray()],
    whole: [[4.6, 1.8, 4], [0, 0.6, 0]],
  };
  return {
    // selected: las mallas elegidas. hidden: las que no van en el auto. roles: qué es cada material.
    show(selected, hidden, roles) {
      items.forEach(item => {
        const { source } = item.userData;
        const role = roles[source.material.key];
        item.visible = !hidden.has(source) && (role !== 'ocultar' || selected.has(source));
        item.material = selected.has(source) ? chosen : looks[role] || looks.otros;
      });
    },
    look(view) {
      const [position, target] = VIEWS[view];
      camera.position.set(...position);
      controls.target.set(...target);
      controls.update();
    },
    dispose() {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      controls.dispose();
      items.forEach(({ geometry }) => geometry.dispose()); // libera la placa; los datos siguen en el modelo
      [...Object.values(looks), chosen].forEach(material => material.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
