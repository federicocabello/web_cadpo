// Cómo escribe el juego cada número en la pantalla de setup.

// SHOW_CLICKS: 0 es el valor, 1 los pasos desde cero y 2 los pasos desde el mínimo.
export const toSeen = (mode, { min, step }, value) => (mode === 1 ? value / step : mode === 2 ? (value - min) / step : value);

// Lo que el juego escribe al lado del número cuando muestra el valor.
export const GAME_UNITS = { PRESSURE: 'psi', SPRING_RATE: 'N/mm', PACKER_RANGE: 'mm', ARB_FRONT: 'N/m', ARB_REAR: 'N/m', FRONT_BIAS: '%', BRAKE_POWER_MULT: '%', DIFF_POWER: '%', DIFF_COAST: '%', DIFF_PRELOAD: 'Nm' };
// El juego pasa la comba a radianes, la divide y corta: -3.1 lo muestra como -3.0.
export const camberSeen = degrees => { const { fround } = Math; const tenths = Math.trunc(fround(fround(fround(degrees) * fround(Math.PI / 180)) / fround(Math.PI / 1800))); return ((tenths || 0) / 10).toFixed(1); };
