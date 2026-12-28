// Qué dice el taller de cada ajuste cuando lo calcula con los datos del auto (auto.js).
const number = (value, digits = 0) => { const text = Math.abs(value).toFixed(digits).replace('.', ','); return `${value < 0 && Number(Math.abs(value).toFixed(digits)) ? '−' : ''}${text}`; };
const BALANCE = {
  trompa: 'Primero pierde agarre la trompa: el auto se va hacia afuera.',
  cola: 'Primero pierde agarre la cola: el auto se cruza.',
  parejo: 'Los dos ejes llegan casi juntos al límite: el auto queda equilibrado.',
};
const turning = ({ roll, grip, balance }) => `Doblando al límite se inclina ${number(roll, 1)}° y aguanta ${number(grip, 2)} g. ${BALANCE[balance]}`;
const firmness = hertz => (hertz < 2 ? 'blando' : hertz > 3.3 ? 'duro' : 'intermedio');

const camber = ({ solid, roll, angle, extra, state }) => {
  if (solid) return 'Tiene eje rígido: doblando, las dos ruedas quedan casi derechas contra el piso.';
  const start = `Doblando al límite, este auto se inclina ${number(roll, 1)}° y la rueda de afuera queda a ${number(angle, 1)}°.`;
  if (extra === null) return `${start} El mod no dice cuánto cambia el agarre de sus gomas con la comba.`;
  const change = Math.abs(extra) < 0.1 ? 'agarra lo mismo que derecha' : `agarra ${number(Math.abs(extra), 1)}% ${extra > 0 ? 'más' : 'menos'} que derecha`;
  return `${start} Así la goma ${change}. ${{ justa: 'Está en su mejor punto.', falta: 'Con más comba negativa agarraría más en la curva.', sobra: 'Te pasaste de comba negativa: con menos agarraría más.' }[state]}`;
};

const toe = ({ drag }) => (drag < 0.5 ? 'En la recta casi no frena al auto.' : `En la recta frena al auto como si llevara ${number(drag, 1)} kg a la rastra.`);

function brakes({ passFront, passRear, first, abs, used, stuck }, view) {
  if (used < 0.1) return 'Con tan poca presión, el auto casi no frena.';
  if (!first) return used < 0.93 ? `No bloqueó, pero usó solo el ${Math.round(used * 100)}% de lo que este auto puede frenar.` : 'Frenó cerca del límite, sin bloquear.';
  const both = passFront && passRear;
  const which = first === 'adelante' ? 'las de adelante' : 'las de atrás';
  const text = abs
    ? `${both ? `Las cuatro ruedas llegaron al límite, primero ${which},` : `Llegaron al límite ${which}`} y el ABS evitó que bloquearan.`
    : both ? `Bloquearon las cuatro ruedas, primero ${which}. El auto patina y no dobla.` : first === 'adelante' ? 'Bloquearon las de adelante: el auto sigue derecho y no dobla.' : 'Bloquearon las de atrás y la cola se fue.';
  return `${text}${view === 'presion' && stuck ? ` Este auto tiene mucho torque de freno: a fondo ${abs ? 'llega al límite' : 'bloquea'} aun con la presión al mínimo.` : ''}`;
}

const tyres = ({ front, rear }) => {
  const one = ({ psi, ideal, loss }) => `${number(psi, 1)} psi${Math.abs(psi - ideal) < 0.6 ? ', justo donde más agarra' : `, y agarra más con ${number(ideal, 1)}: ${loss < 0.1 ? 'casi no pierde agarre' : `pierde ${number(loss, 1)}% por ${psi > ideal ? 'estar alta' : 'estar baja'}`}`}`;
  return `Con la goma en temperatura, adelante llega a ${one(front)}. Atrás llega a ${one(rear)}.`;
};

const height = ({ now, change, move, rake, room }) => {
  const moved = Math.abs(move) < 0.5 ? 'El auto quedó a la altura con la que viene' : `El auto quedó ${number(Math.abs(move))} mm más ${move > 0 ? 'alto' : 'bajo'}`;
  const effect = Math.abs(change) < 0.05 ? '' : `, ${number(Math.abs(change), 1)}% ${change > 0 ? 'más' : 'menos'}`;
  const tilt = Math.abs(rake) < 3 ? '' : ` La ${rake > 0 ? 'cola subió' : 'trompa subió'} ${number(Math.abs(rake))} mm respecto de la ${rake > 0 ? 'trompa: suele doblar más y dejar la cola más suelta' : 'cola: suele doblar menos'}.`;
  const ends = [['adelante', room.front], ['atrás', room.rear]].filter(([, left]) => left < 5);
  const stops = ends.length ? ` La suspensión de ${ends.map(([name]) => name).join(' y la de ')} queda apoyada en el tope: va a saltar en los pianos.` : ` Hasta el tope de la suspensión le quedan ${number(room.front)} mm adelante y ${number(room.rear)} mm atrás.`;
  return `${moved}. Doblando aguanta ${number(now, 2)} g${effect}.${tilt}${stops}`;
};

