// Texto del error tal cual lo devolvió el servidor. Si no llegó a responder, se explica qué pasó en vez de adivinar.
export const saveErrorText = (error, fallback) => {
  const serverError = error?.response?.data?.error;
  if (serverError) return String(serverError);
  if (error?.code === 'ECONNABORTED' || error?.code === 'ETIMEDOUT') return `${fallback} El servidor tardó demasiado en responder: recargá la página y fijate si quedó guardado antes de repetirlo.`;
  if (error?.response?.status) return `${fallback} (Error ${error.response.status} del servidor)`;
  if (error?.code === 'ERR_NETWORK') return `${fallback} No hubo respuesta del servidor: revisá la conexión. (${error.message})`;
  return error?.message ? `${fallback} (${error.message})` : fallback;
};

export const savedNotice = (text, title = 'Guardado con éxito') => ({ ok: true, title, lines: [text] });
export const failedNotice = (text, title = 'No se pudo guardar') => ({ ok: false, title, lines: Array.isArray(text) ? text : [text] });
// Se guardó, pero falló la recarga de los datos: no hay que volver a guardar.
export const staleNotice = error => failedNotice(
  ['El cambio quedó guardado. Recargá la página para ver los datos actualizados.', saveErrorText(error, 'Error al recargar.')],
  'Se guardó, pero no se actualizó la pantalla',
);
