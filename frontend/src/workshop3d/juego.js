// Las barras con los valores reales del auto: el mismo mínimo, máximo y paso que tiene el setup del mod.
// Cada barra también dice cuánto vale eso en las medidas del taller, para que el 3D la siga.
import { unitOf } from '../fisicas/pantalla';

const AXLES = [['front', 'Adelante', ['LF', 'RF']], ['rear', 'Atrás', ['LR', 'RR']]];
const SIDE = { LF: 'izquierda', RF: 'derecha', LR: 'izquierda', RR: 'derecha' };
const kindOf = name => name.replace(/_(LF|RF|LR|RR)$/, '');

const decimal = value => String(Math.round(value * 100) / 100 || 0).replace('-', '−').replace('.', ',');
const ratioText = value => String(value).replace('.', ',');
// El valor real, escrito como lo muestra el juego: nunca en clics. El juego no usa decimales, salvo en la comba.
// La convergencia va en centésimas de milímetro y la altura en décimas (o en milímetros, si el paso es justo): esa medida va en el nombre.
const inMm = ({ min, max, step, value }) => [min, max, step, value].every(number => Number.isInteger(number / 10));
const measureOf = (kind, control) => (kind === 'TOE_OUT' ? ' (0,01 mm)' : kind === 'ROD_LENGTH' && !inMm(control) ? ' (0,1 mm)' : '');
function written(name, value, control) {
  if (name.startsWith('CAMBER')) return `${decimal(Math.round(value * 10) / 10)}°`;
  const kind = kindOf(name);
  const height = kind === 'ROD_LENGTH' && inMm(control);
  const unit = height ? 'mm' : ['TOE_OUT', 'ROD_LENGTH'].includes(kind) ? '' : unitOf(name).unit;
  // Con pasos de menos de una unidad, o un reparto de freno que se mueve manejando, se dejan los decimales.
  const number = height ? value / 10 : control.step >= 1 && !control.unlimited ? Math.round(value) : value;
  return `${decimal(number)}${unit && !['%', '°'].includes(unit) ? ' ' : ''}${unit}`;
}

/**
 * Una barra. Se mueve por pasos, de 0 a last. target: qué valor del taller mueve; back: cuánto vale ahí.
 * low y high: qué hay en cada punta. limits: el mínimo y el máximo del mod, o null si no los pone.
 */
function slider(label, names, control, { target, back = value => value, low, high }) {
  const [name] = names;
  const { min, max } = control;
  const size = name.startsWith('CAMBER') ? control.step / 10 : control.step; // la comba se mueve de a décimas de grado
  const last = Math.max(0, Math.ceil((max - min) / size - 1e-6));
  const valueAt = index => Math.min(max, min + index * size);
  const text = index => written(name, valueAt(index), control);
  return {
    id: name, names, label, last, start: Math.min(last, Math.round((control.value - min) / size)), target, low, high, text,
    limits: control.unlimited ? null : [text(0), text(last)],
    raw: valueAt,
    back: index => back(valueAt(index), control),
  };
}
const missing = (label, text = 'El setup de este auto no trae este ajuste.') => ({ label, missing: text });

// Las dos ruedas de un eje van en una sola barra si les corresponde lo mismo.
function wheelSliders(setup, kind, options, title = '') {
  return AXLES.flatMap(([axle, where, wheels]) => {
    const label = title ? `${title}, ${where.toLowerCase()}` : where;
    const names = wheels.map(wheel => `${kind}_${wheel}`).filter(name => setup.controls[name]);
    if (!names.length) return [{ ...missing(label), axle }];
    if (['CAMBER', 'TOE_OUT'].includes(kind) && setup.rigid[axle]) return [{ ...missing(label, 'Tiene eje rígido: en el juego este ajuste no mueve las ruedas.'), axle }];
    const settings = options(axle);
    const [left, right] = names.map(name => setup.controls[name]);
    const measure = measureOf(kind, left);
    if (right && ['min', 'max', 'step', 'value'].every(key => left[key] === right[key])) return [{ ...slider(`${label}${measure}`, names, left, settings), axle }];
    return names.map(name => ({ ...slider(`${label}${names.length > 1 ? ` ${SIDE[name.slice(-2)]}` : ''}${measureOf(kind, setup.controls[name])}`, [name], setup.controls[name], settings), axle }));
  });
}
const single = (setup, label, name, options) => (setup.controls[name] ? slider(label, [name], setup.controls[name], options) : missing(label));
// Los ajustes del taller que van de blando a duro sin unidad: el menor es el mínimo del mod y el mayor, su máximo.
const scale = (low, high) => (value, { min, max }) => low + (max > min ? (value - min) / (max - min) : 0.5) * (high - low);
const byAxle = (axle, front, rear) => (axle === 'front' ? front : rear);

