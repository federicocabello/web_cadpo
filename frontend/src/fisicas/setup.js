// Lo que setup.ini le permite tocar al piloto, comparado con las físicas.
// Si un valor queda fuera del rango o de los pasos del setup, el juego lo corrige solo y el auto no sale como se lo configuró.
import { iniNumber, iniSection, iniValue, readIni, readTable, round, setIni, toNumber, writeTable } from './datos';

const AXLES = { LF: 'FRONT', RF: 'FRONT', LR: 'REAR', RR: 'REAR' };
// ajuste del setup → archivo, clave y cuánto vale una unidad del archivo en el setup.
const WHEEL = {
  PRESSURE: ['tyres.ini', 'PRESSURE_STATIC', 1], CAMBER: ['suspensions.ini', 'STATIC_CAMBER', 1], TOE_OUT: ['suspensions.ini', 'TOE_OUT', 100000],
  SPRING_RATE: ['suspensions.ini', 'SPRING_RATE', 0.001], ROD_LENGTH: ['suspensions.ini', 'ROD_LENGTH', 10000],
  DAMP_BUMP: ['suspensions.ini', 'DAMP_BUMP', 1], DAMP_FAST_BUMP: ['suspensions.ini', 'DAMP_FAST_BUMP', 1],
  DAMP_REBOUND: ['suspensions.ini', 'DAMP_REBOUND', 1], DAMP_FAST_REBOUND: ['suspensions.ini', 'DAMP_FAST_REBOUND', 1],
  BUMP_STOP_RATE: ['suspensions.ini', 'BUMP_STOP_RATE', 0.001], PACKER_RANGE: ['suspensions.ini', 'PACKER_RANGE', 1000],
};
const SINGLE = {
  ARB_FRONT: ['suspensions.ini', 'ARB', 'FRONT', 1], ARB_REAR: ['suspensions.ini', 'ARB', 'REAR', 1],
  DIFF_POWER: ['drivetrain.ini', 'DIFFERENTIAL', 'POWER', 100], DIFF_COAST: ['drivetrain.ini', 'DIFFERENTIAL', 'COAST', 100], DIFF_PRELOAD: ['drivetrain.ini', 'DIFFERENTIAL', 'PRELOAD', 1],
  FRONT_BIAS: ['brakes.ini', 'DATA', 'FRONT_SHARE', 100], FUEL: ['car.ini', 'FUEL', 'FUEL', 1],
};

export const PERCENT = ['FRONT_BIAS', 'DIFF_POWER', 'DIFF_COAST'];

export function setupTarget(name) {
  if (SINGLE[name]) { const [file, section, key, factor] = SINGLE[name]; return { file, section, key, factor }; }
  const wheel = name.match(/^(.+)_(LF|RF|LR|RR)$/);
  if (wheel && WHEEL[wheel[1]]) { const [file, key, factor] = WHEEL[wheel[1]]; return { file, section: AXLES[wheel[2]], key, factor }; }
  if (/^WING_\d+$/.test(name)) return { file: 'aero.ini', section: name, key: 'ANGLE', factor: 1 };
  return null;
}

/** Ajustes del setup con su rango y el valor que traen las físicas (en la unidad del setup). */
export function setupControls(files) {
  return readIni(files['setup.ini']).map(section => {
    const get = key => toNumber(section.values.find(item => item.key === key)?.value);
    const target = setupTarget(section.name);
    const [min, max, step] = [get('MIN'), get('MAX'), get('STEP')];
    if (!Number.isFinite(min) || !Number.isFinite(max)) return null;
    const physical = target ? iniNumber(files[target.file], target.section, target.key) : NaN;
    const value = Number.isFinite(physical) ? round(physical * target.factor, 4) : null;
    const steps = step > 0 && value !== null ? (value - min) / step : 0;
    // La comba se muestra en grados y se mueve de a décimas, así que ahí no se miran los pasos.
    const issue = value === null ? null : value < min - 1e-6 || value > max + 1e-6 ? 'range' : !section.name.startsWith('CAMBER') && Math.abs(steps - Math.round(steps)) > 1e-3 ? 'step' : null;
    return { name: section.name, min, max, step, value, target, issue };
  }).filter(Boolean);
}

