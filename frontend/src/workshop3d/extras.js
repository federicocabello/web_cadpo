// Piezas didácticas del taller 3D: aparecen solo en el ajuste que las usa.
// Son dibujos para entender la idea; el auto y el box vienen de Blender.
import * as THREE from 'three';
import { stretch } from './car';
import { GEARS, KERB } from './model';

const VIOLET = '#e879f9';
const COLD = new THREE.Color('#3f3f46');
const GOOD = new THREE.Color('#34d399');
const HOT = new THREE.Color('#ff3b4a');

// Gris: casi no trabaja. Verde: normal. Rojo: de más.
export const paintLoad = (material, load) => material.color.lerpColors(load < 1 ? COLD : GOOD, load < 1 ? GOOD : HOT, load < 1 ? Math.max(0, load) ** 2 : Math.min(1, load - 1));

const flat = color => new THREE.MeshBasicMaterial({ color });
const mesh = (geometry, material, parent, x = 0, y = 0, z = 0) => {
  const item = new THREE.Mesh(geometry, material);
  item.position.set(x, y, z);
  parent.add(item);
  return item;
};

// Flecha de 1 m que apunta hacia arriba; se la gira y se la estira.
function createArrow(parent, color) {
  const group = new THREE.Group();
  const material = flat(color);
  const shaft = mesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 16), material, group);
  const head = mesh(new THREE.ConeGeometry(0.05, 0.1, 20), material, group);
  parent.add(group);
  return {
    group,
    setLength(length) {
      const size = Math.max(0.001, Math.abs(length));
      const tip = Math.min(1, size / 0.12);
      const body = Math.max(0.001, size - 0.1 * tip);
      shaft.scale.set(tip, body, tip);
      shaft.position.y = body / 2;
      head.scale.setScalar(tip);
      head.position.y = body + 0.05 * tip;
    },
  };
}

function gearGeometry(teeth, size, width) {
  const shape = new THREE.Shape();
  const [inner, outer] = [size * (teeth / 2 - 1.1), size * (teeth / 2 + 0.9)];
  for (let tooth = 0; tooth < teeth; tooth += 1) {
    [[0, inner], [0.24, inner], [0.36, outer], [0.64, outer], [0.76, inner]].forEach(([part, radius], index) => {
      const angle = ((tooth + part) / teeth) * Math.PI * 2;
      shape[tooth || index ? 'lineTo' : 'moveTo'](Math.cos(angle) * radius, Math.sin(angle) * radius);
    });
  }
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  geometry.translate(0, 0, -width / 2);
  return geometry;
}

