// Lo que se ve por el portón, con la luz que hay en ese momento en Argentina: día, atardecer, noche con las luces prendidas y amanecer.
// La pista y la tribuna salen de la imagen del render; el cielo, las torres y la luz se dibujan acá según la altura del sol.
import * as THREE from 'three';

const PLACE = { latitude: -34.6, longitude: -58.4 }; // Buenos Aires
const RAD = Math.PI / 180;

// Altura del sol en grados (negativa: ya se puso) y si está subiendo. time: milisegundos, como Date.now(): no depende de la zona horaria de quien mira.
export function sunAt(time) {
  const days = time / 86400000 - 10957.5; // desde el 1/1/2000 al mediodía
  const anomaly = (357.529 + 0.98560028 * days) * RAD;
  const longitude = (280.459 + 0.98564736 * days + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) * RAD;
  const tilt = 23.439 * RAD;
  const declination = Math.asin(Math.sin(tilt) * Math.sin(longitude));
  const ascension = Math.atan2(Math.cos(tilt) * Math.sin(longitude), Math.cos(longitude));
  const angle = (280.46062 + 360.98564737 * days + PLACE.longitude) * RAD - ascension;
  const latitude = PLACE.latitude * RAD;
  const height = Math.asin(Math.sin(latitude) * Math.sin(declination) + Math.cos(latitude) * Math.cos(declination) * Math.cos(angle));
  return { height: height / RAD, rising: Math.sin(angle) < 0 };
}

// Altura del sol → color del cielo arriba, en el horizonte y luz sobre la tribuna y la pista.
const MOMENTS = [
  [-14, [0.003, 0.005, 0.014], [0.012, 0.017, 0.034], [0.022, 0.03, 0.055]],
  [-6, [0.01, 0.018, 0.06], [0.15, 0.06, 0.07], [0.07, 0.075, 0.13]],
  [-1, [0.05, 0.065, 0.19], [0.62, 0.15, 0.03], [0.24, 0.16, 0.17]],
  [5, [0.12, 0.17, 0.35], [0.74, 0.31, 0.08], [0.78, 0.47, 0.27]],
  [14, [0.2, 0.33, 0.58], [0.5, 0.5, 0.52], [1, 0.9, 0.76]],
  [26, [0.2, 0.35, 0.64], [0.4, 0.49, 0.6], [1, 1, 1]],
];
const mixList = (a, b, t) => a.map((value, index) => value + (b[index] - value) * t);
function lightFor(height) {
  const next = MOMENTS.findIndex(([at]) => height < at);
  if (next === 0) return MOMENTS[0].slice(1);
  if (next < 0) return MOMENTS.at(-1).slice(1);
  const [from, to] = [MOMENTS[next - 1], MOMENTS[next]];
  return [1, 2, 3].map(index => mixList(from[index], to[index], (height - from[0]) / (to[0] - from[0])));
}

const HEADER = /* glsl */`
uniform vec3 skyTop; uniform vec3 skyLow; uniform vec3 daylight; uniform vec2 sunPlace; uniform float sunShine; uniform float lamps; uniform float stars;
float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float softNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}
float box(vec2 p, vec2 size, float blur) { vec2 d = smoothstep(size + blur, size - blur, abs(p)); return d.x * d.y; }
`;

