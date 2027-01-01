// 0 es sin límite de inscriptos.
export const isRegistrationFull = (occupied, limit) => Number(limit) > 0 && occupied >= Number(limit);

// Tramos de precio de un formulario. Sin aumentos cargados devuelve una lista vacía: el precio es igual para todos.
export const getPriceTiers = form => {
  const steps = form?.aumentos_precio || [];
  if (!steps.length) return [];
  const occupied = Number(form.cupos_ocupados || 0);
  const starts = [{ lugares: 0, precio: Number(form.precio_base) }, ...steps];
  return starts.map((step, index) => {
    const until = starts[index + 1]?.lugares ?? (Number(form.limite_inscriptos) || Infinity);
    return {
      desde: step.lugares + 1,
      hasta: until,
      precio: step.precio,
      completo: occupied >= until,
      actual: occupied >= step.lugares && occupied < until,
      quedan: Math.max(0, until - Math.max(occupied, step.lugares)),
    };
  });
};

export const placesLeftText = count => (count === 1 ? 'Queda 1 lugar' : `Quedan ${count} lugares`);
