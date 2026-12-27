// Todo lo que el juego deja poner en el setup: lo que el auto muestra, lo que tiene fijo y cómo pasar de uno a otro.
// Un ajuste que no está en setup.ini no se ve en el juego y queda con el valor que traen las físicas.
import { controlName } from './catalogo';
import { iniNumber, iniSection, iniValue, readIni, removeSection, round, setIni, toNumber } from './datos';
import { GAME_UNITS, camberSeen, toSeen } from './pantalla';
import { fitRange, PERCENT, setupControls, setupTarget } from './setup';

const AREAS = ['Frenos y nafta', 'Gomas', 'Alineación', 'Suspensión', 'Amortiguadores', 'Transmisión', 'Aerodinámica'];
const [GENERAL, TYRES, ALIGNMENT, SUSPENSION, DAMPERS, DRIVE, AERO] = AREAS;

// Pestaña, nombre, renglón y forma de mostrarlo: como lo escriben los autos del juego. En las ruedas, renglón de adelante y de atrás.
const WHEEL = {
  PRESSURE: [TYRES, 'TYRES', 'Pressure #', [2, 4], 0, 'HELP_#_PRESSURE'],
  CAMBER: [ALIGNMENT, 'ALIGNMENT', 'CAMBER_#', [0, 6], 0, 'HELP_#_CAMBER'],
  TOE_OUT: [ALIGNMENT, 'ALIGNMENT', 'Toe #', [1, 7], 0, 'HELP_#_TOE'],
  SPRING_RATE: [SUSPENSION, 'SUSPENSION', 'Wheel rate #', [1, 6], 0, 'HELP_#_WHEELRATE'],
  ROD_LENGTH: [SUSPENSION, 'SUSPENSION', 'Height #', [2, 7], 0, 'HELP_#_RODLENGTH'],
  BUMP_STOP_RATE: [SUSPENSION, 'SUSPENSION ADV.', 'Packer rate #', [0, 6], 0, 'HELP_#_BUMP_STOP_RATE'],
  PACKER_RANGE: [SUSPENSION, 'SUSPENSION ADV.', 'Travel range #', [1, 7], 0, 'HELP_#_TRAVEL_RANGE'],
  DAMP_BUMP: [DAMPERS, 'DAMPERS', 'Bump', [0, 5], 0, 'HELP_#_DAMPER_BUMP'],
  DAMP_FAST_BUMP: [DAMPERS, 'DAMPERS', 'Fast Bump', [1, 6], 0, 'HELP_#_DAMPER_FBUMP'],
  DAMP_REBOUND: [DAMPERS, 'DAMPERS', 'Rebound', [2, 7], 0, 'HELP_#_DAMPER_REBOUND'],
  DAMP_FAST_REBOUND: [DAMPERS, 'DAMPERS', 'Fast Rebound', [3, 8], 0, 'HELP_#_DAMPER_FREBOUND'],
};
const SINGLE = {
  FRONT_BIAS: [GENERAL, 'GENERIC', 'Brake Bias', 2, 0, 'HELP_BRAKE_BIAS'],
  BRAKE_POWER_MULT: [GENERAL, 'GENERIC', 'Brake power', 3, 0, 'HELP_BRAKE_POWER_MULT'],
  FUEL: [GENERAL, 'GENERIC', 'Fuel', 0, 0, 'HELP_FUEL'],
  ENGINE_LIMITER: [GENERAL, 'GENERIC', 'EngineLimiter', 6, 1, 'HELP_REV_LIMITER'],
  ARB_FRONT: [SUSPENSION, 'SUSPENSION', 'ARB Front', 0, 0, 'HELP_FRONT_ARB'],
  ARB_REAR: [SUSPENSION, 'SUSPENSION', 'ARB Rear', 8, 0, 'HELP_REAR_ARB'],
  DIFF_POWER: [DRIVE, 'DRIVETRAIN', 'Diff Power', 2, 0, 'HELP_DIFF_POWER'],
  DIFF_COAST: [DRIVE, 'DRIVETRAIN', 'Diff Coast', 6, 0, 'HELP_DIFF_COAST'],
  DIFF_PRELOAD: [DRIVE, 'DRIVETRAIN', 'Diff Preload', 4, 0, 'HELP_DIFF_PRELOAD'],
};
// El juego los arranca siempre en 100 %: no hay un valor en las físicas para cambiarlos.
const ALWAYS_FULL = ['BRAKE_POWER_MULT', 'ENGINE_LIMITER'];
const SIDES = [['front', ['LF', 'RF'], 'adelante'], ['rear', ['LR', 'RR'], 'atrás']];
// Las pestañas del setup del juego, en su orden. Las que inventó el mod van al final con su nombre.
export const ELECTRONICS = 'ELECTRONICS';
const TABS = { GENERIC: 'General', TYRES: 'Gomas', ALIGNMENT: 'Alineación', SUSPENSION: 'Suspensión', 'SUSPENSION ADV.': 'Suspensión avanzada', DAMPERS: 'Amortiguadores', DRIVETRAIN: 'Transmisión', AERO: 'Aerodinámica', [ELECTRONICS]: 'Electrónica' };
const cleanTab = tab => String(tab || 'GENERIC').trim().toUpperCase().replace('SUSPENSIONS', 'SUSPENSION');
const defaultTab = name => (WHEEL[kindOf(name)] || SINGLE[name] || [AERO, 'AERO'])[1];
export function setupTabs(files, rows) {
  const order = Object.keys(TABS);
  const place = tab => (order.includes(tab) ? order.indexOf(tab) : order.length);
  return [...new Set([...rows.map(row => row.tab), ...(aidsOf(files).length ? [ELECTRONICS] : [])])].sort((a, b) => place(a) - place(b)).map(tab => [tab, TABS[tab] || tab.charAt(0) + tab.slice(1).toLowerCase()]);
}

