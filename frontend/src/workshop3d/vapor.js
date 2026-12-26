// Vapor del escape: nubecitas que salen por la punta del caño, se abren y se deshacen.
import * as THREE from 'three';

const PUFFS = 60;
const LIFE = 2; // segundos

// outlets: puntas del escape, [{ position: [x, y, z], direction: [x, y, z] }], en metros y pegadas a la carrocería.
export function createExhaust(parent, outlets) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,0.75)');
  gradient.addColorStop(0.5, 'rgba(255,255,255,0.28)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(canvas);
  const group = new THREE.Group();
  parent.add(group);
  const puffs = Array.from({ length: PUFFS }, (_, index) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: new THREE.Color(1.5, 1.53, 1.58), transparent: true, opacity: 0, depthWrite: false }));
    sprite.visible = false;
    sprite.renderOrder = 3;
    group.add(sprite);
    return { sprite, age: Infinity, power: 0, speed: new THREE.Vector3(), outlet: outlets[index % outlets.length] };
  });
  let waiting = 0;
  let next = 0;
  return {
    // power: cuánto larga, de 0 (apagado) a 1 (recién arrancado).
    update(delta, power) {
      waiting -= delta * (power ? 8 + power * 7 : 0);
      if (power && waiting <= 0) {
        waiting += 1;
        const puff = puffs[next];
        next = (next + 1) % PUFFS;
        const spread = () => (Math.random() - 0.5) * 0.16;
        puff.age = 0;
        puff.power = 0.45 + power * 0.55;
        puff.sprite.position.set(...puff.outlet.position);
        puff.speed.set(...puff.outlet.direction).multiplyScalar(0.45 + power * 0.5 + Math.random() * 0.2);
        puff.speed.x += spread(); puff.speed.y += spread() * 0.6; puff.speed.z += spread();
        puff.sprite.material.rotation = Math.random() * Math.PI * 2;
      }
      puffs.forEach(puff => {
        const { sprite, speed } = puff;
        puff.age += delta;
        const part = puff.age / LIFE;
        sprite.visible = part < 1;
        if (!sprite.visible) return;
        speed.multiplyScalar(Math.exp(-delta * 2.2));
        speed.y += delta * 0.45; // el vapor caliente sube
        sprite.position.addScaledVector(speed, delta);
        sprite.scale.setScalar(0.05 + Math.sqrt(part) * 0.32);
        sprite.material.opacity = Math.min(1, part * 12) * (1 - part) ** 1.4 * 0.32 * puff.power;
      });
    },
  };
}
