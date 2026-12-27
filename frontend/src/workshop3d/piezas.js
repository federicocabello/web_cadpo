// Qué piezas del auto distingue el taller y con qué parte del modelo se corresponde cada una. Sin three.js: lo usa la pantalla de Administración.
export const pieceName = path => path.at(-1).replace(/_SUB\d+$/i, '');
export const own = path => path.slice(1); // el primero es el nombre del archivo
// Piezas de la mecánica: alcanza con que el nombre empiece con la palabra clave. Lo que sigue solo las distingue: motor-1, MOTOR_block, disco.001…
const MECHANICS = [
  ['disco', /^(discos?|discs?|disks?|rotor(es|s)?|brake_?dis[ck]s?)(?![a-z])/i],
  ['caliper', /^(cal+ip+ers?|capil+ers?|pinzas?)(?![a-z])/i],
  ['escape', /^(escapes?|exhausts?)(?![a-z])/i],
  ['motor', /^(motor(es)?|engines?)(?![a-z])/i],
];
/** 'disco', 'caliper', 'escape', 'motor' o null. Manda el nombre de la pieza; si no dice nada, el del grupo en el que está. */
export const mechanicOf = path => {
  for (const name of own(path).reverse()) { const found = MECHANICS.find(([, pattern]) => pattern.test(name)); if (found) return found[0]; }
  return null;
};
// Un mod puede traer varias trompas para elegir: TROMPA1_…, TROMPA2_…
export const noseVariant = path => own(path).map(name => name.match(/^(?:TROMPA|CAPOT)_?(\d+)(?=_|$)/i)?.[1]).find(Boolean) || null;

// Dónde va cada malla: 'adelante' o 'atras' si es de una pieza que se abre, null si se queda y 'afuera' si es de una trompa o de unas llantas que no se eligieron.
export function placeOf(mesh, options) {
  if (mesh.rim && mesh.rim !== options.rim) return 'afuera';
  if (mesh.corner || mesh.susp) return null;
  const variant = noseVariant(mesh.path);
  if (variant && variant !== options.variant) return 'afuera';
  const place = options.pieces[pieceName(mesh.path)];
  if (place === 'adelante') return options.front === 'nada' ? null : place;
  if (place === 'atras') return options.rear === 'nada' ? null : place;
  return null;
}

// Lo que se pregunta al cargar un modelo. place: se elige por pieza. role: se elige por material. view: desde dónde se mira.
export const PARTS = [
  { id: 'front', place: 'adelante', view: 'front' },
  { id: 'rear', place: 'atras', view: 'rear' },
  { id: 'llantas', role: 'llantas', view: 'wheel' },
  { id: 'gomas', role: 'gomas', view: 'wheel' },
  { id: 'carroceria', role: 'carroceria', view: 'whole' },
  { id: 'vidrios', role: 'vidrios', view: 'whole' },
];

export const partKey = (mesh, part) => (part.place ? pieceName(mesh.path) : mesh.material.key);
export const partMeshes = (model, roles, options, part) => model.meshes.filter(mesh => {
  const place = placeOf(mesh, options);
  return part.place ? place === part.place : place !== 'afuera' && roles[mesh.material.key] === part.role;
});