// Con qué unidad se escribe cada ajuste en la web: [símbolo, cuánto vale una unidad del setup, cuánto vale una del paso].
const SHOWN = {
  PRESSURE: ['psi'], CAMBER: ['°', 1, 0.1], TOE_OUT: ['mm', 0.01], ROD_LENGTH: ['mm', 0.1], PACKER_RANGE: ['mm'], SPRING_RATE: ['N/mm'], BUMP_STOP_RATE: ['N/mm'],
  DAMP_BUMP: ['N·s/m'], DAMP_FAST_BUMP: ['N·s/m'], DAMP_REBOUND: ['N·s/m'], DAMP_FAST_REBOUND: ['N·s/m'], ARB_FRONT: ['N/m'], ARB_REAR: ['N/m'],
  FUEL: ['litros'], FRONT_BIAS: ['%'], BRAKE_POWER_MULT: ['%'], ENGINE_LIMITER: ['%'], AWD_FRONT_TORQUE_DISTRIBUTION: ['%'],
};
export function unitOf(name) {
  const [unit, scale = 1, step = scale] = SHOWN[name.replace(/_(LF|RF|LR|RR|HF|HR)$/, '')] || (/DIFF_(POWER|COAST)$/.test(name) ? ['%'] : /PRELOAD$/.test(name) ? ['Nm'] : /^WING_/.test(name) ? ['°'] : ['']);
  return { unit, scale, step };
}

const kindOf = name => name.replace(/_(LF|RF|LR|RR)$/, '');

const physicalValue = (files, name) => {
  if (ALWAYS_FULL.includes(name)) return 100;
  const target = setupTarget(name);
  const value = target ? iniNumber(files[target.file], target.section, target.key) : NaN;
  return Number.isFinite(value) ? round(value * target.factor, 4) : null;
};

