// Un dibujo por sección del taller y por tema de la guía, para reconocerlas de un vistazo.
const DRAWINGS = {
  // Rueda inclinada contra la vertical.
  alineacion: <><path d="M5 3v18" strokeDasharray="2.5 2.5" /><rect x="10.5" y="3.5" width="6.5" height="17" rx="2.5" transform="rotate(14 13.75 12)" /></>,
  // Goma vista de costado, con el dibujo de la banda.
  neumaticos: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4.5" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M18.4 5.6l-2.2 2.2M7.8 16.2l-2.2 2.2" /></>,
  // Resorte.
  suspension: <path d="M7 3h10M7 21h10M12 3v2l5 1.5-10 3 10 3-10 3 10 3-5 1.5v1" />,
  // Disco con su pinza.
  frenos: <><circle cx="10.5" cy="12" r="8.5" /><circle cx="10.5" cy="12" r="2.5" /><path d="M10.5 6.5v.01M10.5 17.5v.01M5 12h.01" /><rect x="15.5" y="7" width="6.5" height="10" rx="1.5" fill="currentColor" /></>,
  // Palanca de cambios en H.
  transmision: <><path d="M5 7v10M12 7v10M19 7v5M5 12h14" /><circle cx="5" cy="5" r="1.8" /><circle cx="12" cy="5" r="1.8" /><circle cx="19" cy="5" r="1.8" /><circle cx="5" cy="19" r="1.8" /><circle cx="12" cy="19" r="1.8" /></>,
  // Motor.
  motor: <path d="M8 5h7M11.5 5v3M6 8h9l2 2.5h2V9h2v8h-2v-1.5h-2L15 18H9l-3-3v-7ZM6 12H3M3 9.5v5" />,
  // Viento.
  aerodinamica: <path d="M3 9h11.5a2.75 2.75 0 1 0-2.6-3.6M3 13h15.5a2.5 2.5 0 1 1-2.4 3.2M3 17h7.5a2 2 0 1 1-1.9 2.6" />,

  // Las dos ruedas de frente, con la parte de arriba hacia adentro.
  comba: <><rect x="3.5" y="5" width="4" height="13" rx="1.5" transform="rotate(12 5.5 11.5)" /><rect x="16.5" y="5" width="4" height="13" rx="1.5" transform="rotate(-12 18.5 11.5)" /><path d="M7.5 11.5h9M2 21h20" /></>,
  // Las dos ruedas desde arriba, que se miran entre sí, y el sentido de marcha.
  convergencia: <><rect x="3" y="6" width="4" height="12" rx="1.5" transform="rotate(12 5 12)" /><rect x="17" y="6" width="4" height="12" rx="1.5" transform="rotate(-12 19 12)" /><path d="M12 20V5M9 8l3-3 3 3" /></>,
  // Rueda de costado con el eje de giro inclinado.
  avance: <><circle cx="12" cy="13" r="8" /><path d="M8.5 2 15.5 23" /><path d="M12 2v3M12 11v4" /></>,
  // Termómetro.
  'temperatura-de-gomas': <><path d="M14 14.2V5a2.5 2.5 0 0 0-5 0v9.2a4.5 4.5 0 1 0 5 0Z" /><path d="M11.5 9v6M17.5 5H20M17.5 9H20" /><circle cx="11.5" cy="17.5" r="1.2" fill="currentColor" /></>,
  // Manómetro.
  'presion-de-gomas': <><circle cx="12" cy="12" r="9" /><path d="M12 13l4-5M12 5.5v.01M5.5 12h.01M18.5 12h.01M7.4 7.4h.01M9 17h6" /></>,
  // Distancia al piso.
  altura: <path d="M3 21h18M5 3h14M12 6v12M9 9l3-3 3 3M9 15l3 3 3-3" />,
  resortes: <path d="M7 3h10M7 21h10M12 3v2l5 1.5-10 3 10 3-10 3 10 3-5 1.5v1" />,
  // Barra en U, con sus dos apoyos.
  'barras-estabilizadoras': <><path d="M4 17v-4a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v4M9 7v6M15 7v6" /><circle cx="4" cy="19" r="1.8" /><circle cx="20" cy="19" r="1.8" /></>,
  // Vástago y cuerpo.
  amortiguadores: <><path d="M9 2.5h6M12 2.5V9M12 19v2.5M9 21.5h6M8 13h8" /><rect x="8" y="9" width="8" height="10" rx="1.5" /></>,
  // Un disco grande adelante y uno chico atrás.
  'distribucion-de-freno': <><circle cx="8" cy="12" r="6" /><circle cx="8" cy="12" r="1.5" /><circle cx="19" cy="12" r="3" /></>,
  // Pedal.
  'presion-de-freno': <><path d="M15.5 3 10 13" /><rect x="4.5" y="13" width="9" height="6" rx="1.5" transform="rotate(28 9 16)" /><path d="M21 9l-5 5M16 10v4h4" /></>,
  // Corona con los dos palieres.
  diferencial: <><circle cx="12" cy="12" r="6" /><path d="M2 12h7M15 12h7M9 9.5v5M15 9.5v5M12 3v3M12 18v3" /></>,
  // Piñón chico contra la corona grande.
  'relacion-diferencial': <><circle cx="14.5" cy="12" r="5" /><circle cx="14.5" cy="12" r="7.5" strokeDasharray="2.4 2.3" /><path d="M7 9.5v5L3.5 13v-2ZM1.5 12h2" /></>,
  // Dos engranajes de distinto tamaño.
  'relaciones-de-caja': <><circle cx="8.5" cy="9" r="4" /><circle cx="8.5" cy="9" r="6" strokeDasharray="2.2 2.5" /><circle cx="17.5" cy="17" r="2.2" /><circle cx="17.5" cy="17" r="4" strokeDasharray="1.8 2.4" /></>,
  // Alerón empujado hacia abajo.
  'carga-aerodinamica': <path d="M3 18c6 1 13-.5 18-4M21 10v8M12 3v9M9 9l3 3 3-3" />,
};

export default function SectionIcon({ id, className }) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{DRAWINGS[id]}</svg>;
}
