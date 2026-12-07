import { mergeLiveTimingDrivers, sortLiveTimingDrivers } from './liveTimingDrivers';

// Duración buscada de cada carrera. Las vueltas automáticas salen de dividirla por el mejor tiempo.
const RACES = [
  { key: 'vueltas_sprint', name: 'Sprint', minutes: 8 },
  { key: 'vueltas_final', name: 'Final', minutes: 17 },
];
const NANOSECONDS_PER_MINUTE = 60e9;

export const getBestLap = timing => sortLiveTimingDrivers(mergeLiveTimingDrivers(timing?.stored, timing?.connected))[0]?.bestLap || 0;

// Vueltas de Sprint y Final de una fecha: las fijadas en Administración, que quedan confirmadas, o las calculadas. Con 0 la carrera no se corre.
export const getRaceLaps = (event, bestLap) => RACES.map(({ key, name, minutes }) => {
  const saved = event?.[key];
  const fixed = saved !== null && saved !== undefined && saved !== '';
  const estimate = bestLap ? Math.max(1, Math.round((minutes * NANOSECONDS_PER_MINUTE) / bestLap)) : null;
  const laps = fixed ? Number(saved) : estimate;
  return { key, name, laps, estimate, fixed };
});

// Vueltas obligatorias para habilitarse: unos 40 minutos de pista con el mejor tiempo, hasta que Administración las confirme.
// Sin tiempos todavía se usa el número del campeonato, también sin confirmar.
const REQUIRED_MINUTES = 40;
export const getRequiredLaps = (event, bestLap, fallback) => {
  const saved = event?.vueltas_obligatorias;
  const fixed = saved !== null && saved !== undefined && saved !== '';
  const estimate = bestLap ? Math.max(1, Math.round((REQUIRED_MINUTES * NANOSECONDS_PER_MINUTE) / bestLap)) : null;
  return { laps: fixed ? Number(saved) : (estimate || fallback), estimate, fixed };
};