// Cómo ve el número el piloto (SHOW_CLICKS): 0 es el valor, 1 los pasos desde cero y 2 los pasos desde el mínimo.
const modeOf = (setup, name) => iniNumber(setup, name, 'SHOW_CLICKS', 0);
const fromSeen = (mode, { min, step }, seen) => (mode === 1 ? seen * step : mode === 2 ? min + seen * step : seen);
// El juego ya escribe la unidad en gomas, comba, resortes, barras y diferencial. En estos no pone nada: va en el nombre.
const UNITS = { TOE_OUT: '0.01mm', DAMP_BUMP: 'Ns/m', DAMP_FAST_BUMP: 'Ns/m', DAMP_REBOUND: 'Ns/m', DAMP_FAST_REBOUND: 'Ns/m', BUMP_STOP_RATE: 'N/mm' };
function labelOf(setup, name) {
  const label = (iniValue(setup, name, 'NAME') || name).trim();
  const mode = modeOf(setup, name);
  const step = iniNumber(setup, name, 'STEP', 1);
  const bare = label.replace(/\s*\((?:0\.0?1)?(?:mm|Ns\/m|N\/mm)\)$/, '');
  const kind = kindOf(name);
  const plain = mode === 0 || (mode === 1 && step === 1);
  const unit = kind === 'ROD_LENGTH' ? (mode === 1 && step === 10 ? 'mm' : plain ? '0.1mm' : '') : plain ? UNITS[kind] : '';
  if (unit) return `${bare} (${unit})`;
  return UNITS[kind] || kind === 'ROD_LENGTH' ? bare : label;
}
const nameUnits = (files, names) => names.reduce((next, name) => {
  const label = labelOf(next['setup.ini'], name);
  return label === (iniValue(next['setup.ini'], name, 'NAME') || '').trim() ? next : setSetup(next, [name], 'NAME', label);
}, files);

function display(files, control, value) {
  const mode = modeOf(files['setup.ini'], control.name);
  const { min, max, step } = control;
  // La altura va en décimas de milímetro: con pasos de 10, valor / paso son milímetros justos.
  // Si es negativa, el juego redondea mal al mostrarla así y la correría 1 mm.
  const height = control.name.startsWith('ROD_LENGTH') && step === 10;
  const canShowMm = height && mode !== 1 && value >= 0 && value !== null && [min, max, value].every(number => Number.isInteger(number / 10));
  const mm = height && mode === 1;
  const clicks = !mm && [1, 2].includes(mode) && step > 0 && !(mode === 1 && step === 1);
  // El juego guarda enteros: si el valor o el rango tienen decimales, mostrarlo así lo cambiaría.
  const canShowValue = clicks && !control.name.startsWith('CAMBER') && [min, max, step, value ?? 0].every(Number.isInteger);
  return { clicks, canShowValue, mm, canShowMm, seen: value === null ? null : Math.round(toSeen(mode, control, Math.min(max, Math.max(min, value)))) };
}

/** La pestaña tal como la ve el piloto: nombre, número y lugar de cada ajuste. */
export function gameView(files, tab) {
  const setup = files['setup.ini'];
  return setupControls(files).filter(({ name }) => cleanTab(iniValue(setup, name, 'TAB')) === tab).map(control => {
    const { name, min, max } = control;
    const value = physicalValue(files, name);
    const mode = modeOf(setup, name);
    let text = '—';
    if (value !== null && name.startsWith('CAMBER')) text = `${camberSeen(Math.min(max, Math.max(min, value)))} deg`;
    else if (value !== null) text = `${display(files, control, value).seen}${mode === 0 && GAME_UNITS[kindOf(name)] ? ` ${GAME_UNITS[kindOf(name)]}` : ''}`;
    return { name, label: (iniValue(setup, name, 'NAME') || name).trim(), text, x: iniNumber(setup, name, 'POS_X', 0), y: iniNumber(setup, name, 'POS_Y', 0) };
  }).sort((a, b) => a.y - b.y || a.x - b.x);
}

