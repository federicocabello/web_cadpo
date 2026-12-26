// Materiales con la luz ya calculada en Blender (Cycles). Así el taller se ve como el render y casi no exige a la placa.
// La luz viene en una textura (paredes y piso) o guardada en cada vértice (muebles y auto).
import * as THREE from 'three';

export const VERTEX_SCALE = 4; // escala con la que se guardó la luz por vértice (raíz cuadrada de luz / 4)

// El box está girado respecto del auto. Pasa un punto de la escena a las medidas del box y al revés.
const TURN = THREE.MathUtils.degToRad(66);
const COS = Math.cos(TURN);
const SIN = Math.sin(TURN);
const ORIGIN = { x: -0.061, y: 0.137 };
export const ROOM = { min: [-4.1, 0, -8.2], max: [4.1, 3.7, 5] };
export const toRoom = ({ x, y, z }, target = new THREE.Vector3()) => target.set(COS * x - SIN * z + ORIGIN.x, y, -SIN * x - COS * z + ORIGIN.y);
const number = value => value.toFixed(5);

// Reflejos corregidos por la posición: sin esto, las luces del techo se reflejan corridas en el piso.
const BOX_PROJECTION = /* glsl */`
varying vec3 vRoomWorld;
vec3 toRoomAxes(vec3 v) { return vec3(${number(COS)} * v.x - ${number(SIN)} * v.z, v.y, -${number(SIN)} * v.x - ${number(COS)} * v.z); }
vec3 projectOnRoom(vec3 dir) {
  vec3 origin = toRoomAxes(vRoomWorld) + vec3(${number(ORIGIN.x)}, 0.0, ${number(ORIGIN.y)});
  vec3 ray = toRoomAxes(dir);
  vec3 a = (vec3(${ROOM.max.map(number)}) - origin) / ray;
  vec3 b = (vec3(${ROOM.min.map(number)}) - origin) / ray;
  vec3 far = max(a, b);
  return normalize(vRoomWorld + dir * max(0.01, min(min(far.x, far.y), far.z)) - vec3(0.0, 0.95, 0.0));
}
`;

const swap = (source, from, to) => {
  if (!source.includes(from)) throw new Error(`Taller 3D: cambió el shader de three (${from})`);
  return source.replace(from, to);
};

// Los mods traen dos chapas en el mismo lugar, la de afuera y la de adentro, y el juego dibuja cada una solo de su lado.
// Acá se dibujan de los dos, por si falta alguna, pero el revés queda 3 mm más atrás: gana siempre la que mira a la cámara.
const BACK_FACES_BEHIND = 'gl_FragDepth = gl_FragCoord.z + ( gl_FrontFacing ? 0.0 : 0.003 * 0.08 * gl_FragCoord.w * gl_FragCoord.w );';

