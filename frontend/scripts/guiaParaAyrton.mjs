// Copia los textos de la guía del Taller (src/data/setupGuide.jsx) al backend, que es de donde los lee Ayrton.
// Correr `npm run guia:ayrton` cada vez que se cambie un texto de la guía.
import { writeFile } from 'node:fs/promises';
import { createServer } from 'vite';

const target = new URL('../../backend/src/data/setupGuide.json', import.meta.url);
const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
try {
  const { setupTopics } = await server.ssrLoadModule('/src/data/setupGuide.jsx');
  const topics = setupTopics.map(({ id, titulo, resumen, secciones, pasos, sintomas, nota }) => ({
    id, titulo, resumen, secciones: secciones.map(section => ({ titulo: section.titulo, parrafos: section.parrafos })), pasos, sintomas, nota,
  }));
  await writeFile(target, `${JSON.stringify(topics, null, 2)}\n`);
  console.log(`Guía copiada para Ayrton: ${topics.length} temas.`);
} finally {
  await server.close();
}