/** Una fila por ajuste; las dos ruedas de un eje van juntas si comparten el rango. */
export function setupRows(files) {
  const controls = new Map(setupControls(files).map(control => [control.name, control]));
  const rows = [];
  const used = new Set();
  const row = (title, names, control) => {
    names.forEach(name => used.add(name));
    const value = physicalValue(files, names[0]);
    rows.push({ id: names.join('+'), tab: control ? cleanTab(iniValue(files['setup.ini'], names[0], 'TAB')) : defaultTab(names[0]), title, names, on: Boolean(control), value, fixed: ALWAYS_FULL.includes(names[0]), min: control?.min, max: control?.max, step: control?.step, issue: control?.issue ?? null, ...(control ? display(files, control, value) : {}) });
  };
  Object.keys(WHEEL).forEach(kind => SIDES.forEach(([, wheels, where]) => {
    const names = wheels.map(wheel => `${kind}_${wheel}`);
    const present = names.map(name => controls.get(name)).filter(Boolean);
    const title = `${controlName(names[0]).split(',')[0]}, ${where}`;
    if (present.length === 2 && ['min', 'max', 'step'].every(key => Object.is(present[0][key], present[1][key]))) row(title, names, present[0]);
    else if (present.length) present.forEach(control => row(controlName(control.name), [control.name], control));
    else if (physicalValue(files, names[0]) !== null) row(title, names);
  }));
  const awd = /^AWD/i.test(iniValue(files['drivetrain.ini'], 'TRACTION', 'TYPE') || '');
  Object.entries(SINGLE).forEach(([name, [area]]) => {
    const control = controls.get(name);
    if (control || (physicalValue(files, name) !== null && !(awd && area === DRIVE))) row(controlName(name), [name], control);
  });
  readIni(files['aero.ini']).filter(section => /^WING_\d+$/.test(section.name)).forEach(({ name }) => {
    const label = iniValue(files['aero.ini'], name, 'NAME');
    if (controls.get(name) || physicalValue(files, name) !== null) row(`${controlName(name)}${label ? ` (${label})` : ''}`, [name], controls.get(name));
  });
  // Lo que el auto trae y no está en estas listas también se puede sacar.
  controls.forEach((control, name) => { if (!used.has(name)) row(controlName(name), [name], control); });
  return rows;
}

const nice = value => { const power = 10 ** Math.floor(Math.log10(value)); return [1, 2, 5, 10].map(step => step * power).find(step => step >= value * 0.999); };

/** Rango para estrenar un ajuste, con el valor del auto adentro y justo en un paso. */
function suggestRange(files, name, value) {
  const kind = kindOf(name);
  const around = (size, step, floor = -Infinity) => [Math.max(floor, value - size), value + size, step];
  let [low, high, step] = [0, 100, 1];
  if (name === 'FRONT_BIAS') [low, high] = [Math.min(50, value), 100];
  else if (name === 'BRAKE_POWER_MULT') [low, high] = [80, 100];
  else if (name === 'ENGINE_LIMITER') [low, high] = [95, 100];
  else if (name === 'FUEL') [low, high] = [Math.min(5, value), Math.max(value, iniNumber(files['car.ini'], 'FUEL', 'MAX_FUEL', 100))];
  else if (name === 'DIFF_PRELOAD') high = Math.max(50, value * 2);
  else if (name.startsWith('DIFF_')) step = 5;
  else if (kind === 'PRESSURE') [low, high, step] = around(10, 1, 1);
  else if (kind === 'CAMBER') return [round(value - 2, 2), round(value + 2, 2), 1]; // va en grados y el paso en décimas
  else if (kind === 'TOE_OUT') [low, high, step] = around(50, 10);
  else if (kind === 'ROD_LENGTH') [low, high, step] = around(100, 10);
  else if (kind === 'PACKER_RANGE') [low, high, step] = around(20, 1, 0);
  else if (name.startsWith('WING_')) [low, high, step] = around(10, 1, value >= 0 ? 0 : -Infinity);
  else if (value > 0) { step = nice(value * 0.06); [low, high] = around(step * 6, step, 0); }
  else [low, high, step] = name.startsWith('ARB') ? [0, 20000, 2000] : [0, 1000, 100];
  return [round(value - Math.floor((value - low) / step + 1e-6) * step, 4), round(value + Math.floor((high - value) / step + 1e-6) * step, 4), step];
}

