import { useEffect, useState } from 'react';
import { liveTimingApi } from '../services/api';

const CHECK_MS = 60_000;

// Estado del servidor de un campeonato según Tiempos en vivo: 'checking' mientras se consulta,
// 'online' si responde con datos al día y 'offline' si está apagado o los datos quedaron viejos.
export default function useServerStatus(championshipId) {
  const [status, setStatus] = useState('checking');

  useEffect(() => {
    if (!championshipId) { setStatus('offline'); return undefined; }
    let active = true;
    setStatus('checking');
    const check = () => liveTimingApi.get(championshipId)
      .then(({ data }) => { if (active) setStatus(data?.data && !data.stale ? 'online' : 'offline'); })
      .catch(() => { if (active) setStatus('offline'); });
    check();
    const timer = window.setInterval(() => { if (!document.hidden) check(); }, CHECK_MS);
    return () => { active = false; window.clearInterval(timer); };
  }, [championshipId]);

  return status;
}
