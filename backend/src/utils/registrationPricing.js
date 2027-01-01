// Aumentos del precio base según los lugares completados: [{ lugares: 20, precio: 12000 }, ...].
// "Cuando se completan 20 lugares, el precio pasa a $ 12.000". Sin aumentos, el precio base vale para todos.
const parsePriceSteps = value => {
  let steps = value;
  if (typeof steps === 'string') {
    try { steps = JSON.parse(steps); } catch { steps = []; }
  }
  return (Array.isArray(steps) ? steps : [])
    .map(step => ({ lugares: Number(step?.lugares), precio: Number(step?.precio) }))
    .sort((a, b) => a.lugares - b.lugares);
};

// Precio que le toca a quien se anota ahora, con esa cantidad de lugares ya completados.
const currentRegistrationPrice = (basePrice, steps, occupied) => parsePriceSteps(steps)
  .reduce((price, step) => (Number(occupied) >= step.lugares ? step.precio : price), Number(basePrice || 0));

// Devuelve el mensaje de error, o vacío si está todo bien.
const validatePriceSteps = (steps, basePrice, totalLimit) => {
  let previous = { lugares: 0, precio: Number(basePrice) };
  for (const step of steps) {
    if (!Number.isInteger(step.lugares) || step.lugares < 1) return 'La cantidad de lugares de cada aumento tiene que ser un número entero mayor a cero';
    if (totalLimit && step.lugares >= totalLimit) return `El aumento a los ${step.lugares} lugares no se aplicaría nunca: el límite total es ${totalLimit}`;
    if (step.lugares === previous.lugares) return `Hay dos aumentos cargados para los ${step.lugares} lugares`;
    if (!Number.isFinite(step.precio) || step.precio <= previous.precio) return `El precio a partir de los ${step.lugares} lugares tiene que ser mayor que el anterior`;
    previous = step;
  }
  return '';
};

module.exports = { currentRegistrationPrice, parsePriceSteps, validatePriceSteps };
