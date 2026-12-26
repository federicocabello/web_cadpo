// Pantallas de banco de pruebas: la del fondo del box, que mide sola un motor inventado, y la del rodillo (ver rodillo.js).
import * as THREE from 'three';
import { DYNO, DYNO_BEST, enginePower, engineTorque } from './model';

const { from: FROM, to: TO } = DYNO;
const [WIDTH, HEIGHT] = [960, 600];
const PLOT = { left: 60, right: 640, top: 130, bottom: 540 };
const [POWER, TORQUE, SPEED] = ['#ff4b4b', '#4fc3ff', '#5ee67d'];
const FRAME = 1 / 15; // cada cuánto se redibuja, en segundos

// logo: la imagen de la pantalla de adelante, que lo tiene arriba a la izquierda. title: el título de la pantalla.
export function createDisplay(logo, title) {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d');
  const map = new THREE.CanvasTexture(canvas);
  map.flipY = false;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const write = (text, x, y, size, color, align = 'left') => {
    context.font = `bold ${size}px Arial, sans-serif`;
    context.textAlign = align;
    context.fillStyle = color;
    context.fillText(text, x, y);
  };
  const xOf = rpm => PLOT.left + ((rpm - FROM) / (TO - FROM)) * (PLOT.right - PLOT.left);
  const curve = (read, scale, until, color) => {
    if (until <= FROM) return;
    const yOf = rpm => PLOT.bottom - (read(rpm) / scale) * (PLOT.bottom - PLOT.top);
    context.beginPath();
    for (let rpm = FROM; rpm < until; rpm += 50) context.lineTo(xOf(rpm), yOf(rpm));
    context.lineTo(xOf(until), yOf(until));
    context.strokeStyle = color;
    context.lineWidth = 9;
    context.lineJoin = context.lineCap = 'round';
    context.stroke();
    context.beginPath();
    context.arc(xOf(until), yOf(until), 11, 0, Math.PI * 2);
    context.fillStyle = '#ffffff';
    context.fill();
  };
  return {
    material: new THREE.MeshBasicMaterial({ map }),
    off() { context.fillStyle = '#030405'; context.fillRect(0, 0, WIDTH, HEIGHT); map.needsUpdate = true; },
    // Prendiéndose: el logo y una barra que se llena. part: de 0 a 1.
    boot(part) {
      context.fillStyle = '#ebedef';
      context.fillRect(0, 0, WIDTH, HEIGHT);
      context.drawImage(logo, 0, 0, logo.width * 0.23, logo.height * 0.135, 259, 170, 442, 162);
      context.fillStyle = '#c9cdd2';
      context.fillRect(280, 400, 400, 16);
      context.fillStyle = '#c81e2a';
      context.fillRect(280, 400, 400 * part, 16);
      map.needsUpdate = true;
    },
    // reached: hasta qué vueltas se midió. rpm: a cuántas gira ahora. finished: muestra los máximos.
    draw({ reached, rpm, finished }) {
      context.fillStyle = '#0e1217';
      context.fillRect(0, 0, WIDTH, HEIGHT);
      context.fillStyle = '#ebedef';
      context.fillRect(0, 0, WIDTH, 84);
      context.drawImage(logo, 0, 0, logo.width * 0.23, logo.height * 0.135, 0, 0, 221, 81);
      write(title, WIDTH - 30, 59, 46, '#1c2026', 'right');

      context.lineWidth = 2;
      context.strokeStyle = '#2c343d';
      context.beginPath();
      for (let line = 0; line <= 6; line += 1) {
        const x = PLOT.left + ((PLOT.right - PLOT.left) * line) / 6;
        const y = PLOT.top + ((PLOT.bottom - PLOT.top) * line) / 6;
        context.moveTo(x, PLOT.top); context.lineTo(x, PLOT.bottom);
        context.moveTo(PLOT.left, y); context.lineTo(PLOT.right, y);
      }
      context.stroke();
      for (let value = 3; value <= 8; value += 1) write(String(value), xOf(value * 1000), PLOT.bottom + 40, 28, '#aab2bb', 'center');
      curve(engineTorque, 22, reached, TORQUE);
      curve(enginePower, 185, reached, POWER);

      const measuring = !finished && reached > 0 && rpm === reached;
      [
        [finished ? 'HP MÁXIMOS' : 'HP', finished ? DYNO_BEST.hp : measuring ? Math.round(enginePower(rpm)) : 0, POWER],
        [finished ? 'KGM MÁXIMOS' : 'KGM', finished ? DYNO_BEST.kgm : measuring ? Math.round(engineTorque(rpm)) : 0, TORQUE],
        ['RPM', Math.round(rpm / 50) * 50, SPEED],
      ].forEach(([name, value, color], index) => {
        const y = 112 + index * 152;
        context.fillStyle = '#1e242b';
        context.fillRect(672, y, 262, 138);
        write(name, 690, y + 38, 27, color);
        write(String(value), 916, y + 114, 72, '#ffffff', 'right');
      });
      map.needsUpdate = true;
    },
  };
}

// La medición del fondo del box: acelera a fondo, muestra el resultado, baja de vueltas y vuelve a empezar.
const IDLE = 1100;
const [PULL, SHOW, FALL] = [8, 4, 2.5]; // segundos
export function createLoopScreen(logo) {
  const display = createDisplay(logo, 'BANCO DE PRUEBAS');
  const draw = time => {
    const moment = time % (PULL + SHOW + FALL);
    const falling = moment - PULL - SHOW;
    const reached = Math.min(TO, FROM + (TO - FROM) * (moment / PULL));
    display.draw({ reached, rpm: falling > 0 ? Math.max(IDLE, TO - (TO - IDLE) * (falling / FALL) * 1.4) : reached, finished: moment >= PULL && falling <= 0 });
  };

  let time = 0;
  let waiting = 0;
  draw(PULL); // quieta, muestra la medición terminada
  return {
    material: display.material,
    update(delta) {
      time += delta;
      waiting += delta;
      if (waiting < FRAME) return;
      waiting = 0;
      draw(time);
    },
  };
}