// La imagen se achica para que entren el techo de la tribuna y el cielo; a los costados se repite en espejo.
const BODY = /* glsl */`
vec2 spot = (vMapUv - vec2(0.5, 0.2)) * 2.2 + vec2(0.5, 0.2);
vec2 place = vec2(1.0 - abs(1.0 - mod(spot.x, 2.0)), clamp(spot.y, 0.004, 0.996));
vec3 view = texture2D(map, place).rgb;
float isSky = smoothstep(0.24, 0.27, spot.y) * (1.0 - smoothstep(0.03, 0.1, distance(sqrt(view), vec3(0.589, 0.65, 0.747))));
vec2 q = vec2(spot.x * 3.36, spot.y);

float up = clamp((spot.y - 0.27) / 0.75, 0.0, 1.0);
vec3 sky = mix(skyLow, skyTop, pow(up, 0.62));
vec2 toSun = q - vec2(sunPlace.x * 3.36, sunPlace.y);
float glow = exp(-dot(toSun, toSun) * 1.6);
sky += sunShine * vec3(0.9, 0.36, 0.09) * glow * 0.55;
vec2 wind = q * vec2(1.6, 7.0);
float cloud = smoothstep(0.5, 0.85, softNoise(wind) * 0.6 + softNoise(wind * 2.3 + 7.0) * 0.28 + softNoise(wind * 5.1) * 0.12) * smoothstep(0.3, 0.6, spot.y);
sky = mix(sky, sky * 0.75 + skyLow * 0.55 + sunShine * vec3(0.5, 0.17, 0.09) * glow, cloud * 0.6);
sky += sunShine * vec3(3.4, 2.1, 0.9) * smoothstep(0.05, 0.042, length(toSun));
vec2 cell = floor(q * 42.0);
float star = step(0.93, hash21(cell)) * smoothstep(0.16, 0.02, length(fract(q * 42.0) - 0.5 - 0.3 * (vec2(hash21(cell + 3.0), hash21(cell + 9.0)) - 0.5)));
sky += stars * star * (1.0 - cloud) * vec3(0.5, 0.55, 0.65) * hash21(cell + 5.0);

// Torres de luz, detrás de la tribuna: una cada tanto, a lo largo de toda la pista.
float tower = mod(place.x - 0.06, 0.22) - 0.11;
vec2 head = vec2(tower * 3.36, spot.y - 0.775);
float metal = max(box(vec2(head.x, spot.y - 0.5), vec2(0.005, 0.26), 0.0015), box(head, vec2(0.062, 0.03), 0.002));
sky = mix(sky, vec3(0.05, 0.055, 0.065) * (daylight + 0.15), metal);

// De noche alumbran las torres y los tubos de abajo del techo.
float stand = smoothstep(0.27, 0.33, spot.y) * smoothstep(0.7, 0.5, spot.y);
float pools = 0.72 + 0.28 * cos((place.x - 0.17) * 6.2832 / 0.0587);
vec3 lampLight = vec3(1.0, 0.95, 0.84) * (0.03 + 0.07 * stand * pools);
vec3 ground = view * (daylight + lamps * lampLight);
vec3 outside = mix(ground, sky, isSky);

vec2 bulb = vec2(mod(head.x + 0.0125, 0.025) - 0.0125, mod(head.y + 0.009, 0.018) - 0.009);
float bulbs = box(head, vec2(0.0605, 0.0265), 0.002) * smoothstep(0.0095, 0.006, length(bulb));
float row = mod(place.x - 0.17, 0.0587) - 0.02935;
float tubes = step(0.27, place.x) * step(place.x, 0.73) * box(vec2(row * 3.36, spot.y - 0.578), vec2(0.034, 0.0035), 0.002);
outside += lamps * vec3(1.0, 0.95, 0.84) * (bulbs * isSky * 0.9 + tubes * 0.6);
outside += lamps * vec3(0.95, 0.92, 0.85) * (0.06 * exp(-length(head * vec2(0.8, 1.3)) * 15.0) + 0.009 * exp(-length(head) * 4.5));
diffuseColor.rgb *= outside;
`;

// Material de la imagen de afuera. setTime(milisegundos) la pone a esa hora.
export function createOutside(map) {
  const uniforms = {
    skyTop: { value: new THREE.Vector3() }, skyLow: { value: new THREE.Vector3() }, daylight: { value: new THREE.Vector3() },
    sunPlace: { value: new THREE.Vector2() }, sunShine: { value: 0 }, lamps: { value: 0 }, stars: { value: 0 },
  };
  const material = new THREE.MeshBasicMaterial({ map });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = `${HEADER}\n${shader.fragmentShader.replace('#include <map_fragment>', BODY)}`;
  };
  const { smoothstep } = THREE.MathUtils;
  const setTime = time => {
    const { height, rising } = sunAt(time);
    const [top, low, light] = lightFor(height);
    uniforms.skyTop.value.fromArray(top);
    uniforms.skyLow.value.fromArray(low);
    uniforms.daylight.value.fromArray(light);
    // Mirando al norte, el sol sale por la derecha y se pone por la izquierda.
    uniforms.sunPlace.value.set(rising ? 0.64 : 0.17, 0.3 + height * 0.03);
    uniforms.sunShine.value = smoothstep(height, -9, 0) * (1 - smoothstep(height, 10, 22));
    uniforms.lamps.value = 1 - smoothstep(height, -3, 3);
    uniforms.stars.value = 1 - smoothstep(height, -13, -7);
  };
  return { material, setTime };
}