// light: 'vertex' o 'map'. room: corrige los reflejos (solo para lo que está quieto). shells: chapas de un auto (ver BACK_FACES_BEHIND).
export function bakeLight(material, { light, room = false, shells = false }) {
  material.onBeforeCompile = shader => {
    let maps = THREE.ShaderChunk.lights_fragment_maps;
    const sample = light === 'vertex' ? `vColor.rgb * vColor.rgb * ${number(VERTEX_SCALE)}` : 'lightMapTexel.rgb * lightMapIntensity / PI';
    maps = swap(maps, 'irradiance += getIBLIrradiance( geometryNormal );', light === 'vertex' ? 'irradiance += bakedLight * PI;' : '');
    // Lo que casi no recibe luz tampoco refleja: evita brillos adentro del auto o debajo de los muebles.
    maps = swap(maps, 'radiance += iblRadiance;', 'radiance += iblRadiance * bakedOcclusion;');
    maps = swap(maps, 'clearcoatRadiance += getIBLRadiance(', 'clearcoatRadiance += bakedOcclusion * getIBLRadiance(');
    const occlusion = 'float bakedOcclusion = smoothstep( 0.0, 0.3, max( bakedLight.r, max( bakedLight.g, bakedLight.b ) ) );';
    if (light === 'vertex') maps = `vec3 bakedLight = ${sample};\n${occlusion}\n${maps}`;
    else {
      maps = swap(maps, 'irradiance += lightMapIrradiance;', `irradiance += lightMapIrradiance;\n bakedLight = ${sample};\n bakedOcclusion = smoothstep( 0.0, 0.3, max( bakedLight.r, max( bakedLight.g, bakedLight.b ) ) );`);
      maps = `vec3 bakedLight = vec3( 1.0 );\nfloat bakedOcclusion = 1.0;\n${maps}`;
    }
    shader.fragmentShader = swap(shader.fragmentShader, '#include <lights_fragment_maps>', maps);
    if (light === 'vertex') shader.fragmentShader = swap(shader.fragmentShader, '#include <color_fragment>', '');
    if (shells) shader.fragmentShader = swap(shader.fragmentShader, '#include <dithering_fragment>', `#include <dithering_fragment>\n${BACK_FACES_BEHIND}`);
    if (room) {
      const environment = swap(THREE.ShaderChunk.envmap_physical_pars_fragment, 'reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );', 'reflectVec = projectOnRoom( transformDirectionByInverseViewMatrix( reflectVec, viewMatrix ) );');
      shader.fragmentShader = `${BOX_PROJECTION}\n${swap(shader.fragmentShader, '#include <envmap_physical_pars_fragment>', environment)}`;
      shader.vertexShader = `varying vec3 vRoomWorld;\n${swap(shader.vertexShader, '#include <project_vertex>', '#include <project_vertex>\n vRoomWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;')}`;
    }
  };
  material.customProgramCacheKey = () => `taller-${light}-${room}-${shells}`;
  return material;
}

// Color del render: AgX con el ajuste "Medium High Contrast" de Blender, que three no trae. Los valores se ajustaron comparando con Blender.
export function applyRenderColors(renderer) {
  const chunk = THREE.ShaderChunk.tonemapping_pars_fragment;
  const empty = 'vec3 CustomToneMapping( vec3 color ) { return color; }';
  if (chunk.includes(empty)) {
    const agx = chunk.slice(chunk.indexOf('vec3 AgXToneMapping('), chunk.indexOf('vec3 NeutralToneMapping('));
    const contrast = swap(swap(agx, 'AgXToneMapping', 'CustomToneMapping'), 'color = clamp( color, 0.0, 1.0 );', 'color = clamp( color * 1.2 - 0.14, 0.0, 1.0 );');
    const look = swap(contrast, 'color = AgXOutsetMatrix * color;', 'color = AgXOutsetMatrix * color; color = mix( vec3( dot( color, vec3( 0.2627, 0.678, 0.0593 ) ) ), color, 1.25 );');
    THREE.ShaderChunk.tonemapping_pars_fragment = swap(chunk, empty, look);
  }
  renderer.toneMapping = THREE.CustomToneMapping;
  renderer.toneMappingExposure = 1;
}

// Mayor distancia, desde un punto y en una dirección, a la que la cámara sigue adentro del box.
const inside = { min: [-3.25, 0.25, -7.6], max: [3.25, 3.05, 4.3] };
const start = new THREE.Vector3();
const end = new THREE.Vector3();
export function roomDistance(target, direction, wanted) {
  toRoom(target, start);
  toRoom(end.copy(target).add(direction), end).sub(start);
  let distance = wanted;
  ['x', 'y', 'z'].forEach((axis, index) => {
    if (Math.abs(end[axis]) < 1e-5) return;
    const limit = ((end[axis] > 0 ? inside.max : inside.min)[index] - start[axis]) / end[axis];
    distance = Math.min(distance, Math.max(limit, 0.6));
  });
  return distance;
}
