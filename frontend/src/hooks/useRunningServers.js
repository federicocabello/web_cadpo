import { useEffect, useState } from 'react';
import { liveTimingApi } from '../services/api';

const CHECK_MS = 20_000;

// Servidores de campeonato que están respondiendo: undefined mientras se consulta por primera vez y null si no
// se pudo averiguar. Un error suelto no borra lo último que se supo.
export default function useRunningServers() {
  const [servers, setServers] = useState(undefined);

  useEffect(() => {
    let active = true;
    const check = () => liveTimingApi.getServers()
      .then(({ data }) => { if (active) setServers(Array.isArray(data?.data) ? data.data : null); })
      .catch(() => { if (active) setServers(current => current || null); });
    check();
    const timer = window.setInterval(() => { if (!document.hidden) check(); }, CHECK_MS);
    const onVisible = () => { if (!document.hidden) check(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  return servers;
}