// Primer renglón libre de la pestaña, empezando por el que usan los demás autos.
function freeRow(setup, tab, columns, wanted) {
  const taken = readIni(setup).filter(section => iniValue(setup, section.name, 'TAB')?.trim().toUpperCase() === tab)
    .map(section => ['POS_X', 'POS_Y'].map(key => iniNumber(setup, section.name, key, 0)));
  const free = y => !taken.some(([x, other]) => Math.abs(other - y) < 0.9 && columns.some(column => Math.abs(column - x) < 0.9));
  const rows = Array.from({ length: 9 }, (_, index) => index).sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted) || b - a);
  const found = rows.find(free);
  if (found !== undefined) return found;
  let last = 9;
  while (!free(last)) last += 1;
  return last;
}

/** Muestra un ajuste en el setup. Si el auto lo traía, vuelve tal como estaba. */
export function enableSetup(files, original, names) {
  let setup = files['setup.ini'] ?? '';
  const put = (name, values) => values.forEach(([key, value]) => { setup = setIni(setup, name, key, value); });
  const value = physicalValue(files, names[0]);
  const wheels = names.every(name => /_(LF|RF|LR|RR)$/.test(name));
  const [, tabName, title, position, clicks, help] = (wheels ? WHEEL[kindOf(names[0])] : SINGLE[names[0]]) || [AERO, 'AERO', iniValue(files['aero.ini'], names[0], 'NAME') || names[0], 1, 0, 'HELP_REAR_WING'];
  // Hay autos con SUSPENSION y otros con SUSPENSIONS: se usa la pestaña que ya tenga.
  const tabs = readIni(setup).map(section => iniValue(setup, section.name, 'TAB')?.trim().toUpperCase());
  const tab = tabs.find(item => item && item.replace('SUSPENSIONS', 'SUSPENSION') === tabName) || tabName;
  const column = name => (!wheels ? 0.5 : /_(LF|LR)$/.test(name) ? 0 : 1);
  const y = freeRow(setup, tab, names.map(column), wheels ? position[/_(LR|RR)$/.test(names[0]) ? 1 : 0] : position);
  names.filter(name => !iniSection(setup, name)).forEach(name => {
    const before = iniSection(original['setup.ini'], name);
    if (before) { put(name, before.values.map(item => [item.key, item.value])); return; }
    const [min, max, step] = suggestRange(files, name, value ?? 0);
    const wheel = name.slice(-2);
    put(name, [['SHOW_CLICKS', clicks], ['TAB', tab], ['NAME', title.replace('#', wheel)], ['MIN', min], ['MAX', max], ['STEP', step], ['POS_X', column(name)], ['POS_Y', y], ['HELP', help.replace('#', wheel)]]);
  });
  // Si mientras estuvo fijo le cambiaron el valor, el rango viejo puede quedar corto.
  const next = names.reduce((all, name) => fitRange(all, name), { ...files, 'setup.ini': setup });
  return nameUnits(modeOf(setup, names[0]) === 0 ? keepWhole(next, names[0]) : next, names);
}

/** Lo saca del setup: el piloto deja de verlo y queda fijo en el valor del auto. */
export const disableSetup = (files, names) => ({ ...files, 'setup.ini': names.reduce((setup, name) => removeSection(setup, name), files['setup.ini']) });

export const setSetup = (files, names, key, value) => ({ ...files, 'setup.ini': names.reduce((setup, name) => setIni(setup, name, key, value), files['setup.ini']) });

