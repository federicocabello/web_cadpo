// Ajustes del auto que un campeonato puede liberar. Son los mismos temas de frontend/src/data/setupSections.js.
const setupAdjustments = {
  comba: 'comba',
  convergencia: 'convergencia',
  avance: 'avance',
  'presion-de-gomas': 'presión de gomas',
  altura: 'altura',
  resortes: 'resortes',
  'barras-estabilizadoras': 'barras estabilizadoras',
  amortiguadores: 'amortiguadores',
  'distribucion-de-freno': 'distribución de freno',
  'presion-de-freno': 'presión de freno',
  diferencial: 'diferencial',
  'relacion-diferencial': 'relación del diferencial', // la final: cambia todas las marchas a la vez
  'relaciones-de-caja': 'relaciones de caja', // marcha por marcha
  'carga-aerodinamica': 'carga aerodinámica',
};

const parseSetupAdjustments = value => {
  let list = value;
  if (typeof list === 'string') {
    try { list = JSON.parse(list); } catch { list = []; }
  }
  return Array.isArray(list) ? Object.keys(setupAdjustments).filter(id => list.includes(id)) : [];
};

// El mismo dato en palabras, para setup_detalle: es lo que lee Ayrton.
const describeSetup = ids => (ids.length ? `Ajustes liberados en el mod: ${ids.map(id => setupAdjustments[id]).join(', ')}.` : 'Setup fijo: no hay ajustes liberados.');

// Los formularios viejos tenían el setup escrito a mano: de ahí se sacan los ajustes que nombra.
const readSetupText = text => {
  const value = String(text || '').toLocaleLowerCase('es-AR');
  return [
    ['distribucion-de-freno', /distribuci[oó]n (y presi[oó]n )?de freno/],
    ['presion-de-freno', /presi[oó]n (y distribuci[oó]n )?de freno/],
    ['relaciones-de-caja', /relaci[oó]n(es)? de caja/],
  ].filter(([, pattern]) => pattern.test(value)).map(([id]) => id);
};

module.exports = { parseSetupAdjustments, describeSetup, readSetupText };
