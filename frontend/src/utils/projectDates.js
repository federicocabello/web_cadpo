// El menú avisa NUEVO en Proyectos durante 10 días desde que se carga o se actualiza un proyecto.
const NEW_FOR_MS = 10 * 24 * 60 * 60 * 1000;

const parse = value => (value ? new Date(String(value).replace(' ', 'T')) : new Date(Number.NaN));

export const isRecentNews = (value, now = Date.now()) => {
  const age = now - parse(value).getTime();
  return age >= 0 && age <= NEW_FOR_MS;
};

// "2027-01-01 20:45:00" → "ENERO • 2027"
export const formatProjectMonth = value => {
  const date = parse(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' })
    .format(date)
    .replace(' de ', ' • ')
    .toLocaleUpperCase('es-AR');
};