// Las relaciones del setup se eligen de una lista; si la del auto no está, el juego usa la primera.
function pickRatio(id, label, ratios, ratio, extra) {
  const list = [...ratios].sort((a, b) => a - b);
  return {
    id, names: [id], label, last: list.length - 1, start: list.indexOf(ratios.find(value => Math.abs(value - ratio) < 1e-3) ?? ratios[0]), low: 'Larga: más velocidad', high: 'Corta: más empuje', ...extra,
    text: index => ratioText(list[index]), limits: [ratioText(list[0]), ratioText(list.at(-1))], raw: index => list[index], back: index => list[index],
  };
}

const SLIDERS = {
  comba: setup => wheelSliders(setup, 'CAMBER', axle => ({ target: byAxle(axle, 'camber', 'camberRear'), low: 'Arriba hacia adentro', high: 'Arriba hacia afuera' })),
  convergencia: setup => wheelSliders(setup, 'TOE_OUT', axle => {
    const turn = setup.toe[axle] || 0; // sin las medidas de la suspensión, el 3D no puede mostrarlo
    const ends = turn > 0 ? ['Más abiertas', 'Más cerradas'] : turn < 0 ? ['Más cerradas', 'Más abiertas'] : ['Mínimo', 'Máximo'];
    return { target: byAxle(axle, 'toeFront', 'toeRear'), back: value => value * turn, low: ends[0], high: ends[1] };
  }),
  // El mod trae la presión en frío y el taller trabaja con la goma caliente.
  gomas: setup => wheelSliders(setup, 'PRESSURE', axle => ({ target: 'tyre', back: cold => cold + (setup.heat[axle]?.psi || 0), low: 'Más blanda', high: 'Más dura' }), 'En frío'),
  altura: setup => wheelSliders(setup, 'ROD_LENGTH', axle => ({ target: byAxle(axle, 'heightFront', 'heightRear'), back: (value, control) => (value - control.value) / 10, low: 'Más bajo', high: 'Más alto' })),
  resortes: setup => wheelSliders(setup, 'SPRING_RATE', axle => ({ target: byAxle(axle, 'springFront', 'springRear'), back: scale(1, 10), low: 'Blando', high: 'Duro' })),
  barras: setup => [['Barra de adelante', 'ARB_FRONT', 'barFront'], ['Barra de atrás', 'ARB_REAR', 'barRear']].map(([label, name, target]) => single(setup, label, name, { target, back: scale(0, 10), low: 'Blanda', high: 'Dura' })),
  amortiguadores: setup => [['Compresión', 'BUMP', 'bump'], ['Recuperación', 'REBOUND', 'rebound']].flatMap(([title, kind, target]) => {
    const options = () => ({ target, back: scale(1, 10), low: 'Blanda', high: 'Dura' });
    const fast = `DAMP_FAST_${kind}`;
    return [...wheelSliders(setup, `DAMP_${kind}`, options, title), ...(Object.keys(setup.controls).some(name => kindOf(name) === fast) ? wheelSliders(setup, fast, options, `${title} rápida`) : [])];
  }),
  distribucion: setup => [single(setup, 'Freno adelante', 'FRONT_BIAS', { target: 'bias', low: 'Más atrás', high: 'Más adelante' })],
  presion: setup => [single(setup, 'Presión', 'BRAKE_POWER_MULT', { target: 'pressure', low: 'Frena menos', high: 'Bloquea más fácil' })],
  diferencial: setup => [
    ...[['Bloqueo acelerando', 'DIFF_POWER', 'power'], ['Bloqueo al soltar', 'DIFF_COAST', 'coast']].map(([label, name, target]) => single(setup, label, name, { target, low: 'Libre', high: 'Atado' })),
    ...(setup.controls.DIFF_PRELOAD ? [single(setup, 'Precarga', 'DIFF_PRELOAD', { low: 'Libre', high: 'Atado' })] : []),
  ],
  final: ({ finals, final }) => [finals ? pickRatio('FINAL', 'Relación del diferencial', finals.map(([, ratio]) => ratio), final, { target: 'final' }) : missing('Relación del diferencial')],
  relaciones: ({ gears = [] }) => (gears.length ? gears.map(({ name, list, ratio }) => pickRatio(name, `${name.slice(5)}ª marcha`, list, ratio)) : [missing('Relaciones de caja')]),
  aerodinamica: setup => [[true, 'Carga adelante', 'wingFront'], [false, 'Alerón de atrás', 'wingRear']].flatMap(([front, label, target]) => {
    const wings = Object.entries(setup.controls).filter(([name, control]) => name.startsWith('WING_') && control.front === front);
    return wings.length ? wings.map(([name, control]) => slider(label, [name], control, { target, back: scale(0, 10), low: 'Menos', high: 'Más' })) : [missing(label)];
  }),
};

