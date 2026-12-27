// Cómo escribe el juego cada número en la pantalla de setup.

// SHOW_CLICKS: 0 es el valor, 1 los pasos desde cero y 2 los pasos desde el mínimo.
export const toSeen = (mode, { min, step }, value) => (mode === 1 ? value / step : mode === 2 ? (value - min) / step : value);

// Lo que el juego escribe al lado del número cuando muestra el valor.
export const GAME_UNITS = { PRESSURE: 'psi', SPRING_RATE: 'N/mm', PACKER_RANGE: 'mm', ARB_FRONT: 'N/m', ARB_REAR: 'N/m', FRONT_BIAS: '%', BRAKE_POWER_MULT: '%', DIFF_POWER: '%', DIFF_COAST: '%', DIFF_PRELOAD: 'Nm' };
// El juego pasa la comba a radianes, la divide y corta: -3.1 lo muestra como -3.0.
export const camberSeen = degrees => { const { fround } = Math; const tenths = Math.trunc(fround(fround(fround(degrees) * fround(Math.PI / 180)) / fround(Math.PI / 1800))); return ((tenths || 0) / 10).toFixed(1); };

// Con qué unidad se escribe cada ajuste en la web, en el editor y en el Taller: [símbolo, cuánto vale una unidad del setup, cuánto vale una del paso].
const SHOWN = {
  PRESSURE: ['psi'], CAMBER: ['°', 1, 0.1], TOE_OUT: ['mm', 0.01], ROD_LENGTH: ['mm', 0.1], PACKER_RANGE: ['mm'], SPRING_RATE: ['N/mm'], BUMP_STOP_RATE: ['N/mm'],
  DAMP_BUMP: ['N·s/m'], DAMP_FAST_BUMP: ['N·s/m'], DAMP_REBOUND: ['N·s/m'], DAMP_FAST_REBOUND: ['N·s/m'], ARB_FRONT: ['N/m'], ARB_REAR: ['N/m'],
  FUEL: ['litros'], FRONT_BIAS: ['%'], BRAKE_POWER_MULT: ['%'], ENGINE_LIMITER: ['%'], AWD_FRONT_TORQUE_DISTRIBUTION: ['%'],
};
export function unitOf(name) {
  const [unit, scale = 1, step = scale] = SHOWN[name.replace(/_(LF|RF|LR|RR|HF|HR)$/, '')] || (/DIFF_(POWER|COAST)$/.test(name) ? ['%'] : /PRELOAD$/.test(name) ? ['Nm'] : /^WING_/.test(name) ? ['°'] : ['']);
  return { unit, scale, step };
}