// Lleva el rango para que el valor entre y caiga justo en un paso.
export function fitRange(files, name) {
  const control = setupControls(files).find(item => item.name === name);
  if (!control?.issue) return files;
  const { value, step } = control;
  let { min, max } = control;
  let text = files['setup.ini'];
  if (step > 0) {
    // Se corre el mínimo menos de un paso, así los otros valores del setup quedan casi iguales.
    const from = Math.min(min, value);
    min = round(value - Math.ceil((value - from) / step - 1e-6) * step, 4);
    max = round(min + Math.ceil((Math.max(max, value) - min) / step - 1e-6) * step, 4);
    if (PERCENT.includes(name) && min < 0) min = round(min + step, 4);
    if (PERCENT.includes(name) && max > 100) max = round(max - step, 4);
  } else { min = Math.min(min, value); max = Math.max(max, value); }
  if (min !== control.min) text = setIni(text, name, 'MIN', min);
  if (max !== control.max) text = setIni(text, name, 'MAX', max);
  return { ...files, 'setup.ini': text };
}

// ---------- Caja ----------
/** De dónde saca el juego cada relación: la lista .rto que elige el piloto en el setup, si la hay. */
export function ratioList(files, key) {
  const file = iniValue(files['setup.ini'], key === 'FINAL' ? 'FINAL_GEAR_RATIO' : key, 'RATIOS')?.toLowerCase();
  if (!file || files[file] === undefined) return null;
  return { file, rows: readTable(files[file], true) };
}
export const usesGearSets = files => iniNumber(files['setup.ini'], 'GEARS', 'USE_GEARSET', 0) === 1 && Boolean(iniSection(files['setup.ini'], 'GEAR_SET_0'));
export const gearSets = files => (usesGearSets(files) ? readIni(files['setup.ini']).filter(section => /^GEAR_SET_\d+$/.test(section.name)) : []);
const near = (a, b) => Math.abs(a - b) < 0.0011;
export const inList = (list, ratio) => !list || list.rows.some(([, value]) => near(value, ratio));

const fromSet = (files, key) => { const [first] = gearSets(files); return toNumber(first?.values.find(item => item.key === key)?.value); };
/**
 * Relación con la que sale el auto a pista. El setup guarda la posición en la lista .rto, no el número:
 * si la de drivetrain.ini no está en la lista, el juego usa la primera (comprobado con los setups del juego).
 */
export function realRatio(files, key) {
  const written = iniNumber(files['drivetrain.ini'], 'GEARS', key, 0);
  const set = fromSet(files, key);
  if (Number.isFinite(set)) return set;
  const list = ratioList(files, key);
  return list?.rows.length && !inList(list, written) ? list.rows[0][1] : written;
}

/** Cambia una relación en drivetrain.ini y también en las listas del setup, que son las que terminan mandando. */
export function setRatio(files, key, value, original = files) {
  const before = realRatio(files, key);
  const next = { ...files, 'drivetrain.ini': setIni(files['drivetrain.ini'], 'GEARS', key, value) };
  const list = ratioList(files, key);
  if (list && value > 0 && !list.rows.some(([, ratio]) => Math.abs(ratio - value) < 1e-6)) {
    const at = list.rows.findIndex(([, ratio]) => near(ratio, before));
    // Si la agregó este editor en un cambio anterior y nadie más la usa, se pisa. Los finales nunca: se juntan para elegir.
    const mine = key !== 'FINAL' && at >= (ratioList(original, key)?.rows.length ?? 0);
    const count = iniNumber(files['drivetrain.ini'], 'GEARS', 'COUNT', 0);
    const shared = Array.from({ length: count }, (_, index) => `GEAR_${index + 1}`).some(other => other !== key && ratioList(files, other)?.file === list.file && near(realRatio(files, other), before));
    const replace = shared ? -1 : key !== 'FINAL' && list.rows.length === 1 ? 0 : mine ? at : -1;
    // Las nuevas van al final para no correr las posiciones que ya guardaron los setups y los servidores.
    const rows = replace >= 0 ? list.rows.map((row, index) => (index === replace ? [`${value}`, value] : row)) : [...list.rows, [`${value}`, value]];
    next[list.file] = writeTable(files[list.file], rows, true);
  }
  gearSets(files).forEach(({ name, values }, index) => {
    const current = toNumber(values.find(item => item.key === key)?.value);
    if (Number.isFinite(current) && (index === 0 || near(current, before))) next['setup.ini'] = setIni(next['setup.ini'], name, key, value);
  });
  return next;
}