/** Las barras reales de un ajuste, o { problem } si hay que mostrar el ejemplo. setup: lo que dejó leerSetup.js en el modelo. */
export function realSliders(view, setup) {
  if (view === 'avance' && Number.isFinite(setup?.auto?.caster)) {
    const { caster } = setup.auto;
    return { sliders: [{ ...missing('Avance', `Este auto lo trae fijo en ${decimal(caster)}°: el juego no deja cambiarlo en el setup.`), target: 'caster', back: () => caster }] };
  }
  if (view === 'avance') return { problem: 'El setup del juego no tiene avance: cada auto lo trae fijo.' };
  if (!setup) return { problem: 'Todavía no tengo los datos del setup de este auto.' };
  const sliders = SLIDERS[view](setup);
  return sliders.every(item => item.missing) ? { problem: sliders[0].missing } : { sliders };
}

/** Los valores del mod que están puestos en esos ajustes: { nombre del setup: valor }. */
export const gameValues = (views, setup, moved) => Object.fromEntries(views.flatMap(view => realSliders(view, setup).sliders || []).filter(item => item.raw).flatMap(item => item.names.map(name => [name, item.raw(moved[item.id] ?? item.start)])));

/** Cómo queda el 3D con esas barras. moved: { id de la barra: paso }; las que no se tocaron van como viene el auto. */
export function workshopValues(views, setup, moved) {
  const found = {};
  views.forEach(view => (realSliders(view, setup).sliders || []).filter(item => item.target).forEach(item => { (found[item.target] ||= []).push(item.back(moved[item.id] ?? item.start)); }));
  // Si varias barras mueven lo mismo, en el 3D se ve el promedio.
  return Object.fromEntries(Object.entries(found).map(([target, list]) => [target, list.reduce((sum, value) => sum + value, 0) / list.length]));
}

const NAMES = { comba: 'comba', convergencia: 'convergencia', gomas: 'presión de gomas', altura: 'altura', resortes: 'resortes', barras: 'barras', amortiguadores: 'amortiguadores', distribucion: 'distribución de freno', presion: 'presión de freno', diferencial: 'diferencial', final: 'relación del diferencial', relaciones: 'relaciones de caja', aerodinamica: 'alerones' };
/** Los ajustes del taller que el mod no deja tocar en ningún eje. */
export const missingControls = setup => Object.keys(NAMES).filter(view => realSliders(view, setup).problem).map(view => NAMES[view]);
