// Teclado, volante y joystick. Todo termina en los mismos cuatro valores: volante, acelerador, freno y cambios.
const STORE = 'cadpo-manejo-volante';
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const approach = (value, goal, step) => value + clamp(goal - value, -step, step);

export function loadWheel() { try { return JSON.parse(localStorage.getItem(STORE)); } catch { return null; } }
export function saveWheel(setup) { try { if (setup) localStorage.setItem(STORE, JSON.stringify(setup)); else localStorage.removeItem(STORE); } catch { /* sin almacenamiento: vale solo por esta visita */ } }

const pads = () => [...(navigator.getGamepads?.() || [])].filter(Boolean);
export const findPad = id => pads().find(pad => !id || pad.id === id) || null;

const HOLD = 0.85;
const CALM = 0.25;

// El teclado no permite medio volante: gira de a poco y no pasa del ángulo en el que la goma todavía agarra.
export function keyboardSteer(steer, input, vehicle, delta) {
  const { state, car, wheels, ahead, behind } = vehicle;
  const speed = Math.max(state.vx, 0);
  const lock = (car.steerLock * Math.PI) / 180;
  if (speed < 4) return approach(steer, input, delta * 2.4);
  const limit = (car.front.tyre.limit * Math.PI) / 180;
  // Hacia dónde se mueve de verdad cada eje, positivo hacia la izquierda.
  const flow = Math.atan2(-(state.vz - state.yaw * ahead), speed);
  const tail = Math.atan2(-(state.vz + state.yaw * behind), speed);
  // Si la cola se empieza a ir, el volante cede solo hasta seguir el movimiento del auto.
  const loose = clamp((Math.max(wheels[2].sliding, wheels[3].sliding) - 0.7) / 0.6, 0, 1);
  const helping = Math.sign(input) !== Math.sign(tail) || Math.abs(tail) < 0.02;
  const room = helping ? 1 : 1 - loose;
  // Cuánto más rápido gira el auto de lo que dobla: es el aviso de que se va de cola.
  const swing = state.yaw - state.ay / Math.max(speed, 8);
  const target = flow * (input ? 0.95 : 0.3 + 0.7 * loose) + input * limit * HOLD * room - swing * CALM;
  return approach(steer, clamp(target / lock, -1, 1), delta * (input && !loose ? 1.6 : 3.2));
}

// Las teclas son todo o nada: se afloja el pedal cuando las gomas se pasan del límite.
export function keyboardPedal(value, pressed, wheels, delta) {
  const slip = Math.max(...wheels.map(wheel => wheel.sliding));
  if (!pressed) return approach(value, 0, delta * 8);
  const limit = wheels.length < 4 && !wheels[0].front ? 0.8 : 1; // con tracción trasera hay que ser más suave
  return slip > limit ? Math.max(0.15, value - delta * 9 * Math.min(1, slip - limit + 0.1)) : approach(value, 1, delta * 3);
}