const springs = ({ front, rear, dive, corner }, { load }) => {
  if (load === 'doblando') return turning(corner);
  if (load === 'frenando') return `Frenando a fondo, la trompa se hunde ${number(dive.down)} mm y la cola sube ${number(dive.up)} mm.${dive.stop ? ' La suspensión de adelante llega al tope: le falta resorte o altura.' : ''}`;
  const names = [firmness(front), firmness(rear)];
  return names[0] === names[1] ? `Para el peso de este auto, los dos ejes van con un resorte ${names[0]}.` : `Para el peso de este auto, adelante va con un resorte ${names[0]} y atrás con uno ${names[1]}.`;
};
const bars = ({ corner }, values) => (values.turning ? turning(corner) : 'En la recta las cuatro ruedas llevan su carga normal. Pasá a Doblando para ver qué hace cada barra.');

const oneDamper = ({ kick, air, hit, bump, rebound }) => {
  const end = rebound < 0.3 ? 'queda hamacándose: le falta recuperación' : bump > 1.1 ? 'pasa casi todo el golpe: tiene mucha compresión' : rebound > 1.6 ? 'vuelve muy lento: tiene mucha recuperación' : 'se acomoda enseguida';
  return `la carrocería sube ${kick} mm, ${air > 50 ? `la goma queda ${number(air / 1000, 2)} s en el aire${hit ? ', la suspensión toca el tope' : ''}` : hit ? 'la suspensión toca el tope' : 'la goma no pierde el piso'} y ${end}`;
};
const dampers = ({ front, rear }) => `Adelante, ${oneDamper(front)}. Atrás, ${oneDamper(rear)}.`;

const diff = ({ slips, both, most, whole, free, engine, tied }, { throttle, drive }) => {
  const level = tied < 0.25 ? 'Van casi libres' : tied > 0.75 ? 'Van casi atadas' : 'Van atadas a medias';
  if (!throttle) return `${level} al soltar: ${tied < 0.25 ? 'el auto gira fácil en la entrada, con la cola más suelta.' : tied > 0.75 ? 'el auto entra firme, pero cuesta que doble.' : 'gira sin que la cola se mueva de más.'}`;
  if (engine <= free) return 'A la salida, en segunda, el motor de este auto no alcanza a hacer patinar la rueda de adentro ni con el diferencial libre.';
  const used = Math.round((Math.min(engine, most) / Math.min(engine, whole)) * 100);
  if (!slips) return 'A la salida, en segunda, el bloqueo alcanza: las dos ruedas empujan sin patinar.';
  if (both) return `A la salida, en segunda, el motor puede hacer patinar las dos ruedas juntas: ${drive === 'delantera' ? 'la trompa se va hacia afuera' : 'la cola se va si te pasás de acelerador'}.`;
  return `A la salida, en segunda, la rueda de adentro patina: aprovechás el ${used}% de lo que podrías empujar. Con más bloqueo empuja más.`;
};

const GEARS = {
  corta: 'Es corta: llegaste al corte antes de terminar la recta y ahí dejaste de ganar velocidad.',
  larga: 'Es larga para esta recta: el motor no llegó a su zona de más fuerza en la última marcha.',
  justa: 'Está bien para esta recta: la última marcha trabaja en la zona fuerte del motor, sin llegar al corte.',
};
const straight = ({ time, state }) => `Tardaste ${number(time, 1)} segundos. ${GEARS[state]}`;

const air = ({ front, rear, top, share, balance }, { speed }) => {
  const total = front + rear;
  const start = speed < 120 ? `A ${speed} km/h el aire casi no empuja: acá mandan las gomas y la suspensión.` : total <= 0 ? 'A esta velocidad el aire levanta el auto en vez de apretarlo.' : share < 4 ? 'Este auto tiene poca carga: el aire suma muy poco agarre.' : { trompa: 'La cola tiene más apoyo que la trompa: a alta velocidad el auto va firme, pero le cuesta doblar.', cola: 'La trompa tiene más apoyo que la cola: dobla muy bien, pero en las curvas rápidas la cola se pone nerviosa.', parejo: 'El apoyo está repartido como el peso del auto.' }[balance];
  return `${start} Velocidad máxima: unos ${top} km/h.`;
};

const TEXTS = { avance: () => '', comba: camber, convergencia: toe, presion: result => brakes(result, 'presion'), distribucion: brakes, gomas: tyres, altura: height, resortes: springs, barras: bars, amortiguadores: dampers, diferencial: diff, final: straight, relaciones: straight, aerodinamica: air };
const FROM = {
  comba: 'la suspensión y las gomas', convergencia: 'la dirección y las gomas', presion: 'el torque de freno, el peso y las gomas', distribucion: 'el torque de freno, el peso y las gomas', gomas: 'las gomas', altura: 'la suspensión, el peso y las gomas',
  resortes: 'la suspensión, el peso y las gomas', barras: 'la suspensión, el peso y las gomas', amortiguadores: 'la suspensión y el peso', diferencial: 'el motor, la caja y las gomas', final: 'el motor, la caja, el peso y el aire', relaciones: 'el motor, la caja, el peso y el aire', aerodinamica: 'los alerones, el motor y la caja',
};
/** { text, note } de un ajuste. result: lo que dio carResult en auto.js. */
export const tell = (view, result, values) => ({ text: TEXTS[view](result, values), note: `Calculado con ${FROM[view]} de este auto.` });