// layout: dónde van la caja y el cardan (ver mechanicalLayout, en scene.js).
export function createExtras(scene, car, layout) {
  const { root, chassis, wheels, body, materials: { metal, accent } } = car;
  const [right] = wheels;
  const groups = {};
  const group = (name, parent) => {
    const item = new THREE.Group();
    parent.add(item);
    (groups[name] ||= []).push(item);
    return item;
  };

  // Cuánto trabaja cada rueda, pintado en el piso.
  const loadGroup = group('loads', scene);
  const loads = wheels.map(wheel => mesh(new THREE.BoxGeometry(0.8, 0.006, 0.36), flat('#34d399'), loadGroup, wheel.x, 0.008, wheel.side * wheel.track));

  // Convergencia: la línea blanca va derecha y la violeta sigue a la rueda.
  [true, false].forEach(front => {
    const still = group(front ? 'toeFront' : 'toeRear', root);
    const ahead = front ? 1 : -1;
    wheels.filter(wheel => wheel.front === front).forEach(wheel => {
      const z = wheel.side * 0.13;
      mesh(new THREE.BoxGeometry(0.95, 0.006, 0.006), flat('#ffffff'), still, wheel.x + ahead * 0.34, wheel.radius, wheel.side * wheel.track + z);
      const line = group(front ? 'toeFront' : 'toeRear', wheel.hub);
      mesh(new THREE.BoxGeometry(0.95, 0.011, 0.011), flat(VIOLET), line, ahead * 0.34, 0, z);
    });
  });

  // Avance: el eje sobre el que gira la rueda, contra una vertical.
  const casterStill = group('caster', root);
  const outside = right.side * (right.track + 0.16);
  mesh(new THREE.BoxGeometry(0.006, 0.74, 0.006), flat('#ffffff'), casterStill, right.x, 0.37, outside);
  const casterAxis = mesh(new THREE.BoxGeometry(0.012, 0.8, 0.012), flat(VIOLET), casterStill, right.x, right.radius, outside + 0.01);

  // Altura: una regla del piso al zócalo, adelante y atrás.
  const heightGroup = group('height', scene);
  const sill = 0.17;
  const beside = right.track + 0.155;
  const rulers = [0.72, -0.46].map(x => ({
    x,
    bar: mesh(new THREE.BoxGeometry(0.016, 1, 0.016), flat(VIOLET), heightGroup, x, 0, beside),
    top: mesh(new THREE.BoxGeometry(0.16, 0.01, 0.016), flat(VIOLET), heightGroup, x, 0, beside),
    base: mesh(new THREE.BoxGeometry(0.16, 0.006, 0.016), flat('#ffffff'), heightGroup, x, 0.004, beside),
  }));

  // Barra estabilizadora de cada eje: cruza el auto y se toma de las dos ruedas.
  const barGroup = group('bars', root);
  const rod = new THREE.CylinderGeometry(0.012, 0.012, 1, 16);
  const bars = [wheels.slice(0, 2), wheels.slice(2)].map(pair => ({
    front: pair[0].front,
    pair,
    cross: mesh(rod, accent, barGroup),
    arms: pair.map(() => mesh(rod, accent, barGroup)),
  }));

  // Piano que pasa por debajo de la rueda.
  const kerb = group('kerb', scene);
  const profile = new THREE.Shape([[0, 0], [KERB.ramp, KERB.height], [KERB.length - KERB.ramp, KERB.height], [KERB.length, 0]].map(point => new THREE.Vector2(...point)));
  for (let stripe = 0; stripe < 5; stripe += 1) {
    const piece = new THREE.ExtrudeGeometry(profile, { depth: 0.07, bevelEnabled: false });
    mesh(piece, new THREE.MeshStandardMaterial({ color: stripe % 2 ? '#f4f4f5' : '#d4202c', roughness: 0.6 }), kerb, 0, 0, stripe * 0.07 - 0.175);
  }
  const kerbArrow = createArrow(group('kerbArrow', scene), VIOLET);
  kerbArrow.group.rotation.z = Math.PI / 2;
  kerbArrow.group.position.set(right.x + 1, 0.12, right.side * right.track);

  // Diferencial con sus dos palieres, en el eje motriz.
  const diffGroup = group('diff', root);
  const housing = mesh(new THREE.SphereGeometry(0.1, 32, 24), accent, diffGroup);
  const crown = mesh(gearGeometry(28, 0.0088, 0.03), metal, diffGroup);
  const shafts = [0, 1].map(() => mesh(rod, metal, diffGroup));
  const cardan = layout.cardan ? mesh(rod, metal, diffGroup) : null; // motor adelante y tracción atrás
  const forceArrows = [0, 1].map(() => createArrow(group('diffForce', scene), VIOLET));

  // Caja: cinco pares de engranajes; el violeta es el de la marcha puesta.
  const box = group('gearbox', chassis);
  box.position.set(...layout.gearbox);
  const [module, distance] = [0.0085, (0.0085 * 36) / 2];
  const gears = [9, 12, 14, 16, 18].map((teeth, index) => {
    const material = metal.clone();
    const z = (index - 2) * 0.062;
    const drive = mesh(gearGeometry(teeth, module, 0.032), material, box, 0, 0, z);
    const driven = mesh(gearGeometry(36 - teeth, module, 0.032), material, box, distance, 0, z);
    // Arrancan con el diente de uno frente al hueco del otro.
    drive.rotation.z = -Math.PI / teeth;
    driven.rotation.z = teeth % 2 ? Math.PI / (36 - teeth) : 0;
    return { material, drive, driven };
  });
  [0, distance].forEach(x => { mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.42, 20), metal, box, x).rotation.x = Math.PI / 2; });
  const gearOn = new THREE.Color(VIOLET);
  const gearGlow = new THREE.Color('#a21caf');
  const black = new THREE.Color('#000000');

  // Alerón y labio de adelante, con una flecha por eje.
  const wingGroup = group('aero', chassis);
  const [wingX, lipX] = [body.rear + 0.3, body.front - 0.03];
  const dark = new THREE.MeshStandardMaterial({ color: '#26262c', roughness: 0.35, metalness: 0.4 });
  const blade = mesh(new THREE.BoxGeometry(0.24, 0.018, 1.2), accent, wingGroup, wingX, 1.4, 0);
  [-0.61, 0.61].forEach(z => mesh(new THREE.BoxGeometry(0.3, 0.16, 0.012), dark, wingGroup, wingX, 1.39, z));
  [-0.34, 0.34].forEach(z => { mesh(new THREE.BoxGeometry(0.035, 0.27, 0.014), dark, wingGroup, wingX + 0.06, 1.27, z).rotation.z = 0.35; });
  const lip = mesh(new THREE.BoxGeometry(0.2, 0.014, 1.2), accent, wingGroup, lipX, 0.15, 0);
  const downforce = [[1.2, 0], [wingX, 0]].map(([x, z]) => {
    const arrow = createArrow(group('aero', scene), VIOLET);
    arrow.group.position.set(x, 0, z);
    arrow.group.rotation.x = Math.PI;
    return arrow;
  });

  const [from, to] = [new THREE.Vector3(), new THREE.Vector3()];
  const shown = {
    'convergencia-adelante': ['toeFront'],
    'convergencia-atras': ['toeRear'],
    avance: ['caster'],
    altura: ['height'],
    resortes: ['loads'],
    barras: ['loads', 'bars'],
    amortiguadores: ['kerb', 'kerbArrow'],
    diferencial: ['diff', 'diffForce'],
    relaciones: ['gearbox'],
    aerodinamica: ['aero'],
  };

  return {
    show(view, aligned) {
      const names = (shown[view] || []).filter(name => !name.startsWith('toe') || aligned);
      Object.entries(groups).forEach(([name, items]) => { const visible = names.includes(name); items.forEach(item => { item.visible = visible; }); });
    },
    // now: valores ya suavizados de esta imagen.
    update(view, now) {
      if (view === 'avance') casterAxis.rotation.z = THREE.MathUtils.degToRad(now.caster);
      if (view === 'altura') {
        const span = right.x - wheels[2].x;
        rulers.forEach(({ x, bar, top }) => {
          const height = sill + now.heightRear + ((now.heightFront - now.heightRear) * (x - wheels[2].x)) / span;
          bar.scale.y = height;
          bar.position.y = height / 2;
          top.position.y = height;
        });
      }
      if (view === 'resortes' || view === 'barras') {
        const values = [now.loadFrontOut, now.loadFrontIn, now.loadRearOut, now.loadRearIn];
        loads.forEach((item, index) => {
          paintLoad(item.material, values[index]);
          item.scale.set(1, 1, 0.45 + values[index] * 0.55);
        });
      }
      if (view === 'barras') {
        bars.forEach(({ front, pair, cross, arms }) => {
          const thickness = 0.55 + (front ? now.barFront : now.barRear) * 0.2;
          const ends = pair.map(wheel => new THREE.Vector3(wheel.x - 0.2, wheel.radius + 0.02, wheel.side * wheel.track * 0.58).applyMatrix4(chassis.matrix));
          stretch(cross, ends[0], ends[1], thickness);
          pair.forEach((wheel, index) => stretch(arms[index], ends[index], to.copy(wheel.joints.lower).applyMatrix4(wheel.hub.matrix), thickness));
        });
      }
      if (view === 'diferencial') {
        const [outer, inner] = now.rearDrive > 0.5 ? wheels.slice(2) : wheels.slice(0, 2);
        housing.position.set(outer.x, outer.radius, 0);
        crown.position.set(outer.x, outer.radius, 0.05);
        if (cardan) { cardan.visible = now.rearDrive > 0.5; stretch(cardan, from.set(outer.x + 0.09, outer.radius, 0), to.set(layout.gearbox[0], layout.gearbox[1] - 0.12, 0), 2.2); }
        [outer, inner].forEach((wheel, index) => {
          stretch(shafts[index], from.set(outer.x, outer.radius, wheel.side * 0.08), to.copy(wheel.hub.position).setZ(wheel.side * wheel.track * 0.8), 1.5);
          const force = index ? now.innerForce : now.outerForce;
          const arrow = forceArrows[index];
          arrow.group.rotation.z = force > 0 ? -Math.PI / 2 : Math.PI / 2;
          arrow.group.position.set(wheel.x + Math.sign(force) * (wheel.radius + 0.06), 0.09, wheel.side * wheel.track);
          arrow.setLength(force * 0.75);
        });
      }
      if (view === 'aerodinamica') {
        blade.rotation.z = THREE.MathUtils.degToRad(-2 - now.wingRear * 2.2);
        lip.scale.x = 0.4 + now.wingFront * 0.11;
        [now.loadFront, now.loadRear].forEach((load, index) => {
          const length = 0.05 + load * 0.0062;
          downforce[index].group.position.y = (index ? 1.46 : 0.92) + length;
          downforce[index].setLength(length);
        });
      }
    },
    // Giro del diferencial y de la caja: ángulos que avanzó cada parte.
    turnDiff(angle) { crown.rotation.z -= angle; },
    turnGears(angle, gear) {
      gears.forEach(({ material, drive, driven }, index) => {
        // Todos giran engranados con el eje de salida.
        driven.rotation.z -= angle;
        drive.rotation.z += angle * GEARS[index];
        const active = index === Math.min(gear, gears.length - 1);
        material.color.set(active ? gearOn : '#9a9aa4');
        material.emissive.copy(active ? gearGlow : black);
        material.emissiveIntensity = active ? 0.7 : 0;
      });
    },
    setKerb(travel) { kerb.position.x = right.x - (travel ?? -0.75); },
    placeKerb() { kerb.position.z = right.side * right.track; kerbArrow.setLength(0.45); },
  };
}
