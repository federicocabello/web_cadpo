// Ajustes del Taller, agrupados en el orden en que se muestran. Cada tema se explica en setupGuide.jsx.
// Los mismos temas se marcan en Administración (Formularios → Ajustes liberados en el mod) para decir qué libera cada campeonato;
// si se suma uno, agregarlo también en backend/src/utils/setupAdjustments.js.
// articulos: temas que solo se leen en la guía. No son un ajuste, así que no están en el 3D ni en Administración.
export const setupSections = [
  { id: 'alineacion', titulo: 'Alineación', temas: ['comba', 'convergencia', 'avance'] },
  { id: 'neumaticos', titulo: 'Neumáticos', temas: ['presion-de-gomas'], articulos: ['temperatura-de-gomas'] },
  { id: 'suspension', titulo: 'Suspensión', temas: ['altura', 'resortes', 'barras-estabilizadoras', 'amortiguadores'] },
  { id: 'frenos', titulo: 'Frenos', temas: ['distribucion-de-freno', 'presion-de-freno'] },
  { id: 'transmision', titulo: 'Transmisión', temas: ['diferencial', 'relacion-diferencial', 'relaciones-de-caja'] },
  { id: 'aerodinamica', titulo: 'Aerodinámica', temas: ['carga-aerodinamica'] },
];

export const adjustmentNames = {
  comba: 'Comba',
  convergencia: 'Convergencia',
  avance: 'Avance',
  'presion-de-gomas': 'Presión de gomas',
  altura: 'Altura',
  resortes: 'Resortes',
  'barras-estabilizadoras': 'Barras estabilizadoras',
  amortiguadores: 'Amortiguadores',
  'distribucion-de-freno': 'Distribución de freno',
  'presion-de-freno': 'Presión de freno',
  diferencial: 'Diferencial',
  'relacion-diferencial': 'Relación del diferencial',
  'relaciones-de-caja': 'Relaciones de caja',
  'carga-aerodinamica': 'Carga aerodinámica',
};
