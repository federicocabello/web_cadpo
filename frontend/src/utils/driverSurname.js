const PARTICLES = new Set(['de', 'del', 'della', 'di', 'da', 'do', 'dos', 'la', 'las', 'los', 'lo', 'le', 'van', 'von', 'der', 'san', 'santa', 'mc', 'mac']);
const SECOND_NAMES = new Set([
  'agustin', 'alberto', 'alejandro', 'alfredo', 'andres', 'angel', 'antonio', 'ariel', 'augusto', 'bautista', 'carlos', 'cesar', 'cruz', 'daniel', 'david',
  'diego', 'eduardo', 'emanuel', 'emilio', 'enrique', 'ernesto', 'esteban', 'ezequiel', 'fabian', 'facundo', 'federico', 'felipe', 'fernando', 'francisco',
  'gabriel', 'german', 'gonzalo', 'guillermo', 'gustavo', 'hernan', 'horacio', 'hugo', 'ignacio', 'ivan', 'javier', 'jesus', 'joaquin', 'jorge', 'jose', 'juan',
  'julian', 'leandro', 'leonardo', 'lucas', 'luis', 'manuel', 'marcelo', 'marcos', 'maria', 'mariano', 'mario', 'martin', 'matias', 'mauricio', 'maximiliano',
  'miguel', 'nahuel', 'nicolas', 'omar', 'oscar', 'pablo', 'patricio', 'pedro', 'rafael', 'ramon', 'raul', 'ricardo', 'roberto', 'rodolfo', 'rodrigo', 'roman',
  'ruben', 'santiago', 'sebastian', 'sergio', 'tomas', 'valentin', 'vicente', 'victor', 'walter',
]);
const plain = word => word.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// El nombre en el juego puede venir sin tildes o con espacios de más.
export const driverNameKey = value => plain(String(value || '')).trim().replace(/\s+/g, ' ');

// Apellido completo: "Juan Pablo Jensen" → Jensen, "Ezequiel Melo Pons" → Melo Pons, "Lucas De La Fuente" → De La Fuente.
export const driverSurname = name => {
  const words = String(name || '').split(/\s+/).filter(word => /\p{L}/u.test(word));
  if (words.length < 2) return words[0] || String(name || '').trim();
  const particle = words.findIndex((word, index) => index > 0 && PARTICLES.has(plain(word)));
  if (particle > 0 && particle < words.length - 1) return words.slice(particle).join(' ');
  let start = 1;
  while (start < words.length - 1 && SECOND_NAMES.has(plain(words[start]))) start += 1;
  return words.slice(start).join(' ');
};

// Agrega `surname` a cada auto. Si dos pilotos en pista comparten apellido, suma la inicial ("Garis, M")
// o las letras del nombre que hagan falta para distinguirlos ("Garis, Mat").
export const withSurnames = cars => {
  const drivers = cars.map(car => ({ car, surname: driverSurname(car.name), first: car.name.trim().split(' ')[0] }));
  return drivers.map(driver => {
    const { car, surname, first } = driver;
    const rivals = drivers.filter(other => other !== driver && plain(other.surname) === plain(surname));
    if (!rivals.length || first === surname) return { ...car, surname };
    let letters = 1;
    while (letters < first.length && rivals.some(other => plain(other.first) !== plain(first) && plain(other.first.slice(0, letters)) === plain(first.slice(0, letters)))) letters += 1;
    return { ...car, surname: `${surname}, ${first.slice(0, letters)}` };
  }).sort((a, b) => a.surname.localeCompare(b.surname, 'es') || a.id - b.id);
};
