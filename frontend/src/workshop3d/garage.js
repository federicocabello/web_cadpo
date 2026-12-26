// Box del taller 3D: el mismo del render de Blender, con la luz ya calculada (ver baked.js).
import * as THREE from 'three';
import { bakeLight } from './baked';
import { createLoopScreen } from './banco';
import { createOutside } from './exterior';

const FLOOR_LIGHT = 4; // escalas con las que se guardaron las texturas de luz
const WALL_LIGHT = 4;
const OUTSIDE_LIGHT = 2;

export function buildGarage(scene, model, textures) {
  const light = map => {
    map.flipY = false;
    map.channel = 1;
    map.colorSpace = THREE.SRGBColorSpace;
    map.needsUpdate = true;
    return map;
  };
  const floorLight = light(textures.floorLight);
  const tubes = new THREE.MeshBasicMaterial();
  const wallLight = light(textures.wallLight);
  [textures.floorColor, textures.floorRough].forEach(map => { map.flipY = false; map.anisotropy = 8; map.needsUpdate = true; });
  textures.floorColor.colorSpace = THREE.SRGBColorSpace;

  // El mismo material se usa en paredes, piso y muebles, y cada uno recibe la luz de otra forma: una copia para cada uno.
  const copies = new Map();
  let screen = null;
  let logo = null;
  const copyFor = (material, owner) => {
    const key = `${material.uuid}-${owner}`;
    if (!copies.has(key)) copies.set(key, material.clone());
    return copies.get(key);
  };
  model.traverse(item => {
    if (!item.isMesh) return;
    const owner = item.name.startsWith('muebles') || item.parent.name === 'muebles' ? 'muebles' : [item.name, item.parent.name].find(name => /^(piso|local|calcos_piso)/.test(name)) || '';
    const material = item.material = copyFor(item.material, owner);
    if (material.name.startsWith('taller_led')) { item.material = tubes; return; }
    if (material.name === 'taller_pantalla') {
      // Las dos pantallas vienen en una sola pieza: los primeros dos triángulos son la de atrás.
      logo = material.map.image;
      screen = createLoopScreen(logo);
      item.material = [screen.material, new THREE.MeshBasicMaterial({ map: material.map })];
      item.geometry.clearGroups();
      item.geometry.addGroup(0, 6, 0);
      item.geometry.addGroup(6, 6, 1);
      return;
    }
    if (owner === 'muebles') { bakeLight(material, { light: 'vertex', room: true }); return; }
    const onFloor = !owner.startsWith('local');
    material.lightMap = onFloor ? floorLight : wallLight;
    material.lightMapIntensity = (onFloor ? FLOOR_LIGHT : WALL_LIGHT) * Math.PI;
    if (owner === 'piso') {
      // El piso tiene una sola tanda de coordenadas: sirve para el color y para la luz.
      item.geometry.setAttribute('uv1', item.geometry.attributes.uv);
      material.map = textures.floorColor;
      material.color.setScalar(0.35);
      material.roughnessMap = textures.floorRough;
      material.roughness = 1;
      material.metalness = 0;
    } else if (onFloor) {
      material.polygonOffset = true;
      material.polygonOffsetFactor = -2;
      material.polygonOffsetUnits = -4;
    }
    bakeLight(material, { light: 'map', room: true });
  });
  scene.add(model);

  // La pista y la tribuna son una imagen del render, puesta lejos, detrás del portón, con la luz de la hora (ver exterior.js).
  textures.outside.colorSpace = THREE.SRGBColorSpace;
  const { material: view, setTime } = createOutside(textures.outside);
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(42, 12.5), view);
  const turn = THREE.MathUtils.degToRad(66);
  const [x, y] = [0.061, 14 - 0.137];
  outside.position.set(Math.cos(turn) * x - Math.sin(turn) * y, 3.75, -(Math.sin(turn) * x + Math.cos(turn) * y));
  outside.rotation.y = turn;
  scene.add(outside);

  return {
    setTime,
    logo,
    updateScreen: delta => screen?.update(delta),
    // power: cuánta luz dan los tubos, de 0 a 1. exposure: la de la imagen, que a la pista no le cambia la luz.
    setPower: (power, exposure) => {
      tubes.color.setRGB(9, 9.4, 9.7).multiplyScalar(power).addScalar(0.4 * (1 - power));
      outside.material.color.setScalar(OUTSIDE_LIGHT / exposure);
    },
  };
}