export function createControls() {
  const keys = new Set();
  const pressed = { up: 0, down: 0, reset: 0, camera: 0 };
  let last = {};
  const down = event => {
    if (event.target.closest?.('input, select, textarea')) return;
    const code = event.code;
    if (/^(Arrow|Space)/.test(code)) event.preventDefault();
    if (!event.repeat) {
      if (code === 'KeyE' || code === 'ShiftLeft') pressed.up += 1;
      if (code === 'KeyQ' || code === 'ControlLeft') pressed.down += 1;
      if (code === 'KeyR') pressed.reset += 1;
      if (code === 'KeyC') pressed.camera += 1;
    }
    keys.add(code);
  };
  const up = event => keys.delete(event.code);
  const clear = () => keys.clear();
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', clear);
  const held = (...codes) => codes.some(code => keys.has(code));
  const values = { steer: 0, throttle: 0, brake: 0, handbrake: false, brakeHeld: false, device: 'teclado' };

  const take = name => { const amount = pressed[name]; pressed[name] = 0; return amount; };
  const readPart = (pad, part) => {
    if (!part) return 0;
    const value = part.axis === undefined ? pad.buttons[part.button]?.value || 0 : pad.axes[part.axis];
    return clamp((value - part.rest) / (part.full - part.rest || 1), 0, 1);
  };
  const edge = (name, active) => { const fired = active && !last[name]; last[name] = active; return fired; };

  return {
    values, take,
    read(vehicle, delta, { wheel: setup, help = true }) {
      const steerKey = (held('ArrowLeft', 'KeyA') ? 1 : 0) - (held('ArrowRight', 'KeyD') ? 1 : 0);
      const [gas, stop] = [held('ArrowUp', 'KeyW'), held('ArrowDown', 'KeyS')];
      const typing = steerKey || gas || stop;
      const pad = findPad(setup?.id);
      if (typing) values.device = 'teclado';
      if (pad && setup) {
        const position = setup.left.axis === undefined ? 0 : pad.axes[setup.left.axis];
        const side = readPart(pad, setup.left) - readPart(pad, setup.right);
        const [throttle, brake] = [readPart(pad, setup.throttle), readPart(pad, setup.brake)];
        if (throttle > 0.1 || brake > 0.1 || Math.abs(side) > 0.1) values.device = 'volante';
        if (values.device === 'volante' && Number.isFinite(position)) {
          values.steer = clamp((side * (setup.degrees / 2)) / vehicle.car.wheelTurn, -1, 1);
          values.throttle = throttle;
          values.brake = brake;
          values.brakeHeld = brake > 0.3;
          if (edge('up', readPart(pad, setup.up) > 0.5)) pressed.up += 1;
          if (edge('down', readPart(pad, setup.down) > 0.5)) pressed.down += 1;
          return values;
        }
      } else if (pad?.mapping === 'standard') {
        const stick = Math.abs(pad.axes[0]) > 0.08 ? -pad.axes[0] : 0;
        const [throttle, brake] = [pad.buttons[7]?.value || 0, pad.buttons[6]?.value || 0];
        if (stick || throttle > 0.05 || brake > 0.05) values.device = 'joystick';
        if (values.device === 'joystick') {
          values.steer = keyboardSteer(values.steer, Math.sign(stick) * Math.abs(stick) ** 1.4, vehicle, delta * 1.6);
          values.throttle = throttle;
          values.brake = brake;
          values.brakeHeld = brake > 0.3;
          values.handbrake = Boolean(pad.buttons[1]?.pressed);
          if (edge('up', pad.buttons[5]?.pressed || pad.buttons[0]?.pressed)) pressed.up += 1;
          if (edge('down', pad.buttons[4]?.pressed || pad.buttons[2]?.pressed)) pressed.down += 1;
          return values;
        }
      }
      values.device = 'teclado';
      values.brakeHeld = stop;
      values.steer = help ? keyboardSteer(values.steer, steerKey, vehicle, delta) : approach(values.steer, steerKey, delta * (steerKey ? 1.1 : 2.4));
      values.throttle = help ? keyboardPedal(values.throttle, gas, vehicle.wheels.filter(wheel => wheel.drive), delta) : approach(values.throttle, gas ? 1 : 0, delta * (gas ? 4 : 8));
      values.brake = help ? keyboardPedal(values.brake, stop, vehicle.wheels, delta) : approach(values.brake, stop ? 1 : 0, delta * (stop ? 3 : 9));
      values.handbrake = held('Space');
      return values;
    },
    dispose() { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', clear); },
  };
}

// Durante la configuración: qué eje o botón se movió más desde el reposo.
export function snapshot(pad) { return { axes: [...pad.axes], buttons: pad.buttons.map(button => button.value) }; }
export function moved(pad, rest) {
  let best = null;
  pad.axes.forEach((value, axis) => { const change = Math.abs(value - rest.axes[axis]); if (change > 0.25 && change > (best?.change || 0)) best = { axis, rest: rest.axes[axis], full: value, change }; });
  if (!best) pad.buttons.forEach((button, index) => { if (button.value - rest.buttons[index] > 0.4) best = { button: index, rest: 0, full: 1, change: 1 }; });
  return best;
}