// El juego divide con poca precisión y corta los decimales: 0.060 m le da 59. Se escribe el número que le da justo.
function physicalText(value, factor) {
  const plain = number => { const text = number.toFixed(10).replace(/\.?0+$/, ''); return text === '-0' ? '0' : text; };
  const read = text => Math.trunc(Math.fround(Math.fround(Number(text)) / Math.fround(1 / factor)));
  for (let index = 0; index < 8; index += 1) {
    const text = plain((value / factor) * (1 + index * 1e-7));
    if (!Number.isInteger(value) || read(text) === value) return text;
  }
  return plain(value / factor);
}
function keepWhole(files, name) {
  const target = setupTarget(name);
  const value = physicalValue(files, name);
  if (!target || value === null || !Number.isInteger(value)) return files;
  const text = physicalText(value, target.factor);
  // Si ya le da justo, no se toca.
  return Number(text) === iniNumber(files[target.file], target.section, target.key) ? files : { ...files, [target.file]: setIni(files[target.file], target.section, target.key, text) };
}

/** Muestra en el juego el valor real, con su unidad. El auto sale igual: solo cambia lo que se lee. */
export function showReal(files, row) {
  const { names, canShowMm, canShowValue } = row;
  const next = canShowMm ? setSetup(files, names, 'SHOW_CLICKS', 1) : canShowValue ? keepWhole(setSetup(files, names, 'SHOW_CLICKS', 0), names[0]) : files;
  return nameUnits(next, names);
}
/** Los ajustes que todavía no se leen con su valor o su unidad. */
export const notReal = (files, rows) => rows.filter(row => row.on && (row.canShowMm || row.canShowValue || row.names.some(name => labelOf(files['setup.ini'], name) !== (iniValue(files['setup.ini'], name, 'NAME') || name).trim())));

/** Pasa un setup guardado del auto original al auto como quedó, para que cada ajuste siga valiendo lo mismo. */
export function convertSetup(text, files, original) {
  const [old, now] = [original, files].map(item => new Map(setupControls(item).map(control => [control.name, { ...control, mode: modeOf(item['setup.ini'], control.name) }])));
  return readIni(text).reduce((next, { name }) => {
    const [from, to] = [old.get(name), now.get(name)];
    if (!from) return next;
    if (!to) return removeSection(next, name); // quedó fijo
    if (name.startsWith('CAMBER') || (from.mode === to.mode && (to.mode === 0 || (from.step === to.step && (to.mode === 1 || from.min === to.min))))) return next;
    const saved = iniNumber(next, name, 'VALUE');
    if (!Number.isFinite(saved)) return next;
    const value = Math.min(to.max, Math.max(to.min, fromSeen(from.mode, from, saved)));
    return setIni(next, name, 'VALUE', Math.round(toSeen(to.mode, to, value)));
  }, text);
}

/** Cambia el valor con el que sale el auto; se escribe en su archivo de físicas. */
export function setDefault(files, name, value) {
  const { file, section, key, factor } = setupTarget(name);
  const number = PERCENT.includes(name) ? Math.min(100, Math.max(0, toNumber(value))) : toNumber(value);
  return { ...files, [file]: setIni(files[file], section, key, physicalText(number, factor)) };
}

// ---------- Ayudas electrónicas ----------
// No pasan por setup.ini. El juego muestra la ayuda si PRESENT es 1 y la hace funcionar solo si además ACTIVE es 1:
// por eso no existe "prendida y escondida".
export const AIDS = [['on', 'Se ve en el setup y arranca prendido'], ['off', 'Se ve en el setup y arranca apagado'], ['none', 'No se ve en el setup y queda apagado']];
export function aidsOf(files) {
  const text = files['electronics.ini'];
  return [[iniSection(text, 'ABS_V2') ? 'ABS_V2' : 'ABS', 'ABS'], ['TRACTION_CONTROL', 'Control de tracción']].filter(([section]) => iniSection(text, section)).map(([section, title]) => {
    const [present, active] = ['PRESENT', 'ACTIVE'].map(key => iniNumber(text, section, key, 0) > 0);
    return { section, title, state: !present ? 'none' : active ? 'on' : 'off' };
  });
}
export function setAid(files, section, state) {
  let text = setIni(files['electronics.ini'], section, 'PRESENT', state === 'none' ? 0 : 1);
  text = setIni(text, section, 'ACTIVE', state === 'on' ? 1 : 0);
  return { ...files, 'electronics.ini': text };
}
